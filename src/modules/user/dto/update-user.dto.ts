import { ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { IsOptional, IsString, Length, ValidateIf } from 'class-validator';
import { Expose } from 'class-transformer';
import { datePattern, IsDate } from '../../../core/decorators/date.decorator';

@ApiSchema({ minProperties: 1 })
export class UpdateUserDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(1, 30)
  @Expose()
  @ApiPropertyOptional({ minLength: 1, maxLength: 30, example: 'Alex' })
  declare readonly firstName?: string;

  @IsString()
  @Length(1, 30)
  @Expose()
  @IsOptional()
  @ApiPropertyOptional({ minLength: 1, maxLength: 30, nullable: true })
  declare readonly middleName?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(1, 30)
  @Expose()
  @ApiPropertyOptional({ minLength: 1, maxLength: 30, example: 'Lee' })
  declare readonly lastName?: string;

  @IsDate()
  @Expose()
  @IsOptional()
  @ApiPropertyOptional({
    type: String,
    format: 'date',
    pattern: datePattern.source,
    example: '1990-04-15',
    nullable: true,
  })
  declare readonly birthDate?: string | null;

  @IsString()
  @Length(1, 15)
  @Expose()
  @IsOptional()
  @ApiPropertyOptional({ minLength: 1, maxLength: 15, nullable: true })
  declare readonly number?: string;

  @IsString()
  @Length(1, 500)
  @Expose()
  @IsOptional()
  @ApiPropertyOptional({ minLength: 1, maxLength: 500, nullable: true })
  declare readonly description?: string;
}
