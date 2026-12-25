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

The first command applies pending migrations. The second starts the API and watches for code changes.

```sh
npm run typeorm -- migration:run
npm run start:dev
```

When the terminal shows `Nest application successfully started`, the API is ready at `http://localhost:3000`.

Leave the server running and [register and sign in](api.md#first-requests) in a second terminal.
An empty project list is expected for a new account.

## Local administrator

New accounts have the `user` role. Only administrators can create projects and manage membership.
On a shared instance, ask an administrator to add you to a project.

On a fresh local database, run the following SQL after registration to make your own account
an administrator. Substitute the database name and email address you used.

```sql
UPDATE task_tracker.`user` SET role = 'admin' WHERE email = 'alex@example.com';
```

You can now [create your first project](api.md#create-your-first-project) with the same access token.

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

Install dependencies with `npm ci` and set the `DATABASE_*` and `AUTH_*` environment variables. Build the application, apply migrations, then start the server.

```sh
npm run build
node node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js
npm run start:prod
```

## Docker Compose on one host

Copy and fill in the [database and authentication templates](#configuration). Compose creates
MySQL and the application user using the database name, user, and password in `database.env`.
Run the migrations in the API image, then start the services.

```sh
docker compose --env-file src/env/database.env run --rm --build api node node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js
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
