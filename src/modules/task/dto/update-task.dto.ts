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
import { IsDateTime } from '../../../core/decorators/date.decorator';
import { PriorityType } from '../task.entity';

export class UpdateTaskDto {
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
  declare readonly assignee: string;

  @IsDateTime()
  @Expose()
  @IsOptional()
  declare readonly timeStart?: string | null;

  @IsDateTime()
  @Expose()
  @IsOptional()
  declare readonly timeEnd?: string | null;
}
