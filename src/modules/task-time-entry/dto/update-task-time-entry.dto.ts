import {
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';
import { Expose } from 'class-transformer';
import { IsDate } from '../../../core/decorators/date.decorator';

export class UpdateTaskTimeEntryDto {
  @IsDate()
  @Expose()
  @IsOptional()
  declare readonly date?: string | null;

  @IsInt()
  @IsPositive()
  @Min(1)
  @Max(4294967295)
  @Expose()
  declare readonly timeSpent: number;

  @IsString()
  @Length(1, 150)
  @Expose()
  declare readonly changeReason: string;
}
