import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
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
import { datePattern, IsDate } from '../../../core/decorators/date.decorator';

export class UpdateTaskTimeEntryDto {
  @IsDate()
  @Expose()
  @IsOptional()
  @ApiPropertyOptional({
    type: String,
    format: 'date',
    pattern: datePattern.source,
    example: '2026-12-01',
    description: 'Omit or send null to retain the original date.',
    nullable: true,
  })
  declare readonly date?: string | null;

  @IsInt()
  @IsPositive()
  @Min(1)
  @Max(4294967295)
  @Expose()
  @ApiProperty({
    type: 'integer',
    minimum: 1,
    maximum: 4294967295,
    example: 45,
  })
  declare readonly timeSpent: number;

  @IsString()
  @Length(1, 150)
  @Expose()
  @ApiProperty({
    minLength: 1,
    maxLength: 150,
    example: 'Corrected the release date',
  })
  declare readonly changeReason: string;
}
