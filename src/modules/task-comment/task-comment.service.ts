import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TaskComment } from './task-comment.entity';
import { CreateTaskCommentDto } from './dto/create-task-comment.dto';
import { UpdateTaskCommentDto } from './dto/update-task-comment.dto';
import { TaskService } from '../task/task.service';
import type { User } from '../user/user.entity';
import type { PageQueryDto } from '../../shared/dto/page-query.dto';
import { createdId } from '../../shared/helpers/created-id.helper';
import { Page, pageOptions, toPage } from '../../shared/helpers/page.helper';
import { userSummarySelect } from '../user/user-summary';

@Injectable()
export class TaskCommentService {
  constructor(
    @InjectRepository(TaskComment)
    private readonly taskCommentRepository: Repository<TaskComment>,
    private readonly taskService: TaskService,
  ) {}

  async getById(
    projectId: string,
    taskId: string,
    commentId: string,
  ): Promise<TaskComment> {
    const comment = await this.taskCommentRepository.findOne({
      where: {
        id: commentId,
        task: { id: taskId, project: { id: projectId } },
      },
      relations: ['author', 'task'],
      select: { author: userSummarySelect },
    });
    if (!comment) {
      throw new NotFoundException('Comment not found');
    }
    return comment;
  }

  async list(
    projectId: string,
    taskId: string,
    page: PageQueryDto,
  ): Promise<Page<TaskComment>> {
    // Return 404 for a missing task and an empty list for a task with no comments.
    await this.taskService.getTaskInProject(projectId, taskId);
    const rows = await this.taskCommentRepository.find({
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
    { text }: CreateTaskCommentDto,
  ): Promise<{ id: string }> {
    const task = await this.taskService.getTaskInProject(projectId, taskId);
    const result = await this.taskCommentRepository.insert({
      text,
      task: { id: task.id },
      author: { id: authorId },
    });
    return createdId(result.identifiers[0]?.id);
  }

  async update(
    projectId: string,
    taskId: string,
    commentId: string,
    user: User,
    { text, changeReason }: UpdateTaskCommentDto,
  ): Promise<void> {
    const comment = await this.getById(projectId, taskId, commentId);
    if (!user.isAdmin && comment.author.id !== user.id) {
      throw new ForbiddenException(
        'Only the author or an administrator can edit this comment',
      );
    }

    const result = await this.taskCommentRepository.update(
      {
        id: comment.id,
        task: { id: comment.task.id },
        author: { id: comment.author.id },
      },
      { text, changeReason },
    );
    if (!result.affected) {
      throw new NotFoundException('Comment not found');
    }
  }
}
