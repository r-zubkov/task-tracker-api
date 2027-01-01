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
import { TaskCommentService } from './task-comment.service';
import { CreateTaskCommentDto } from './dto/create-task-comment.dto';
import { UpdateTaskCommentDto } from './dto/update-task-comment.dto';
import { ProjectAccessGuard } from '../../core/guards/project-access.guard';
import type { ProjectRequest } from '../../core/interfaces/request.interface';
import { PageQueryDto } from '../../shared/dto/page-query.dto';

@ApiTags('Task comments')
@ApiAuthenticated()
@ApiScopedResource()
@ApiId('taskId')
@Controller('projects/:projectId/tasks/:taskId/comments')
@UseGuards(ProjectAccessGuard)
export class TaskCommentController {
  constructor(private readonly taskCommentService: TaskCommentService) {}

  @ApiOperation({ summary: 'Read a comment' })
  @ApiId('commentId')
  @ApiOkResponse({ description: 'The comment.', schema: ref('Comment') })
  @Get(':commentId')
  getById(
    @Req() { project }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('commentId', ParseUUIDPipe) commentId: string,
  ) {
    return this.taskCommentService.getById(project.id, taskId, commentId);
  }

  @ApiOperation({ summary: 'List task comments' })
  @ApiOkResponse({
    description: 'Page of task comments.',
    schema: page('Comment'),
  })
  @Get()
  list(
    @Req() { project }: ProjectRequest,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    page: PageQueryDto,
  ) {
    return this.taskCommentService.list(project.id, taskId, page);
  }

  @ApiOperation({ summary: 'Add a comment' })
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
    taskComment: CreateTaskCommentDto,
  ) {
    return this.taskCommentService.create(
      project.id,
      taskId,
      user.id,
      taskComment,
    );
  }

  @ApiOperation({
    summary: 'Edit a comment',
    description: 'Comment author or administrator.',
  })
  @ApiId('commentId')
  @ApiNoContentResponse({ description: 'Success.' })
  @ApiForbiddenResponse({
    description: 'Comment author or administrator required.',
    schema: ref('ApiError'),
  })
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
