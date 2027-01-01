# Task Tracker API

A REST API for teams to manage projects, assign tasks, and track time.

## Features

- Create projects and manage who can access them.
- Assign tasks, set priorities, and plan start and end dates.
- Browse tasks newest first, filter by assignee, status, and priority, and track progress from assignment to completion.
- Discuss tasks in comments and record time spent on each task.
- Review a team member’s time entries across projects.

See the [API reference](docs/api.md) for permissions, request examples, and responses.
To try requests in [Swagger UI](http://localhost:3000/docs), start the API with `npm run start:dev:swagger`.

## Tech stack

- `Node.js` and `TypeScript` in strict mode
- `NestJS` for the REST API
- `TypeORM` and `MySQL` for data storage and migrations
- `Passport` and `JWT` for authentication

### Development tools

- `Jest` and `Supertest` for unit and integration tests
- `ESLint` and `Prettier` for linting and formatting
- `Husky` and `lint-staged` for pre-commit checks

## Requirements

- Node.js 24.15 or a later 24.x release
- npm
- MySQL

## Quick start

### 1. Install dependencies

Run the following commands from the repository root.

```bash
npm ci
```

### 2. Configure the API

Create an empty MySQL database and copy the two configuration templates.

- [src/env/database.env.example](src/env/database.env.example) → `src/env/database.env`
- [src/env/auth.env.example](src/env/auth.env.example) → `src/env/auth.env`

Enter your MySQL connection details in `database.env` and set `AUTH_SECRETKEY` to a random
value in `auth.env`. The [setup guide](docs/quick-start.md) walks through both steps.

### 3. Create the first administrator and start the server

```bash
npm run typeorm -- migration:run
npm run admin:create
npm run start:dev
```

On a fresh database, enter your email and confirm your password when prompted.
Skip `admin:create` if an administrator already exists. See [first administrator setup](docs/quick-start.md#first-administrator).

The API runs at `http://localhost:3000`. Open a second terminal to
[sign in and create your first project](docs/api.md#first-requests).

## Development commands

```bash
# Unit tests
npm test -- --runInBand

# HTTP and integration tests
npm run test:e2e -- --runInBand

# Type checking
npx tsc --noEmit --incremental false

# Linting and formatting checks
npm run lint
npm run format:check

# Production build
npm run build
```

[CI](.github/workflows/ci.yml) runs these checks and builds the Docker image.

See the setup guide for [database migrations](docs/quick-start.md#database-migrations)
and [running the production build](docs/quick-start.md#production-build). For a single-host
deployment with MySQL, see [Docker Compose](docs/quick-start.md#docker-compose-on-one-host).

## Project structure

```text
src/
  core/       Shared guards, decorators, request types, and exception filters
  database/   MySQL configuration and migrations
  env/        Local configuration templates
  modules/    Authentication, users, projects, participants, tasks, comments, and time entries
  shared/     Pagination, generated ID, and record update helpers
  main.ts     Application entry point
test/         HTTP and integration tests
docs/         Setup guide and API reference
```
