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
import { TaskTimeEntryService } from './task-time-entry.service';
import { CreateTaskTimeEntryDto } from './dto/create-task-time-entry.dto';
import { UpdateTaskTimeEntryDto } from './dto/update-task-time-entry.dto';
import { ProjectAccessGuard } from '../../core/guards/project-access.guard';
import type { ProjectRequest } from '../../core/interfaces/request.interface';
import { PageQueryDto } from '../../shared/dto/page-query.dto';

@Controller('projects/:projectId/tasks/:taskId/time-entries')
@UseGuards(ProjectAccessGuard)
export class TaskTimeEntryController {
  constructor(private readonly taskTimeEntryService: TaskTimeEntryService) {}

  @Get(':timeEntryId')
  getById(
    @Req() { project }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('timeEntryId', ParseUUIDPipe) timeEntryId: string,
  ) {
    return this.taskTimeEntryService.getById(project.id, taskId, timeEntryId);
  }

  @Get()
  list(
    @Req() { project }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    page: PageQueryDto,
  ) {
    return this.taskTimeEntryService.list(project.id, taskId, page);
  }

  @Post()
  create(
    @Req() { project, user }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body(new ValidationPipe({ whitelist: true }))
    taskTimeEntry: CreateTaskTimeEntryDto,
  ) {
    return this.taskTimeEntryService.create(
      project.id,
      taskId,
      user.id,
      taskTimeEntry,
    );
  }

  @Put(':timeEntryId')
  @HttpCode(204)
  update(
    @Req() { project, user }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('timeEntryId', ParseUUIDPipe) timeEntryId: string,
    @Body(new ValidationPipe({ whitelist: true }))
    taskTimeEntry: UpdateTaskTimeEntryDto,
  ) {
    return this.taskTimeEntryService.update(
      project.id,
      taskId,
      timeEntryId,
      user.id,
      taskTimeEntry,
    );
  }
}
