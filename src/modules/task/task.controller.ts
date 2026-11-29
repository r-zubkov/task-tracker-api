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
import { TaskService } from './task.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { UpdateTaskStatusDto } from './dto/update-task-status.dto';
import { JwtAuthGuard } from '../../core/guards/jwt-auth.guard';
import { ProjectInterceptor } from '../../core/interceptors/project.interceptor';
import type { ProjectRequest } from '../../core/interfaces/request.interface';

@Controller('project/:projectId/task')
@UseGuards(JwtAuthGuard)
@UseInterceptors(ProjectInterceptor)
export class TaskController {
  constructor(private readonly taskService: TaskService) {}

  @Get()
  getAll(@Req() { project }: ProjectRequest) {
    return this.taskService.getAll(project.id);
  }

  @Get(':uuid')
  get(
    @Req() { project }: ProjectRequest,
    @Param('uuid', ParseUUIDPipe) uuid: string,
  ) {
    return this.taskService.get(project.id, uuid);
  }

  // TODO
  // @Get(':projectUuid/user-tasks/:userUuid')
  // getTasksByUser(
  //   @Param('projectUuid', ParseUUIDPipe) projectUuid: string,
  //   @Param('userUuid', ParseUUIDPipe) userUuid: string
  // ) {
  //   return this.projectService.getUserTasks(projectUuid, userUuid);
  // }

  @Post()
  create(
    @Req() { project, user }: ProjectRequest,
    @Body(new ValidationPipe({ whitelist: true })) task: CreateTaskDto,
  ) {
    return this.taskService.create(task, project, user);
  }

  @Put(':uuid')
  update(
    @Req() { project, user }: ProjectRequest,
    @Body(new ValidationPipe({ whitelist: true })) task: UpdateTaskDto,
    @Param('uuid', ParseUUIDPipe) uuid: string,
  ) {
    return this.taskService.update(task, project, user, uuid);
  }

  @Post(':uuid/update-status')
  updateStatus(
    @Req() { project, user }: ProjectRequest,
    @Body(new ValidationPipe()) status: UpdateTaskStatusDto,
    @Param('uuid', ParseUUIDPipe) uuid: string,
  ) {
    return this.taskService.updateStatus(status, project, user, uuid);
  }
}
