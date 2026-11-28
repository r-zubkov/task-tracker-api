import {
  IsEnum,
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
import { PriorityType } from '../task.entity';

export class CreateTaskDto {
  @IsString()
  @Length(1, 50)
  @Expose()
  declare readonly name: string;

  @IsEnum(PriorityType)
  declare readonly priority: PriorityType;

  @IsInt()
  @IsPositive()
  @Min(1)
  @Max(4294967295)
  @Expose()
  declare readonly estimatedTime: number;

  @IsString()
  @Length(1, 5000)
  @Expose()
  @IsOptional()
  declare readonly description?: string;

  @IsUUID()
  declare readonly executor: string;

  @IsUUID()
  declare readonly checker: string;

  @IsString()
  @Length(19, 19)
  @Expose()
  @IsOptional()
  declare readonly timeStart?: string;

  @IsString()
  @Length(19, 19)
  @Expose()
  @IsOptional()
  declare readonly timeEnd?: string;
}
