import { extname, join } from 'node:path';
import { DataSourceOptions } from 'typeorm';
import { ProjectParticipant } from '../modules/participant/project-participant.entity';
import { Project } from '../modules/project/project.entity';
import { TaskComment } from '../modules/task-comment/task-comment.entity';
import { TaskTime } from '../modules/task-time/task-time.entity';
import { Task } from '../modules/task/task.entity';
import { User } from '../modules/user/user.entity';

export const databaseEnvFile = 'src/env/database.env';

export function createDatabaseOptions(): DataSourceOptions {
  const logging = process.env.DATABASE_LOGGING;

  return {
    type: 'mysql',
    connectorPackage: 'mysql2',
    host: process.env.DATABASE_HOST,
    port: process.env.DATABASE_PORT
      ? Number(process.env.DATABASE_PORT)
      : undefined,
    username: process.env.DATABASE_USER,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME,
    logging: logging === 'all' ? 'all' : logging === 'true',
    entities: [User, Project, ProjectParticipant, Task, TaskComment, TaskTime],
    migrations: [join(__dirname, 'migrations', `*${extname(__filename)}`)],
    migrationsTransactionMode: 'each',
    synchronize: false,
    migrationsRun: false,
  };
}
