import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Patch,
  Put,
  Query,
  Req,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { TaskService } from './task.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { UpdateTaskStatusDto } from './dto/update-task-status.dto';
import { ProjectAccessGuard } from '../../core/guards/project-access.guard';
import type { ProjectRequest } from '../../core/interfaces/request.interface';
import { TaskQueryDto } from './dto/task-query.dto';

@Controller('projects/:projectId/tasks')
@UseGuards(ProjectAccessGuard)
export class TaskController {
  constructor(private readonly taskService: TaskService) {}

  @Get()
  list(
    @Req() { project }: ProjectRequest,
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    query: TaskQueryDto,
  ) {
    return this.taskService.list(project.id, query);
  }

  @Get(':taskId')
  getById(
    @Req() { project }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
  ) {
    return this.taskService.getById(project.id, taskId);
  }

  @Post()
  create(
    @Req() { project, user }: ProjectRequest,
    @Body(new ValidationPipe({ whitelist: true })) task: CreateTaskDto,
  ) {
    return this.taskService.create(task, project, user);
  }

  @Put(':taskId')
  @HttpCode(204)
  update(
    @Req() { project, user }: ProjectRequest,
    @Body(new ValidationPipe({ whitelist: true })) task: UpdateTaskDto,
    @Param('taskId', ParseUUIDPipe) taskId: string,
  ) {
    return this.taskService.update(task, project, user, taskId);
  }

  @Patch(':taskId/status')
  @HttpCode(204)
  updateStatus(
    @Req() { project, user }: ProjectRequest,
    @Body(new ValidationPipe({ whitelist: true })) status: UpdateTaskStatusDto,
    @Param('taskId', ParseUUIDPipe) taskId: string,
  ) {
    return this.taskService.updateStatus(status, project, user, taskId);
  }
}
