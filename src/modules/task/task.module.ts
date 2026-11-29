import { Module } from '@nestjs/common';
import { TaskService } from './task.service';
import { TaskController } from './task.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Task } from './task.entity';
import { TaskFlowService } from './task-flow.service';
import { TaskSubscriber } from './tast.subscriber';
import { ProjectModule } from '../project/project.module';

@Module({
  imports: [TypeOrmModule.forFeature([Task]), ProjectModule],
  providers: [TaskService, TaskSubscriber, TaskFlowService],
  controllers: [TaskController],
  exports: [TaskService],
})
export class TaskModule {}
