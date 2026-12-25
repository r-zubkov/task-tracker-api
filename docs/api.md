# Task Tracker REST API

The local base URL is `http://localhost:3000`. Send JSON request bodies with `Content-Type: application/json`. All routes except registration and sign-in require `Authorization: Bearer <accessToken>`.

For project-scoped routes, a regular user needs an active membership in an active project. An administrator can access projects without membership, including suspended projects. Invalid UUIDs in path parameters return `400`. A missing or inaccessible project returns `404` on project-scoped reads.

## Authentication

| Method and path | Request and result |
| --- | --- |
| `POST /auth/sign-up` | Register with `email`, `password`, `firstName`, and `lastName`. Optional profile fields are `middleName`, `birthDate`, `number`, and `description`. New accounts have the `user` role. |
| `POST /auth/sign-in` | Send `email` and `password`. The response contains `authToken.accessToken` and `authToken.expiresIn`. Invalid credentials or an inactive account return `401`. |

## Users

| Method and path | Access | Request and result |
| --- | --- | --- |
| `GET /users` | Administrator | List users in `entityList`. |
| `GET /users/:uuid` | Account owner or administrator | Read a profile in `entity`. |
| `GET /users/:userUuid/tracked-time` | Account owner or administrator | Return an array of tasks with time entries authored by the requested user, restricted to projects the caller can access. |
| `PATCH /users/:userUUID` | Account owner or administrator | Requires `firstName` and `lastName`. Accepts optional `middleName`, `birthDate`, `number`, and `description`. |
| `DELETE /users/:uuid` | Administrator | Block the account. |
| `POST /users/:uuid/activate` | Administrator | Reactivate the account. |

Send `birthDate` as `YYYY-MM-DD`. Send `null` to clear it when updating a profile.

## Projects

| Method and path | Access | Request and result |
| --- | --- | --- |
| `GET /projects` | Signed-in user | List accessible projects in `entityList`. |
| `GET /projects/:uuid` | Project access | Read a project in `entity`. |
| `POST /projects` | Administrator | Create a project with `name` and optional `description`. The caller becomes the owner. |
| `PATCH /projects/:uuid` | Administrator | Update a project. `name` is required and `description` is optional. |
| `POST /projects/:uuid/suspend` | Administrator | Suspend the project. |
| `POST /projects/:uuid/activate` | Administrator | Reactivate the project. |

## Project participants

| Method and path | Access | Request and result |
| --- | --- | --- |
| `GET /projects/:projectId/participants` | Project access | List active members with active accounts in `entityList`. Each entry contains `id`, `firstName`, and `lastName`. |
| `POST /projects/:projectId/participants` | Administrator | Add or restore memberships for the submitted `userIds`. |
| `DELETE /projects/:projectId/participants` | Administrator | Revoke memberships for the submitted `userIds`. |

Both write routes take a JSON body with `userIds`, an array of 1–100 unique UUID v4 strings. The current implementation processes active accounts and skips other IDs. It returns `400` when the request contains no active accounts.

## Tasks

| Method and path | Access | Request and result |
| --- | --- | --- |
| `GET /project/:projectId/task` | Project access | List tasks as a JSON array. The optional `assignee` query parameter filters by a single user UUID within the requested project. |
| `GET /project/:projectId/task/:uuid` | Project access | Read a task with its comments and time entries. |
| `POST /project/:projectId/task` | Project owner or administrator | Create a task using the task fields below. |
| `PUT /project/:projectId/task/:uuid` | Task author, project owner, or administrator | Update a task using the task fields below. |
| `POST /project/:projectId/task/:uuid/update-status` | Project owner, administrator, or assigned user | Send `newStatus`. The assigned user cannot set `returned` unless they also have project owner or administrator access. |

Omit `assignee` to list all tasks in the project. A valid UUID with no matching tasks returns `200` and `[]`. An empty, repeated, or invalid `assignee` returns `400` for an accessible project.

Task creation and editing require `name`, `priority` (`low`, `regular`, or `high`), a positive integer `estimatedTime`, and `assignee`, the UUID of an active project member with an active account. The optional fields are `description`, `timeStart`, and `timeEnd`. Use UTC timestamps in `YYYY-MM-DDTHH:mm:ss[.SSS]Z` format. A `null` timestamp clears that schedule bound on update. When both bounds are set, `timeEnd` must be on or after `timeStart`.

| Current status | Allowed next statuses |
| --- | --- |
| `new` | `in_work`, `rejected`, `delayed` |
| `in_work` | `completed`, `delayed` |
| `completed` | `returned` |
| `delayed` | `in_work`, `rejected` |
| `returned` | `in_work`, `rejected` |
| `rejected` | None |

For a disallowed transition with a valid `newStatus` and sufficient access, the current endpoint responds with `201` and body `false`. The stored status stays the same.

## Task comments

| Method and path | Access | Request and result |
| --- | --- | --- |
| `GET /project/:projectId/task/:taskId/task-comment` | Project access | List comments as a JSON array. |
| `GET /project/:projectId/task/:taskId/task-comment/:uuid` | Project access | Read one comment. |
| `POST /project/:projectId/task/:taskId/task-comment` | Project access | Add a comment with `text`. |
| `PUT /project/:projectId/task/:taskId/task-comment/:uuid` | Comment author or administrator | Edit a comment with `text` and `changeReason`. |

## Task time entries

| Method and path | Access | Request and result |
| --- | --- | --- |
| `GET /project/:projectId/task/:taskId/task-time` | Project access | List time entries as a JSON array. |
| `GET /project/:projectId/task/:taskId/task-time/:uuid` | Project access | Read one time entry. |
| `POST /project/:projectId/task/:taskId/task-time` | Project access | Add an entry with a positive integer `timeSpent` and optional `date`. The server uses the current time if `date` is missing or `null`. |
| `PUT /project/:projectId/task/:taskId/task-time/:uuid` | Time entry author | Edit an entry with `timeSpent`, `changeReason`, and optional `date`. The existing date is retained if `date` is missing or `null`. |

Send a time entry `date` as `YYYY-MM-DD`. Comments and time entries are always scoped to the task in the requested project. A missing task returns `404`. An existing task with no comments or time entries returns `[]` for the corresponding list.
