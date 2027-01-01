import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TaskTimeEntry } from './task-time-entry.entity';
import { CreateTaskTimeEntryDto } from './dto/create-task-time-entry.dto';
import { UpdateTaskTimeEntryDto } from './dto/update-task-time-entry.dto';
import { TaskService } from '../task/task.service';
import type { PageQueryDto } from '../../shared/dto/page-query.dto';
import { createdId } from '../../shared/helpers/created-id.helper';
import { Page, pageOptions, toPage } from '../../shared/helpers/page.helper';
import { userSummarySelect } from '../user/user-summary';

@Injectable()
export class TaskTimeEntryService {
  constructor(
    @InjectRepository(TaskTimeEntry)
    private readonly taskTimeEntryRepository: Repository<TaskTimeEntry>,
    private readonly taskService: TaskService,
  ) {}

  async getById(
    projectId: string,
    taskId: string,
    timeEntryId: string,
  ): Promise<TaskTimeEntry> {
    const entry = await this.taskTimeEntryRepository.findOne({
      where: {
        id: timeEntryId,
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

  async list(
    projectId: string,
    taskId: string,
    page: PageQueryDto,
  ): Promise<Page<TaskTimeEntry>> {
    // Return 404 for a missing task and an empty list for a task with no time entries.
    await this.taskService.getTaskInProject(projectId, taskId);
    const rows = await this.taskTimeEntryRepository.find({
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
    { date, timeSpent }: CreateTaskTimeEntryDto,
  ): Promise<{ id: string }> {
    const task = await this.taskService.getTaskInProject(projectId, taskId);
    const result = await this.taskTimeEntryRepository.insert({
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
    timeEntryId: string,
    authorId: string,
    { date, timeSpent, changeReason }: UpdateTaskTimeEntryDto,
  ): Promise<void> {
    const entry = await this.getById(projectId, taskId, timeEntryId);
    if (entry.author.id !== authorId) {
      throw new ForbiddenException('Only the author can edit this time entry');
    }

    const result = await this.taskTimeEntryRepository.update(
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
