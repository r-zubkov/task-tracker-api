import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ApiExceptionFilter } from './core/filters/api-exception.filter';
import { AuthModule } from './modules/auth/auth.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProjectModule } from './modules/project/project.module';
import { TaskModule } from './modules/task/task.module';
import { TaskCommentModule } from './modules/task-comment/task-comment.module';
import { TaskTimeEntryModule } from './modules/task-time-entry/task-time-entry.module';
import { ConfigModule } from '@nestjs/config';
import {
  createDatabaseOptions,
  databaseEnvFile,
} from './database/database-options';
import { ProjectParticipantModule } from './modules/project-participant/project-participant.module';

@Module({
  providers: [{ provide: APP_FILTER, useClass: ApiExceptionFilter }],
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [databaseEnvFile, 'src/env/auth.env'],
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: createDatabaseOptions,
    }),
    AuthModule,
    ProjectModule,
    ProjectParticipantModule,
    TaskModule,
    TaskCommentModule,
    TaskTimeEntryModule,
  ],
})
export class AppModule {}
