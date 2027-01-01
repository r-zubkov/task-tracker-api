import { ExecutionContext, INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import request from 'supertest';
import { DataSource } from 'typeorm';
import type {
  FindOneOptions,
  InsertResult,
  Repository,
  UpdateResult,
} from 'typeorm';
import type { AuthenticatedRequest } from '../src/core/interfaces/request.interface';
import { ProjectParticipant } from '../src/modules/participant/project-participant.entity';
import { Project } from '../src/modules/project/project.entity';
import { ProjectService } from '../src/modules/project/project.service';
import { TaskComment } from '../src/modules/task-comment/task-comment.entity';
import { TaskTime } from '../src/modules/task-time/task-time.entity';
import { TaskController } from '../src/modules/task/task.controller';
import {
  PriorityType,
  Task,
  TaskStatusType,
} from '../src/modules/task/task.entity';
import { TaskFlowService } from '../src/modules/task/task-flow.service';
import { TaskService } from '../src/modules/task/task.service';
import { User, UserRole } from '../src/modules/user/user.entity';

class TaskTestDataSource extends DataSource {
  public override buildMetadatas(): Promise<void> {
    return super.buildMetadatas();
  }
}

const { DatabaseSync } = jest.requireActual<{
  DatabaseSync: new (path: string) => {
    exec(sql: string): void;
    prepare(sql: string): {
      run(...values: (number | string)[]): void;
      all(...values: unknown[]): object[];
    };
    close(): void;
  };
}>('node:sqlite');

describe('Project task routes (e2e)', () => {
  let app: INestApplication<Server>;
  let currentUser: User;
  const db = new DatabaseSync(':memory:');
  const dataSource = new TaskTestDataSource({
    type: 'mysql',
    database: 'main',
    entities: [Project, ProjectParticipant, User, Task, TaskComment, TaskTime],
  });
  const queryRunner = dataSource.createQueryRunner();
  const query = jest.spyOn(queryRunner, 'query');
  const findCurrentTask = jest.spyOn(queryRunner.manager, 'findOne');
  const findRecords = jest
    .spyOn(dataSource.manager, 'find')
    .mockResolvedValue([]);
  const newUser = (role = UserRole.user) =>
    Object.assign(new User(), { id: randomUUID(), role });
  const admin = newUser(UserRole.admin);
  const owner = newUser();
  const author = newUser();
  const assignee = newUser();
  const member = newUser();
  const removedMember = newUser();
  const suspendedMember = newUser();
  const otherProjectMember = newUser();
  const project = Object.assign(new Project(), { id: randomUUID(), owner });
  const task = Object.assign(new Task(), {
    id: randomUUID(),
    project,
    author,
    assignee,
    status: TaskStatusType.new,
  });
  const changes = {
    name: 'Plan next sprint',
    priority: PriorityType.regular,
    estimatedTime: 60,
    assignee: assignee.id,
  };
  const tasksUrl = `/projects/${project.id}/tasks`;
  const taskUrl = `${tasksUrl}/${task.id}`;
  const taskScope = { id: task.id, project: { id: project.id } };
  const editScope = { ...taskScope, assignee: { id: assignee.id } };
  const repository = {
    manager: dataSource.manager,
    find: jest.fn<Promise<Task[]>, Parameters<Repository<Task>['find']>>(),
    findOne: jest.fn<Promise<Task | null>, [FindOneOptions<Task>]>(),
    insert: jest.fn<
      Promise<InsertResult>,
      Parameters<Repository<Task>['insert']>
    >(),
    update: jest.fn<
      Promise<UpdateResult>,
      Parameters<Repository<Task>['update']>
    >(),
  };

  beforeAll(async () => {
    db.exec(`
      CREATE TABLE user (id TEXT PRIMARY KEY, is_active INTEGER);
      CREATE TABLE project_participant (
        project_id TEXT, user_id TEXT, is_active INTEGER,
        PRIMARY KEY (project_id, user_id)
      );
    `);
    const insertUser = db.prepare('INSERT INTO user VALUES (?, ?)');
    const insertParticipant = db.prepare(
      'INSERT INTO project_participant VALUES (?, ?, ?)',
    );
    for (const user of [assignee, removedMember, otherProjectMember]) {
      insertUser.run(user.id, 1);
    }
    insertUser.run(suspendedMember.id, 0);
    for (const user of [assignee, suspendedMember]) {
      insertParticipant.run(project.id, user.id, 1);
    }
    insertParticipant.run(project.id, removedMember.id, 0);
    const otherProjectId = randomUUID();
    insertParticipant.run(otherProjectId, otherProjectMember.id, 1);
    insertParticipant.run(otherProjectId, removedMember.id, 1);

    await dataSource.buildMetadatas();
    jest.spyOn(dataSource, 'createQueryRunner').mockReturnValue(queryRunner);
    jest.spyOn(queryRunner, 'release').mockResolvedValue(undefined);
    findCurrentTask.mockResolvedValue(task);
    query.mockImplementation((sql, parameters = []) => {
      if (['START TRANSACTION', 'COMMIT', 'ROLLBACK'].includes(sql)) {
        db.exec(sql === 'START TRANSACTION' ? 'BEGIN' : sql);
        return Promise.resolve();
      }
      // SQLite runs the lookup. Verify the MySQL lock clause before removing it.
      const lockClause = / (FOR SHARE|LOCK IN SHARE MODE)$/;
      expect(sql).toMatch(lockClause);
      const values = parameters.map((value: unknown) =>
        typeof value === 'boolean' ? Number(value) : value,
      );
      const rows = db.prepare(sql.replace(lockClause, '')).all(...values);
      return Promise.resolve({ raw: rows, records: rows });
    });
    jest
      .spyOn(queryRunner.manager, 'insert')
      .mockImplementation(
        (_entity: unknown, ...args: Parameters<Repository<Task>['insert']>) => {
          expect(queryRunner.isTransactionActive).toBe(true);
          return repository.insert(...args);
        },
      );
    jest
      .spyOn(queryRunner.manager, 'update')
      .mockImplementation(
        (_entity: unknown, ...args: Parameters<Repository<Task>['update']>) => {
          expect(queryRunner.isTransactionActive).toBe(true);
          return repository.update(...args);
        },
      );

    const moduleFixture = await Test.createTestingModule({
      controllers: [TaskController],
      providers: [
        {
          provide: APP_GUARD,
          useValue: {
            canActivate: (context: ExecutionContext) => {
              context.switchToHttp().getRequest<AuthenticatedRequest>().user =
                currentUser;
              return true;
            },
          },
        },
        TaskService,
        TaskFlowService,
        { provide: getRepositoryToken(Task), useValue: repository },
        {
          provide: ProjectService,
          useValue: {
            findEntity: (_user: User, projectId: string) =>
              Promise.resolve(projectId === project.id ? project : null),
          },
        },
      ],
    }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    currentUser = member;
    repository.find.mockResolvedValue([task]);
    repository.findOne.mockResolvedValue(task);
    repository.insert.mockResolvedValue({
      identifiers: [{ id: task.id }],
      generatedMaps: [],
      raw: [],
    });
    repository.update.mockResolvedValue({
      affected: 1,
      generatedMaps: [],
      raw: [],
    });
  });

  afterAll(async () => {
    await app?.close();
    db.close();
  });

  it('passes the verified project to list and detail queries', async () => {
    const list = await request(app.getHttpServer()).get(tasksUrl).expect(200);
    const expectedTask = { id: task.id, assignee, author };
    expect(list.body).toMatchObject({
      items: [expectedTask],
      nextOffset: null,
    });
    expect(repository.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { project: { id: project.id } },
        skip: 0,
        take: 51,
        order: { createdAt: 'DESC', id: 'DESC' },
        relations: ['project', 'assignee', 'author'],
      }),
    );

    const detail = await request(app.getHttpServer()).get(taskUrl).expect(200);
    expect(detail.body).toMatchObject({
      ...expectedTask,
      taskComments: [],
      taskTrackedTime: [],
    });
    expect(repository.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ where: taskScope }),
    );
    expect(repository.findOne.mock.lastCall?.[0].relations).toEqual(
      expect.arrayContaining(['assignee', 'author']),
    );
  });

  it('uses the requested page within the assignee filter and returns the next offset', async () => {
    repository.find.mockResolvedValue([task, { ...task, id: randomUUID() }]);
    const response = await request(app.getHttpServer())
      .get(tasksUrl)
      .query({ offset: 3, limit: 1, assignee: assignee.id })
      .expect(200);
    expect(response.body).toMatchObject({
      items: [{ id: task.id }],
      nextOffset: 4,
    });
    expect(repository.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { project: { id: project.id }, assignee: { id: assignee.id } },
        skip: 3,
        take: 2,
        order: { createdAt: 'DESC', id: 'DESC' },
      }),
    );
  });

  it.each([
    'limit=0',
    'limit=101',
    'limit=1.5',
    'offset=-1',
    'offset=',
    'offset=1&offset=2',
    'limit=1e2',
    'offset=9007199254740992',
  ])('rejects invalid pagination %s', async (query) => {
    await request(app.getHttpServer()).get(`${tasksUrl}?${query}`).expect(400);
    expect(repository.find).not.toHaveBeenCalled();
  });

  it('filters the task list by assignee within the verified project', async () => {
    const response = await request(app.getHttpServer())
      .get(tasksUrl)
      .query({ assignee: assignee.id.toUpperCase() })
      .expect(200);

    expect(response.body).toMatchObject({
      items: [{ id: task.id, assignee }],
      nextOffset: null,
    });
    expect(repository.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { project: { id: project.id }, assignee: { id: assignee.id } },
        relations: ['project', 'assignee', 'author'],
      }),
    );
  });

  it('returns an empty list when no tasks match the assignee', async () => {
    repository.find.mockResolvedValue([]);

    const response = await request(app.getHttpServer())
      .get(tasksUrl)
      .query({ assignee: otherProjectMember.id })
      .expect(200);

    expect(response.body).toEqual({ items: [], nextOffset: null });
  });

  it.each([
    { name: 'empty value', filter: '' },
    { name: 'malformed UUID', filter: 'not-a-uuid' },
    { name: 'multiple UUIDs', filter: [randomUUID(), randomUUID()] },
  ])('rejects an invalid assignee filter with $name', async ({ filter }) => {
    await request(app.getHttpServer())
      .get(tasksUrl)
      .query({ assignee: filter })
      .expect(400);

    expect(repository.find).not.toHaveBeenCalled();
  });

  it.each([
    'status=',
    'status=unknown',
    'status=new&status=delayed',
    'priority=',
    'priority=urgent',
    'priority=low&priority=high',
  ])('rejects invalid task filters %s', async (query) => {
    await request(app.getHttpServer()).get(`${tasksUrl}?${query}`).expect(400);
    expect(repository.find).not.toHaveBeenCalled();
  });

  it('requires project access before applying task filters', async () => {
    await request(app.getHttpServer())
      .get(`/projects/${randomUUID()}/tasks`)
      .query({ assignee: assignee.id, status: 'new', priority: 'high' })
      .expect(404);

    expect(repository.find).not.toHaveBeenCalled();
  });

  it('returns 404 for a task absent from the project-scoped lookup', async () => {
    currentUser = owner;
    repository.findOne.mockResolvedValue(null);
    const server = request(app.getHttpServer());

    await server.get(taskUrl).expect(404);
    await server.put(taskUrl).send(changes).expect(404);
    await server
      .patch(`${taskUrl}/status`)
      .send({ newStatus: TaskStatusType.inWork })
      .expect(404);

    expect(repository.findOne).toHaveBeenCalledTimes(3);
    expect(findRecords).not.toHaveBeenCalled();
    for (const [options] of repository.findOne.mock.calls) {
      expect(options.where).toEqual(taskScope);
    }
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('creates tasks for the project owner using the verified project and authenticated author', async () => {
    currentUser = owner;
    await request(app.getHttpServer())
      .post(tasksUrl)
      .send({ ...changes, author: member.id, project: randomUUID() })
      .expect(201, { id: task.id });

    expect(repository.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        project: { id: project.id },
        author: { id: owner.id },
        assignee: { id: assignee.id },
      }),
    );
    expect(query).toHaveBeenLastCalledWith('COMMIT');
  });

  it('normalizes the assignee UUID before assigning a task', async () => {
    currentUser = owner;
    await request(app.getHttpServer())
      .post(tasksUrl)
      .send({ ...changes, assignee: assignee.id.toUpperCase() })
      .expect(201);

    expect(repository.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        assignee: { id: assignee.id },
      }),
    );
  });

  it.each([
    ['assignee from another project', otherProjectMember.id],
    ['removed assignee', removedMember.id],
    ['assignee with a suspended account', suspendedMember.id],
    ['unknown assignee', randomUUID()],
  ])('rejects a task with an invalid assignment: %s', async (_, assigneeId) => {
    currentUser = owner;
    const server = request(app.getHttpServer());

    await server
      .post(tasksUrl)
      .send({ ...changes, assignee: assigneeId })
      .expect(400);
    expect(repository.insert).not.toHaveBeenCalled();
    expect(query).toHaveBeenLastCalledWith('ROLLBACK');

    await server
      .put(taskUrl)
      .send({ ...changes, assignee: assigneeId })
      .expect(400);
    expect(repository.update).not.toHaveBeenCalled();
    expect(query).toHaveBeenLastCalledWith('ROLLBACK');
  });

  it.each([removedMember, suspendedMember])(
    'preserves the former assignee when editing a completed task',
    async (former) => {
      currentUser = owner;
      repository.findOne.mockResolvedValue({
        ...task,
        assignee: former,
        status: TaskStatusType.completed,
      });
      await request(app.getHttpServer())
        .put(taskUrl)
        .send({ ...changes, assignee: former.id, description: 'Updated notes' })
        .expect(204);
      expect(repository.update).toHaveBeenCalledWith(
        { ...taskScope, assignee: { id: former.id } },
        expect.objectContaining({ description: 'Updated notes' }),
      );
      expect(repository.update.mock.lastCall?.[1]).not.toHaveProperty(
        'assignee',
      );
    },
  );

  it('lets the task author edit fields within the project', async () => {
    currentUser = author;
    await request(app.getHttpServer())
      .put(taskUrl)
      .send({ ...changes, status: TaskStatusType.inWork })
      .expect(204);

    expect(repository.update).toHaveBeenCalledWith(
      editScope,
      expect.objectContaining({ name: changes.name }),
    );
    expect(repository.update.mock.lastCall?.[1]).not.toHaveProperty('status');
  });

  it('converts task dates to Date objects and accepts an equal start and end', async () => {
    currentUser = owner;
    const timeStart = '2026-12-03T10:00:00Z';
    const timeEnd = '2026-12-03T10:00:00.000Z';
    const payload = { ...changes, timeStart, timeEnd };
    const dates = {
      timeStart: new Date(timeStart),
      timeEnd: new Date(timeEnd),
    };
    const server = request(app.getHttpServer());

    await server.post(tasksUrl).send(payload).expect(201);
    expect(repository.insert).toHaveBeenCalledWith(
      expect.objectContaining(dates),
    );

    const edited = await server.put(taskUrl).send(payload).expect(204);
    expect(edited.text).toBe('');
    expect(repository.update).toHaveBeenCalledWith(
      editScope,
      expect.objectContaining(dates),
    );
  });

  it.each([
    { timeStart: '' },
    { timeStart: '2026-02-29T10:00:00Z' },
    { timeEnd: 'abcdefghijklmnopqrs' },
    { timeEnd: '2026-12-03T24:00:00Z' },
    { timeStart: '2026-12-03T11:00:00Z', timeEnd: '2026-12-03T10:00:00Z' },
  ])(
    'rejects invalid schedules on creation and update: %j',
    async (schedule) => {
      currentUser = owner;
      const server = request(app.getHttpServer());
      const payload = { ...changes, ...schedule };

      await server.post(tasksUrl).send(payload).expect(400);
      await server.put(taskUrl).send(payload).expect(400);
      expect(repository.insert).not.toHaveBeenCalled();
      expect(repository.update).not.toHaveBeenCalled();
    },
  );

  it('validates a one-sided change against the saved schedule and can clear a bound', async () => {
    currentUser = author;
    const timeStart = '2026-12-03T10:00:00Z';
    const timeEnd = '2026-12-03T11:00:00Z';
    repository.findOne.mockResolvedValue({
      ...task,
      timeStart: new Date(timeStart),
      timeEnd: new Date(timeEnd),
    });
    const server = request(app.getHttpServer());

    await server
      .put(taskUrl)
      .send({ ...changes, timeStart: '2026-12-03T12:00:00Z' })
      .expect(400);
    await server
      .put(taskUrl)
      .send({ ...changes, timeEnd: '2026-12-03T09:00:00Z' })
      .expect(400);
    expect(repository.update).not.toHaveBeenCalled();

    await server
      .put(taskUrl)
      .send({ ...changes, timeEnd: null })
      .expect(204);
    expect(repository.update).toHaveBeenCalledWith(
      editScope,
      expect.objectContaining({ timeStart: undefined, timeEnd: null }),
    );
  });

  it('guards the saved opposite bound in the SQL for a one-sided schedule change', async () => {
    currentUser = author;
    const timeStart = '2026-12-03T10:00:00Z';
    repository.update.mockResolvedValue({
      affected: 0,
      generatedMaps: [],
      raw: [],
    });

    await request(app.getHttpServer())
      .put(taskUrl)
      .send({ ...changes, timeStart })
      .expect(409);

    const write = repository.update.mock.lastCall;
    assert(write, 'Expected the task update to be attempted');
    const [scope, fields] = write;
    assert(typeof scope === 'object' && 'id' in scope);
    const [sql, parameters] = dataSource
      .createQueryBuilder()
      .update(Task)
      .set(fields)
      .where(scope)
      .getQueryAndParameters();
    expect(sql).toContain('(`time_end` IS NULL OR `time_end` >= ?)');
    expect(parameters).toContainEqual(new Date(timeStart));
  });

  it('returns 404 and rolls back when the task edit matches no row', async () => {
    currentUser = author;
    findCurrentTask.mockResolvedValueOnce(null);
    repository.update.mockResolvedValue({
      affected: 0,
      generatedMaps: [],
      raw: [],
    });

    await request(app.getHttpServer()).put(taskUrl).send(changes).expect(404);

    expect(repository.update).toHaveBeenCalledWith(
      editScope,
      expect.objectContaining({ name: changes.name }),
    );
    expect(query).toHaveBeenLastCalledWith('ROLLBACK');
  });

  it.each([
    {
      role: 'administrator',
      user: admin,
      allowed: ['create', 'edit', 'execute', 'return'],
    },
    {
      role: 'project owner',
      user: owner,
      allowed: ['create', 'edit', 'execute', 'return'],
    },
    { role: 'author', user: author, allowed: ['edit'] },
    { role: 'assignee', user: assignee, allowed: ['execute'] },
    { role: 'project member', user: member, allowed: [] },
  ])('enforces task permissions for the $role', async ({ user, allowed }) => {
    currentUser = user;
    const server = request(app.getHttpServer());

    const canCreate = allowed.includes('create');
    await server
      .post(tasksUrl)
      .send(changes)
      .expect(canCreate ? 201 : 403);
    expect(repository.insert).toHaveBeenCalledTimes(canCreate ? 1 : 0);

    const canEdit = allowed.includes('edit');
    await server
      .put(taskUrl)
      .send(changes)
      .expect(canEdit ? 204 : 403);
    expect(repository.update).toHaveBeenCalledTimes(canEdit ? 1 : 0);

    const transitions = [
      [TaskStatusType.new, TaskStatusType.inWork, 'execute'],
      [TaskStatusType.inWork, TaskStatusType.completed, 'execute'],
      [TaskStatusType.inWork, TaskStatusType.delayed, 'execute'],
      [TaskStatusType.new, TaskStatusType.rejected, 'execute'],
      [TaskStatusType.completed, TaskStatusType.returned, 'return'],
    ] as const;
    for (const [status, newStatus, permission] of transitions) {
      repository.findOne.mockResolvedValueOnce({ ...task, status });
      repository.update.mockClear();
      const canChangeStatus = allowed.includes(permission);

      await server
        .patch(`${taskUrl}/status`)
        .send({ newStatus })
        .expect(canChangeStatus ? 204 : 403);

      expect(repository.update).toHaveBeenCalledTimes(canChangeStatus ? 1 : 0);
    }
  });

  it.each([
    { role: 'administrator', user: admin, newStatus: TaskStatusType.completed },
    { role: 'assignee', user: assignee, newStatus: TaskStatusType.completed },
    { role: 'project owner', user: owner, newStatus: TaskStatusType.returned },
  ])(
    'rejects invalid status transitions for the $role',
    async ({ user, newStatus }) => {
      currentUser = user;
      await request(app.getHttpServer())
        .patch(`${taskUrl}/status`)
        .send({ newStatus })
        .expect(409, {
          statusCode: 409,
          error: 'Conflict',
          message: `Cannot change task status from new to ${newStatus}`,
        });

      expect(repository.update).not.toHaveBeenCalled();
    },
  );

  it('tracks dates across pauses, return and recompletion', async () => {
    const current = Object.assign(new Task(), task, {
      startedAt: null,
      executedAt: null,
    });
    repository.findOne.mockResolvedValue(current);
    const transition = async (newStatus: TaskStatusType) => {
      const response = await request(app.getHttpServer())
        .patch(`${taskUrl}/status`)
        .send({ newStatus })
        .expect(204);
      expect(response.text).toBe('');
      Object.assign(current, repository.update.mock.lastCall?.[1]);
      expect(current.status).toBe(newStatus);
    };

    currentUser = assignee;
    await transition(TaskStatusType.delayed);
    expect(current).toMatchObject({ startedAt: null, executedAt: null });
    await transition(TaskStatusType.inWork);
    const firstStart = current.startedAt;
    expect(firstStart).toBeInstanceOf(Date);
    expect(current.executedAt).toBeNull();
    await transition(TaskStatusType.delayed);
    expect(current).toMatchObject({ startedAt: firstStart, executedAt: null });
    await transition(TaskStatusType.inWork);
    expect(current.startedAt).toBe(firstStart);
    await transition(TaskStatusType.completed);
    expect(current.startedAt).toBe(firstStart);
    const firstCompletion = current.executedAt;
    expect(firstCompletion).toBeInstanceOf(Date);

    currentUser = owner;
    await transition(TaskStatusType.returned);
    expect(current).toMatchObject({ startedAt: null, executedAt: null });
    currentUser = assignee;
    await transition(TaskStatusType.inWork);
    expect(current.startedAt).toBeInstanceOf(Date);
    expect(current.startedAt).not.toBe(firstStart);
    expect(current.executedAt).toBeNull();
    await transition(TaskStatusType.completed);
    expect(current.executedAt).toBeInstanceOf(Date);
    expect(current.executedAt).not.toBe(firstCompletion);
  });

  it('restarts a previously returned task with dates from the old cycle', async () => {
    currentUser = assignee;
    const startedAt = new Date('2025-01-01T10:00:00Z');
    repository.findOne.mockResolvedValueOnce({
      ...task,
      status: TaskStatusType.returned,
      startedAt,
      executedAt: new Date('2025-01-01T12:00:00Z'),
    });

    await request(app.getHttpServer())
      .patch(`${taskUrl}/status`)
      .send({ newStatus: TaskStatusType.inWork })
      .expect(204);

    const update = repository.update.mock.lastCall?.[1];
    expect(update?.startedAt).toBeInstanceOf(Date);
    expect(update?.startedAt).not.toEqual(startedAt);
    expect(update?.executedAt).toBeNull();
  });

  it('rejects unknown task statuses before writing', async () => {
    currentUser = owner;
    await request(app.getHttpServer())
      .patch(`${taskUrl}/status`)
      .send({ newStatus: 'unknown' })
      .expect(400);

    expect(repository.update).not.toHaveBeenCalled();
  });

  it('checks the assignee and current status when updating the task', async () => {
    currentUser = assignee;
    await request(app.getHttpServer())
      .patch(`${taskUrl}/status`)
      .send({ newStatus: TaskStatusType.inWork })
      .expect(204);

    expect(repository.update).toHaveBeenCalledWith(
      { ...taskScope, status: task.status, assignee: { id: assignee.id } },
      expect.objectContaining({ status: TaskStatusType.inWork }),
    );
  });

  it.each([
    { scenario: 'is gone', taskAfterUpdate: null, httpStatus: 404 },
    {
      scenario: 'has a different status',
      taskAfterUpdate: { ...task, status: TaskStatusType.delayed },
      httpStatus: 409,
    },
  ])(
    'reports a failed status update when the task $scenario',
    async ({ taskAfterUpdate, httpStatus }) => {
      currentUser = assignee;
      repository.findOne
        .mockResolvedValueOnce(task)
        .mockResolvedValueOnce(taskAfterUpdate);
      repository.update.mockResolvedValue({
        affected: 0,
        generatedMaps: [],
        raw: [],
      });

      await request(app.getHttpServer())
        .patch(`${taskUrl}/status`)
        .send({ newStatus: TaskStatusType.inWork })
        .expect(httpStatus);

      expect(repository.findOne).toHaveBeenLastCalledWith(
        expect.objectContaining({ where: taskScope }),
      );
    },
  );
});
