import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  EntityManager,
  FindOneOptions,
  FindOptionsWhere,
  InsertResult,
  IsNull,
  LessThanOrEqual,
  MoreThanOrEqual,
  Or,
  Repository,
  UpdateResult,
} from 'typeorm';
import { Task, TaskStatusType } from './task.entity';
import { DateHelper } from '../../shared/helpers/date.helper';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { UpdateTaskStatusDto } from './dto/update-task-status.dto';
import { TaskFlowService } from './task-flow.service';
import { isScheduleValid } from './task-schedule.helper';
import { ProjectParticipant } from '../participant/project-participant.entity';
import { Project } from '../project/project.entity';
import { User } from '../user/user.entity';
import { userSummarySelect } from '../user/user-summary';

const inactiveAssigneeMessage =
  'Assignee must be an active member of this project';
const invalidScheduleMessage = 'timeEnd must be on or after timeStart';

@Injectable()
export class TaskService {
  constructor(
    @InjectRepository(Task)
    private taskRepository: Repository<Task>,
    private taskFlowService: TaskFlowService,
  ) {}

  async getProjectTask(
    projectId: string,
    uuid: string,
    relations: string[] = [],
    select?: FindOneOptions<Task>['select'],
  ): Promise<Task> {
    const task = await this.taskRepository.findOne({
      where: { id: uuid, project: { id: projectId } },
      relations,
      select,
    });
    if (!task) {
      throw new NotFoundException('Task not found');
    }
    return task;
  }

  private canManageTasks(project: Project, user: User): boolean {
    return user.isAdmin || project.owner.id === user.id;
  }

  private canEditTask(project: Project, user: User, task: Task): boolean {
    return this.canManageTasks(project, user) || task.author.id === user.id;
  }

  private async isAssigneeActive(
    manager: EntityManager,
    projectId: string,
    userId: string,
  ): Promise<boolean> {
    const participant = await manager
      .createQueryBuilder(ProjectParticipant, 'participant')
      .select('participant.userId', 'userId')
      .innerJoin('participant.user', 'assignee')
      .where('participant.projectId = :projectId', { projectId })
      .andWhere('participant.userId = :userId', { userId })
      .andWhere(
        'participant.isActive = :active AND assignee.isActive = :active',
        {
          active: true,
        },
      )
      // Keep membership and account status stable until the task write commits.
      .setLock('pessimistic_read')
      .getRawOne<{ userId: string }>();

    return Boolean(participant);
  }

  async get(projectId: string, uuid: string): Promise<Task> {
    return this.getProjectTask(
      projectId,
      uuid,
      [
        'project',
        'assignee',
        'author',
        'taskComments',
        'taskComments.author',
        'taskTrackedTime',
        'taskTrackedTime.author',
      ],
      {
        assignee: userSummarySelect,
        author: userSummarySelect,
        taskComments: {
          id: true,
          text: true,
          changeReason: true,
          createdAt: true,
          updatedAt: true,
          author: userSummarySelect,
        },
        taskTrackedTime: {
          id: true,
          date: true,
          timeSpent: true,
          changeReason: true,
          createdAt: true,
          updatedAt: true,
          author: userSummarySelect,
        },
      },
    );
  }

  async getAll(projectId: string, assigneeId?: string): Promise<Task[]> {
    const where: FindOptionsWhere<Task> = { project: { id: projectId } };
    if (assigneeId !== undefined) {
      where.assignee = { id: assigneeId.toLowerCase() };
    }
    return this.taskRepository.find({
      where,
      relations: ['project', 'assignee', 'author'],
      select: { assignee: userSummarySelect, author: userSummarySelect },
    });
  }

