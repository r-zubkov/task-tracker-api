import { ExecutionContext, INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import request from 'supertest';
import type { InsertResult } from 'typeorm';
import type { AuthenticatedRequest } from '../src/core/interfaces/request.interface';
import { Project } from '../src/modules/project/project.entity';
import { ProjectService } from '../src/modules/project/project.service';
import { TaskFlowService } from '../src/modules/task/task-flow.service';
import { Task } from '../src/modules/task/task.entity';
import { TaskService } from '../src/modules/task/task.service';
import { TaskCommentController } from '../src/modules/task-comment/task-comment.controller';
import { TaskComment } from '../src/modules/task-comment/task-comment.entity';
import { TaskCommentService } from '../src/modules/task-comment/task-comment.service';
import { TaskTimeEntryController } from '../src/modules/task-time-entry/task-time-entry.controller';
import { TaskTimeEntry } from '../src/modules/task-time-entry/task-time-entry.entity';
import { TaskTimeEntryService } from '../src/modules/task-time-entry/task-time-entry.service';
import { User, UserRole } from '../src/modules/user/user.entity';

describe.each([
  {
    route: 'comments',
    entity: TaskComment,
    controller: TaskCommentController,
    service: TaskCommentService,
    create: { text: 'Ready for review' },
    changes: { text: 'Reviewed', changeReason: 'Review completed' },
    adminCanEdit: true,
  },
  {
    route: 'time-entries',
    entity: TaskTimeEntry,
    controller: TaskTimeEntryController,
    service: TaskTimeEntryService,
    create: { timeSpent: 30, date: '2026-11-29' },
    changes: {
      timeSpent: 45,
      date: '2026-11-30',
      changeReason: 'Corrected duration',
    },
    adminCanEdit: false,
  },
])(
  '$route within a project task (e2e)',
  ({ route, entity, controller, service, create, changes, adminCanEdit }) => {
    let app: INestApplication<Server>;
    let currentUser: User;
    const owner = Object.assign(new User(), {
      id: randomUUID(),
      role: UserRole.user,
    });
    const author = Object.assign(new User(), {
      id: randomUUID(),
      role: UserRole.user,
    });
    const admin = Object.assign(new User(), {
      id: randomUUID(),
      role: UserRole.admin,
    });
    const project = Object.assign(new Project(), { id: randomUUID(), owner });
    const otherProject = { id: randomUUID(), owner };
    const task = Object.assign(new Task(), { id: randomUUID(), project });
    const record = { id: randomUUID(), task, author };
    const taskScope = { id: task.id, project: { id: project.id } };
    const listUrl = `/projects/${project.id}/tasks/${task.id}/${route}`;
    const recordUrl = `${listUrl}/${record.id}`;

    const tasks = { findOne: jest.fn() };
    const records = {
      find: jest.fn(),
      findOne: jest.fn(),
      insert: jest.fn<Promise<InsertResult>, [record: object]>(),
      update: jest.fn(),
    };

    beforeAll(async () => {
      const moduleFixture = await Test.createTestingModule({
        controllers: [controller],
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
          service,
          TaskService,
          TaskFlowService,
          { provide: getRepositoryToken(Task), useValue: tasks },
          { provide: getRepositoryToken(entity), useValue: records },
          {
            provide: ProjectService,
            useValue: {
              findAccessibleById: (_user: User, id: string) =>
                Promise.resolve(
                  [project, otherProject].find(
                    (project) => project.id === id,
                  ) ?? null,
                ),
            },
          },
        ],
      }).compile();
      app = moduleFixture.createNestApplication();
      await app.init();
    });

    beforeEach(() => {
      jest.resetAllMocks();
      currentUser = author;
      tasks.findOne.mockResolvedValue(task);
      records.find.mockResolvedValue([record]);
      records.findOne.mockResolvedValue(record);
      records.insert.mockResolvedValue({
        identifiers: [{ id: record.id }],
        generatedMaps: [],
        raw: [],
      });
      records.update.mockResolvedValue({ affected: 1 });
    });

    afterAll(async () => {
      await app?.close();
    });

    it('paginates records and handles an empty page', async () => {
      const server = request(app.getHttpServer());
      const url = `${listUrl}?offset=2&limit=1`;
      records.find.mockResolvedValueOnce([
        record,
        { ...record, id: randomUUID() },
      ]);
      const list = await server.get(url).expect(200);
      expect(list.body).toMatchObject({
        items: [{ id: record.id }],
        nextOffset: 3,
      });
      expect(records.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { task: taskScope },
          skip: 2,
          take: 2,
          order: { id: 'ASC' },
        }),
      );
      records.find.mockResolvedValueOnce([]);
      await server.get(url).expect(200, { items: [], nextOffset: null });
      await server.get(`${listUrl}?limit=0`).expect(400);
      expect(records.find).toHaveBeenCalledTimes(2);
    });

    it('scopes list and detail queries to the project and task', async () => {
      const server = request(app.getHttpServer());
      const list = await server.get(listUrl).expect(200);
      expect(list.body).toMatchObject({
        items: [{ id: record.id }],
        nextOffset: null,
      });
      await server.get(recordUrl).expect(200);

      expect(tasks.findOne).toHaveBeenCalledWith(
        expect.objectContaining({ where: taskScope }),
      );
      expect(records.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { task: taskScope },
          skip: 0,
          take: 51,
          order: { id: 'ASC' },
        }),
      );
      expect(records.findOne).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: record.id, task: taskScope } }),
      );
    });

    it('returns 404 when the project is unavailable to the requester', async () => {
      const unavailableProjectId = randomUUID();
      const server = request(app.getHttpServer());
      await server
        .get(listUrl.replace(project.id, unavailableProjectId))
        .expect(404);
      await server
        .put(recordUrl.replace(project.id, unavailableProjectId))
        .send(changes)
        .expect(404);

      expect(tasks.findOne).not.toHaveBeenCalled();
      expect(records.find).not.toHaveBeenCalled();
      expect(records.findOne).not.toHaveBeenCalled();
      expect(records.update).not.toHaveBeenCalled();
    });

    it('returns 404 when the task is outside the requested project', async () => {
      tasks.findOne.mockResolvedValue(null);
      const outsideProjectUrl = listUrl.replace(project.id, otherProject.id);
      const server = request(app.getHttpServer());
      await server.get(outsideProjectUrl).expect(404);
      await server.post(outsideProjectUrl).send(create).expect(404);

      expect(tasks.findOne).toHaveBeenCalledTimes(2);
      expect(tasks.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: task.id, project: { id: otherProject.id } },
        }),
      );
      expect(records.find).not.toHaveBeenCalled();
      expect(records.insert).not.toHaveBeenCalled();
    });

    it('returns 404 for a record outside the requested task', async () => {
      records.findOne.mockResolvedValue(null);
      const otherTaskId = randomUUID();
      const outsideTaskUrl = recordUrl.replace(task.id, otherTaskId);
      const server = request(app.getHttpServer());
      await server.get(outsideTaskUrl).expect(404);
      currentUser = admin;
      await server.put(outsideTaskUrl).send(changes).expect(404);

      expect(records.findOne).toHaveBeenCalledTimes(2);
      expect(records.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: record.id, task: { ...taskScope, id: otherTaskId } },
        }),
      );
      expect(records.update).not.toHaveBeenCalled();
    });

    it('validates the task and record IDs before looking up an editable record', async () => {
      const server = request(app.getHttpServer());
      await server
        .put(recordUrl.replace(task.id, 'invalid'))
        .send(changes)
        .expect(400);
      await server
        .put(recordUrl.replace(record.id, 'invalid'))
        .send(changes)
        .expect(400);

      expect(records.findOne).not.toHaveBeenCalled();
      expect(records.update).not.toHaveBeenCalled();
    });

    it('creates a record with the verified task and signed-in author', async () => {
      await request(app.getHttpServer())
        .post(listUrl)
        .send({ ...create, task: randomUUID(), author: owner.id })
        .expect(201, { id: record.id });

      expect(records.insert).toHaveBeenCalledWith({
        ...create,
        ...(create.date ? { date: new Date(create.date) } : {}),
        task: { id: task.id },
        author: { id: author.id },
      });
    });

    it('returns 403 when the project owner edits another author’s record', async () => {
      currentUser = owner;
      await request(app.getHttpServer())
        .put(recordUrl)
        .send(changes)
        .expect(403);

      expect(records.update).not.toHaveBeenCalled();
    });

    it('updates only the allowed fields of a record owned by the requester', async () => {
      const edited = await request(app.getHttpServer())
        .put(recordUrl)
        .send({ ...changes, task: randomUUID(), author: owner.id })
        .expect(204);

      expect(edited.text).toBe('');
      expect(records.findOne).toHaveBeenCalledTimes(1);
      expect(records.update).toHaveBeenCalledWith(
        { id: record.id, task: { id: task.id }, author: { id: author.id } },
        {
          ...changes,
          ...(changes.date ? { date: new Date(changes.date) } : {}),
        },
      );
    });

    if (route === 'time-entries') {
      it.each([
        '',
        '2026-02-30',
        '2026-11-29T10:00:00Z',
        '2026-11-29 10:00:00',
      ])(
        'rejects an invalid time entry date %j on creation and update',
        async (date) => {
          const server = request(app.getHttpServer());
          await server
            .post(listUrl)
            .send({ ...create, date })
            .expect(400);
          await server
            .put(recordUrl)
            .send({ ...changes, date })
            .expect(400);
          expect(records.insert).not.toHaveBeenCalled();
          expect(records.update).not.toHaveBeenCalled();
        },
      );

      it('defaults the date on creation and retains it on update when omitted', async () => {
        const server = request(app.getHttpServer());
        await server.post(listUrl).send({ timeSpent: 30 }).expect(201);
        const inserted = records.insert.mock.lastCall?.[0];
        expect(inserted).toHaveProperty('date', expect.any(Date));

        await server
          .put(recordUrl)
          .send({ timeSpent: 45, changeReason: 'Corrected duration' })
          .expect(204);
        expect(records.update).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({ date: undefined }),
        );
      });
    }

    it('applies the administrator permission for editing another author’s record', async () => {
      currentUser = admin;
      await request(app.getHttpServer())
        .put(recordUrl)
        .send({ ...changes, author: admin.id })
        .expect(adminCanEdit ? 204 : 403);

      if (adminCanEdit) {
        expect(records.update).toHaveBeenCalledWith(
          { id: record.id, task: { id: task.id }, author: { id: author.id } },
          changes,
        );
      } else {
        expect(records.update).not.toHaveBeenCalled();
      }
    });

    it('returns 404 when the authorized update matches no row', async () => {
      records.update.mockResolvedValue({ affected: 0 });
      await request(app.getHttpServer())
        .put(recordUrl)
        .send(changes)
        .expect(404);
    });

    it('has no global list route', async () => {
      await request(app.getHttpServer()).get(`/${route}`).expect(404);
    });
  },
);
