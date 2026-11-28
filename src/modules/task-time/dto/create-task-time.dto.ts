import {
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
} from 'class-validator';
import { Expose } from 'class-transformer';

export class CreateTaskTimeDto {
  @IsString()
  @Length(19, 19)
  @Expose()
  @IsOptional()
  declare readonly date?: string;

  @IsInt()
  @IsPositive()
  @Min(1)
  @Max(4294967295)
  @Expose()
  declare readonly timeSpent: number;

  @IsUUID()
  declare readonly task: string;

  @IsUUID()
  declare readonly author: string;
}
