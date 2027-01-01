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

@Controller('projects/:projectId/participants')
@UseGuards(ProjectAccessGuard)
export class ProjectParticipantController {
  constructor(
    private readonly projectParticipantService: ProjectParticipantService,
  ) {}

  @Get()
  list(
    @Req() request: ProjectRequest,
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    page: PageQueryDto,
  ) {
    return this.projectParticipantService.list(request.project, page);
  }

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