  async create(
    task: CreateTaskDto,
    project: Project,
    user: User,
  ): Promise<InsertResult> {
    if (!this.canManageTasks(project, user)) {
      throw new ForbiddenException('Cannot create tasks in this project');
    }

    const { assignee, timeStart, timeEnd, ...fields } = task;
    const start =
      typeof timeStart === 'string' ? new Date(timeStart) : timeStart;
    const end = typeof timeEnd === 'string' ? new Date(timeEnd) : timeEnd;
    if (!isScheduleValid(start, end)) {
      throw new BadRequestException(invalidScheduleMessage);
    }

    const assigneeId = assignee.toLowerCase();
    return this.taskRepository.manager.transaction(async (manager) => {
      if (!(await this.isAssigneeActive(manager, project.id, assigneeId))) {
        throw new BadRequestException(inactiveAssigneeMessage);
      }

      return manager.insert(Task, {
        ...fields,
        timeStart: start,
        timeEnd: end,
        project: { id: project.id },
        author: { id: user.id },
        assignee: { id: assigneeId },
      });
    });
  }

  async update(
    changes: UpdateTaskDto,
    project: Project,
    user: User,
    uuid: string,
  ): Promise<UpdateResult> {
    const task = await this.getProjectTask(project.id, uuid, ['author']);
    if (!this.canEditTask(project, user, task)) {
      throw new ForbiddenException('Cannot edit this task');
    }

    const { assignee, timeStart, timeEnd, ...fields } = changes;
    const start =
      typeof timeStart === 'string' ? new Date(timeStart) : timeStart;
    const end = typeof timeEnd === 'string' ? new Date(timeEnd) : timeEnd;
    if (
      (start !== undefined || end !== undefined) &&
      !isScheduleValid(
        start === undefined ? task.timeStart : start,
        end === undefined ? task.timeEnd : end,
      )
    ) {
      throw new BadRequestException(invalidScheduleMessage);
    }

    // Keep a one-sided change valid if another request edits the opposite bound.
    const scope: FindOptionsWhere<Task> = {
      id: uuid,
      project: { id: project.id },
    };
    if (start && end === undefined) {
      scope.timeEnd = Or(IsNull(), MoreThanOrEqual(start));
    }
    if (end && start === undefined) {
      scope.timeStart = Or(IsNull(), LessThanOrEqual(end));
    }

    const assigneeId = assignee.toLowerCase();
    return this.taskRepository.manager.transaction(async (manager) => {
      if (!(await this.isAssigneeActive(manager, project.id, assigneeId))) {
        throw new BadRequestException(inactiveAssigneeMessage);
      }

      const result = await manager.update(Task, scope, {
        ...fields,
        timeStart: start,
        timeEnd: end,
        assignee: { id: assigneeId },
      });
      if (!result.affected) {
        if (scope.timeStart || scope.timeEnd) {
          await this.getProjectTask(project.id, uuid);
          throw new ConflictException('Task schedule has changed');
        }
        throw new NotFoundException('Task not found');
      }
      return result;
    });
  }

  async updateStatus(
    { newStatus }: UpdateTaskStatusDto,
    project: Project,
    user: User,
    uuid: string,
  ): Promise<UpdateResult | false> {
    const canManage = this.canManageTasks(project, user);
    const task = await this.getProjectTask(project.id, uuid, ['assignee']);
    const canChangeAsAssignee =
      task.assignee.id === user.id && newStatus !== TaskStatusType.returned;
    if (!canManage && !canChangeAsAssignee) {
      throw new ForbiddenException('Cannot change this task status');
    }

    if (!this.taskFlowService.isAvailableNextStatus(task.status, newStatus)) {
      return false;
    }

    const requiredAssignment = canManage ? {} : { assignee: { id: user.id } };
    const result = await this.taskRepository.update(
      {
        id: uuid,
        project: { id: project.id },
        status: task.status,
        ...requiredAssignment,
      },
      {
        status: newStatus,
        startedAt:
          newStatus === TaskStatusType.inWork
            ? DateHelper.formatToDbDateTime(new Date())
            : task.startedAt,
        executedAt:
          newStatus === TaskStatusType.completed
            ? DateHelper.formatToDbDateTime(new Date())
            : task.executedAt,
      },
    );
    if (!result.affected) {
      // The update can miss if the task disappeared or its status or assignee changed.
      // This lookup throws 404 if the task is no longer in the project.
      await this.getProjectTask(project.id, uuid);
      throw new ConflictException('Task status or assignment has changed');
    }
    return result;
  }
}
