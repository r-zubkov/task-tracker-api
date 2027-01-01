import {
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ApiAuthenticated, ApiId } from '../../openapi/api.decorators';
import { page, ref } from '../../openapi/response-schemas';
import { PageQueryDto } from '../../shared/dto/page-query.dto';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Query,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { ProjectService } from './project.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { UserRole } from '../user/user.entity';
import { Role } from '../../core/decorators/role.decorator';
import type {
  AuthenticatedRequest,
  ProjectRequest,
} from '../../core/interfaces/request.interface';
import { ProjectAccessGuard } from '../../core/guards/project-access.guard';
import { TransferProjectOwnerDto } from './dto/transfer-project-owner.dto';

@ApiTags('Projects')
@ApiAuthenticated()
@Controller('projects')
export class ProjectController {
  constructor(private readonly projectService: ProjectService) {}

  @ApiOperation({ summary: 'List accessible projects' })
  @ApiOkResponse({
    description: 'Page of accessible projects.',
    schema: page('Project'),
  })
  @Get()
  list(
    @Req() request: AuthenticatedRequest,
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    page: PageQueryDto,
  ) {
    return this.projectService.list(request.user, page);
  }

  @ApiOperation({ summary: 'Read a project' })
  @ApiId('projectId')
  @ApiNotFoundResponse({
    description: 'Missing or inaccessible project.',
    schema: ref('ApiError'),
  })
  @ApiOkResponse({ description: 'The project.', schema: ref('Project') })
  @Get(':projectId')
  getById(
    @Req() request: AuthenticatedRequest,
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ) {
    return this.projectService.getById(request.user, projectId);
  }

  @ApiOperation({
    summary: 'Create a project',
    description: 'Administrator only. The caller becomes the owner.',
  })
  @ApiCreatedResponse({
    description: 'ID of the new record.',
    schema: ref('CreatedId'),
  })
  @ApiForbiddenResponse({
    description: 'Administrator required.',
    schema: ref('ApiError'),
  })
  @ApiConflictResponse({
    description: 'Database conflict.',
    schema: ref('ApiError'),
  })
  @Post()
  @Role(UserRole.admin)
  create(
    @Body(new ValidationPipe()) project: CreateProjectDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projectService.create(project, request.user);
  }

  @ApiOperation({
    summary: 'Transfer project ownership',
    description:
      'Administrator only. The new owner must be an active participant with an active account.',
  })
  @ApiId('projectId')
  @ApiNotFoundResponse({
    description: 'Missing or inaccessible project.',
    schema: ref('ApiError'),
  })
  @ApiNoContentResponse({ description: 'Success.' })
  @ApiForbiddenResponse({
    description: 'Administrator required.',
    schema: ref('ApiError'),
  })
  @Put(':projectId/owner')
  @HttpCode(204)
  @Role(UserRole.admin)
  @UseGuards(ProjectAccessGuard)
  transferOwner(
    @Body() { userId }: TransferProjectOwnerDto,
    @Req() request: ProjectRequest,
  ) {
    return this.projectService.transferOwner(request.project, userId);
  }

  @ApiOperation({
    summary: 'Update a project',
    description:
      'Administrator only. Supply at least one field. Omit fields to retain them. Send null to clear the description.',
  })
  @ApiId('projectId')
  @ApiNotFoundResponse({
    description: 'Missing or inaccessible project.',
    schema: ref('ApiError'),
  })
  @ApiNoContentResponse({ description: 'Success.' })
  @ApiForbiddenResponse({
    description: 'Administrator required.',
    schema: ref('ApiError'),
  })
  @Patch(':projectId')
  @HttpCode(204)
  @Role(UserRole.admin)
  update(
    @Body(new ValidationPipe()) project: UpdateProjectDto,
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ) {
    return this.projectService.update(project, projectId);
  }

  @ApiOperation({
    summary: 'Suspend a project',
    description: 'Administrator only. Repeating the state change returns 400.',
  })
  @ApiId('projectId')
  @ApiNotFoundResponse({
    description: 'Missing or inaccessible project.',
    schema: ref('ApiError'),
  })
  @ApiNoContentResponse({ description: 'Success.' })
  @ApiForbiddenResponse({
    description: 'Administrator required.',
    schema: ref('ApiError'),
  })
  @Post(':projectId/suspend')
  @HttpCode(204)
  @Role(UserRole.admin)
  suspend(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.projectService.suspend(projectId);
  }

  @ApiOperation({
    summary: 'Reactivate a project',
    description: 'Administrator only. Repeating the state change returns 400.',
  })
  @ApiId('projectId')
  @ApiNotFoundResponse({
    description: 'Missing or inaccessible project.',
    schema: ref('ApiError'),
  })
  @ApiNoContentResponse({ description: 'Success.' })
  @ApiForbiddenResponse({
    description: 'Administrator required.',
    schema: ref('ApiError'),
  })
  @Post(':projectId/activate')
  @HttpCode(204)
  @Role(UserRole.admin)
  activate(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.projectService.activate(projectId);
  }
}
