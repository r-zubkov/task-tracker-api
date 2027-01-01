import type { PageQueryDto } from '../../shared/dto/page-query.dto';
import { createdId } from '../../shared/helpers/created-id.helper';
import { Page, pageByCreationDate } from '../../shared/helpers/page.helper';
import {
  changeActiveStatus,
  updateById,
} from '../../shared/helpers/update.helper';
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
import { ProjectParticipant } from '../project-participant/project-participant.entity';
import { userSummarySelect } from '../user/user-summary';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';

@Injectable()
export class ProjectService {
  constructor(
    @InjectRepository(Project)
    private readonly repository: Repository<Project>,
  ) {}

  private buildProjectReadQuery(user: User): SelectQueryBuilder<Project> {
    return this.buildProjectAccessQuery(user)
      .leftJoin('project.owner', 'owner')
      .addSelect(
        Object.keys(userSummarySelect).map((field) => `owner.${field}`),
      );
  }

  buildProjectAccessQuery(user: User): SelectQueryBuilder<Project> {
    const query = this.repository.createQueryBuilder('project');

    if (!user.isAdmin) {
      query
        .innerJoin('project.projectParticipants', 'projectParticipant')
        .innerJoin('projectParticipant.user', 'participantUser')
        .andWhere('project.isActive = :isActive', {
          isActive: true,
        })
        .andWhere('projectParticipant.userId = :userId', { userId: user.id })
        .andWhere('projectParticipant.isActive = :isActive')
        .andWhere('participantUser.isActive = :isActive');
    }

    return query;
  }

  async list(user: User, page: PageQueryDto): Promise<Page<Project>> {
    return pageByCreationDate(this.buildProjectReadQuery(user), page);
  }

  async getById(user: User, projectId: string): Promise<Project> {
    const project = await this.findAccessibleById(user, projectId);
    if (!project) {
      throw new NotFoundException('Entity not found');
    }
    return project;
  }

  async findAccessibleById(
    user: User,
    projectId: string,
  ): Promise<Project | null> {
    return this.buildProjectReadQuery(user)
      .andWhere('project.id = :id', { id: projectId })
      .getOne();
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
      const result = await manager
        .getRepository(Project)
        .insert({ ...project, owner });
      return createdId(result.identifiers[0]?.id);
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

  async update(project: UpdateProjectDto, projectId: string): Promise<void> {
    return updateById(this.repository, projectId, project);
  }

  async suspend(projectId: string): Promise<void> {
    return changeActiveStatus(
      this.repository,
      projectId,
      { isActive: false },
      'Project',
    );
  }

  async activate(projectId: string): Promise<void> {
    return changeActiveStatus(
      this.repository,
      projectId,
      { isActive: true },
      'Project',
    );
  }
}
