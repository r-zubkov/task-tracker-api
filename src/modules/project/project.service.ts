import { HttpException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { Project } from './project.entity';
import { User } from '../user/user.entity';
import { userSummarySelect } from '../user/user-summary';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import {
  ApiActionResponse,
  ApiEntityResponse,
  ApiListResponse,
} from '../../shared/helpers/api-response.helper';
import { CrudService } from '../../core/services/crud.service';
import { CrudInterface } from '../../core/interfaces/crud.interface';

@Injectable()
export class ProjectService
  extends CrudService<Project>
  implements
    CrudInterface<[project: CreateProjectDto, author: User], UpdateProjectDto>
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

  async getAll(user: User): Promise<ApiListResponse> {
    return this.getEntityList(user);
  }

  async get(
    user: User,
    uuid: string,
  ): Promise<ApiEntityResponse | HttpException> {
    return this.getEntity(user, uuid);
  }

  async findEntity(user: User, uuid: string): Promise<Project | null> {
    return await this.buildEntityReadQuery(user, uuid).getOne();
  }

  async create(
    project: CreateProjectDto,
    author: User,
  ): Promise<ApiActionResponse | HttpException> {
    return this.createEntity({ ...project, owner: author });
  }

  async update(
    project: UpdateProjectDto,
    projectUUID: string,
  ): Promise<ApiActionResponse | HttpException> {
    return this.updateEntity(project, projectUUID);
  }

  async delete(uuid: string): Promise<ApiActionResponse | HttpException> {
    return this.updateStatus(
      uuid,
      { isActive: false },
      'Project',
      'suspended',
      'suspending',
    );
  }

  async restore(uuid: string): Promise<ApiActionResponse | HttpException> {
    return this.updateStatus(
      uuid,
      { isActive: true },
      'Project',
      'activated',
      'activating',
    );
  }
}
