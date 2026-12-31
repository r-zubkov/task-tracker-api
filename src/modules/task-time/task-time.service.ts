import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TaskTime } from './task-time.entity';
import { CreateTaskTimeDto } from './dto/create-task-time.dto';
import { UpdateTaskTimeDto } from './dto/update-task-time.dto';
import { TaskService } from '../task/task.service';
import type { PageQueryDto } from '../../shared/dto/page-query.dto';
import { createdId } from '../../shared/helpers/created-id.helper';
import { Page, pageOptions, toPage } from '../../shared/helpers/page.helper';
import { userSummarySelect } from '../user/user-summary';

@Injectable()
export class TaskTimeService {
  constructor(
    @InjectRepository(TaskTime)
    private readonly taskTimeRepository: Repository<TaskTime>,
    private readonly taskService: TaskService,
  ) {}

  async get(
    projectId: string,
    taskId: string,
    uuid: string,
  ): Promise<TaskTime> {
    const entry = await this.taskTimeRepository.findOne({
      where: {
        id: uuid,
        task: { id: taskId, project: { id: projectId } },
      },
      relations: ['author', 'task'],
      select: { author: userSummarySelect },
    });
    if (!entry) {
      throw new NotFoundException('Time entry not found');
    }
    return entry;
  }

  async getAll(
    projectId: string,
    taskId: string,
    page: PageQueryDto,
  ): Promise<Page<TaskTime>> {
    // Return 404 for a missing task and an empty list for a task with no time entries.
    await this.taskService.getProjectTask(projectId, taskId);
    const rows = await this.taskTimeRepository.find({
      ...pageOptions(page),
      where: { task: { id: taskId, project: { id: projectId } } },
      relations: ['author', 'task'],
      select: { author: userSummarySelect },
    });
    return toPage(rows, page);
  }

  async create(
    projectId: string,
    taskId: string,
    authorId: string,
    { date, timeSpent }: CreateTaskTimeDto,
  ): Promise<{ id: string }> {
    const task = await this.taskService.getProjectTask(projectId, taskId);
    const result = await this.taskTimeRepository.insert({
      date: typeof date === 'string' ? new Date(date) : new Date(),
      timeSpent,
      task: { id: task.id },
      author: { id: authorId },
    });
    return createdId(result.identifiers[0]?.id);
  }

  async update(
    projectId: string,
    taskId: string,
    uuid: string,
    authorId: string,
    { date, timeSpent, changeReason }: UpdateTaskTimeDto,
  ): Promise<void> {
    const entry = await this.get(projectId, taskId, uuid);
    if (entry.author.id !== authorId) {
      throw new ForbiddenException('Only the author can edit this time entry');
    }

    const result = await this.taskTimeRepository.update(
      { id: entry.id, task: { id: entry.task.id }, author: { id: authorId } },
      {
        date: typeof date === 'string' ? new Date(date) : undefined,
        timeSpent,
        changeReason,
      },
    );
    if (!result.affected) {
      throw new NotFoundException('Time entry not found');
    }
  }
}
