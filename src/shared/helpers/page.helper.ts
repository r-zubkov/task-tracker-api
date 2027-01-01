import type { SelectQueryBuilder } from 'typeorm';
import type { PageQueryDto } from '../dto/page-query.dto';

export interface Page<T> {
  items: T[];
  nextOffset: number | null;
}

export function pageOptions(page: PageQueryDto) {
  return {
    order: { id: 'ASC' as const },
    skip: page.offset,
    take: page.limit + 1,
  };
}

export async function pageByCreationDate<
  T extends { created: Date; id: string },
>(query: SelectQueryBuilder<T>, page: PageQueryDto): Promise<Page<T>> {
  const { skip, take } = pageOptions(page);
  const rows = await query
    .orderBy(`${query.alias}.created`, 'DESC')
    .addOrderBy(`${query.alias}.id`, 'ASC')
    .skip(skip)
    .take(take)
    .getMany();
  return toPage(rows, page);
}

export function toPage<T>(rows: T[], { offset, limit }: PageQueryDto): Page<T> {
  return {
    items: rows.slice(0, limit),
    nextOffset: rows.length > limit ? offset + limit : null,
  };
}
