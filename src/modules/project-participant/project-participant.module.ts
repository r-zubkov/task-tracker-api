import { Module } from '@nestjs/common';
import { ProjectParticipantController } from './project-participant.controller';
import { ProjectParticipantService } from './project-participant.service';
import { ProjectModule } from '../project/project.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProjectParticipant } from './project-participant.entity';

@Module({
  imports: [TypeOrmModule.forFeature([ProjectParticipant]), ProjectModule],
  controllers: [ProjectParticipantController],
  providers: [ProjectParticipantService],
})
export class ProjectParticipantModule {}
