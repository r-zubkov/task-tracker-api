import type { PageQueryDto } from '../../shared/dto/page-query.dto';
import { createdId } from '../../shared/helpers/created-id.helper';
import { Page, pageByCreationDate } from '../../shared/helpers/page.helper';
import {
  changeActiveStatus,
  updateById,
} from '../../shared/helpers/update.helper';
import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { User, UserRole } from './user.entity';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserCredentialsDto } from './dto/user-credentials.dto';
import * as bcrypt from 'bcryptjs';
import { ProjectService } from '../project/project.service';
import { Project } from '../project/project.entity';
import { Task } from '../task/task.entity';
import { TaskTimeEntry } from '../task-time-entry/task-time-entry.entity';
import { userSummarySelect } from './user-summary';

type HistoricalTime = Pick<TaskTimeEntry, 'date' | 'timeSpent'>;

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User)
    private readonly repository: Repository<User>,
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
    private readonly projectService: ProjectService,
  ) {}

  private buildUserReadQuery(user: User): SelectQueryBuilder<User> {
    const query = this.repository.createQueryBuilder('user');
    if (!user.isAdmin) {
      query.andWhere('user.isActive = :isActive', { isActive: true });
    }
    return query;
  }

  async list(user: User, page: PageQueryDto): Promise<Page<User>> {
    return pageByCreationDate(this.buildUserReadQuery(user), page);
  }

  async getById(user: User, userId: string): Promise<User> {
    const normalizedUserId = userId.toLowerCase();
    this.assertCanReadUserData(user, normalizedUserId);
    const query = this.buildUserReadQuery(user).andWhere('user.id = :id', {
      id: normalizedUserId,
    });
    if (user.isAdmin) {
      query
        .leftJoinAndSelect('user.projectOwner', 'projectOwner')
        .leftJoinAndSelect('user.projectParticipants', 'projectParticipant');
    }

    const profile = await query.getOne();
    if (!profile) {
      throw new NotFoundException('Entity not found');
    }
    return profile;
  }

  async getTrackedTime(
    user: User,
    userId: string,
  ): Promise<(Task | { taskTrackedTime: HistoricalTime[] })[]> {
    const normalizedUserId = userId.toLowerCase();
    this.assertCanReadUserData(user, normalizedUserId);
    const accessibleProjects =
      this.projectService.buildProjectAccessQuery(user);
    accessibleProjects.select(`${accessibleProjects.alias}.id`);

    const query = this.taskRepository
      .createQueryBuilder('task')
      .innerJoinAndSelect('task.taskTrackedTime', 'taskTrackedTime')
      .leftJoinAndSelect(
        'task.project',
        'project',
        `project.id IN (${accessibleProjects.getQuery()})`,
      )
      .innerJoin('taskTrackedTime.author', 'author')
      .addSelect(
        Object.keys(userSummarySelect).map((field) => `author.${field}`),
      )
      .where('author.id = :trackedTimeUserId', {
        trackedTimeUserId: normalizedUserId,
      })
      .setParameters(accessibleProjects.getParameters());

    if (!user.isAdmin) {
      query.andWhere('author.isActive = :activeAuthor', { activeAuthor: true });
    }

    const report: (Task | { taskTrackedTime: HistoricalTime[] })[] = [];
    const historicalTime: HistoricalTime[] = [];
    for (const task of await query.getMany()) {
      if (task.project) {
        report.push(task);
        continue;
      }

      for (const { date, timeSpent } of task.taskTrackedTime) {
        historicalTime.push({ date, timeSpent });
      }
    }
    if (historicalTime.length) {
      report.push({ taskTrackedTime: historicalTime });
    }
    return report;
  }

  private assertCanReadUserData(user: User, userId: string): void {
    if (!this.canAccessProfile(user, userId)) {
      throw new NotFoundException('User not found');
    }
  }

  private canAccessProfile(user: User, userId: string): boolean {
    return user.isAdmin || user.id.toLowerCase() === userId;
  }

  async create(user: CreateUserDto): Promise<{ id: string }> {
    const result = await this.repository.insert(user);
    return createdId(result.identifiers[0]?.id);
  }

  async update(
    actor: User,
    user: UpdateUserDto,
    userId: string,
  ): Promise<void> {
    const normalizedUserId = userId.toLowerCase();
    if (!this.canAccessProfile(actor, normalizedUserId)) {
      throw new ForbiddenException();
    }

    return updateById(this.repository, normalizedUserId, user);
  }

  async promote(userId: string): Promise<void> {
    const id = userId.toLowerCase();
    return this.repository.manager.transaction(async (manager) => {
      const users = manager.getRepository(User);
      const user = await users.findOne({
        select: { id: true, isActive: true, role: true },
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!user) {
        throw new NotFoundException('User not found');
      }
      if (!user.isActive) {
        throw new ConflictException('Cannot promote a blocked user');
      }
      if (user.role !== UserRole.admin) {
        await users.update(id, { role: UserRole.admin });
      }
    });
  }

  async block(userId: string): Promise<void> {
    const normalizedUserId = userId.toLowerCase();
    return this.repository.manager.transaction(async (manager) => {
      const users = manager.getRepository(User);
      // Lock the same rows in ID order before either request can block an admin.
      const admins = await users.find({
        select: { id: true },
        where: { role: UserRole.admin, isActive: true },
        order: { id: 'ASC' },
        take: 2,
        lock: { mode: 'pessimistic_write' },
      });
      if (
        admins.length === 1 &&
        admins[0]?.id.toLowerCase() === normalizedUserId
      ) {
        throw new ConflictException(
          'Cannot block the last active administrator',
        );
      }

      const target = await users.findOne({
        select: { id: true },
        where: { id: normalizedUserId, isActive: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (
        target &&
        (await manager.existsBy(Project, { owner: { id: normalizedUserId } }))
      ) {
        throw new ConflictException('Cannot block a project owner');
      }

      return changeActiveStatus(
        users,
        normalizedUserId,
        { isActive: false, tokenVersion: () => 'token_version + 1' },
        'User',
      );
    });
  }

  async unblock(userId: string): Promise<void> {
    return changeActiveStatus(
      this.repository,
      userId,
      { isActive: true },
      'User',
    );
  }

  async authenticate({ email, password }: UserCredentialsDto): Promise<User> {
    const user = await this.repository.findOne({
      where: { email: email, isActive: true },
      select: { id: true, password: true, tokenVersion: true },
    });
    const errMessage = 'Invalid password or email';

    if (!user) {
      throw new HttpException(errMessage, HttpStatus.UNAUTHORIZED);
    }

    const areEqual = await this.comparePasswords(user.password, password);
    if (!areEqual) {
      throw new HttpException(errMessage, HttpStatus.UNAUTHORIZED);
    }

    return user;
  }

  async findActiveByToken(
    id: string,
    tokenVersion: number,
  ): Promise<User | null> {
    return this.repository.findOne({
      where: { id, isActive: true, tokenVersion },
    });
  }

  private async comparePasswords(
    passwordHash: string,
    password: string,
  ): Promise<boolean> {
    return await bcrypt.compare(password, passwordHash);
  }
}
