import { Transform, TransformFnParams } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

function parseInteger({ value }: TransformFnParams): number {
  // The global pipe may have already transformed the query.
  if (typeof value === 'number') return value;
  return typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
}

export class PageQueryDto {
  @Transform(parseInteger)
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  offset = 0;

  @Transform(parseInteger)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 50;
}
