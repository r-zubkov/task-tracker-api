import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, InsertResult, Repository, UpdateResult } from 'typeorm';
import { Task, TaskStatusType } from './task.entity';
import { DateHelper } from '../../shared/helpers/date.helper';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { UpdateTaskStatusDto } from './dto/update-task-status.dto';
import { TaskFlowService } from './task-flow.service';
import { ProjectParticipant } from '../participant/project-participant.entity';
import { Project } from '../project/project.entity';
import { User } from '../user/user.entity';

const inactiveAssigneesMessage =
  'Executor and checker must be active members of this project';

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
  ): Promise<Task> {
    const task = await this.taskRepository.findOne({
      where: { id: uuid, project: { id: projectId } },
      relations,
    });
    if (!task) {
      throw new NotFoundException('Task not found');
    }
    return task;
  }

  private canManageTasks(project: Project, user: User): boolean {
    return user.isAdmin || project.owner.id === user.id;
  }

  private async areAssigneesActive(
    manager: EntityManager,
    projectId: string,
    { executor, checker }: Record<'executor' | 'checker', Pick<User, 'id'>>,
  ): Promise<boolean> {
    const userIds = [...new Set([executor.id, checker.id])];
    const participants = await manager
      .createQueryBuilder(ProjectParticipant, 'participant')
      .select('participant.userId')
      .innerJoin('participant.user', 'assignee')
      .where('participant.projectId = :projectId', { projectId })
      .andWhere('participant.userId IN (:...userIds)', { userIds })
      .andWhere(
        'participant.isActive = :active AND assignee.isActive = :active',
        {
          active: true,
        },
      )
      // Keep membership and account status stable until the task write commits.
      .setLock('pessimistic_read')
      .getRawMany();

    return participants.length === userIds.length;
  }

  async get(projectId: string, uuid: string): Promise<Task> {
    return this.getProjectTask(projectId, uuid, [
      'project',
      'executor',
      'checker',
      'author',
      'taskComments',
      'taskComments.author',
      'taskTrackedTime',
      'taskTrackedTime.author',
    ]);
  }

  async getAll(projectId: string): Promise<Task[]> {
    return this.taskRepository.find({
      where: { project: { id: projectId } },
      relations: ['project', 'executor', 'checker', 'author'],
    });
  }

  // TODO
  // async getUserTasks(projectUuid: string, userUuid: string): Promise<Project[]> {
  //   return await this.projectRepository
  //     .createQueryBuilder('project')
  //     .leftJoinAndSelect("project.tasks", "task")
  //     .leftJoinAndSelect("task.executor", "executor")
  //     .leftJoinAndSelect("task.checker", "checker")
  //     .where("project.id = :id", { id: projectUuid })
  //     .orWhere("executor.id = :executorId", { executorId: userUuid })
  //     .orWhere("checker.id = :checkerId", { checkerId: userUuid })
  //     .getMany();
  // }

  async getUserTrackedTime(userUuid: string): Promise<Task[]> {
    return await this.taskRepository
      .createQueryBuilder('task')
      .leftJoinAndSelect('task.taskTrackedTime', 'taskTrackedTime')
      .leftJoinAndSelect('task.project', 'project')
      .leftJoinAndSelect('taskTrackedTime.author', 'author')
      .where('author.id = :id', { id: userUuid })
      .getMany();
  }

  async create(
    task: CreateTaskDto,
    project: Project,
    user: User,
  ): Promise<InsertResult> {
    if (!this.canManageTasks(project, user)) {
      throw new ForbiddenException('Cannot create tasks in this project');
    }

    const { executor, checker, ...fields } = task;
    const assignments = {
      executor: { id: executor.toLowerCase() },
      checker: { id: checker.toLowerCase() },
    };
    return this.taskRepository.manager.transaction(async (manager) => {
      const canAssign = await this.areAssigneesActive(
        manager,
        project.id,
        assignments,
      );
      if (!canAssign) {
        throw new BadRequestException(inactiveAssigneesMessage);
      }

      return manager.insert(Task, {
        ...fields,
        project: { id: project.id },
        author: { id: user.id },
        ...assignments,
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
    if (!this.canManageTasks(project, user) && task.author.id !== user.id) {
      throw new ForbiddenException('Cannot edit this task');
    }

    const { executor, checker, ...fields } = changes;
    const assignments = {
      executor: { id: executor.toLowerCase() },
      checker: { id: checker.toLowerCase() },
    };
    return this.taskRepository.manager.transaction(async (manager) => {
      const canAssign = await this.areAssigneesActive(
        manager,
        project.id,
        assignments,
      );
      if (!canAssign) {
        throw new BadRequestException(inactiveAssigneesMessage);
      }

      return manager.update(
        Task,
        { id: uuid, project: { id: project.id } },
        {
          ...fields,
          ...assignments,
        },
      );
    });
  }

  async updateStatus(
    { newStatus }: UpdateTaskStatusDto,
    project: Project,
    user: User,
    uuid: string,
  ): Promise<UpdateResult | false> {
    const assignee =
      newStatus === TaskStatusType.returned ? 'checker' : 'executor';
    const task = await this.getProjectTask(project.id, uuid, [assignee]);
    const canManage = this.canManageTasks(project, user);
    if (!canManage && task[assignee].id !== user.id) {
      throw new ForbiddenException('Cannot change this task status');
    }

    if (!this.taskFlowService.isAvailableNextStatus(task.status, newStatus)) {
      return false;
    }

    const result = await this.taskRepository.update(
      {
        id: uuid,
        project: { id: project.id },
        status: task.status,
        ...(!canManage && { [assignee]: { id: user.id } }),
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
    return result.affected ? result : false;
  }
}
