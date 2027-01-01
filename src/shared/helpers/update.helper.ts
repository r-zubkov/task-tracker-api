import { HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';

export async function updateById<T extends { id: string }>(
  repository: Repository<T>,
  id: string,
  changes: QueryDeepPartialEntity<T>,
): Promise<void> {
  if (Object.values(changes).every((value) => value === undefined)) {
    throw new HttpException('No fields to update', HttpStatus.BAD_REQUEST);
  }

  const result = await repository.update(id, changes);
  if (!result.affected) {
    throw new NotFoundException('Entity not found');
  }
}

export async function changeActiveStatus<
  T extends { id: string; isActive: boolean },
>(
  repository: Repository<T>,
  id: string,
  changes: QueryDeepPartialEntity<T> & { isActive: boolean },
  entityName: string,
): Promise<void> {
  const result = await repository
    .createQueryBuilder()
    .update()
    .set(changes)
    .where({ id, isActive: !changes.isActive })
    .execute();

  if (result.affected) {
    return;
  }

  // Only a failed transition needs a lookup to distinguish a missing row from a retry.
  const exists = await repository
    .createQueryBuilder()
    .where({ id })
    .getExists();
  if (!exists) {
    throw new NotFoundException(`${entityName} not found`);
  }
  throw new HttpException('Invalid request', HttpStatus.BAD_REQUEST);
}
