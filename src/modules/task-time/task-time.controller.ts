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
import { TaskTimeService } from './task-time.service';
import { CreateTaskTimeDto } from './dto/create-task-time.dto';
import { UpdateTaskTimeDto } from './dto/update-task-time.dto';
import { ProjectAccessGuard } from '../../core/guards/project-access.guard';
import type { ProjectRequest } from '../../core/interfaces/request.interface';
import { PageQueryDto } from '../../shared/dto/page-query.dto';

@Controller('projects/:projectId/tasks/:taskId/time-entries')
@UseGuards(ProjectAccessGuard)
export class TaskTimeController {
  constructor(private readonly taskTimeService: TaskTimeService) {}

  @Get(':timeEntryId')
  get(
    @Req() { project }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('timeEntryId', ParseUUIDPipe) timeEntryId: string,
  ) {
    return this.taskTimeService.get(project.id, taskId, timeEntryId);
  }

  @Get()
  getAll(
    @Req() { project }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    page: PageQueryDto,
  ) {
    return this.taskTimeService.getAll(project.id, taskId, page);
  }

  @Post()
  create(
    @Req() { project, user }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body(new ValidationPipe({ whitelist: true })) taskTime: CreateTaskTimeDto,
  ) {
    return this.taskTimeService.create(project.id, taskId, user.id, taskTime);
  }

  @Put(':timeEntryId')
  @HttpCode(204)
  update(
    @Req() { project, user }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('timeEntryId', ParseUUIDPipe) timeEntryId: string,
    @Body(new ValidationPipe({ whitelist: true })) taskTime: UpdateTaskTimeDto,
  ) {
    return this.taskTimeService.update(
      project.id,
      taskId,
      timeEntryId,
      user.id,
      taskTime,
    );
  }
}
