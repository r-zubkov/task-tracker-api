import {
  Body,
  Controller,
  Delete,
  Get,
  Post,
  Req,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../core/guards/jwt-auth.guard';
import { ProjectAccessGuard } from '../../core/guards/project-access.guard';
import { ParticipantService } from './participant.service';
import { Role } from '../../core/decorators/role.decorator';
import { UserRole } from '../user/user.entity';
import { ProjectParticipantsDto } from './dto/project-participants.dto';
import type { ProjectRequest } from '../../core/interfaces/request.interface';

@Controller('projects/:projectId/participants')
@UseGuards(JwtAuthGuard, ProjectAccessGuard)
export class ParticipantController {
  constructor(private readonly participantService: ParticipantService) {}

  @Get()
  getAll(@Req() request: ProjectRequest) {
    return this.participantService.getAll(request.project);
  }

  @Post()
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
