import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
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
  const insertUser = jest
    .fn()
    .mockResolvedValue({ identifiers: [], generatedMaps: [], raw: [] });
  const admin = Object.assign(new User(), {
    email: credentials.email,
    password: hashSync(credentials.password, 4),
    isActive: true,
    role: UserRole.admin,
  });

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
        insert: insertUser,
        findOne: ({ where }: { where: Pick<User, 'email' | 'isActive'> }) =>
          Promise.resolve(
            where.email === admin.email && where.isActive === admin.isActive
              ? admin
              : null,
          ),
        createQueryBuilder: () => ({
          orderBy: () => ({ getMany: () => Promise.resolve([admin]) }),
        }),
      })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService(authConfig))
      .compile();
    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('rejects an invalid email in POST /auth/sign-in', () => {
    return request(app.getHttpServer())
      .post('/auth/sign-in')
      .send({ email: 'invalid', password: '123456' })
      .expect(400);
  });

  it('passes a valid leap-day birth date unchanged to the repository', async () => {
    const birthDate = '2000-02-29';
    await request(app.getHttpServer())
      .post('/auth/sign-up')
      .send({ ...newUser, birthDate })
      .expect(201, { success: true, message: 'User successfully registered' });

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

  it('requires authentication for a user profile and time report', async () => {
    const userId = '5fa10166-e8c5-41a9-9565-061dcd715b7e';
    const server = request(app.getHttpServer());

    await server.get(`/users/${userId}`).expect(401);
    await server.get(`/users/${userId}/tracked-time`).expect(401);
  });

  it('requires authentication for comments and time entries', async () => {
    const projectId = '5fa10166-e8c5-41a9-9565-061dcd715b7e';
    const taskId = 'eb8fe342-83b1-4572-8433-c5f98c3f985a';
    const taskUrl = `/project/${projectId}/task/${taskId}`;
    const server = request(app.getHttpServer());

    await server.get(`${taskUrl}/task-comment`).expect(401);
    await server.get(`${taskUrl}/task-time`).expect(401);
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

  it('accepts a JWT issued by POST /auth/sign-in on GET /users', async () => {
    const signIn = await request(app.getHttpServer())
      .post('/auth/sign-in')
      .send(credentials)
      .expect(201);

    const signInBody: unknown = signIn.body;
    assert(
      signInBody && typeof signInBody === 'object' && 'authToken' in signInBody,
    );
    const { authToken } = signInBody;
    assert(
      authToken && typeof authToken === 'object' && 'accessToken' in authToken,
    );
    const { accessToken } = authToken;
    assert(typeof accessToken === 'string');
    expect(authToken).toEqual({
      expiresIn: authConfig.AUTH_EXPIRESIN,
      accessToken,
    });

    const users = await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const usersBody: unknown = users.body;
    expect(usersBody).toHaveProperty('entityList', [
      { email: admin.email, isActive: true, role: UserRole.admin },
    ]);
  });
});
