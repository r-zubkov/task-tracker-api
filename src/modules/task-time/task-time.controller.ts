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
import { TaskTimeService } from './task-time.service';
import { CreateTaskTimeDto } from './dto/create-task-time.dto';
import { UpdateTaskTimeDto } from './dto/update-task-time.dto';
import { JwtAuthGuard } from '../../core/guards/jwt-auth.guard';
import { ProjectInterceptor } from '../../core/interceptors/project.interceptor';
import type { ProjectRequest } from '../../core/interfaces/request.interface';

@Controller('project/:projectId/task/:taskId/task-time')
@UseGuards(JwtAuthGuard)
@UseInterceptors(ProjectInterceptor)
export class TaskTimeController {
  constructor(private readonly taskTimeService: TaskTimeService) {}

  @Get(':uuid')
  get(
    @Req() { project }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('uuid', ParseUUIDPipe) uuid: string,
  ) {
    return this.taskTimeService.get(project.id, taskId, uuid);
  }

  @Get()
  getAll(
    @Req() { project }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
  ) {
    return this.taskTimeService.getAll(project.id, taskId);
  }

  @Post()
  create(
    @Req() { project, user }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body(new ValidationPipe({ whitelist: true })) taskTime: CreateTaskTimeDto,
  ) {
    return this.taskTimeService.create(project.id, taskId, user.id, taskTime);
  }

  @Put(':uuid')
  update(
    @Req() { project, user }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('uuid', ParseUUIDPipe) uuid: string,
    @Body(new ValidationPipe({ whitelist: true })) taskTime: UpdateTaskTimeDto,
  ) {
    return this.taskTimeService.update(
      project.id,
      taskId,
      uuid,
      user.id,
      taskTime,
    );
  }
}
