import {
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { User } from './user.entity';
import { In, Repository, SelectQueryBuilder } from 'typeorm';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { LoginUserDto } from './dto/login-user.dto';
import * as bcrypt from 'bcryptjs';
import {
  ApiActionResponse,
  ApiEntityResponse,
  ApiListResponse,
} from '../../shared/helpers/api-response.helper';
import { CrudService } from '../../core/services/crud.service';
import { CrudInterface } from '../../core/interfaces/crud.interface';
import { ProjectService } from '../project/project.service';
import { Task } from '../task/task.entity';

@Injectable()
export class UserService
  extends CrudService<User>
  implements CrudInterface<[user: CreateUserDto], UpdateUserDto>
{
  protected entityAlias = 'user';

  constructor(
    @InjectRepository(User)
    repository: Repository<User>,
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
    private readonly projectService: ProjectService,
  ) {
    super(repository);
  }

  protected buildEntityReadQuery(
    user: User,
    uuid?: string,
  ): SelectQueryBuilder<User> {
    const query = this.repository.createQueryBuilder(this.entityAlias);

    if (uuid) {
      query.where(`${this.entityAlias}.id = :id`, { id: uuid });
    }

    // for non-admin, return only the active user
    if (!user.isAdmin) {
      query.andWhere(`${this.entityAlias}.isActive = :isActive`, {
        isActive: true,
      });
    }

    if (uuid && user.isAdmin) {
      query
        .leftJoinAndSelect(`${this.entityAlias}.projectOwner`, 'projectOwner')
        .leftJoinAndSelect(
          `${this.entityAlias}.projectParticipants`,
          'projectParticipant',
        );
    }

    return query;
  }

  async getAll(user: User): Promise<ApiListResponse> {
    return this.getEntityList(user);
  }

  async get(
    user: User,
    uuid: string,
  ): Promise<ApiEntityResponse | HttpException> {
    const userId = uuid.toLowerCase();
    this.assertCanReadUserData(user, userId);
    return this.getEntity(user, userId);
  }

  async getTrackedTime(user: User, uuid: string): Promise<Task[]> {
    const userId = uuid.toLowerCase();
    this.assertCanReadUserData(user, userId);
    const accessibleProjects =
      this.projectService.buildProjectAccessQuery(user);
    accessibleProjects.select(`${accessibleProjects.alias}.id`);

    return this.taskRepository
      .createQueryBuilder('task')
      .innerJoinAndSelect('task.taskTrackedTime', 'taskTrackedTime')
      .innerJoinAndSelect('task.project', 'project')
      .innerJoinAndSelect('taskTrackedTime.author', 'author')
      .where('author.id = :trackedTimeUserId', { trackedTimeUserId: userId })
      .andWhere(`project.id IN (${accessibleProjects.getQuery()})`)
      .setParameters(accessibleProjects.getParameters())
      .getMany();
  }

  private assertCanReadUserData(user: User, userId: string): void {
    if (!user.isAdmin && user.id.toLowerCase() !== userId) {
      throw new NotFoundException('User not found');
    }
  }

  async create(
    user: CreateUserDto,
  ): Promise<ApiActionResponse | HttpException> {
    return this.createEntity(user);
  }

  async update(
    user: UpdateUserDto,
    userUUID: string,
  ): Promise<ApiActionResponse | HttpException> {
    return this.updateEntity(user, userUUID);
  }

  async delete(uuid: string): Promise<ApiActionResponse | HttpException> {
    return this.updateStatus(
      uuid,
      { isActive: false },
      'User',
      'blocked',
      'blocking',
    );
  }

  async restore(uuid: string): Promise<ApiActionResponse | HttpException> {
    return this.updateStatus(
      uuid,
      { isActive: true },
      'User',
      'activated',
      'activating',
    );
  }

  async findUsersByIds(uuids: string[]): Promise<User[]> {
    return await this.repository.find({
      where: { id: In(uuids), isActive: true },
      relations: ['projectParticipants'],
    });
  }

  async findByEmail({ email, password }: LoginUserDto): Promise<User> {
    const user = await this.repository.findOne({
      where: { email: email, isActive: true },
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

  async findByPayload({ email }: Pick<User, 'email'>): Promise<User | null> {
    return await this.repository.findOne({
      where: { email: email, isActive: true },
    });
  }

  async comparePasswords(
    userPassword: string,
    currentPassword: string,
  ): Promise<boolean> {
    return await bcrypt.compare(currentPassword, userPassword);
  }
}
