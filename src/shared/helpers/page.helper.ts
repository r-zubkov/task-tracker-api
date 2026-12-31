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

export function toPage<T>(rows: T[], { offset, limit }: PageQueryDto): Page<T> {
  return {
    items: rows.slice(0, limit),
    nextOffset: rows.length > limit ? offset + limit : null,
  };
}
