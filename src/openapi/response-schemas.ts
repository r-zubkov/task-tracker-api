import type { SchemaObject, ReferenceObject } from '@nestjs/swagger';
import { TaskPriority, TaskStatus } from '../modules/task/task.entity';
import { UserRole } from '../modules/user/user.entity';

const id = { type: 'string', format: 'uuid' };
const timestamp = { type: 'string', format: 'date-time' };
const optionalTimestamp = { ...timestamp, nullable: true };
const description = { type: 'string', nullable: true };
const active = { type: 'boolean' };
const audit = { created: timestamp, updated: timestamp };
const taskAudit = { createdAt: timestamp, updatedAt: optionalTimestamp };

function record(
  properties: Record<string, SchemaObject | ReferenceObject>,
): SchemaObject {
  return { type: 'object', properties, required: Object.keys(properties) };
}

export function ref(name: string) {
  return { $ref: `#/components/schemas/${name}` };
}

function array(name: string): SchemaObject {
  return { type: 'array', items: ref(name) };
}

export function page(name: string) {
  return record({
    items: array(name),
    nextOffset: {
      type: 'integer',
      nullable: true,
      description: 'Offset for the next page, or null on the last page.',
    },
  });
}

const userSummary = {
  id,
  firstName: { type: 'string' },
  lastName: { type: 'string' },
};
const project = {
  id,
  name: { type: 'string' },
  description,
  isActive: active,
  ...audit,
};
const task = {
  id,
  name: { type: 'string' },
  priority: { type: 'string', enum: Object.values(TaskPriority) },
  status: { type: 'string', enum: Object.values(TaskStatus) },
  estimatedTime: { type: 'integer' },
  description,
  timeStart: optionalTimestamp,
  timeEnd: optionalTimestamp,
  startedAt: optionalTimestamp,
  executedAt: optionalTimestamp,
  ...taskAudit,
};
const authored = {
  id,
  author: ref('UserSummary'),
  changeReason: description,
  ...taskAudit,
};
const duration = { date: timestamp, timeSpent: { type: 'integer' } };
const comment = { ...authored, text: { type: 'string' } };
const entry = { ...authored, ...duration };
const assignedTask = {
  ...task,
  project: ref('ProjectSummary'),
  author: ref('UserSummary'),
  assignee: ref('UserSummary'),
};

export const responseSchemas = {
  CreatedId: record({ id }),
  AccessToken: record({
    accessToken: {
      type: 'string',
      description: 'JWT for the Authorization header.',
    },
    expiresIn: {
      type: 'string',
      description: 'Lifetime in seconds.',
      example: '10800',
    },
  }),
  ApiError: {
    ...record({
      statusCode: { type: 'integer' },
      message: {
        oneOf: [
          { type: 'string' },
          { type: 'array', items: { type: 'string' } },
        ],
      },
      error: { type: 'string' },
    }),
    required: ['statusCode', 'message'],
  },
  UserSummary: record(userSummary),
  User: record({
    ...userSummary,
    email: { type: 'string', format: 'email' },
    role: { type: 'string', enum: Object.values(UserRole) },
    isActive: active,
    middleName: description,
    birthDate: { type: 'string', format: 'date', nullable: true },
    number: description,
    description,
    ...audit,
  }),
  UserProfile: {
    allOf: [
      ref('User'),
      {
        type: 'object',
        description:
          'Administrators also receive owned projects and memberships.',
        properties: {
          projectOwner: array('ProjectSummary'),
          projectParticipants: {
            type: 'array',
            items: record({ isActive: active, ...audit }),
          },
        },
      },
    ],
  },
  ProjectSummary: record(project),
  Project: record({ ...project, owner: ref('UserSummary') }),
  TaskSummary: record(task),
  Task: record(assignedTask),
  TaskDetail: record({
    ...assignedTask,
    taskComments: array('CommentSummary'),
    taskTrackedTime: array('TimeEntrySummary'),
  }),
  CommentSummary: record(comment),
  Comment: record({ ...comment, task: ref('TaskSummary') }),
  TimeEntrySummary: record(entry),
  TimeEntry: record({ ...entry, task: ref('TaskSummary') }),
  TrackedTask: record({
    ...task,
    project: ref('ProjectSummary'),
    taskTrackedTime: array('TimeEntrySummary'),
  }),
  HistoricalTime: {
    ...record({ taskTrackedTime: { type: 'array', items: record(duration) } }),
    additionalProperties: false,
  },
};

export const trackedTime: SchemaObject = {
  type: 'array',
  items: { oneOf: [ref('TrackedTask'), ref('HistoricalTime')] },
};
