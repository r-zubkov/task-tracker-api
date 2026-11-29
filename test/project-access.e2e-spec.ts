import { ExecutionContext, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { JwtAuthGuard } from '../src/core/guards/jwt-auth.guard';
import type { AuthenticatedRequest } from '../src/core/interfaces/request.interface';
import { ParticipantController } from '../src/modules/participant/participant.controller';
import { ParticipantService } from '../src/modules/participant/participant.service';
import { ProjectParticipant } from '../src/modules/participant/project-participant.entity';
import { ProjectController } from '../src/modules/project/project.controller';
import { Project } from '../src/modules/project/project.entity';
import { ProjectService } from '../src/modules/project/project.service';
import { TaskComment } from '../src/modules/task-comment/task-comment.entity';
import { TaskTime } from '../src/modules/task-time/task-time.entity';
import { Task } from '../src/modules/task/task.entity';
import { User, UserRole } from '../src/modules/user/user.entity';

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
      run(...values: (number | string)[]): void;
      all(...values: unknown[]): object[];
    };
    close(): void;
  };
}>('node:sqlite');

describe('Project access (e2e)', () => {
  let app: INestApplication;
  const db = new DatabaseSync(':memory:');
  const newUser = (role: UserRole) =>
    Object.assign(new User(), { id: randomUUID(), role, isActive: true });
  const member = newUser(UserRole.user);
  const suspendedUser = newUser(UserRole.user);
  const admin = newUser(UserRole.admin);
  let currentUser = member;
  const memberProject = randomUUID();
  const removedFromProject = randomUUID();
  const otherProject = randomUUID();
  const suspendedProject = randomUUID();

  beforeAll(async () => {
    db.exec(`
      CREATE TABLE user (
        id TEXT PRIMARY KEY, is_active INTEGER, role TEXT, email TEXT,
        password TEXT, first_name TEXT, middle_name TEXT, last_name TEXT,
        birth_date TEXT, number TEXT, description TEXT, created TEXT, updated TEXT
      );
      CREATE TABLE project (
        id TEXT PRIMARY KEY, is_active INTEGER, owner_id TEXT, name TEXT,
        description TEXT, created TEXT, updated TEXT
      );
      CREATE TABLE project_participant (
        project_id TEXT, user_id TEXT, is_active INTEGER,
        PRIMARY KEY (project_id, user_id)
      );
    `);
    const insertUser = db.prepare(
      'INSERT INTO user (id, is_active, role) VALUES (?, ?, ?)',
    );
    insertUser.run(member.id, 1, member.role);
    insertUser.run(suspendedUser.id, 0, suspendedUser.role);
    insertUser.run(admin.id, 1, admin.role);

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
    insertParticipant.run(memberProject, suspendedUser.id, 1);
    insertParticipant.run(removedFromProject, member.id, 0);
    insertParticipant.run(otherProject, admin.id, 1);
    insertParticipant.run(suspendedProject, member.id, 1);

    const dataSource = new ProjectTestDataSource({
      type: 'mysql',
      database: 'main',
      entities: [
        Project,
        ProjectParticipant,
        User,
        Task,
        TaskComment,
        TaskTime,
      ],
    });
    await dataSource.buildMetadatas();
    const queryRunner = dataSource.createQueryRunner();
    // Execute the MySQL driver's SELECTs against the in-memory fixtures.
    jest
      .spyOn(queryRunner, 'query')
      .mockImplementation((sql, parameters = []) => {
        const values = parameters.map((value: unknown) =>
          typeof value === 'boolean' ? Number(value) : value,
        );
        const rows = db.prepare(sql).all(...values);
        return Promise.resolve({ raw: rows, records: rows });
      });

    const moduleFixture = await Test.createTestingModule({
      controllers: [ProjectController, ParticipantController],
      providers: [
        ProjectService,
        {
          provide: getRepositoryToken(Project),
          useValue: queryRunner.manager.getRepository(Project),
        },
        {
          provide: ParticipantService,
          useValue: { getAll: () => ({ success: true, entityList: [] }) },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          context.switchToHttp().getRequest<AuthenticatedRequest>().user =
            currentUser;
          return true;
        },
      })
      .compile();
    app = moduleFixture.createNestApplication();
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
      entityList: [{ id: memberProject }],
    });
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

  it('checks the member account in the database even after authentication', async () => {
    currentUser = suspendedUser;
    const server = request(app.getHttpServer());

    await server
      .get('/projects')
      .expect(200, { success: true, entityList: [] });
    await server.get(`/projects/${memberProject}`).expect(404);
    await server.get(`/projects/${memberProject}/participants`).expect(404);
  });

  it('preserves administrator access to suspended projects without membership', async () => {
    currentUser = admin;
    const server = request(app.getHttpServer());

    await server.get(`/projects/${suspendedProject}`).expect(200);
    await server.get(`/projects/${suspendedProject}/participants`).expect(200);
  });
});
