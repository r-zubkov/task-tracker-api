import { Module } from '@nestjs/common';
import { AuthModule } from './modules/auth/auth.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProjectModule } from './modules/project/project.module';
import { TaskModule } from './modules/task/task.module';
import { TaskCommentModule } from './modules/task-comment/task-comment.module';
import { TaskTimeModule } from './modules/task-time/task-time.module';
import { ConfigModule } from '@nestjs/config';
import {
  createDatabaseOptions,
  databaseEnvFile,
} from './database/database-options';
import { ParticipantModule } from './modules/participant/participant.module';

@Module({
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
    ParticipantModule,
    TaskModule,
    TaskCommentModule,
    TaskTimeModule,
  ],
})
export class AppModule {}
