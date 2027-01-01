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
  In,
  IsNull,
  LessThanOrEqual,
  MoreThanOrEqual,
  Not,
  Or,
  Repository,
} from 'typeorm';
import { closedTaskStatuses, Task, TaskStatusType } from './task.entity';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { UpdateTaskStatusDto } from './dto/update-task-status.dto';
import { TaskFlowService } from './task-flow.service';
import { isScheduleValid } from './task-schedule.helper';
import { ProjectParticipant } from '../participant/project-participant.entity';
import { Project } from '../project/project.entity';
import { TaskComment } from '../task-comment/task-comment.entity';
import { TaskTime } from '../task-time/task-time.entity';
import { User } from '../user/user.entity';
import type { TaskQueryDto } from './dto/task-query.dto';
import { createdId } from '../../shared/helpers/created-id.helper';
import { Page, pageOptions, toPage } from '../../shared/helpers/page.helper';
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
    const task = await this.getProjectTask(
      projectId,
      uuid,
      ['project', 'assignee', 'author'],
      { assignee: userSummarySelect, author: userSummarySelect },
    );

    // Joining both collections would repeat every comment for every time entry.
    const { manager } = this.taskRepository;
    const where = { task: { id: task.id, project: { id: projectId } } };
    const [comments, entries] = await Promise.all([
      manager.find(TaskComment, {
        where,
        relations: ['author'],
        select: {
          id: true,
          text: true,
          changeReason: true,
          createdAt: true,
          updatedAt: true,
          author: userSummarySelect,
        },
      }),
      manager.find(TaskTime, {
        where,
        relations: ['author'],
        select: {
          id: true,
          date: true,
          timeSpent: true,
          changeReason: true,
          createdAt: true,
          updatedAt: true,
          author: userSummarySelect,
        },
      }),
    ]);
    task.taskComments = comments;
    task.taskTrackedTime = entries;
    return task;
  }

  async getAll(projectId: string, query: TaskQueryDto): Promise<Page<Task>> {
    const { assignee, status, priority } = query;
    const where: FindOptionsWhere<Task> = { project: { id: projectId } };
    if (assignee !== undefined) where.assignee = { id: assignee.toLowerCase() };
    if (status !== undefined) where.status = status;
    if (priority !== undefined) where.priority = priority;

    const rows = await this.taskRepository.find({
      ...pageOptions(query),
      order: { createdAt: 'DESC', id: 'DESC' },
      where,
      relations: ['project', 'assignee', 'author'],
      select: { assignee: userSummarySelect, author: userSummarySelect },
    });
    return toPage(rows, query);
  }

  async create(
    task: CreateTaskDto,
    project: Project,
    user: User,
  ): Promise<{ id: string }> {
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

      const result = await manager.insert(Task, {
        ...fields,
        timeStart: start,
        timeEnd: end,
        project: { id: project.id },
        author: { id: user.id },
        assignee: { id: assigneeId },
      });
      return createdId(result.identifiers[0]?.id);
    });
  }

  async update(
    changes: UpdateTaskDto,
    project: Project,
    user: User,
    uuid: string,
  ): Promise<void> {
    const task = await this.getProjectTask(project.id, uuid, [
      'author',
      'assignee',
    ]);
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
    const reassigning = assigneeId !== task.assignee.id;
    if (reassigning && closedTaskStatuses.includes(task.status)) {
      throw new ConflictException('Cannot reassign a closed task');
    }

    // A concurrent reassignment or completion must not overwrite task history.
    scope.assignee = { id: task.assignee.id };
    if (reassigning) {
      scope.status = Not(In(closedTaskStatuses));
    }
    return this.taskRepository.manager.transaction(async (manager) => {
      if (
        reassigning &&
        !(await this.isAssigneeActive(manager, project.id, assigneeId))
      ) {
        throw new BadRequestException(inactiveAssigneeMessage);
      }

      const result = await manager.update(Task, scope, {
        ...fields,
        timeStart: start,
        timeEnd: end,
        ...(reassigning && { assignee: { id: assigneeId } }),
      });
      if (!result.affected) {
        const current = await manager.findOne(Task, {
          where: { id: uuid, project: { id: project.id } },
          relations: ['assignee'],
        });
        if (!current) {
          throw new NotFoundException('Task not found');
        }
        if (
          current.assignee.id !== task.assignee.id ||
          (reassigning && closedTaskStatuses.includes(current.status))
        ) {
          throw new ConflictException('Task status or assignment has changed');
        }
        throw new ConflictException('Task schedule has changed');
      }
    });
  }

  async updateStatus(
    { newStatus }: UpdateTaskStatusDto,
    project: Project,
    user: User,
    uuid: string,
  ): Promise<void> {
    const canManage = this.canManageTasks(project, user);
    const task = await this.getProjectTask(project.id, uuid, ['assignee']);
    const canChangeAsAssignee =
      task.assignee.id === user.id && newStatus !== TaskStatusType.returned;
    if (!canManage && !canChangeAsAssignee) {
      throw new ForbiddenException('Cannot change this task status');
    }

    if (!this.taskFlowService.isAvailableNextStatus(task.status, newStatus)) {
      throw new ConflictException(
        `Cannot change task status from ${task.status} to ${newStatus}`,
      );
    }

    let startedAt = task.startedAt;
    if (newStatus === TaskStatusType.returned) {
      startedAt = null;
    } else if (
      newStatus === TaskStatusType.inWork &&
      (task.status !== TaskStatusType.delayed || !startedAt)
    ) {
      startedAt = new Date();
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
        startedAt,
        executedAt: newStatus === TaskStatusType.completed ? new Date() : null,
      },
    );
    if (!result.affected) {
      // The update can miss if the task disappeared or its status or assignee changed.
      // This lookup throws 404 if the task is no longer in the project.
      await this.getProjectTask(project.id, uuid);
      throw new ConflictException('Task status or assignment has changed');
    }
  }
}
