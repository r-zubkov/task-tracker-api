# Task Tracker API

REST API for projects, project membership, tasks, comments, and time tracking.
Built with NestJS, TypeORM, and MySQL.

## Local setup

Use Node.js 24.15 or a later 24.x release and create an empty MySQL database.
Set the `DATABASE_*` and `AUTH_*` environment variables, or configure these files.

- Copy `src/env/database.env.example` to `src/env/database.env` and enter the MySQL connection settings.
- Copy `src/env/auth.env.example` to `src/env/auth.env`. Set `AUTH_SECRETKEY` to a random secret and `AUTH_EXPIRESIN` to the JWT lifetime in seconds.

Run from the repository root.

```bash
npm ci
npm run typeorm -- migration:run
npm run start:dev
```

The API listens on `http://localhost:3000`.

## Database migrations

### Adopt the baseline on an existing database

Back up the database and test on a restored copy. Use the revision that contains
only the baseline migration and check the schema and migration history.

```bash
npm run typeorm -- schema:log
npm run typeorm -- migration:show
```

If there are no schema changes and `Baseline1795985097214` is the only pending
migration, register it while preserving the existing tables and data.

```bash
npm run typeorm -- migration:run --fake
```

### Create and apply later migrations

After changing entities, generate a migration against an up-to-date development
database and review the generated SQL before applying it.

```bash
npm run typeorm -- migration:generate src/database/migrations/DescribeChange
npm run typeorm -- migration:run
```

The baseline rollback drops all six application tables and their data. Test it on
a disposable database with `npm run typeorm -- migration:revert --transaction none`.
MySQL commits DDL implicitly. After a failed baseline on a new database, recreate
the empty database before retrying.

## Run the production build

```bash
npm run build
node node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js
npm run start:prod
```

## Tests

```bash
npm run test:e2e
```
