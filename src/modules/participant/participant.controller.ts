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
import { ParticipantService } from './participant.service';
import { Role } from '../../core/decorators/role.decorator';
import { UserRole } from '../user/user.entity';
import { ProjectParticipantsDto } from './dto/project-participants.dto';
import type { ProjectRequest } from '../../core/interfaces/request.interface';

@Controller('projects/:projectId/participants')
@UseGuards(ProjectAccessGuard)
export class ParticipantController {
  constructor(private readonly participantService: ParticipantService) {}

  @Get()
  getAll(
    @Req() request: ProjectRequest,
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    page: PageQueryDto,
  ) {
    return this.participantService.getAll(request.project, page);
  }

  @Post()
  @HttpCode(204)
  @Role(UserRole.admin)
  addParticipant(
    @Body(new ValidationPipe()) projectParticipants: ProjectParticipantsDto,
    @Req() request: ProjectRequest,
  ) {
    return this.participantService.addParticipants(
      projectParticipants,
      request.project,
    );
  }

  @Delete()
  @HttpCode(204)
  @Role(UserRole.admin)
  deleteParticipants(
    @Body(new ValidationPipe()) projectParticipants: ProjectParticipantsDto,
    @Req() request: ProjectRequest,
  ) {
    return this.participantService.deleteParticipants(
      projectParticipants,
      request.project,
    );
  }
}
