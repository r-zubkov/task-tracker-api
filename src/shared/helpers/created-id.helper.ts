import { InternalServerErrorException } from '@nestjs/common';

export function createdId(id: unknown): { id: string } {
  if (typeof id !== 'string') {
    throw new InternalServerErrorException('Missing generated ID');
  }
  return { id };
}
