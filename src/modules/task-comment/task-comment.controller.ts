import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  UseGuards,
  UseInterceptors,
  ValidationPipe,
} from '@nestjs/common';
import { TaskCommentService } from './task-comment.service';
import { CreateTaskCommentDto } from './dto/create-task-comment.dto';
import { UpdateTaskCommentDto } from './dto/update-task-comment.dto';
import { JwtAuthGuard } from '../../core/guards/jwt-auth.guard';
import { ProjectInterceptor } from '../../core/interceptors/project.interceptor';
import type { ProjectRequest } from '../../core/interfaces/request.interface';

@Controller('project/:projectId/task/:taskId/task-comment')
@UseGuards(JwtAuthGuard)
@UseInterceptors(ProjectInterceptor)
export class TaskCommentController {
  constructor(private readonly taskCommentService: TaskCommentService) {}

  @Get(':uuid')
  get(
    @Req() { project }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('uuid', ParseUUIDPipe) uuid: string,
  ) {
    return this.taskCommentService.get(project.id, taskId, uuid);
  }

  @Get()
  getAll(
    @Req() { project }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
  ) {
    return this.taskCommentService.getAll(project.id, taskId);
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

  @Put(':uuid')
  update(
    @Req() { project, user }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('uuid', ParseUUIDPipe) uuid: string,
    @Body(new ValidationPipe({ whitelist: true }))
    taskComment: UpdateTaskCommentDto,
  ) {
    return this.taskCommentService.update(
      project.id,
      taskId,
      uuid,
      user.id,
      taskComment,
    );
  }
}
