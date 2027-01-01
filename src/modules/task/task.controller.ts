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

@ApiTags('Tasks')
@ApiAuthenticated()
@ApiScopedResource()
@Controller('projects/:projectId/tasks')
@UseGuards(ProjectAccessGuard)
export class TaskController {
  constructor(private readonly taskService: TaskService) {}

  @ApiOperation({
    summary: 'List project tasks',
    description:
      'All supplied filters must match. The assignee filter also accepts former participants.',
  })
  @ApiOkResponse({
    description: 'Page of project tasks.',
    schema: page('Task'),
  })
  @Get()
  list(
    @Req() { project }: ProjectRequest,
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    query: TaskQueryDto,
  ) {
    return this.taskService.list(project.id, query);
  }

  @ApiOperation({ summary: 'Read a task with comments and time entries' })
  @ApiId('taskId')
  @ApiOkResponse({
    description: 'The task with comments and time entries.',
    schema: ref('TaskDetail'),
  })
  @Get(':taskId')
  getById(
    @Req() { project }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
  ) {
    return this.taskService.getById(project.id, taskId);
  }

  @ApiOperation({
    summary: 'Create a task',
    description:
      'Project owner or administrator. New tasks start in new. The assignee must be an active participant with an active account. The end must be on or after the start.',
  })
  @ApiCreatedResponse({
    description: 'ID of the new record.',
    schema: ref('CreatedId'),
  })
  @ApiForbiddenResponse({
    description: 'Project owner or administrator required.',
    schema: ref('ApiError'),
  })
  @ApiConflictResponse({
    description: 'Database conflict.',
    schema: ref('ApiError'),
  })
  @Post()
  create(
    @Req() { project, user }: ProjectRequest,
    @Body(new ValidationPipe({ whitelist: true })) task: CreateTaskDto,
  ) {
    return this.taskService.create(task, project, user);
  }

  @ApiOperation({
    summary: 'Edit a task',
    description:
      'Task author, project owner or administrator. Keep the current assignee or choose an active participant with an active account. Omit schedule bounds to retain them or send null to clear them. The end must be on or after the start.',
  })
  @ApiId('taskId')
  @ApiNoContentResponse({ description: 'Success.' })
  @ApiForbiddenResponse({
    description: 'Task author, project owner or administrator required.',
    schema: ref('ApiError'),
  })
  @ApiConflictResponse({
    description:
      'Closed task reassignment or concurrent change to assignment, status or schedule.',
    schema: ref('ApiError'),
  })
  @Put(':taskId')
  @HttpCode(204)
  update(
    @Req() { project, user }: ProjectRequest,
    @Body(new ValidationPipe({ whitelist: true })) task: UpdateTaskDto,
    @Param('taskId', ParseUUIDPipe) taskId: string,
  ) {
    return this.taskService.update(task, project, user, taskId);
  }

  @ApiOperation({
    summary: 'Change task status',
    description:
      'Project owner, administrator or assignee. Only the owner or administrator can set returned.\n\nAllowed transitions\n\n- new → in_work, rejected, delayed\n- in_work → completed, delayed\n- completed → returned\n- delayed or returned → in_work, rejected\n- rejected is terminal.',
  })
  @ApiId('taskId')
  @ApiNoContentResponse({ description: 'Success.' })
  @ApiForbiddenResponse({
    description: 'Insufficient permission for this transition.',
    schema: ref('ApiError'),
  })
  @ApiConflictResponse({
    description:
      'Invalid transition or concurrent change to status or assignment.',
    schema: ref('ApiError'),
  })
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
