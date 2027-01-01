import type { PageQueryDto } from '../../shared/dto/page-query.dto';
import { Page, pageOptions, toPage } from '../../shared/helpers/page.helper';
import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { UpdateProjectParticipantsDto } from './dto/update-project-participants.dto';
import { Project } from '../project/project.entity';
import { In, Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { ProjectParticipant } from './project-participant.entity';
import { User } from '../user/user.entity';

@Injectable()
export class ProjectParticipantService {
  constructor(
    @InjectRepository(ProjectParticipant)
    private projectParticipantRepository: Repository<ProjectParticipant>,
  ) {}

  async list(
    project: Project,
    page: PageQueryDto,
  ): Promise<Page<Pick<User, 'id' | 'firstName' | 'lastName'>>> {
    const { skip, take } = pageOptions(page);
    const result = await this.projectParticipantRepository
      .createQueryBuilder('projectParticipant')
      .select([
        'user.id as id',
        'user.first_name as firstName',
        'user.last_name as lastName',
      ])
      .leftJoin('projectParticipant.user', 'user')
      .where('projectParticipant.project_id = :projectId', {
        projectId: project.id,
      })
      .andWhere('projectParticipant.is_active = :isActive', { isActive: true })
      .andWhere('user.is_active = :isActive', { isActive: true })
      .orderBy('user.id', 'ASC')
      .offset(skip)
      .limit(take)
      .getRawMany<Pick<User, 'id' | 'firstName' | 'lastName'>>();

    return toPage(result, page);
  }

  async addParticipants(
    { userIds }: UpdateProjectParticipantsDto,
    project: Project,
  ): Promise<void> {
    await this.updateParticipants(userIds, project.id, true);
  }

  async removeParticipants(
    { userIds }: UpdateProjectParticipantsDto,
    project: Project,
  ): Promise<void> {
    await this.updateParticipants(userIds, project.id, false);
  }

  private async updateParticipants(
    userIds: string[],
    projectId: string,
    isActive: boolean,
  ): Promise<void> {
    await this.projectParticipantRepository.manager.transaction(
      async (manager) => {
        // Serialize overlapping batches, including first-time additions, and
        // keep account status stable until the membership changes commit.
        const users = await manager.find(User, {
          select: { id: true },
          where: { id: In(userIds), ...(isActive && { isActive: true }) },
          order: { id: 'ASC' },
          lock: { mode: 'pessimistic_write' },
        });
        if (users.length !== userIds.length) {
          throw new HttpException('Invalid request', HttpStatus.BAD_REQUEST);
        }

        const memberships = await manager.find(ProjectParticipant, {
          where: { projectId, userId: In(users.map(({ id }) => id)) },
        });
        const byUserId = new Map(memberships.map((row) => [row.userId, row]));
        const changes: ProjectParticipant[] = [];
        for (const { id } of users) {
          const membership = byUserId.get(id);
          if ((membership?.isActive ?? false) !== isActive) {
            changes.push(
              manager.create(ProjectParticipant, {
                projectId,
                userId: id,
                isActive,
              }),
            );
          }
        }
        if (
          !isActive &&
          changes.length &&
          (await manager.existsBy(Project, {
            id: projectId,
            owner: { id: In(changes.map((row) => row.userId)) },
          }))
        ) {
          throw new ConflictException('Cannot remove the project owner');
        }
        await manager.save(changes);
      },
    );
  }
}
