import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { TaskCommentService } from './task-comment.service';
import { CreateTaskCommentDto } from './dto/create-task-comment.dto';
import { UpdateTaskCommentDto } from './dto/update-task-comment.dto';
import { ProjectAccessGuard } from '../../core/guards/project-access.guard';
import type { ProjectRequest } from '../../core/interfaces/request.interface';
import { PageQueryDto } from '../../shared/dto/page-query.dto';

@Controller('projects/:projectId/tasks/:taskId/comments')
@UseGuards(ProjectAccessGuard)
export class TaskCommentController {
  constructor(private readonly taskCommentService: TaskCommentService) {}

  @Get(':commentId')
  getById(
    @Req() { project }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('commentId', ParseUUIDPipe) commentId: string,
  ) {
    return this.taskCommentService.getById(project.id, taskId, commentId);
  }

  @Get()
  list(
    @Req() { project }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    page: PageQueryDto,
  ) {
    return this.taskCommentService.list(project.id, taskId, page);
  }

  @Post()
  create(
    @Req() { project, user }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body(new ValidationPipe({ whitelist: true }))
    taskComment: CreateTaskCommentDto,
  ) {
    return this.taskCommentService.create(
      project.id,
      taskId,
      user.id,
      taskComment,
    );
  }

  @Put(':commentId')
  @HttpCode(204)
  update(
    @Req() { project, user }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @Body(new ValidationPipe({ whitelist: true }))
    taskComment: UpdateTaskCommentDto,
  ) {
    return this.taskCommentService.update(
      project.id,
      taskId,
      commentId,
      user,
      taskComment,
    );
  }
}
