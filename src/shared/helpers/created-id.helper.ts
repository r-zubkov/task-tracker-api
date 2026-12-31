import { InternalServerErrorException } from '@nestjs/common';
import type { InsertResult } from 'typeorm';

export function createdId(result: InsertResult): { id: string } {
  const id: unknown = result.identifiers[0]?.id;
  if (typeof id !== 'string') {
    throw new InternalServerErrorException('Missing generated ID');
  }
  return { id };
}
