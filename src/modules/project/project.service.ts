import type { PageQueryDto } from '../../shared/dto/page-query.dto';
import { Page } from '../../shared/helpers/page.helper';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { Project } from './project.entity';
import { User } from '../user/user.entity';
import { ProjectParticipant } from '../participant/project-participant.entity';
import { userSummarySelect } from '../user/user-summary';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { CrudService } from '../../core/services/crud.service';
import { CrudInterface } from '../../core/interfaces/crud.interface';

@Injectable()
export class ProjectService
  extends CrudService<Project>
  implements
    CrudInterface<
      Project,
      [project: CreateProjectDto, author: User],
      UpdateProjectDto
    >
{
  protected entityAlias = 'project';

  constructor(
    @InjectRepository(Project)
    repository: Repository<Project>,
  ) {
    super(repository);
  }

  protected buildEntityReadQuery(
    user: User,
    uuid?: string,
  ): SelectQueryBuilder<Project> {
    const query = this.buildProjectAccessQuery(user);

    if (uuid) {
      query.andWhere(`${this.entityAlias}.id = :id`, { id: uuid });
    }

    return query
      .leftJoin(`${this.entityAlias}.owner`, 'owner')
      .addSelect(
        Object.keys(userSummarySelect).map((field) => `owner.${field}`),
      );
  }

  buildProjectAccessQuery(user: User): SelectQueryBuilder<Project> {
    const query = this.repository.createQueryBuilder(this.entityAlias);

    if (!user.isAdmin) {
      query
        .innerJoin(
          `${this.entityAlias}.projectParticipants`,
          'projectParticipant',
        )
        .innerJoin('projectParticipant.user', 'participantUser')
        .andWhere(`${this.entityAlias}.isActive = :isActive`, {
          isActive: true,
        })
        .andWhere('projectParticipant.userId = :userId', { userId: user.id })
        .andWhere('projectParticipant.isActive = :isActive')
        .andWhere('participantUser.isActive = :isActive');
    }

    return query;
  }

  async getAll(user: User, page: PageQueryDto): Promise<Page<Project>> {
    return this.getEntityList(user, page);
  }

  async get(user: User, uuid: string): Promise<Project> {
    return this.getEntity(user, uuid);
  }

  async findEntity(user: User, uuid: string): Promise<Project | null> {
    return await this.buildEntityReadQuery(user, uuid).getOne();
  }

  async create(
    project: CreateProjectDto,
    author: User,
  ): Promise<{ id: string }> {
    return this.repository.manager.transaction(async (manager) => {
      const owner = await manager.findOne(User, {
        select: { id: true },
        where: { id: author.id, isActive: true },
        lock: { mode: 'pessimistic_read' },
      });
      if (!owner) {
        throw new ForbiddenException();
      }
      return this.createEntity(
        { ...project, owner },
        manager.getRepository(Project),
      );
    });
  }

  async transferOwner(project: Project, userId: string): Promise<void> {
    const id = userId.toLowerCase();
    await this.repository.manager.transaction(async (manager) => {
      // Membership changes and blocking also lock this account before writing.
      const owner = await manager.findOne(User, {
        select: { id: true },
        where: { id, isActive: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (
        !owner ||
        !(await manager.existsBy(ProjectParticipant, {
          projectId: project.id,
          userId: id,
          isActive: true,
        }))
      ) {
        throw new BadRequestException(
          'New owner must be an active member of this project',
        );
      }
      const result = await manager.update(Project, project.id, {
        owner: { id },
      });
      if (!result.affected) {
        throw new NotFoundException('Project not found');
      }
    });
  }

  async update(project: UpdateProjectDto, projectUUID: string): Promise<void> {
    return this.updateEntity(project, projectUUID);
  }

  async delete(uuid: string): Promise<void> {
    return this.updateStatus(
      uuid,
      { isActive: false },
      'Project',
      'suspending',
    );
  }

  async restore(uuid: string): Promise<void> {
    return this.updateStatus(uuid, { isActive: true }, 'Project', 'activating');
  }
}
