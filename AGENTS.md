# Task Tracker API contributor guide

## Repository map

- `src/main.ts` configures global DTO validation, field whitelisting, and response serialization.
- `src/core/filters/api-exception.filter.ts` maps database conflicts to HTTP responses and logs unexpected failures with the request ID returned in `X-Request-Id`. Register the filter in `src/app.module.ts` and let repository failures propagate to it.
- `src/modules/` contains the NestJS controllers, DTOs, services, and TypeORM entities for each feature.
- `src/core/guards/` and `src/core/decorators/` contain shared access checks and decorators. `ProjectService.buildProjectAccessQuery()` defines project visibility for project endpoints and time reports.
- `src/shared/helpers/` contains `createdId` and pagination helpers. Return records directly, use `{ items, nextOffset }` for lists, and return `{ id }` on creation. Use `204` with an empty body for changes to existing records or memberships.
- `src/core/decorators/date.decorator.ts` validates calendar dates and UTC timestamps. The MySQL driver uses UTC and `src/database/timestamp.subscriber.ts` sets creation and update timestamps. Keep millisecond precision for task dates and leave `updatedAt` null until the first edit.
- `src/database/` contains the shared MySQL configuration, CLI data source, and migrations. Follow the [setup guide](docs/quick-start.md) for database and migration commands.
- `Dockerfile` builds the API image. `compose.yaml` runs the API and MySQL on one host and shares the MySQL Unix socket between them. See the [Compose setup](docs/quick-start.md#docker-compose-on-one-host) and [TLS settings for remote MySQL](docs/quick-start.md#mysql-over-tls).
- `test/` contains Jest and Supertest e2e suites. Focused unit tests live alongside the code under `src/`.

## API changes

- Keep `npm run admin:create` usable interactively and from scripts. It creates only the first administrator. Use the administrator-only [promotion endpoint](docs/api.md#users) for later appointments through the UI.
- Keep HTTP handling in controllers and business rules in services. Validate request bodies with the module's DTOs and route or query parameters with NestJS pipes.
- Use the authenticated user and the project verified by `ProjectAccessGuard` when applying access rules. Check permissions for the specific action after establishing project access.
- Scope task lookups to the verified project. Scope comment and time-entry lookups to both the verified project and the task. Reuse the existing project access query for features that read across projects.
- Use the transaction's `EntityManager` for reads and writes that must be atomic. Preserve locks and conditional updates that protect task assignments, schedules, and status changes.
- Keep TypeORM schema synchronization disabled. Add a migration for schema changes and verify migration behavior on a disposable MySQL database.

## Maintaining the docs

- Keep [README.md](README.md) in English and use plain Markdown without cover images or decorative HTML. Lead with the project's purpose and features, then cover the stack, requirements, quick start, common commands, and project structure.
- Keep the quick start short. Put detailed configuration, local administrator setup, migrations, and production instructions in [docs/quick-start.md](docs/quick-start.md).
- Leave out workarounds specific to an agent, sandbox, or individual machine. Include troubleshooting only for recurring project issues that readers are likely to encounter.
- Before adding a README section, check whether it helps someone understand, run, or maintain the project. Prefer a short link to existing documentation. Keep endpoint catalogs, extended walkthroughs, implementation notes, change logs, and TODOs out of the README.
- Use [docs/api.md](docs/api.md) as the reference for routes, permissions, validation, status codes, and request and response examples. Link directly to the relevant section from the README. A new endpoint alone does not require a README edit.
- Preserve the HTTP contract unless the task calls for a change. Update the API reference and affected tests together, including when only validation, permissions, or error behavior changes.
- Check methods and paths against controllers, field limits against DTOs, and access and response behavior against guards, services, and e2e tests. Document the required permission, inputs, success response, and errors clients need to handle. Distinguish omitted fields from explicit `null` where they behave differently.
- Keep examples valid JSON with fictional data. Check examples and links after editing Markdown. `npm run format:check` only checks TypeScript.
- Update this guide when repository layout, shared conventions, or verification commands change.

## Verification

Run checks from the repository root with Node.js 24.15 or a later 24.x release.

| Check | Command |
| --- | --- |
| Unit tests | `npm test -- --runInBand` |
| HTTP and integration tests | `npm run test:e2e -- --runInBand` |
| TypeScript | `npx tsc --noEmit --incremental false` |
| Lint | `npm run lint` |
| Formatting | `npm run format:check` |
| Compose configuration (with the environment files filled in) | `docker compose --env-file src/env/database.env config --quiet` |

- For bug fixes, add a regression case to the nearest suite and verify that it reproduces the original failure.
- For project-scoped routes, cover the normal request, invalid input, an inaccessible project, and insufficient permissions within an accessible project when affected. Assert the response body as well as the status when clients rely on both.
- The e2e suites use repository doubles and in-memory SQLite for selected queries. Use MySQL to verify changes that depend on MySQL-specific behavior, such as migrations and locks.
