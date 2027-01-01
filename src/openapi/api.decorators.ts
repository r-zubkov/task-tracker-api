import { applyDecorators } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiParam,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ref } from './response-schemas';

export function ApiAuthenticated() {
  return applyDecorators(
    ApiBearerAuth(),
    ApiUnauthorizedResponse({
      description:
        'Missing, invalid, expired or revoked token, or inactive account.',
      schema: ref('ApiError'),
    }),
  );
}

export function ApiId(name: string) {
  return ApiParam({ name, schema: { type: 'string', format: 'uuid' } });
}

export function ApiScopedResource() {
  return applyDecorators(
    ApiId('projectId'),
    ApiNotFoundResponse({
      description:
        'Missing or inaccessible project or resource outside the requested scope.',
      schema: ref('ApiError'),
    }),
  );
}
