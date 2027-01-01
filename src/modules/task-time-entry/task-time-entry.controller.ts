import {
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  ApiAuthenticated,
  ApiId,
  ApiScopedResource,
} from '../../openapi/api.decorators';
import { page, ref } from '../../openapi/response-schemas';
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

@ApiTags('Task time entries')
@ApiAuthenticated()
@ApiScopedResource()
@ApiId('taskId')
@Controller('projects/:projectId/tasks/:taskId/time-entries')
@UseGuards(ProjectAccessGuard)
export class TaskTimeEntryController {
  constructor(private readonly taskTimeEntryService: TaskTimeEntryService) {}

  @ApiOperation({ summary: 'Read a time entry' })
  @ApiId('timeEntryId')
  @ApiOkResponse({ description: 'The time entry.', schema: ref('TimeEntry') })
  @Get(':timeEntryId')
  getById(
    @Req() { project }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('timeEntryId', ParseUUIDPipe) timeEntryId: string,
  ) {
    return this.taskTimeEntryService.getById(project.id, taskId, timeEntryId);
  }

  @ApiOperation({ summary: 'List time entries' })
  @ApiOkResponse({
    description: 'Page of time entries.',
    schema: page('TimeEntry'),
  })
  @Get()
  list(
    @Req() { project }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    page: PageQueryDto,
  ) {
    return this.taskTimeEntryService.list(project.id, taskId, page);
  }

  @ApiOperation({ summary: 'Log time' })
  @ApiCreatedResponse({
    description: 'ID of the new record.',
    schema: ref('CreatedId'),
  })
  @ApiConflictResponse({
    description: 'Database conflict.',
    schema: ref('ApiError'),
  })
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

  @ApiOperation({
    summary: 'Edit a time entry',
    description:
      'Only the author may edit an entry, including when the caller is an administrator.',
  })
  @ApiId('timeEntryId')
  @ApiNoContentResponse({ description: 'Success.' })
  @ApiForbiddenResponse({
    description: 'Time entry author required.',
    schema: ref('ApiError'),
  })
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
