import { Module } from '@nestjs/common';
import { TaskCommentService } from './task-comment.service';
import { TaskCommentController } from './task-comment.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TaskComment } from './task-comment.entity';
import { TaskCommentSubscriber } from './task-comment.subscriber';
import { ProjectModule } from '../project/project.module';
import { TaskModule } from '../task/task.module';

@Module({
  imports: [TypeOrmModule.forFeature([TaskComment]), ProjectModule, TaskModule],
  providers: [TaskCommentService, TaskCommentSubscriber],
  controllers: [TaskCommentController],
})
export class TaskCommentModule {}
