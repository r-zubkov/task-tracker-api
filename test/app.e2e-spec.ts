import {
  ClassSerializerInterceptor,
  INestApplication,
  Logger,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { hashSync } from 'bcryptjs';
import { strict as assert } from 'node:assert';
import type { Server } from 'node:http';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { User, UserRole } from '../src/modules/user/user.entity';

describe('AppModule (e2e)', () => {
  let app: INestApplication<Server>;
  const authConfig: Partial<Record<string, string>> = {
    AUTH_SECRETKEY: 'test-secret',
    AUTH_EXPIRESIN: '60',
  };
  const credentials = { email: 'admin@example.com', password: '123456' };
  const newUser = { ...credentials, firstName: 'Ada', lastName: 'Lovelace' };
  const registeredId = '9297ff74-80e9-4ad0-9cb6-9bd59cb4b7f4';
  const insertUser = jest.fn().mockResolvedValue({
    identifiers: [{ id: registeredId }],
    generatedMaps: [],
    raw: [],
  });
  const admin = Object.assign(new User(), {
    id: '5fa10166-e8c5-41a9-9565-061dcd715b7e',
    email: credentials.email,
    password: hashSync(credentials.password, 4),
    isActive: true,
    role: UserRole.admin,
    tokenVersion: 0,
  });
  const secondAdmin = Object.assign(new User(), {
    id: 'eb8fe342-83b1-4572-8433-c5f98c3f985a',
    email: 'operator@example.com',
    password: admin.password,
    isActive: true,
    role: UserRole.admin,
    tokenVersion: 0,
  });
  const accounts = [admin, secondAdmin];

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(getDataSourceToken())
      .useValue({
        options: { type: 'mysql' },
        entityMetadatas: [],
        subscribers: [],
        getRepository: () => ({}),
      })
      .overrideProvider(getRepositoryToken(User))
      .useValue({
        manager: {
          transaction: (run: (manager: object) => Promise<unknown>) =>
            run({
              getRepository: () => app.get<object>(getRepositoryToken(User)),
              existsBy: () => Promise.resolve(false),
            }),
        },
        find: () =>
          Promise.resolve(
            accounts.filter((user) => user.isAdmin && user.isActive),
          ),
        insert: insertUser,
        update: (id: string, changes: Partial<User>) => {
          const user = accounts.find((account) => account.id === id);
          assert(user);
          Object.assign(user, changes);
          return Promise.resolve({ affected: 1 });
        },
        findOne: ({
          where,
        }: {
          where: {
            id?: string;
            email?: string;
            isActive?: boolean;
            tokenVersion?: number;
          };
        }) =>
          Promise.resolve(
            accounts.find(
              (user) =>
                (where.id === user.id || where.email === user.email) &&
                (where.isActive === undefined ||
                  where.isActive === user.isActive) &&
                (where.tokenVersion === undefined ||
                  where.tokenVersion === user.tokenVersion),
            ) ?? null,
          ),
        createQueryBuilder: () => ({
          orderBy: () => ({
            addOrderBy: () => ({
              skip: (offset: number) => ({
                take: (limit: number) => ({
                  getMany: () =>
                    Promise.resolve([admin].slice(offset, offset + limit)),
                }),
              }),
            }),
          }),
          update: () => ({
            set: (changes: {
              isActive: boolean;
              tokenVersion?: () => string;
            }) => ({
              where: (where: { id: string; isActive: boolean }) => ({
                execute: () => {
                  const user = accounts.find(
                    (account) =>
                      account.id === where.id &&
                      account.isActive === where.isActive,
                  );
                  assert(user);
                  user.isActive = changes.isActive;
                  if (changes.tokenVersion) {
                    user.tokenVersion += 1;
                  }
                  return Promise.resolve({
                    affected: 1,
                    generatedMaps: [],
                    raw: [],
                  });
                },
              }),
            }),
          }),
        }),
      })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService(authConfig))
      .compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalInterceptors(
      new ClassSerializerInterceptor(app.get(Reflector)),
    );
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => {
    admin.role = UserRole.admin;
    admin.isActive = true;
    admin.tokenVersion = 0;
    secondAdmin.role = UserRole.admin;
    secondAdmin.isActive = true;
  });

  it('rejects an invalid email in POST /auth/sign-in', () => {
    return request(app.getHttpServer())
      .post('/auth/sign-in')
      .send({ email: 'invalid', password: '123456' })
      .expect(400);
  });

  it('returns a conflict for a duplicate email without exposing the query', async () => {
    const cause = Object.assign(new Error('Duplicate entry for email'), {
      code: 'ER_DUP_ENTRY',
    });
    insertUser.mockRejectedValueOnce(
      new QueryFailedError('INSERT INTO user', [newUser.email], cause),
    );

    await request(app.getHttpServer())
      .post('/auth/sign-up')
      .send(newUser)
      .expect(409, {
        statusCode: 409,
        message: 'Duplicate entry',
        error: 'Conflict',
      });
  });

  it('logs the failure with the response request ID and hides database details', async () => {
    const log = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => {});
    const cause = new Error('Connection failed at mysql://user:secret@db');
    insertUser.mockRejectedValueOnce(
      new QueryFailedError('INSERT INTO user', [newUser.password], cause),
    );
    try {
      const response = await request(app.getHttpServer())
        .post('/auth/sign-up')
        .send(newUser)
        .expect(500);
      const requestId = response.get('X-Request-Id');
      expect(requestId).toMatch(/^[a-f0-9-]{36}$/);
      expect(response.body).toEqual({
        statusCode: 500,
        message: 'Internal server error',
      });
      expect(log).toHaveBeenCalledWith({ requestId, reason: cause.message });
    } finally {
      log.mockRestore();
    }
  });

  it('returns a conflict when an update violates a foreign key constraint', async () => {
    const token = await signIn();
    const users = app.get<{ update: () => Promise<unknown> }>(
      getRepositoryToken(User),
    );
    const cause = Object.assign(new Error('Missing referenced row'), {
      code: 'ER_NO_REFERENCED_ROW_2',
    });
    const update = jest
      .spyOn(users, 'update')
      .mockRejectedValueOnce(new QueryFailedError('UPDATE user', [], cause));
    try {
      await request(app.getHttpServer())
        .patch(`/users/${admin.id}`)
        .auth(token, { type: 'bearer' })
        .send({ firstName: 'Ada' })
        .expect(409, {
          statusCode: 409,
          message: 'Foreign key conflict',
          error: 'Conflict',
        });
    } finally {
      update.mockRestore();
    }
  });

  it('passes a valid leap-day birth date unchanged to the repository', async () => {
    const birthDate = '2000-02-29';
    await request(app.getHttpServer())
      .post('/auth/sign-up')
      .send({ ...newUser, birthDate })
      .expect(201, { id: registeredId });

    expect(insertUser).toHaveBeenLastCalledWith({ ...newUser, birthDate });
  });

  it.each(['2001-02-29', '2000-02-29T00:00:00.000Z'])(
    'rejects invalid birth date %s at registration',
    async (birthDate) => {
      insertUser.mockClear();
      await request(app.getHttpServer())
        .post('/auth/sign-up')
        .send({ ...newUser, birthDate })
        .expect(400);

      expect(insertUser).not.toHaveBeenCalled();
    },
  );

  it('requires authentication for GET /users', () => {
    return request(app.getHttpServer()).get('/users').expect(401);
  });

  it('requires authentication for projects and tasks without route-level JWT guards', async () => {
    const server = request(app.getHttpServer());
    await server.get('/projects').expect(401);
    await server.get(`/projects/${admin.id}/tasks`).expect(401);
  });

  it('returns 404 for removed task routes', async () => {
    const server = request(app.getHttpServer());
    const tasks = `/project/${admin.id}/task`;
    const task = `${tasks}/${admin.id}`;
    await server.get(tasks).expect(404);
    await server.get(`${task}/task-comment`).expect(404);
    await server.get(`${task}/task-time`).expect(404);
    await server.post(`${task}/update-status`).expect(404);
  });

  it('requires authentication for a user profile and time report', async () => {
    const userId = '5fa10166-e8c5-41a9-9565-061dcd715b7e';
    const server = request(app.getHttpServer());

    await server.get(`/users/${userId}`).expect(401);
    await server.get(`/users/${userId}/tracked-time`).expect(401);
  });

  it('requires authentication for comments and time entries', async () => {
    const projectId = '5fa10166-e8c5-41a9-9565-061dcd715b7e';
    const taskId = 'eb8fe342-83b1-4572-8433-c5f98c3f985a';
    const taskUrl = `/projects/${projectId}/tasks/${taskId}`;
    const server = request(app.getHttpServer());

    await server.get(`${taskUrl}/comments`).expect(401);
    await server.get(`${taskUrl}/time-entries`).expect(401);
  });

  it.each([
    { email: credentials.email, password: 'wrong-password' },
    { email: 'unknown@example.com', password: credentials.password },
  ])('rejects invalid credentials for $email', async (login) => {
    await request(app.getHttpServer())
      .post('/auth/sign-in')
      .send(login)
      .expect(401, { statusCode: 401, message: 'Invalid password or email' });
  });

  async function signIn(login = credentials) {
    const response = await request(app.getHttpServer())
      .post('/auth/sign-in')
      .send(login)
      .expect(200);

    const body: unknown = response.body;
    assert(body && typeof body === 'object' && 'accessToken' in body);
    const { accessToken } = body;
    assert(typeof accessToken === 'string');
    expect(body).toEqual({
      expiresIn: authConfig.AUTH_EXPIRESIN,
      accessToken,
    });

    return accessToken;
  }

  it('accepts a JWT issued by POST /auth/sign-in on GET /users', async () => {
    const accessToken = await signIn();
    expect(app.get(JwtService).decode(accessToken)).toMatchObject({
      sub: admin.id,
      tokenVersion: 0,
    });
    expect(app.get(JwtService).decode(accessToken)).not.toHaveProperty('email');

    const users = await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const usersBody: unknown = users.body;
    expect(usersBody).toEqual({
      nextOffset: null,
      items: [
        {
          id: admin.id,
          email: admin.email,
          isActive: true,
          role: UserRole.admin,
        },
      ],
    });
  });

  it('checks the current role and account status on requests using an issued JWT', async () => {
    const accessToken = await signIn();
    const users = () =>
      request(app.getHttpServer())
        .get('/users')
        .set('Authorization', `Bearer ${accessToken}`);

    admin.role = UserRole.user;
    await users().expect(403);
    admin.isActive = false;
    await users().expect(401);
    await request(app.getHttpServer())
      .post('/auth/sign-in')
      .send(credentials)
      .expect(401);
  });

  it('allows only an administrator to promote an active account', async () => {
    secondAdmin.role = UserRole.user;
    const server = request(app.getHttpServer());
    const token = await signIn();
    const memberToken = await signIn({
      email: secondAdmin.email,
      password: credentials.password,
    });
    const url = `/users/${secondAdmin.id.toUpperCase()}/promote`;
    await server.post(url).expect(401);
    await server.post(url).auth(memberToken, { type: 'bearer' }).expect(403);
    expect(secondAdmin.role).toBe(UserRole.user);
    for (const id of ['invalid', '5fa10166-e8c5-41a9-9565-061dcd715b7f']) {
      await server
        .post(`/users/${id}/promote`)
        .auth(token, { type: 'bearer' })
        .expect(id === 'invalid' ? 400 : 404);
    }
    secondAdmin.isActive = false;
    await server.post(url).auth(token, { type: 'bearer' }).expect(409, {
      statusCode: 409,
      message: 'Cannot promote a blocked user',
      error: 'Conflict',
    });
    expect(secondAdmin.role).toBe(UserRole.user);
    secondAdmin.isActive = true;
    const promote = () =>
      server.post(url).auth(token, { type: 'bearer' }).expect(204, '');
    await promote();
    expect(secondAdmin.role).toBe(UserRole.admin);
    await promote();
    await server
      .get('/users')
      .auth(memberToken, { type: 'bearer' })
      .expect(200);
  });

  it('keeps the last active administrator signed in after a rejected self-block', async () => {
    secondAdmin.isActive = false;
    const token = await signIn();
    const server = request(app.getHttpServer());

    await server
      .delete(`/users/${admin.id.toUpperCase()}`)
      .auth(token, { type: 'bearer' })
      .expect(409, {
        statusCode: 409,
        message: 'Cannot block the last active administrator',
        error: 'Conflict',
      });
    await server.get('/users').auth(token, { type: 'bearer' }).expect(200);
  });

  it('allows self-blocking when another administrator is active', async () => {
    const token = await signIn();
    const server = request(app.getHttpServer());

    await server
      .delete(`/users/${admin.id}`)
      .auth(token, { type: 'bearer' })
      .expect(204, '');
    await server.get('/users').auth(token, { type: 'bearer' }).expect(401);
  });

  it('keeps tokens issued before a block revoked after reactivation', async () => {
    const token = await signIn();
    const operatorToken = await signIn({
      email: secondAdmin.email,
      password: credentials.password,
    });
    const server = request(app.getHttpServer());
    const userUrl = `/users/${admin.id}`;
    const users = (accessToken: string) =>
      server.get('/users').auth(accessToken, { type: 'bearer' });

    await users(token).expect(200);
    await server
      .delete(userUrl)
      .auth(operatorToken, { type: 'bearer' })
      .expect(204, '');
    await users(token).expect(401);
    await server
      .post(`${userUrl}/activate`)
      .auth(operatorToken, { type: 'bearer' })
      .expect(204, '');
    await users(token).expect(401);
    await users(await signIn()).expect(200);
  });

  it('rejects expired tokens and tokens without the current token claims', async () => {
    const jwt = app.get(JwtService);
    const tokens = [
      jwt.sign({ sub: admin.id, tokenVersion: 0 }, { expiresIn: -1 }),
      jwt.sign({ sub: admin.id }),
      jwt.sign({ email: admin.email }),
    ];

    for (const token of tokens) {
      await request(app.getHttpServer())
        .get('/users')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
    }
  });
});
