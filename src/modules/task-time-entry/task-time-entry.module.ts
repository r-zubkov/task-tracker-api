import { Module } from '@nestjs/common';
import { TaskTimeEntryService } from './task-time-entry.service';
import { TaskTimeEntryController } from './task-time-entry.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TaskTimeEntry } from './task-time-entry.entity';
import { ProjectModule } from '../project/project.module';
import { TaskModule } from '../task/task.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([TaskTimeEntry]),
    ProjectModule,
    TaskModule,
  ],
  providers: [TaskTimeEntryService],
  controllers: [TaskTimeEntryController],
})
export class TaskTimeEntryModule {}
