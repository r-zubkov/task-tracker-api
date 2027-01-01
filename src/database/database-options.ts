import { readFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { extname, join } from 'node:path';
import { DataSourceOptions } from 'typeorm';
import { ProjectParticipant } from '../modules/project-participant/project-participant.entity';
import { Project } from '../modules/project/project.entity';
import { TaskComment } from '../modules/task-comment/task-comment.entity';
import { TaskTimeEntry } from '../modules/task-time-entry/task-time-entry.entity';
import { Task } from '../modules/task/task.entity';
import { User } from '../modules/user/user.entity';
import { TimestampSubscriber } from './timestamp.subscriber';

export const databaseEnvFile = 'src/env/database.env';

export function createDatabaseOptions() {
  const logging = process.env.DATABASE_LOGGING;
  const host = process.env.DATABASE_HOST;
  const caPath = process.env.DATABASE_SSL_CA_PATH;
  const useTls = process.env.DATABASE_SSL === 'true' || Boolean(caPath);

  if (useTls && (!host || isIP(host))) {
    throw new Error(
      'DATABASE_HOST must be a DNS name when MySQL TLS is enabled',
    );
  }

  return {
    type: 'mysql',
    connectorPackage: 'mysql2',
    timezone: 'Z',
    host,
    port: process.env.DATABASE_PORT
      ? Number(process.env.DATABASE_PORT)
      : undefined,
    socketPath: process.env.DATABASE_SOCKET_PATH || undefined,
    ssl: useTls
      ? {
          ca: caPath ? readFileSync(caPath, 'utf8') : undefined,
          rejectUnauthorized: true,
          verifyIdentity: true,
        }
      : undefined,
    username: process.env.DATABASE_USER,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME,
    logging: logging === 'all' ? 'all' : logging === 'true',
    entities: [
      User,
      Project,
      ProjectParticipant,
      Task,
      TaskComment,
      TaskTimeEntry,
    ],
    subscribers: [TimestampSubscriber],
    migrations: [join(__dirname, 'migrations', `*${extname(__filename)}`)],
    migrationsTransactionMode: 'each',
    synchronize: false,
    migrationsRun: false,
  } satisfies DataSourceOptions;
}
