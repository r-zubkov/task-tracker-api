import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { DataSource } from 'typeorm';
import { createDatabaseOptions, databaseEnvFile } from './database-options';

if (existsSync(databaseEnvFile)) {
  loadEnvFile(databaseEnvFile);
}

export default new DataSource(createDatabaseOptions());
