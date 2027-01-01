import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { IsInt, IsOptional, IsPositive, Max, Min } from 'class-validator';
import { Expose } from 'class-transformer';
import { datePattern, IsDate } from '../../../core/decorators/date.decorator';

export class CreateTaskTimeEntryDto {
  @IsDate()
  @Expose()
  @IsOptional()
  @ApiPropertyOptional({
    type: String,
    format: 'date',
    pattern: datePattern.source,
    example: '2026-12-01',
    description: 'Omit or send null to use the current time.',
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
}
