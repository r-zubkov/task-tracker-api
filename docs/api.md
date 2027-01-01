# Task Tracker REST API

[First requests](#first-requests) · [Responses](#responses) · [Errors](#errors) · [Authentication](#authentication) · [Users](#users) · [Projects](#projects) · [Participants](#project-participants) · [Tasks](#tasks) · [Comments](#task-comments) · [Time entries](#task-time-entries)

## Swagger UI

Start the API with `npm run start:dev:swagger` to enable the documentation. This command runs the API in watch mode with the `--swagger` flag. Without the flag, both documentation routes return `404`.

Open [Swagger UI](http://localhost:3000/docs) with the API running locally. Expand `POST /auth/sign-in`, select **Try it out**, enter your credentials, and select **Execute**. Copy the `accessToken` value into **Authorize**. Swagger UI adds the `Bearer` prefix to protected requests.

Import the [OpenAPI JSON document](http://localhost:3000/docs-json) into an API client to use the same request and response schemas.

## Request conventions

- The local base URL is `http://localhost:3000`. Send JSON bodies with `Content-Type: application/json`. The server strips fields outside the request DTO.
- For `PATCH`, send at least one editable field. Omitted fields keep their current values. An empty body or a body containing only unknown fields returns `400`.
- All routes except registration and sign-in require `Authorization: Bearer <accessToken>`. Replace path parameters such as `:projectId` with UUIDs.
- Project resources use `/projects`. Tasks, comments, and time entries are nested under their project.
- **Project access** requires active membership in an active project for regular users. Administrators can access suspended projects and do not need membership. All participant, task, comment, and time entry routes check project access before the action-specific permissions listed below.

## Responses

| Operation | Status | Response body |
| --- | --- | --- |
| Read a record | `200` | The record as a JSON object. |
| List records | `200` | A [page](#pagination) with `items` and `nextOffset`. |
| Read a personal time report | `200` | An array of tasks with time entries. |
| Sign in | `200` | An object with `accessToken` and `expiresIn`. |
| Register or create a project, task, comment, or time entry | `201` | An object with the new record's UUID in `id`. |
| Edit a record, change its status, promote a user, or change project membership | `204` | Empty body. Use the corresponding read route to see the result. |

User objects nested in project, task, comment, time entry, and time report responses contain only `id`, `firstName`, and `lastName`. Use the user profile endpoint for additional profile fields when you have permission to read them.

### Dates and timestamps

Responses use UTC timestamps with millisecond precision, such as `2026-12-31T23:59:59.999Z`. The API preserves milliseconds in task schedules. A timestamp sent without fractional seconds comes back with `.000Z`.

Tasks, comments, and time entries have a `createdAt` timestamp and an `updatedAt` field that stays `null` until the first edit. For users and projects, `created` and `updated` both start at the creation time.

The profile field `birthDate` is a calendar date in `YYYY-MM-DD` format. A time entry date supplied in that format represents midnight UTC on the given day.

### Pagination

All lists accept `offset` and `limit`. The server applies access checks and filters before paging. Users and projects are ordered by `created` descending, then by `id` ascending. Tasks are ordered by `createdAt` descending, then by `id` descending. Participants, comments, and time entries are ordered by `id` ascending.

| Parameter | Default | Accepted values |
| --- | --- | --- |
| `offset` | 0 | Number of matching records to skip, from 0 to 9007199254740991 |
| `limit` | 50 | Number of records to return, from 1 to 100 |

Send each parameter at most once as a decimal integer. Empty, repeated, fractional, or out-of-range values return `400`. To fetch the next page, keep the same filters and limit and use `nextOffset` as the new offset. For example, after `?offset=0&limit=20`, a response with `nextOffset` equal to 20 leads to `?offset=20&limit=20`.

The last page has `nextOffset` set to `null`. If no records match or the offset is past the end, the response is `200` with this body.

```json
{ "items": [], "nextOffset": null }
```

### Errors

| Status | When to expect it |
| --- | --- |
| `400` | Invalid input, including a malformed UUID, an invalid schedule, or a new assignment to someone without active membership and an active account. Repeating an account or project state change also returns `400`. |
| `401` | Missing, invalid, or expired token, invalid credentials, or an inactive account. |
| `403` | The caller lacks permission for the action, such as adding participants to a project they can read. |
| `404` | The record is missing or outside the requested scope. An inaccessible project returns `404` on project reads and on nested routes, including writes. |
| `409` | A duplicate entry or foreign key conflict prevents a write. A request would block the last active administrator, block a project owner, revoke an owner's membership, violate a [status transition](#status-transitions), reassign a closed task, or conflict with a concurrent task update. |
| `500` | An unexpected server error, including a database failure. The `X-Request-Id` response header identifies the corresponding server log entry. |

Validation errors can contain an array of messages. Other errors may have a single string. For example, invalid credentials return `401` with this body.

```json
{ "statusCode": 401, "message": "Invalid password or email" }
```

For `500` responses, the API returns a generic message and logs the cause on the server.

```json
{ "statusCode": 500, "message": "Internal server error" }
```

## Authentication

| Method and path | Request and result |
| --- | --- |
| `POST /auth/sign-up` | Register with `email`, `password`, `firstName`, and `lastName`. See [profile fields](#profile-fields) for optional fields. New accounts have the `user` role. Sign in separately to get a token. |
| `POST /auth/sign-in` | Send `email` and `password`. Invalid credentials or an inactive account return `401`. |

Both routes require a valid email address of 5–32 characters and a password of 5–20 characters.

If the email is already registered, `POST /auth/sign-up` returns `409` with `{"statusCode":409,"message":"Duplicate entry","error":"Conflict"}`.

Example request for `POST /auth/sign-up`

```json
{ "email": "alex@example.com", "password": "example-pass", "firstName": "Alex", "lastName": "Lee" }
```

Registration returns `201` with the new user ID.

```json
{ "id": "e5cfca96-bc87-4d4a-9b6b-65933ccbdf8f" }
```

Example request for `POST /auth/sign-in`

```json
{ "email": "alex@example.com", "password": "example-pass" }
```

The `200` sign-in response includes the token lifetime in seconds as a **string**. Use only the value of `accessToken` after `Bearer`.

```json
{
  "accessToken": "<accessToken>",
  "expiresIn": "3600"
}
```

The API checks the current account status, role, and token version on each request. Blocking an account revokes all access tokens issued to it. After reactivation, the user must sign in to obtain a new token. Revoked tokens return `401`, even before their expiration time.

## Users

| Method and path | Access | Request and result |
| --- | --- | --- |
| `GET /users` | Administrator | List users in `items`. |
| `GET /users/:userId` | Account owner or administrator | Read a profile. |
| `GET /users/:userId/tracked-time` | Account owner or administrator | Return all time entries authored by the requested user. See [Personal time report](#personal-time-report). No entries return `[]`. |
| `PATCH /users/:userId` | Account owner or administrator | Update one or more [profile fields](#profile-fields). |
| `POST /users/:userId/promote` | Administrator | Grant the `admin` role to an active account. Send the user's UUID in the path with an empty body. |
| `DELETE /users/:userId` | Administrator | Block the account and revoke its access tokens. |
| `POST /users/:userId/activate` | Administrator | Reactivate the account so the user can sign in again. |

Promotion returns `204` with an empty body, including on repeat requests.
The new role takes effect on the next request with the user's existing token. An invalid UUID returns `400`,
an unauthenticated request returns `401`, a regular user receives `403`, and an unknown UUID returns `404`.
For a blocked account, the API returns `409` with `{"statusCode":409,"message":"Cannot promote a blocked user","error":"Conflict"}`.

Regular users receive `404` when reading another user's profile or time report, even if the account exists. An attempt to update another user's profile with valid input returns `403`. Profile routes accept UUIDs in either letter case.

An administrator can block their own account if another administrator is active. The server keeps at least one administrator active even when block requests run concurrently. An attempt to block the last active administrator returns `409` with `{"statusCode":409,"message":"Cannot block the last active administrator","error":"Conflict"}`. The account and its tokens remain valid.

Before blocking an account, transfer ownership of every project it owns, including suspended projects. Otherwise the server returns `409` with `{"statusCode":409,"message":"Cannot block a project owner","error":"Conflict"}` and keeps the account and its tokens active. The last active administrator check takes precedence.

Blocking takes effect immediately and preserves task assignments. The project owner or an administrator can use `GET /projects/:projectId/tasks?assignee=<userId>` to find the blocked user's tasks and reassign open tasks with `PUT /projects/:projectId/tasks/:taskId`. The filter works even when the user has disappeared from the participant list.

### Personal time report

The report returns an array of tasks from projects the caller can access. Each task's `taskTrackedTime` contains only the requested user's entries. Administrators can see all projects, including suspended ones.

For regular users, entries from inaccessible projects appear together in one final object. This includes time recorded before membership ended or a project was suspended. The object contains only `taskTrackedTime`, with one `date` and `timeSpent` pair per entry. Task and project details, identifiers and change reasons are omitted. Include these entries when calculating totals.

For a user with entries only in inaccessible projects, the response can look like this.

```json
[
  {
    "taskTrackedTime": [
      { "date": "2026-12-01T00:00:00.000Z", "timeSpent": 45 },
      { "date": "2026-12-02T00:00:00.000Z", "timeSpent": 30 }
    ]
  }
]
```

### Profile fields

The same limits apply to registration and profile updates. On `PATCH`, send `null` to clear any field marked optional for registration. Sending `null` for `firstName` or `lastName` returns `400`.

| Field | Required on registration | Value |
| --- | --- | --- |
| `firstName`, `lastName` | Yes | 1–30 characters each |
| `middleName` | No | 1–30 characters |
| `birthDate` | No | `YYYY-MM-DD` |
| `number` | No | String of 1–15 characters |
| `description` | No | 1–500 characters |

## Projects

| Method and path | Access | Request and result |
| --- | --- | --- |
| `GET /projects` | Signed-in user | List accessible projects in `items`. |
| `GET /projects/:projectId` | Project access | Read a project. |
| `POST /projects` | Administrator | Create a project with `name` and optional `description`. The caller becomes the owner. |
| `PUT /projects/:projectId/owner` | Administrator | Transfer ownership to an active participant identified by `userId`. |
| `PATCH /projects/:projectId` | Administrator | Update `name`, `description`, or both. |
| `POST /projects/:projectId/suspend` | Administrator | Suspend the project. |
| `POST /projects/:projectId/activate` | Administrator | Reactivate the project. |

Project names must contain 1–50 characters and descriptions must contain 1–500 characters. On `PATCH`, send `null` to clear the description. Sending `null` for `name` returns `400`.

### Transfer ownership

The administrator who creates a project becomes its owner. To transfer an active or suspended project, first [add the new owner as a participant](#project-participants). Send their UUID v4 in the request body.

```json
{
  "userId": "c8659e92-2b55-41b8-94db-fe0815d4ce86"
}
```

Success returns `204` with an empty body. Repeating the request for the same eligible owner also succeeds. The server checks project access first. An inaccessible or missing project returns `404`. A regular user with project access receives `403`, even if they own the project.

A malformed project UUID or a missing, null or invalid `userId` returns `400`. An unknown user, a blocked account or a user without active membership in this project returns `400` with `{"statusCode":400,"message":"New owner must be an active member of this project","error":"Bad Request"}`.

The new owner can manage tasks when the project is active. The transfer preserves memberships and task assignments. The former owner loses owner permissions immediately. Administrators retain their privileges, and task authors with project access can still edit their own tasks.

## Project participants

| Method and path | Access | Request and result |
| --- | --- | --- |
| `GET /projects/:projectId/participants` | Project access | List active members with active accounts in `items`. Each entry contains `id`, `firstName`, and `lastName`. |
| `POST /projects/:projectId/participants` | Administrator | Add or restore memberships for the submitted `userIds`. |
| `DELETE /projects/:projectId/participants` | Administrator | Revoke memberships for the submitted `userIds`. |

Both `POST` and `DELETE` take a JSON body with `userIds`, an array of 1–100 unique UUID v4 strings. Each request applies to the entire batch. If any ID is unknown, the server returns `400` with `{"statusCode":400,"message":"Invalid request"}` and leaves all memberships unchanged.

On `POST`, every account must also be active. A blocked account triggers the same `400` response. Success returns `204` with an empty body.

On `DELETE`, administrators can revoke membership for a blocked account. Activating the account later does not restore that membership. Success returns `204` with an empty body. Repeating either operation succeeds when all accounts meet the same requirements.

If the batch would revoke the current owner's membership, the server rejects the entire batch with `409` and `{"statusCode":409,"message":"Cannot remove the project owner","error":"Conflict"}`. [Transfer ownership](#transfer-ownership) first.

Removing a regular member immediately revokes access to the project, its tasks, comments, and time entries. Direct requests return `404`, even for tasks the former member authored or was assigned. The project disappears from their project list. Their [personal time report](#personal-time-report) still includes the date and duration of every entry they recorded there. Administrators retain access through their role.

All assignments stay in place. Anyone with project access can view the tasks and filter the [task list](#tasks) by the former member's UUID. The project owner, an administrator, or the task author with project access can edit the task and keep its current assignee.

```json
{ "userIds": ["e5cfca96-bc87-4d4a-9b6b-65933ccbdf8f"] }
```

For example, `GET /projects/:projectId/participants` could return the following list.

```json
{
  "items": [
    { "id": "e5cfca96-bc87-4d4a-9b6b-65933ccbdf8f", "firstName": "Alex", "lastName": "Lee" }
  ],
  "nextOffset": null
}
```

## Tasks

| Method and path | Access | Request and result |
| --- | --- | --- |
| `GET /projects/:projectId/tasks` | Project access | List tasks as a [page](#pagination) with optional [filters](#task-filters). |
| `GET /projects/:projectId/tasks/:taskId` | Project access | Read a task with `taskComments` and `taskTrackedTime`. |
| `POST /projects/:projectId/tasks` | Project owner or administrator | Create a task using the task fields below. |
| `PUT /projects/:projectId/tasks/:taskId` | Task author, project owner, or administrator | Update a task using the task fields below. |
| `PATCH /projects/:projectId/tasks/:taskId/status` | Project owner, administrator, or assigned user | Send `newStatus`. The assigned user cannot set `returned` unless they also have project owner or administrator access. |

### Task filters

The server returns tasks from the requested project that match every supplied filter. Omit all filters to list all tasks in the project.

| Parameter | Accepted values |
| --- | --- |
| `assignee` | A user UUID, including a former participant with existing assignments |
| `status` | `new`, `in_work`, `delayed`, `rejected`, `completed`, or `returned` |
| `priority` | `low`, `regular`, or `high` |

For example, this request returns the first 30 high-priority tasks in progress for one assignee.

```http
GET /projects/9c52a63b-ef20-4b92-9aca-45f94856c1cf/tasks?assignee=c8659e92-2b55-41b8-94db-fe0815d4ce86&status=in_work&priority=high&limit=30
```

An inaccessible or missing project returns `404`. For an accessible project, empty, repeated, or invalid filters return `400`. A valid query with no matches returns `200` with `{"items":[],"nextOffset":null}`.

The order is stable for an unchanged result set. If tasks enter or leave the result set between requests, offsets can shift and a client can see a task twice or miss it.

### Task fields

The same fields are required for `POST` and `PUT`. New tasks start in `new`. Use the separate `status` route to change the status.

| Field | Required | Value |
| --- | --- | --- |
| `name` | Yes | 1–50 characters |
| `priority` | Yes | `low`, `regular`, or `high` |
| `estimatedTime` | Yes | Integer from 1 to 4294967295 |
| `assignee` | Yes | User UUID. Creation and reassignment require active project membership and an active account. |
| `description` | No | 1–5000 characters |
| `timeStart`, `timeEnd` | No | UTC timestamps in `YYYY-MM-DDTHH:mm:ss[.SSS]Z` format or `null` |

For example, to create a task, send this body to `POST /projects/:projectId/tasks` with an `assignee` from the project's participant list.

```json
{
  "name": "Review the release notes",
  "priority": "regular",
  "estimatedTime": 60,
  "assignee": "e5cfca96-bc87-4d4a-9b6b-65933ccbdf8f",
  "timeStart": "2026-12-01T09:00:00Z",
  "timeEnd": "2026-12-02T17:00:00Z"
}
```

The server returns `201` with the task ID.

```json
{ "id": "e83f735b-0053-401f-9f8d-838c88ebaeae" }
```

Use that ID in `GET /projects/:projectId/tasks/:taskId` to read the task. To edit it, send the required task fields with `PUT /projects/:projectId/tasks/:taskId`. A successful edit returns `204` with an empty body.

On update, omit a timestamp to keep it or send `null` to clear it. When both bounds are set, `timeEnd` must be on or after `timeStart`. Changing only one bound checks it against the saved value of the other. An invalid range returns `400`. If a concurrent edit makes the range invalid during the write, the server returns `409`.

On `PUT`, send the current assignee UUID to edit other fields even if the account is blocked or the membership has ended. Changing the assignee on a `completed` or `rejected` task returns `409` with the message `Cannot reassign a closed task`. A task in `returned` can be reassigned. If the assignment changes during the edit or the task closes during reassignment, the server returns `409`.

The API stores `estimatedTime` and `timeSpent` as integers without conversion. It does not specify a unit. Clients sharing a project should agree on a common unit.

### Status transitions

Send a body such as `{"newStatus":"in_work"}` to `PATCH /projects/:projectId/tasks/:taskId/status`.

| Current status | Allowed next statuses |
| --- | --- |
| `new` | `in_work`, `rejected`, `delayed` |
| `in_work` | `completed`, `delayed` |
| `completed` | `returned` |
| `delayed` | `in_work`, `rejected` |
| `returned` | `in_work`, `rejected` |
| `rejected` | None |

The task fields `startedAt` and `executedAt` track the current work cycle. Both start as `null`.

- The first transition to `in_work` sets `startedAt`. A pause in `delayed` preserves it. If the task was delayed before work began, `startedAt` stays `null` until work starts.
- Entering `completed` sets `executedAt` and preserves `startedAt`.
- Entering `returned` clears both dates. The next `in_work` sets a new `startedAt`, and `executedAt` stays `null` until the next `completed`.

For older records, task responses and time reports show `executedAt` only for `completed` tasks and both dates as `null` for `returned` tasks.

A successful transition returns `204` with an empty body. If the caller has permission but the table disallows the transition, the API returns `409` and leaves the task unchanged. For example, requesting `completed` while the task is in `new` returns the following response.

```json
{
  "statusCode": 409,
  "message": "Cannot change task status from new to completed",
  "error": "Conflict"
}
```

An unknown `newStatus` returns `400`. Insufficient permission returns `403`. If the task's status changes or the caller loses the required assignment during the write, the server returns `409`. A task that has disappeared from the project returns `404`.

## Task comments

| Method and path | Access | Request and result |
| --- | --- | --- |
| `GET /projects/:projectId/tasks/:taskId/comments` | Project access | List comments as a [page](#pagination). |
| `GET /projects/:projectId/tasks/:taskId/comments/:commentId` | Project access | Read one comment. |
| `POST /projects/:projectId/tasks/:taskId/comments` | Project access | Add a comment with `text`. |
| `PUT /projects/:projectId/tasks/:taskId/comments/:commentId` | Comment author or administrator | Edit a comment with `text` and `changeReason`. |

`text` must contain 1–1000 characters. Edits also require a `changeReason` of 1–150 characters.

```json
{ "text": "The release is scheduled for December 2.", "changeReason": "Corrected the release date" }
```

## Task time entries

| Method and path | Access | Request and result |
| --- | --- | --- |
| `GET /projects/:projectId/tasks/:taskId/time-entries` | Project access | List time entries as a [page](#pagination). |
| `GET /projects/:projectId/tasks/:taskId/time-entries/:timeEntryId` | Project access | Read one time entry. |
| `POST /projects/:projectId/tasks/:taskId/time-entries` | Project access | Add an entry with a positive integer `timeSpent` and optional `date`. The server uses the current time if `date` is missing or `null`. |
| `PUT /projects/:projectId/tasks/:taskId/time-entries/:timeEntryId` | Time entry author | Edit an entry with `timeSpent`, `changeReason`, and optional `date`. The existing date is retained if `date` is missing or `null`. |

`timeSpent` must be an integer from 1 to 4294967295. Use the same unit as [`estimatedTime`](#task-fields). Send `date` as `YYYY-MM-DD`. Edits require a `changeReason` of 1–150 characters. Only the author can edit an entry, even when the caller is an administrator.

```json
{ "timeSpent": 45, "date": "2026-12-01", "changeReason": "Excluded a break" }
```

### Empty lists and missing records

Both comment and time entry routes check that the task belongs to the project and that each requested record belongs to the task. A missing or mismatched record returns `404`. An existing task with no comments or time entries returns an [empty page](#pagination) for the corresponding list.

## First requests

[Start the local server](../README.md#quick-start), then open a second terminal. Replace the sample email and password with the credentials you entered during [administrator setup](quick-start.md#first-administrator). Sign in and list your projects.

<details>
<summary><strong>PowerShell</strong></summary>

```powershell
$api = 'http://localhost:3000'
$login = @{ email = 'alex@example.com'; password = 'example-pass' }
$session = Invoke-RestMethod "$api/auth/sign-in" -Method Post -ContentType 'application/json' -Body ($login | ConvertTo-Json)
$headers = @{ Authorization = "Bearer $($session.accessToken)" }
Invoke-RestMethod "$api/projects" -Headers $headers | ConvertTo-Json -Depth 10
```

</details>

<details>
<summary><strong>Bash or Zsh with curl</strong></summary>

```sh
api=http://localhost:3000
token=$(curl -sS "$api/auth/sign-in" -H 'Content-Type: application/json' \
  -d '{"email":"alex@example.com","password":"example-pass"}' \
  | node -p "JSON.parse(require('node:fs').readFileSync(0, 'utf8')).accessToken")

curl -sS "$api/projects" -H "Authorization: Bearer $token"
```

</details>

**Expected result** — a new account has an empty project list.

```json
{ "items": [], "nextOffset": null }
```

Keep this terminal open for the next step.

### Create your first project

Creating a project requires the `admin` role. Use the same terminal and token as above.

**PowerShell**

```powershell
Invoke-RestMethod "$api/projects" -Method Post -Headers $headers -ContentType 'application/json' -Body '{"name":"Release planning"}'
```

**Bash or Zsh**

```sh
curl -sS "$api/projects" -H "Authorization: Bearer $token" \
  -H 'Content-Type: application/json' -d '{"name":"Release planning"}'
```

The `201` response contains the project ID.

```json
{ "id": "4072af46-126e-4e16-9b82-9a9f0c63ff4e" }
```

Use `GET /users` to find the assignee's ID in `items`, then [add them as a participant](#project-participants) before [creating a task](#task-fields). Even the project owner needs an active membership to be assigned a task.
