# Local setup

Start with the [requirements](../README.md#requirements) and run `npm ci` from the repository root.

## Create a MySQL database

If you already have an empty database and a user who can create tables and read and write data,
skip to [configuration](#configuration).

Open a MySQL client as a database administrator. Choose a local password and replace `YOUR_LOCAL_PASSWORD` before running these commands.

```sql
CREATE DATABASE task_tracker CHARACTER SET utf8mb4;
CREATE USER 'task_tracker'@'127.0.0.1' IDENTIFIED BY 'YOUR_LOCAL_PASSWORD';
GRANT ALL PRIVILEGES ON task_tracker.* TO 'task_tracker'@'127.0.0.1';
```

## Configuration

Copy the templates below in [src/env/](../src/env/) unless you already have local configuration
files. Git ignores both local files. You can also set these variables in the environment.

### Database

Copy [database.env.example](../src/env/database.env.example) to `database.env`.
If you used the SQL above, only `DATABASE_PASSWORD` needs to change.

| Variable | Value for local development |
| --- | --- |
| `DATABASE_HOST` | `127.0.0.1` |
| `DATABASE_PORT` | `3306` |
| `DATABASE_NAME` | `task_tracker` |
| `DATABASE_USER` | `task_tracker` |
| `DATABASE_PASSWORD` | The password you chose when creating the MySQL user |
| `DATABASE_LOGGING` | Leave empty to disable query logging |

For MySQL on the same Unix host, set `DATABASE_SOCKET_PATH` to the server's socket path
(`SELECT @@socket;`) and grant access to the application user at `localhost`.
For an existing MySQL server over TCP, use the [TLS settings](#mysql-over-tls).

### Authentication

Copy [auth.env.example](../src/env/auth.env.example) to `auth.env`.
Replace the example `AUTH_SECRETKEY` with the output of this command.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

`AUTH_EXPIRESIN` sets the token lifetime in seconds. The example uses `10800` (three hours).

## Start the server

Apply pending migrations, [create the first administrator](#first-administrator) on a fresh database, then start the API in watch mode.

```sh
npm run typeorm -- migration:run
npm run admin:create
npm run start:dev
```

When the terminal shows `Nest application successfully started`, the API is ready at `http://localhost:3000`.

To enable [Swagger UI](api.md#swagger-ui), use `npm run start:dev:swagger` in place of `npm run start:dev`.

Leave the server running and [sign in](api.md#first-requests) in a second terminal.
An empty project list is expected for a new account.

## First administrator

Run `npm run admin:create` after migrations. In an interactive terminal, enter a new email address
of 5–32 characters and a password of 5–20 characters. Enter the password twice. Both entries are hidden.
The command prints the email on success. Use these credentials to [create your first project](api.md#create-your-first-project).

To run the same command from a script, pass both arguments. The file contains the password on one line.
The command removes a final line ending and preserves spaces.

```sh
npm run admin:create -- --email admin@example.com --password-file /run/secrets/admin-password
```

For the production build, pass the same arguments directly to `node dist/database/create-admin.js`.
If any administrator exists, including a blocked one, the command skips creation and exits with code 0.
If there is no administrator and the email belongs to a regular account, the command exits with an error.

The account starts with the name **System Administrator**. You can change both names through
[`PATCH /users/:uuid`](api.md#users). To appoint another administrator, use
[`POST /users/:uuid/promote`](api.md#users) with an administrator's token.

Public registration creates accounts with the `user` role. On a shared instance, ask an administrator to add you to a project.

## Database migrations

The API and CLI share [database settings](../src/database/database-options.ts).
Automatic schema synchronization and startup migrations are disabled.
After pulling new migrations, run `npm run typeorm -- migration:run` before starting the API.

For an older development schema, [create a new empty database](#create-a-mysql-database)
and apply the migrations there.

### Adopt the baseline on an existing database

Check the schema and migration history on a restored backup.

```sh
npm run typeorm -- schema:log
npm run typeorm -- migration:show
```

Run `npm run typeorm -- migration:run --fake` only if the schema matches and the baseline is the only pending migration.

### Create and apply later migrations

After changing entities, generate a migration against an up-to-date development database.

```sh
npm run typeorm -- migration:generate src/database/migrations/DescribeChange
```

Review the generated SQL, then apply it with `npm run typeorm -- migration:run`.

> **Data loss warning**
>
> Reverting the baseline drops all six application tables and their data. Test `npm run typeorm -- migration:revert --transaction none` only on a disposable database. MySQL commits DDL implicitly. If the baseline fails on a new database, recreate the empty database before retrying.

## Production build

Install dependencies with `npm ci` and set the `DATABASE_*` and `AUTH_*` environment variables.
Build the application, apply migrations, then start the server. Run `create-admin.js` only during initial setup.

```sh
npm run build
node node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js
node dist/database/create-admin.js
npm run start:prod
```

Swagger UI and the OpenAPI JSON endpoint are disabled by default. To enable them for a specific run, pass `--swagger` to the application with `npm run start:prod -- --swagger`.

## Docker Compose on one host

Copy and fill in the [database and authentication templates](#configuration). Compose creates
MySQL and the application user using the database name, user, and password in `database.env`.
Run the migrations in the API image, then start the services. Run `create-admin.js` only during initial setup.

```sh
docker compose --env-file src/env/database.env run --rm --build api node node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js
docker compose --env-file src/env/database.env run --rm api node dist/database/create-admin.js
docker compose --env-file src/env/database.env up -d
```

The API connects to MySQL through a Unix socket on a shared volume. The MySQL port stays inside
the Compose network. The API listens on `127.0.0.1:3000` on the host.
The MySQL data volume persists across container restarts. The image applies the database and user
settings only when it initializes an empty data volume.

## MySQL over TLS

Set `DATABASE_SSL=true` and use a `DATABASE_HOST` DNS name that matches the server certificate.
If the certificate is signed by a CA outside the Node.js trust store, set `DATABASE_SSL_CA_PATH`
to the CA bundle from your database provider or administrator. Setting that path also enables TLS.
When running the API in a container, mount the CA file read-only and use its path inside the container.
