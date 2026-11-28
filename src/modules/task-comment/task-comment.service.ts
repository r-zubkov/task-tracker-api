import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InsertResult, Repository, UpdateResult } from 'typeorm';
import { TaskComment } from './task-comment.entity';
import { CreateTaskCommentDto } from './dto/create-task-comment.dto';
import { UpdateTaskCommentDto } from './dto/update-task-comment.dto';

@Injectable()
export class TaskCommentService {
  constructor(
    @InjectRepository(TaskComment)
    private taskCommentRepository: Repository<TaskComment>,
  ) {}

  async get(uuid: string): Promise<TaskComment | null> {
    return await this.taskCommentRepository.findOne({
      where: {
        id: uuid,
      },
      relations: ['author', 'task'],
    });
  }

  async getAll(): Promise<TaskComment[]> {
    return await this.taskCommentRepository.find({
      relations: ['author', 'task'],
    });
  }

  async create(taskComment: CreateTaskCommentDto): Promise<InsertResult> {
    const { task, author, ...fields } = taskComment;
    return this.taskCommentRepository.insert({
      ...fields,
      task: { id: task },
      author: { id: author },
    });
  }

  async update(
    taskComment: UpdateTaskCommentDto,
    taskCommentUuid: string,
  ): Promise<UpdateResult> {
    return await this.taskCommentRepository.update(
      taskCommentUuid,
      taskComment,
    );
  }
}
