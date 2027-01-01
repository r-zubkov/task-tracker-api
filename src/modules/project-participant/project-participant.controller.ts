import {
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  ApiAuthenticated,
  ApiScopedResource,
} from '../../openapi/api.decorators';
import { page, ref } from '../../openapi/response-schemas';
import { PageQueryDto } from '../../shared/dto/page-query.dto';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Query,
  Post,
  Req,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { ProjectAccessGuard } from '../../core/guards/project-access.guard';
import { ProjectParticipantService } from './project-participant.service';
import { Role } from '../../core/decorators/role.decorator';
import { UserRole } from '../user/user.entity';
import { UpdateProjectParticipantsDto } from './dto/update-project-participants.dto';
import type { ProjectRequest } from '../../core/interfaces/request.interface';

@ApiTags('Project participants')
@ApiAuthenticated()
@ApiScopedResource()
@Controller('projects/:projectId/participants')
@UseGuards(ProjectAccessGuard)
export class ProjectParticipantController {
  constructor(
    private readonly projectParticipantService: ProjectParticipantService,
  ) {}

  @ApiOperation({
    summary: 'List active participants',
    description: 'Only active accounts with active membership are included.',
  })
  @ApiOkResponse({
    description: 'Page of active participants.',
    schema: page('UserSummary'),
  })
  @Get()
  list(
    @Req() request: ProjectRequest,
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    page: PageQueryDto,
  ) {
    return this.projectParticipantService.list(request.project, page);
  }

  @ApiOperation({
    summary: 'Add or restore memberships',
    description:
      'Administrator only. Every account must be active. The batch is atomic.',
  })
  @ApiNoContentResponse({ description: 'Success.' })
  @ApiForbiddenResponse({
    description: 'Administrator required.',
    schema: ref('ApiError'),
  })
  @ApiConflictResponse({
    description: 'Database conflict.',
    schema: ref('ApiError'),
  })
  @Post()
  @HttpCode(204)
  @Role(UserRole.admin)
  addParticipants(
    @Body(new ValidationPipe()) participants: UpdateProjectParticipantsDto,
    @Req() request: ProjectRequest,
  ) {
    return this.projectParticipantService.addParticipants(
      participants,
      request.project,
    );
  }

  @ApiOperation({
    summary: 'Revoke memberships',
    description:
      'Administrator only. The batch is atomic. Blocked users can be removed.',
  })
  @ApiNoContentResponse({ description: 'Success.' })
  @ApiForbiddenResponse({
    description: 'Administrator required.',
    schema: ref('ApiError'),
  })
  @ApiConflictResponse({
    description: 'Cannot remove the project owner.',
    schema: ref('ApiError'),
  })
  @Delete()
  @HttpCode(204)
  @Role(UserRole.admin)
  removeParticipants(
    @Body(new ValidationPipe()) participants: UpdateProjectParticipantsDto,
    @Req() request: ProjectRequest,
  ) {
    return this.projectParticipantService.removeParticipants(
      participants,
      request.project,
    );
  }
}
