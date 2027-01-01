import {
  ClassSerializerInterceptor,
  ExecutionContext,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { escape } from 'mysql2';
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import request from 'supertest';
import { DataSource } from 'typeorm';
import type { AuthenticatedRequest } from '../src/core/interfaces/request.interface';
import { createDatabaseOptions } from '../src/database/database-options';
import { ProjectParticipantController } from '../src/modules/project-participant/project-participant.controller';
import { ProjectParticipantService } from '../src/modules/project-participant/project-participant.service';
import { ProjectParticipant } from '../src/modules/project-participant/project-participant.entity';
import { ProjectController } from '../src/modules/project/project.controller';
import { Project } from '../src/modules/project/project.entity';
import { ProjectService } from '../src/modules/project/project.service';
import { TaskComment } from '../src/modules/task-comment/task-comment.entity';
import { TaskCommentController } from '../src/modules/task-comment/task-comment.controller';
import { TaskCommentService } from '../src/modules/task-comment/task-comment.service';
import { TaskTimeEntry } from '../src/modules/task-time-entry/task-time-entry.entity';
import { TaskTimeEntryController } from '../src/modules/task-time-entry/task-time-entry.controller';
import { TaskTimeEntryService } from '../src/modules/task-time-entry/task-time-entry.service';
import { TaskController } from '../src/modules/task/task.controller';
import { Task } from '../src/modules/task/task.entity';
import { TaskFlowService } from '../src/modules/task/task-flow.service';
import { TaskService } from '../src/modules/task/task.service';
import { UserController } from '../src/modules/user/user.controller';
import { User, UserRole } from '../src/modules/user/user.entity';
import { UserService } from '../src/modules/user/user.service';

class ProjectTestDataSource extends DataSource {
  public override buildMetadatas(): Promise<void> {
    return super.buildMetadatas();
  }
}

// The project builds with Node 20 typings and runs on Node 24.
const { DatabaseSync } = jest.requireActual<{
  DatabaseSync: new (path: string) => {
    exec(sql: string): void;
    prepare(sql: string): {
      run(...values: unknown[]): { changes: number };
      all(...values: unknown[]): object[];
    };
    close(): void;
  };
}>('node:sqlite');

describe('Project access (e2e)', () => {
  let app: INestApplication<Server>;
  const db = new DatabaseSync(':memory:');
  const newUser = (role: UserRole) =>
    Object.assign(new User(), { id: randomUUID(), role, isActive: true });
  const member = newUser(UserRole.user);
  const otherMember = newUser(UserRole.user);
  const assignee = newUser(UserRole.user);
  const suspendedUser = newUser(UserRole.user);
  const admin = newUser(UserRole.admin);
  let currentUser = member;
  const memberProject = randomUUID();
  const removedFromProject = randomUUID();
  const otherProject = randomUUID();
  const suspendedProject = randomUUID();
  const visibleTask = randomUUID();
  const visibleTime = randomUUID();
  const visibleComment = randomUUID();
  const phone = '+79991234567';
  const rowCounts: number[] = [];

  beforeAll(async () => {
    db.exec(`
      CREATE TABLE user (
        id TEXT PRIMARY KEY, is_active INTEGER, role TEXT, email TEXT,
        token_version INTEGER NOT NULL DEFAULT 0,
        password TEXT, first_name TEXT, middle_name TEXT, last_name TEXT,
        birth_date TEXT, number TEXT, description TEXT, created TEXT, updated TEXT
      );
      CREATE TABLE project (
        id TEXT PRIMARY KEY, is_active INTEGER, owner_id TEXT, name TEXT,
        description TEXT, created TEXT, updated TEXT
      );
      CREATE TABLE project_participant (
        project_id TEXT, user_id TEXT, is_active INTEGER,
        created TEXT, updated TEXT,
        PRIMARY KEY (project_id, user_id)
      );
      CREATE TABLE task (
        id TEXT PRIMARY KEY, projectId TEXT, assigneeId TEXT,
        authorId TEXT, name TEXT, priority TEXT, status TEXT,
        estimated_time INTEGER, description TEXT, time_start TEXT, time_end TEXT,
        started_at TEXT, executed_at TEXT, created_at TEXT, updated_at TEXT
      );
      CREATE TABLE task_time (
        id TEXT PRIMARY KEY, taskId TEXT, authorId TEXT,
        date TEXT DEFAULT '2025-01-02T00:00:00.000Z',
        time_spent INTEGER, change_reason TEXT, created_at TEXT, updated_at TEXT
      );
      CREATE TABLE task_comment (
        id TEXT PRIMARY KEY, taskId TEXT, authorId TEXT, text TEXT,
        change_reason TEXT, created_at TEXT, updated_at TEXT
      );
    `);
    const insertUser = db.prepare(
      `INSERT INTO user (id, is_active, role, number, password, first_name, last_name)
       VALUES (?, ?, ?, ?, ?, 'Ada', 'Lovelace')`,
    );
    for (const user of [member, otherMember, suspendedUser, admin, assignee]) {
      insertUser.run(
        user.id,
        Number(user !== suspendedUser),
        user.role,
        phone,
        'password-hash',
      );
    }

    const insertProject = db.prepare(
      'INSERT INTO project (id, is_active, owner_id) VALUES (?, ?, ?)',
    );
    for (const projectId of [memberProject, removedFromProject, otherProject]) {
      insertProject.run(projectId, 1, admin.id);
    }
    insertProject.run(suspendedProject, 0, admin.id);

    const insertParticipant = db.prepare(
      'INSERT INTO project_participant (project_id, user_id, is_active) VALUES (?, ?, ?)',
    );
    insertParticipant.run(memberProject, member.id, 1);
    insertParticipant.run(memberProject, otherMember.id, 1);
    insertParticipant.run(memberProject, suspendedUser.id, 1);
    insertParticipant.run(removedFromProject, member.id, 0);
    insertParticipant.run(otherProject, admin.id, 1);
    insertParticipant.run(suspendedProject, member.id, 1);

    const insertTask = db.prepare(
      'INSERT INTO task (id, projectId) VALUES (?, ?)',
    );
    const insertTime = db.prepare(
      'INSERT INTO task_time (id, taskId, authorId, time_spent) VALUES (?, ?, ?, ?)',
    );
    insertTask.run(visibleTask, memberProject);
    db.prepare('UPDATE task SET authorId = ?, assigneeId = ? WHERE id = ?').run(
      admin.id,
      otherMember.id,
      visibleTask,
    );
    db.prepare(
      'INSERT INTO task_comment (id, taskId, authorId) VALUES (?, ?, ?)',
    ).run(visibleComment, visibleTask, otherMember.id);
    insertTime.run(visibleTime, visibleTask, member.id, 15);
    insertTime.run(randomUUID(), visibleTask, otherMember.id, 30);
    insertTime.run(randomUUID(), visibleTask, suspendedUser.id, 45);
    for (const projectId of [
      removedFromProject,
      otherProject,
      suspendedProject,
    ]) {
      const taskId = randomUUID();
      insertTask.run(taskId, projectId);
      insertTime.run(randomUUID(), taskId, member.id, 15);
    }

    const options = createDatabaseOptions();
    const dataSource = new ProjectTestDataSource({
      ...options,
      database: 'main',
    });
    await dataSource.buildMetadatas();
    const queryRunner = dataSource.createQueryRunner();
    jest.spyOn(dataSource, 'createQueryRunner').mockReturnValue(queryRunner);
    jest.spyOn(queryRunner, 'connect').mockResolvedValue(undefined);
    jest.spyOn(queryRunner, 'release').mockResolvedValue(undefined);

    const projectRepository = queryRunner.manager.getRepository(Project);
    jest.spyOn(projectRepository, 'insert').mockImplementation((project) => {
      assert(!Array.isArray(project) && typeof project.name === 'string');
      const { name, owner } = project;
      assert(typeof owner === 'object' && typeof owner.id === 'string');
      const id = randomUUID();
      db.prepare(
        'INSERT INTO project (id, is_active, owner_id, name) VALUES (?, 1, ?, ?)',
      ).run(id, owner.id, name);
      return Promise.resolve({
        identifiers: [{ id }],
        generatedMaps: [],
        raw: [],
      });
    });
    // Execute the MySQL driver's queries against the in-memory fixtures.
    jest
      .spyOn(queryRunner, 'query')
      .mockImplementation((sql, parameters = []) => {
        if (
          sql === 'START TRANSACTION' ||
          sql === 'COMMIT' ||
          sql === 'ROLLBACK'
        ) {
          db.exec(sql === 'START TRANSACTION' ? 'BEGIN' : sql);
          return Promise.resolve();
        }
        const values = parameters.map((value: unknown) => {
          if (value instanceof Date) {
            // Use mysql2's wire value, tagged as UTC for SQLite's text columns.
            const datetime = escape(value, false, options.timezone).slice(
              1,
              -1,
            );
            return datetime.replace(' ', 'T') + 'Z';
          }
          return typeof value === 'boolean' ? Number(value) : value;
        });
        // SQLite executes the lookup without MySQL's shared lock clause.
        const statement = db.prepare(
          sql
            .replace(/ (LOCK IN SHARE MODE|FOR SHARE|FOR UPDATE)$/, '')
            .replace(/\bDEFAULT\b/g, 'CURRENT_TIMESTAMP'),
        );
        if (sql.startsWith('UPDATE ') || sql.startsWith('INSERT ')) {
          const { changes } = statement.run(...values);
          return Promise.resolve({ affected: changes });
        }
        const rows = statement.all(...values);
        rowCounts.push(rows.length);
        return Promise.resolve({ raw: rows, records: rows });
      });

    const moduleFixture = await Test.createTestingModule({
      controllers: [
        ProjectController,
        ProjectParticipantController,
        UserController,
        TaskController,
        TaskCommentController,
        TaskTimeEntryController,
      ],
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
        ProjectService,
        ProjectParticipantService,
        UserService,
        TaskService,
        TaskFlowService,
        TaskCommentService,
        TaskTimeEntryService,
        { provide: DataSource, useValue: dataSource },
        {
          provide: getRepositoryToken(Project),
          useValue: projectRepository,
        },
        {
          provide: getRepositoryToken(ProjectParticipant),
          useValue: queryRunner.manager.getRepository(ProjectParticipant),
        },
        {
          provide: getRepositoryToken(User),
          useValue: queryRunner.manager.getRepository(User),
        },
        {
          provide: getRepositoryToken(Task),
          useValue: queryRunner.manager.getRepository(Task),
        },
        {
          provide: getRepositoryToken(TaskComment),
          useValue: queryRunner.manager.getRepository(TaskComment),
        },
        {
          provide: getRepositoryToken(TaskTimeEntry),
          useValue: queryRunner.manager.getRepository(TaskTimeEntry),
        },
      ],
    }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ transform: true, whitelist: true }),
    );
    app.useGlobalInterceptors(
      new ClassSerializerInterceptor(app.get(Reflector)),
    );
    await app.init();
  });

  beforeEach(() => {
    currentUser = member;
  });

  afterAll(async () => {
    await app?.close();
    db.close();
  });

  it('lists only active projects with active membership for the current user', async () => {
    const response = await request(app.getHttpServer())
      .get('/projects')
      .expect(200);

    expect(response.body).toMatchObject({
      items: [{ id: memberProject }],
      nextOffset: null,
    });
  });

  it('orders users and projects by newest creation date and breaks ties by ID', async () => {
    currentUser = admin;
    const server = request(app.getHttpServer());
    const created = '2025-01-02T00:00:00.000Z';
    db.prepare('UPDATE user SET created = ? WHERE id IN (?, ?)').run(
      created,
      member.id,
      admin.id,
    );
    db.prepare('UPDATE project SET created = ? WHERE id IN (?, ?)').run(
      created,
      memberProject,
      otherProject,
    );

    for (const [url, ids] of [
      ['/users', [member.id, admin.id]],
      ['/projects', [memberProject, otherProject]],
    ] as const) {
      const response = await server.get(url).query({ limit: 2 }).expect(200);
      expect(response.body).toMatchObject({
        items: [...ids].sort().map((id) => ({ id })),
        nextOffset: 2,
      });
    }
  });

  it('paginates visible projects and active participants and validates page limits', async () => {
    const server = request(app.getHttpServer());
    const url = `/projects/${memberProject}/participants`;
    for (const list of ['/projects', '/users', url]) {
      if (list === '/users') currentUser = admin;
      await server.get(list).query({ limit: 0 }).expect(400);
      currentUser = member;
    }
    await server
      .get('/projects')
      .query({ offset: 1 })
      .expect(200, { items: [], nextOffset: null });
    const ids = [member.id, otherMember.id].sort();
    const first = await server.get(url).query({ limit: 1 }).expect(200);
    expect(first.body).toMatchObject({
      items: [{ id: ids[0] }],
      nextOffset: 1,
    });
    const last = await server
      .get(url)
      .query({ limit: 1, offset: 1 })
      .expect(200);
    expect(last.body).toMatchObject({
      items: [{ id: ids[1] }],
      nextOffset: null,
    });
  });

  it.each([
    [0, 0],
    [1, 10],
    [100, 100],
  ])(
    'loads %i comments and %i time entries without multiplying rows',
    async (comments, entries) => {
      const taskId = randomUUID();
      const url = `/projects/${memberProject}/tasks/${taskId}`;
      const insertComment = db.prepare(
        'INSERT INTO task_comment (id, taskId, authorId) VALUES (?, ?, ?)',
      );
      const insertTime = db.prepare(
        'INSERT INTO task_time (id, taskId, authorId, time_spent) VALUES (?, ?, ?, 15)',
      );
      db.exec('BEGIN');
      try {
        db.prepare(
          'INSERT INTO task (id, projectId, authorId, assigneeId) VALUES (?, ?, ?, ?)',
        ).run(taskId, memberProject, admin.id, assignee.id);
        const authors = Array.from({ length: entries }, () => {
          const authorId = randomUUID();
          db.prepare(
            "INSERT INTO user (id, first_name, last_name) VALUES (?, 'Ada', 'Lovelace')",
          ).run(authorId);
          return { id: authorId, firstName: 'Ada', lastName: 'Lovelace' };
        });
        const expectedComments = authors.slice(0, comments).map((author) => {
          const id = randomUUID();
          insertComment.run(id, taskId, author.id);
          return { id, author };
        });
        const expectedEntries = authors.map((author) => {
          const id = randomUUID();
          insertTime.run(id, taskId, author.id);
          return { id, author };
        });

        rowCounts.length = 0;
        const response = await request(app.getHttpServer())
          .get(url)
          .expect(200);
        expect(rowCounts).toEqual([1, 1, 1, comments, entries]);
        const body: unknown = response.body;
        assert(body && typeof body === 'object');
        assert('taskComments' in body && 'taskTrackedTime' in body);
        expect(body.taskComments).toHaveLength(comments);
        expect(body.taskTrackedTime).toHaveLength(entries);
        for (const comment of expectedComments) {
          expect(body.taskComments).toContainEqual(
            expect.objectContaining(comment),
          );
        }
        for (const entry of expectedEntries) {
          expect(body.taskTrackedTime).toContainEqual(
            expect.objectContaining(entry),
          );
        }
      } finally {
        db.exec('ROLLBACK');
      }
    },
  );

  it('pages tasks with equal creation dates by descending ID', async () => {
    const server = request(app.getHttpServer());
    const url = `/projects/${memberProject}/tasks`;
    const ids = Array.from({ length: 65 }, () => randomUUID());
    const insert = db.prepare(
      "INSERT INTO task (id, projectId, created_at, status) VALUES (?, ?, ?, 'new')",
    );
    db.exec('BEGIN');
    try {
      for (const id of ids) {
        insert.run(id, memberProject, '2026-01-01 12:00:00');
      }
      const expected = ids.sort().reverse();
      let offset = 0;
      for (const nextOffset of [30, 60, null]) {
        const response = await server
          .get(url)
          .query({ offset, limit: 30, status: 'new' })
          .expect(200);
        expect(response.body).toMatchObject({
          items: expected.slice(offset, offset + 30).map((id) => ({ id })),
          nextOffset,
        });
        offset += 30;
      }
    } finally {
      db.exec('ROLLBACK');
    }
  });

  it('combines task filters within the project before sorting and paging', async () => {
    const server = request(app.getHttpServer());
    const url = `/projects/${memberProject}/tasks`;
    const filters = {
      assignee: otherMember.id,
      status: 'in_work',
      priority: 'high',
    };
    const insert = db.prepare(
      'INSERT INTO task (id, projectId, assigneeId, status, priority, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    );
    const newest = randomUUID();
    const oldest = randomUUID();
    db.exec('BEGIN');
    try {
      const { assignee, status, priority } = filters;
      insert.run(
        oldest,
        memberProject,
        assignee,
        status,
        priority,
        '2026-01-01',
      );
      insert.run(
        newest,
        memberProject,
        assignee,
        status,
        priority,
        '2026-01-02',
      );
      const later = '2026-01-03';
      insert.run(randomUUID(), otherProject, assignee, status, priority, later);
      insert.run(
        randomUUID(),
        memberProject,
        member.id,
        status,
        priority,
        later,
      );
      insert.run(randomUUID(), memberProject, assignee, 'new', priority, later);
      insert.run(randomUUID(), memberProject, assignee, status, 'low', later);

      const first = await server
        .get(url)
        .query({ ...filters, limit: 1 })
        .expect(200);
      expect(first.body).toMatchObject({
        items: [{ id: newest }],
        nextOffset: 1,
      });
      const last = await server
        .get(url)
        .query({ ...filters, offset: 1, limit: 1 })
        .expect(200);
      expect(last.body).toMatchObject({
        items: [{ id: oldest }],
        nextOffset: null,
      });
      await server
        .get(url)
        .query({ ...filters, status: 'rejected' })
        .expect(200, { items: [], nextOffset: null });
    } finally {
      db.exec('ROLLBACK');
    }
  });

  it('shows only current cycle dates for tasks returned before the fix', async () => {
    const server = request(app.getHttpServer());
    const tasksUrl = `/projects/${memberProject}/tasks`;
    const setStatus = db.prepare('UPDATE task SET status = ? WHERE id = ?');
    db.exec('BEGIN');
    try {
      db.prepare(
        'UPDATE task SET started_at = ?, executed_at = ? WHERE id = ?',
      ).run('2025-01-02 10:00:00', '2025-01-01 12:00:00', visibleTask);
      setStatus.run('in_work', visibleTask);
      const task = await server.get(`${tasksUrl}/${visibleTask}`).expect(200);
      expect(task.body).toMatchObject({ executedAt: null });
      expect(task.body).toHaveProperty('startedAt', expect.any(String));

      setStatus.run('returned', visibleTask);
      const list = await server.get(tasksUrl).expect(200);
      expect(list.body).toMatchObject({
        items: [{ id: visibleTask, startedAt: null, executedAt: null }],
        nextOffset: null,
      });
      const report = await server
        .get(`/users/${member.id}/tracked-time`)
        .expect(200);
      expect(report.body).toMatchObject([
        { id: visibleTask, startedAt: null, executedAt: null },
        {
          taskTrackedTime: [
            { timeSpent: 15 },
            { timeSpent: 15 },
            { timeSpent: 15 },
          ],
        },
      ]);

      db.prepare(
        "UPDATE task SET status = 'completed', executed_at = ? WHERE id = ?",
      ).run('2025-01-02 12:00:00', visibleTask);
      const completed = await server
        .get(`${tasksUrl}/${visibleTask}`)
        .expect(200);
      expect(completed.body).toHaveProperty('executedAt', expect.any(String));
    } finally {
      db.exec('ROLLBACK');
    }
  });

  it('pages time entries in stable ID order within the requested task', async () => {
    const url = `/projects/${memberProject}/tasks/${visibleTask}/time-entries`;
    const server = request(app.getHttpServer());
    const first = await server.get(url).query({ limit: 2 }).expect(200);
    const last = await server
      .get(url)
      .query({ limit: 2, offset: 2 })
      .expect(200);
    const expected = db
      .prepare('SELECT id FROM task_time WHERE taskId = ? ORDER BY id')
      .all(visibleTask);
    expect(first.body).toMatchObject({
      items: expected.slice(0, 2),
      nextOffset: 2,
    });
    expect(last.body).toMatchObject({
      items: expected.slice(2),
      nextOffset: null,
    });
  });

  it('returns only public user fields in project and task responses', async () => {
    const server = request(app.getHttpServer());
    const summary = (user: User) => ({
      id: user.id,
      firstName: 'Ada',
      lastName: 'Lovelace',
    });
    const projects = await server.get('/projects').expect(200);
    expect(projects.body).toHaveProperty('items.0.owner', summary(admin));
    const project = await server.get(`/projects/${memberProject}`).expect(200);
    expect(project.body).toHaveProperty('owner', summary(admin));

    const tasksUrl = `/projects/${memberProject}/tasks`;
    const taskUrl = `${tasksUrl}/${visibleTask}`;
    const tasks = await server.get(tasksUrl).expect(200);
    expect(tasks.body).toHaveProperty('items.0.assignee', summary(otherMember));
    expect(tasks.body).toHaveProperty('items.0.author', summary(admin));
    const task = await server.get(taskUrl).expect(200);
    expect(task.body).toHaveProperty('assignee', summary(otherMember));
    expect(task.body).toHaveProperty('author', summary(admin));
    expect(task.body).toHaveProperty(
      'taskComments.0.author',
      summary(otherMember),
    );
    expect(task.body).toHaveProperty(
      'taskTrackedTime',
      expect.arrayContaining([
        expect.objectContaining({ id: visibleTime, author: summary(member) }),
      ]),
    );

    for (const [resource, id, author] of [
      ['comments', visibleComment, otherMember],
      ['time-entries', visibleTime, member],
    ] as const) {
      const record = await server
        .get(`${taskUrl}/${resource}/${id}`)
        .expect(200);
      expect(record.body).toHaveProperty('author', summary(author));
      const records = await server.get(`${taskUrl}/${resource}`).expect(200);
      expect(records.body).toHaveProperty(
        'items',
        expect.arrayContaining([
          expect.objectContaining({ id, author: summary(author) }),
        ]),
      );
    }
  });

  it.each([
    ['an active member', memberProject, 200],
    ['a removed member', removedFromProject, 404],
    ['a non-member', otherProject, 404],
    ['a member of a suspended project', suspendedProject, 404],
  ] as const)('checks access for %s', async (_scenario, projectId, status) => {
    const server = request(app.getHttpServer());
    await server.get(`/projects/${projectId}`).expect(status);
    await server.get(`/projects/${projectId}/participants`).expect(status);
  });

  function createdId(body: unknown): string {
    assert(body && typeof body === 'object' && 'id' in body);
    assert(typeof body.id === 'string');
    expect(body).toEqual({ id: body.id });
    return body.id;
  }

  it('grants and immediately revokes access to a newly created project', async () => {
    currentUser = admin;
    const server = request(app.getHttpServer());
    const name = 'Membership lifecycle';
    const created = await server.post('/projects').send({ name }).expect(201);
    const projectUrl = `/projects/${createdId(created.body)}`;
    const participantsUrl = `${projectUrl}/participants`;
    const membership = { userIds: [member.id] };

    currentUser = member;
    await server.get(projectUrl).expect(404);

    currentUser = admin;
    await server.post(participantsUrl).send(membership).expect(204, '');

    currentUser = member;
    const project = await server.get(projectUrl).expect(200);
    expect(project.body).toHaveProperty('name', name);
    const participants = await server.get(participantsUrl).expect(200);
    expect(participants.body).toHaveProperty('items.0.id', member.id);

    currentUser = admin;
    await server.delete(participantsUrl).send(membership).expect(204, '');

    currentUser = member;
    await server.get(projectUrl).expect(404);
    await server.get(participantsUrl).expect(404);
  });

  const utcTimestamp: unknown = expect.stringMatching(/\.\d{3}Z$/);

  function creationTime(body: unknown): string {
    assert(body && typeof body === 'object' && 'createdAt' in body);
    assert(typeof body.createdAt === 'string');
    expect(body.createdAt).toEqual(utcTimestamp);
    return body.createdAt;
  }

  it('preserves UTC milliseconds across midnight and clears only the requested bound', async () => {
    const metadata = app.get(DataSource).getMetadata(Task);
    for (const field of ['timeStart', 'timeEnd']) {
      expect(metadata.findColumnWithPropertyName(field)?.precision).toBe(3);
    }
    currentUser = admin;
    const server = request(app.getHttpServer());
    const tasksUrl = `/projects/${memberProject}/tasks`;
    const task = {
      name: 'Midnight',
      priority: 'regular',
      estimatedTime: 30,
      assignee: member.id,
    };
    const schedule = {
      timeStart: '2026-12-31T23:59:59.999Z',
      timeEnd: '2027-01-01T00:00:00.123Z',
    };
    const created = await server
      .post(tasksUrl)
      .send({ ...task, ...schedule })
      .expect(201);
    const url = `${tasksUrl}/${createdId(created.body)}`;
    const original = await server.get(url).expect(200);
    expect(original.body).toMatchObject({ ...schedule, updatedAt: null });

    await server
      .put(url)
      .send({ ...task, timeEnd: null })
      .expect(204, '');
    const edited = await server.get(url).expect(200);
    expect(edited.body).toMatchObject({
      timeStart: schedule.timeStart,
      timeEnd: null,
      createdAt: creationTime(original.body),
      updatedAt: utcTimestamp,
    });
  });

  it.each([
    ['comments', { text: 'Review' }, { text: 'Reviewed' }],
    [
      'time-entries',
      { date: '2027-01-01', timeSpent: 30 },
      { date: null, timeSpent: 45 },
    ],
  ] as const)(
    'sets UTC timestamps on creation and editing of %s',
    async (resource, input, changes) => {
      currentUser = otherMember;
      const server = request(app.getHttpServer());
      const path = `/projects/${memberProject}/tasks/${visibleTask}/${resource}`;
      const created = await server.post(path).send(input).expect(201);
      const url = `${path}/${createdId(created.body)}`;
      const original = await server.get(url).expect(200);
      expect(original.body).toHaveProperty('updatedAt', null);

      await server
        .put(url)
        .send({ ...changes, changeReason: 'Correction' })
        .expect(204, '');
      const edited = await server.get(url).expect(200);
      expect(edited.body).toMatchObject({
        createdAt: creationTime(original.body),
        updatedAt: utcTimestamp,
      });
      if (resource === 'time-entries') {
        const date = '2027-01-01T00:00:00.000Z';
        expect(original.body).toHaveProperty('date', date);
        expect(edited.body).toHaveProperty('date', date);
      }
    },
  );

  it('transfers task management between members and preserves author rights', async () => {
    const server = request(app.getHttpServer());
    currentUser = admin;
    const created = await server
      .post('/projects')
      .send({ name: 'Transfer' })
      .expect(201);
    const projectUrl = `/projects/${createdId(created.body)}`;
    const ownerUrl = `${projectUrl}/owner`;
    const participantsUrl = `${projectUrl}/participants`;
    const tasksUrl = `${projectUrl}/tasks`;
    const task = {
      name: 'Review',
      priority: 'regular',
      estimatedTime: 30,
      assignee: otherMember.id,
    };
    const transfer = { userId: member.id };

    await server.put(ownerUrl).send(transfer).expect(400);
    await server
      .post(participantsUrl)
      .send({ userIds: [member.id, otherMember.id] })
      .expect(204, '');
    await server.put(ownerUrl).send(transfer).expect(204, '');
    await server.put(ownerUrl).send(transfer).expect(204, '');
    await server.post(tasksUrl).send(task).expect(201);
    currentUser = member;
    await server.put(ownerUrl).send({ userId: otherMember.id }).expect(403);
    const project = await server.get(projectUrl).expect(200);
    expect(project.body).toHaveProperty('owner.id', member.id);
    const createdTask = await server.post(tasksUrl).send(task).expect(201);
    const taskUrl = `${tasksUrl}/${createdId(createdTask.body)}`;
    currentUser = otherMember;
    await server.post(tasksUrl).send(task).expect(403);
    currentUser = admin;
    await server.put(ownerUrl).send({ userId: otherMember.id }).expect(204, '');
    currentUser = member;
    await server.post(tasksUrl).send(task).expect(403);
    await server
      .put(taskUrl)
      .send({ ...task, name: 'Edited by author' })
      .expect(204, '');
    currentUser = otherMember;
    await server.post(tasksUrl).send(task).expect(201);
    currentUser = admin;
    await server
      .post(participantsUrl)
      .send({ userIds: [admin.id] })
      .expect(204, '');
    await server.put(ownerUrl).send({ userId: admin.id }).expect(204, '');
    await server
      .delete(participantsUrl)
      .send({ userIds: [member.id] })
      .expect(204, '');
  });

  it('checks access, role and eligibility before changing the project owner', async () => {
    const server = request(app.getHttpServer());
    const url = `/projects/${memberProject}/owner`;
    const body = { userId: member.id };
    await server.put(`/projects/${otherProject}/owner`).send(body).expect(404, {
      statusCode: 404,
      message: 'Project not found',
    });
    await server.put(url).send(body).expect(403);
    currentUser = admin;
    await server.put('/projects/invalid/owner').send(body).expect(400);
    for (const invalid of [{}, { userId: null }, { userId: 'invalid' }]) {
      await server.put(url).send(invalid).expect(400);
    }
    for (const userId of [suspendedUser.id, randomUUID(), assignee.id]) {
      await server.put(url).send({ userId }).expect(400, {
        statusCode: 400,
        message: 'New owner must be an active member of this project',
        error: 'Bad Request',
      });
    }
    await server
      .put(`/projects/${removedFromProject}/owner`)
      .send(body)
      .expect(400);
    const project = await server.get(`/projects/${memberProject}`).expect(200);
    expect(project.body).toHaveProperty('owner.id', admin.id);
  });

  it('protects the owner against blocking and removal of the entire membership batch', async () => {
    const server = request(app.getHttpServer());
    currentUser = admin;
    const created = await server
      .post('/projects')
      .send({ name: 'Owner protection' })
      .expect(201);
    const projectUrl = `/projects/${createdId(created.body)}`;
    const participantsUrl = `${projectUrl}/participants`;
    const membership = { userIds: [member.id, otherMember.id, admin.id] };
    await server.post(participantsUrl).send(membership).expect(204, '');
    await server.post(`${projectUrl}/suspend`).expect(204, '');
    await server
      .put(`${projectUrl}/owner`)
      .send({ userId: member.id.toUpperCase() })
      .expect(204, '');
    await server.delete(participantsUrl).send(membership).expect(409, {
      statusCode: 409,
      message: 'Cannot remove the project owner',
      error: 'Conflict',
    });
    await server.delete(`/users/${member.id}`).expect(409, {
      statusCode: 409,
      message: 'Cannot block a project owner',
      error: 'Conflict',
    });
    const participants = await server.get(participantsUrl).expect(200);
    expect(participants.body).toHaveProperty('items.length', 3);
    await server
      .put(`${projectUrl}/owner`)
      .send({ userId: admin.id })
      .expect(204, '');
    await server
      .delete(participantsUrl)
      .send({ userIds: [member.id, otherMember.id] })
      .expect(204, '');
    await server.delete(`/users/${member.id}`).expect(204, '');
    await server.post(`/users/${member.id}/activate`).expect(204, '');
  });

  it('rejects the entire membership change if any account is ineligible', async () => {
    currentUser = admin;
    const server = request(app.getHttpServer());
    const url = `/projects/${removedFromProject}/participants`;
    const missing = randomUUID();
    const invalid = { statusCode: 400, message: 'Invalid request' };
    await server
      .post(url)
      .send({ userIds: [member.id, member.id] })
      .expect(400);
    await server.delete(url).send({ userIds: [] }).expect(400);
    for (const id of [missing, suspendedUser.id]) {
      await server
        .post(url)
        .send({ userIds: [member.id, id] })
        .expect(400, invalid);
    }
    await server.get(url).expect(200, { items: [], nextOffset: null });

    const membership = { userIds: [member.id, otherMember.id] };
    await server.post(url).send(membership).expect(204, '');
    await server
      .delete(url)
      .send({ userIds: [member.id, missing] })
      .expect(400, invalid);
    const participants = await server.get(url).expect(200);
    expect(participants.body).toMatchObject({ nextOffset: null });
    expect(participants.body).toHaveProperty(
      'items',
      expect.arrayContaining([
        expect.objectContaining({ id: member.id }),
        expect.objectContaining({ id: otherMember.id }),
      ]),
    );
    await server.delete(url).send(membership).expect(204, '');
    await server.delete(url).send(membership).expect(204, '');
  });

  it('keeps task assignments editable after blocking and removing the assignee', async () => {
    currentUser = admin;
    const server = request(app.getHttpServer());
    const tasksUrl = `/projects/${otherProject}/tasks`;
    const participantsUrl = `/projects/${otherProject}/participants`;
    const membership = { userIds: [assignee.id] };
    const openId = randomUUID();
    const completedId = randomUUID();
    const taskUrl = `${tasksUrl}/${openId}`;
    await server
      .post(participantsUrl)
      .send({ userIds: [otherMember.id] })
      .expect(204, '');
    await server.post(participantsUrl).send(membership).expect(204, '');
    const insertTask = db.prepare(
      'INSERT INTO task (id, projectId, authorId, assigneeId, status) VALUES (?, ?, ?, ?, ?)',
    );
    insertTask.run(openId, otherProject, assignee.id, assignee.id, 'in_work');
    const insertTime = db.prepare(
      'INSERT INTO task_time (id, taskId, authorId, time_spent) VALUES (?, ?, ?, ?)',
    );
    insertTime.run(randomUUID(), openId, assignee.id, 30);
    insertTime.run(randomUUID(), openId, assignee.id, 15);
    insertTask.run(
      completedId,
      otherProject,
      admin.id,
      assignee.id,
      'completed',
    );
    const changes = {
      name: 'Review',
      priority: 'regular',
      estimatedTime: 30,
      assignee: assignee.id,
    };

    const reportUrl = `/users/${assignee.id}/tracked-time`;
    currentUser = assignee;
    const report = await server.get(reportUrl).expect(200);
    expect(report.body).toMatchObject([{ id: openId }]);
    currentUser = admin;
    await server.delete(`/users/${assignee.id}`).expect(204, '');
    await server
      .put(`${tasksUrl}/${openId}`)
      .send({ ...changes, description: 'Blocked' })
      .expect(204);
    const blockedTask = await server.get(`${tasksUrl}/${openId}`).expect(200);
    expect(blockedTask.body).toMatchObject({
      assignee: { id: assignee.id },
      description: 'Blocked',
    });
    await server.delete(participantsUrl).send(membership).expect(204, '');
    await server.post(`/users/${assignee.id}/activate`).expect(204, '');
    currentUser = assignee;
    await server.get('/projects').expect(200, { items: [], nextOffset: null });
    await server.get(`/projects/${otherProject}`).expect(404);
    const afterRemoval = await server.get(reportUrl).expect(200);
    const entries: unknown = expect.arrayContaining([
      { date: '2025-01-02T00:00:00.000Z', timeSpent: 30 },
      { date: '2025-01-02T00:00:00.000Z', timeSpent: 15 },
    ]);
    expect(afterRemoval.body).toEqual([{ taskTrackedTime: entries }]);
    expect(afterRemoval.body).toHaveProperty('0.taskTrackedTime.length', 2);
    const denied = { statusCode: 404, message: 'Project not found' };
    for (const url of [
      participantsUrl,
      tasksUrl,
      taskUrl,
      `${taskUrl}/comments`,
      `${taskUrl}/time-entries`,
    ]) {
      await server.get(url).expect(404, denied);
    }
    await server.put(taskUrl).send(changes).expect(404, denied);
    await server
      .patch(`${taskUrl}/status`)
      .send({ newStatus: 'completed' })
      .expect(404, denied);
    currentUser = otherMember;
    const visible = await server.get(taskUrl).expect(200);
    expect(visible.body).toMatchObject({
      assignee: { id: assignee.id },
      status: 'in_work',
    });
    currentUser = admin;
    await server
      .put(`${tasksUrl}/${openId}`)
      .send({ ...changes, description: 'Removed' })
      .expect(204);
    const tasks = await server
      .get(tasksUrl)
      .query({ assignee: assignee.id })
      .expect(200);
    expect(tasks.body).toHaveProperty(
      'items',
      expect.arrayContaining([
        expect.objectContaining({
          id: openId,
          status: 'in_work',
          description: 'Removed',
        }),
        expect.objectContaining({ id: completedId, status: 'completed' }),
      ]),
    );
    await server
      .put(`${tasksUrl}/${completedId}`)
      .send({ ...changes, assignee: admin.id })
      .expect(409);
    await server
      .put(`${tasksUrl}/${openId}`)
      .send({ ...changes, assignee: admin.id })
      .expect(204);
    const reassigned = await server.get(`${tasksUrl}/${openId}`).expect(200);
    expect(reassigned.body).toHaveProperty('assignee.id', admin.id);
  });

  it('rejects a malformed project ID with 400', async () => {
    await request(app.getHttpServer())
      .get('/projects/not-a-uuid/participants')
      .expect(400, { statusCode: 400, message: 'Invalid UUID' });
  });

  it('checks project access before the administrator role on participant changes', async () => {
    const server = request(app.getHttpServer());
    for (const [projectId, status] of [
      ['not-a-uuid', 400],
      [otherProject, 404],
      [memberProject, 403],
    ] as const) {
      const url = `/projects/${projectId}/participants`;
      await server.post(url).expect(status);
      await server.delete(url).expect(status);
    }
  });

  it('enforces declared administrator roles on user and project routes', async () => {
    const server = request(app.getHttpServer());
    await server.get('/users').expect(403);
    await server.post('/projects').send({}).expect(403);

    currentUser = admin;
    await server.get('/users').expect(200);
    await server.post('/projects').send({}).expect(400);
  });

  it('returns 404 when an administrator edits a missing user or project', async () => {
    currentUser = admin;
    const server = request(app.getHttpServer());
    const missingId = randomUUID();
    const missing = {
      statusCode: 404,
      message: 'Entity not found',
      error: 'Not Found',
    };

    await server
      .patch(`/users/${missingId}`)
      .send({ firstName: 'First', lastName: 'Last' })
      .expect(404, missing);
    await server
      .patch(`/projects/${missingId}`)
      .send({ name: 'New name' })
      .expect(404, missing);

    await server
      .patch(`/projects/${otherProject}`)
      .send({ name: 'New name' })
      .expect(204, '');
  });

  it('updates only the project description and still requires a name on creation', async () => {
    const server = request(app.getHttpServer());
    const url = `/projects/${memberProject}`;
    const description = 'Updated scope';
    await server.patch(url).send({ description }).expect(403);

    currentUser = admin;
    await server.post('/projects').send({ description }).expect(400);
    await server.patch(url).send({ name: 'Roadmap' }).expect(204, '');
    await server.patch(url).send({ description }).expect(204, '');
    await server.patch(url).send({ name: null }).expect(400);
    await server.patch(url).send({ description: '' }).expect(400);
    await server.patch(url).send({}).expect(400, {
      statusCode: 400,
      message: 'No fields to update',
    });

    const project = await server.get(url).expect(200);
    expect(project.body).toMatchObject({
      name: 'Roadmap',
      description,
      owner: { id: admin.id },
    });
  });

  it('distinguishes missing records from repeated user and project status changes', async () => {
    currentUser = admin;
    const server = request(app.getHttpServer());
    const missingId = randomUUID();

    const invalid = { statusCode: 400, message: 'Invalid request' };
    await server.delete(`/users/${missingId}`).expect(404, {
      statusCode: 404,
      message: 'User not found',
      error: 'Not Found',
    });
    await server.post(`/users/${missingId}/activate`).expect(404);
    await server.post(`/projects/${missingId}/suspend`).expect(404, {
      statusCode: 404,
      message: 'Project not found',
      error: 'Not Found',
    });
    await server.post(`/projects/${missingId}/activate`).expect(404);

    await server.delete(`/users/${otherMember.id}`).expect(204, '');
    await server.delete(`/users/${otherMember.id}`).expect(400, invalid);
    await server.post(`/users/${otherMember.id}/activate`).expect(204, '');
    expect(
      db
        .prepare('SELECT is_active, token_version FROM user WHERE id = ?')
        .all(otherMember.id),
    ).toEqual([{ is_active: 1, token_version: 1 }]);

    await server.post(`/projects/${otherProject}/suspend`).expect(204, '');
    await server.post(`/projects/${otherProject}/suspend`).expect(400, invalid);
    await server.post(`/projects/${otherProject}/activate`).expect(204, '');
  });

  it('checks the member account in the database even after authentication', async () => {
    currentUser = suspendedUser;
    const server = request(app.getHttpServer());

    await server.get('/projects').expect(200, { items: [], nextOffset: null });
    await server.get(`/projects/${memberProject}`).expect(404);
    await server.get(`/projects/${memberProject}/participants`).expect(404);
  });

  it('preserves administrator access to suspended projects without membership', async () => {
    currentUser = admin;
    const server = request(app.getHttpServer());

    await server.get(`/projects/${suspendedProject}`).expect(200);
    await server.get(`/projects/${suspendedProject}/participants`).expect(200);
  });

  it('shows the owner their full profile without the password hash', async () => {
    const response = await request(app.getHttpServer())
      .get(`/users/${member.id.toUpperCase()}`)
      .expect(200);

    expect(response.body).toMatchObject({ id: member.id, number: phone });
    expect(response.body).not.toHaveProperty('password');
    expect(response.body).not.toHaveProperty('tokenVersion');
  });

  it('updates, validates and clears the profile birth date', async () => {
    const url = `/users/${member.id.toUpperCase()}`;
    const server = request(app.getHttpServer());
    const profile = { firstName: 'Ada', lastName: 'Lovelace' };
    const birthDate = '2000-02-29';

    await server
      .patch(url)
      .send({ ...profile, birthDate })
      .expect(204, '');
    await server
      .patch(url)
      .send({ ...profile, birthDate: '2001-02-29' })
      .expect(400);
    const updated = await server.get(url).expect(200);
    expect(updated.body).toHaveProperty('birthDate', birthDate);

    await server
      .patch(url)
      .send({ ...profile, birthDate: null })
      .expect(204, '');
    const cleared = await server.get(url).expect(200);
    expect(cleared.body).toHaveProperty('birthDate', null);
  });

  it('updates only the phone number and preserves the rest of the profile', async () => {
    const server = request(app.getHttpServer());
    const url = `/users/${member.id}`;
    const number = '+79991234568';
    await server.patch(url).send({ number }).expect(204, '');
    await server.patch(url).send({ firstName: null }).expect(400);
    await server.patch(url).send({ lastName: '' }).expect(400);
    await server
      .patch(url)
      .send({ number: '1'.repeat(16) })
      .expect(400);
    await server.patch(url).send({ role: UserRole.admin }).expect(400);

    const profile = await server.get(url).expect(200);
    expect(profile.body).toMatchObject({
      firstName: 'Ada',
      lastName: 'Lovelace',
      number,
      role: UserRole.user,
    });
  });

  it('rejects profile updates by another member and validates the UUID', async () => {
    const server = request(app.getHttpServer());
    const profile = { firstName: 'Ada', lastName: 'Lovelace' };

    await server.patch(`/users/${otherMember.id}`).send(profile).expect(403);
    await server.patch('/users/invalid').send(profile).expect(400);
  });

  it('returns the same denial for another member and an unknown user', async () => {
    const server = request(app.getHttpServer());
    const unknownId = randomUUID();

    for (const path of ['', '/tracked-time']) {
      const foreign = await server
        .get(`/users/${otherMember.id}${path}`)
        .expect(404);
      const unknown = await server
        .get(`/users/${unknownId}${path}`)
        .expect(404);
      expect(foreign.body).toEqual(unknown.body);
    }
  });

  it('includes all own time and hides details of inaccessible projects', async () => {
    const response = await request(app.getHttpServer())
      .get(`/users/${member.id.toUpperCase()}/tracked-time`)
      .expect(200);

    const hiddenEntry = { date: '2025-01-02T00:00:00.000Z', timeSpent: 15 };
    expect(response.body).toMatchObject([
      {
        id: visibleTask,
        project: { id: memberProject },
        taskTrackedTime: [
          {
            id: visibleTime,
            timeSpent: 15,
            author: { id: member.id },
          },
        ],
      },
      {
        taskTrackedTime: [
          { timeSpent: 15 },
          { timeSpent: 15 },
          { timeSpent: 15 },
        ],
      },
    ]);
    expect(response.body).toHaveProperty('1', {
      taskTrackedTime: [hiddenEntry, hiddenEntry, hiddenEntry],
    });
    expect(response.body).toHaveProperty('0.taskTrackedTime.0.author', {
      id: member.id,
      firstName: 'Ada',
      lastName: 'Lovelace',
    });
  });

  it('checks the active account in the report query', async () => {
    currentUser = suspendedUser;

    await request(app.getHttpServer())
      .get(`/users/${suspendedUser.id}/tracked-time`)
      .expect(200, []);
  });

  it('lets an administrator read other profiles and time reports', async () => {
    currentUser = admin;
    const server = request(app.getHttpServer());

    const profile = await server.get(`/users/${suspendedUser.id}`).expect(200);
    expect(profile.body).toMatchObject({
      id: suspendedUser.id,
      isActive: false,
    });
    expect(profile.body).not.toHaveProperty('password');

    const report = await server
      .get(`/users/${member.id}/tracked-time`)
      .expect(200);
    const projectIds = [
      memberProject,
      removedFromProject,
      otherProject,
      suspendedProject,
    ];
    expect(report.body).toHaveLength(projectIds.length);
    for (const id of projectIds) {
      const project: unknown = expect.objectContaining({ id });
      expect(report.body).toContainEqual(expect.objectContaining({ project }));
    }
  });
});
