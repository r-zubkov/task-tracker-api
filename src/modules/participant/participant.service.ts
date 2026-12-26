import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ProjectParticipantsDto } from './dto/project-participants.dto';
import {
  ApiActionResponse,
  ApiListResponse,
  ApiResponseHelper,
} from '../../shared/helpers/api-response.helper';
import { Project } from '../project/project.entity';
import { In, Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { ProjectParticipant } from './project-participant.entity';
import { User } from '../user/user.entity';

@Injectable()
export class ParticipantService {
  constructor(
    @InjectRepository(ProjectParticipant)
    private participantRepository: Repository<ProjectParticipant>,
  ) {}

  async getAll(project: Project): Promise<ApiListResponse> {
    const result = await this.participantRepository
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
      .getRawMany<Pick<User, 'id' | 'firstName' | 'lastName'>>();

    return ApiResponseHelper.list(result);
  }

  async addParticipants(
    { userIds }: ProjectParticipantsDto,
    project: Project,
  ): Promise<ApiActionResponse> {
    await this.updateParticipants(userIds, project.id, true);
    return ApiResponseHelper.successAction('Participants successfully added');
  }

  async deleteParticipants(
    { userIds }: ProjectParticipantsDto,
    project: Project,
  ): Promise<ApiActionResponse> {
    await this.updateParticipants(userIds, project.id, false);
    return ApiResponseHelper.successAction('Participants successfully deleted');
  }

  private async updateParticipants(
    userIds: string[],
    projectId: string,
    isActive: boolean,
  ): Promise<void> {
    await this.participantRepository.manager.transaction(async (manager) => {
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
      await manager.save(changes);
    });
  }
}
