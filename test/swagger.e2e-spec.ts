import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import request from 'supertest';
import { setupSwagger } from '../src/openapi/swagger';

describe('Swagger routes', () => {
  it.each([
    ['without --swagger', [], 404],
    ['with --swagger', ['--swagger'], 200],
  ] as const)('serves documentation %s', async (_label, args, status) => {
    const module = await Test.createTestingModule({}).compile();
    const app = module.createNestApplication<INestApplication<Server>>();
    const argv = jest.replaceProperty(process, 'argv', [
      ...process.argv.slice(0, 2),
      ...args,
    ]);
    try {
      setupSwagger(app);
      await app.init();
      const server = request(app.getHttpServer());
      await server.get('/docs').expect(status);
      await server.get('/docs-json').expect(status);
    } finally {
      argv.restore();
      await app.close();
    }
  });
});
