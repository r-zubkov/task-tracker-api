import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
import {
  dateTimePattern,
  IsDateTime,
} from '../../../core/decorators/date.decorator';
import { TaskPriority } from '../task.entity';

export class CreateTaskDto {
  @IsString()
  @Length(1, 50)
  @Expose()
  @ApiProperty({ minLength: 1, maxLength: 50, example: 'Review release notes' })
  declare readonly name: string;

  @IsEnum(TaskPriority)
  @ApiProperty({ enum: TaskPriority })
  declare readonly priority: TaskPriority;

  @IsInt()
  @IsPositive()
  @Min(1)
  @Max(4294967295)
  @Expose()
  @ApiProperty({
    type: 'integer',
    minimum: 1,
    maximum: 4294967295,
    example: 60,
  })
  declare readonly estimatedTime: number;

  @IsString()
  @Length(1, 5000)
  @Expose()
  @IsOptional()
  @ApiPropertyOptional({ minLength: 1, maxLength: 5000, nullable: true })
  declare readonly description?: string;

  @IsUUID()
  @ApiProperty({
    format: 'uuid',
    example: 'e5cfca96-bc87-4d4a-9b6b-65933ccbdf8f',
  })
  declare readonly assignee: string;

  @IsDateTime()
  @Expose()
  @IsOptional()
  @ApiPropertyOptional({
    type: String,
    format: 'date-time',
    pattern: dateTimePattern.source,
    example: '2026-12-01T09:00:00Z',
    nullable: true,
  })
  declare readonly timeStart?: string | null;

  @IsDateTime()
  @Expose()
  @IsOptional()
  @ApiPropertyOptional({
    type: String,
    format: 'date-time',
    pattern: dateTimePattern.source,
    example: '2026-12-01T17:00:00Z',
    nullable: true,
  })
  declare readonly timeEnd?: string | null;
}
