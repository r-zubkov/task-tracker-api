import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ref, responseSchemas } from './response-schemas';

export function setupSwagger(app: INestApplication) {
  if (!process.argv.slice(2).includes('--swagger')) return;

  const config = new DocumentBuilder()
    .setTitle('Task Tracker API')
    .setVersion('0.2.0')
    .setDescription(
      'Sign in and paste the accessToken into Authorize. Project access requires active membership in an active project. Administrators can access all projects, including suspended ones. Use UTC timestamps and a common unit for estimatedTime and timeSpent.',
    )
    .addBearerAuth()
    .addGlobalResponse(
      {
        status: 400,
        description: 'Invalid input or invalid account or project state.',
        schema: ref('ApiError'),
      },
      {
        status: 500,
        description: 'Internal server error.',
        schema: ref('ApiError'),
        headers: {
          'X-Request-Id': {
            description: 'Request ID for the server log.',
            schema: { type: 'string', format: 'uuid' },
          },
        },
      },
    )
    .build();

  const document = SwaggerModule.createDocument(app, {
    ...config,
    components: { ...config.components, schemas: responseSchemas },
  });
  SwaggerModule.setup('docs', app, document, { raw: ['json'] });
}
