import { ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { IsOptional, IsString, Length, ValidateIf } from 'class-validator';

@ApiSchema({ minProperties: 1 })
export class UpdateProjectDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(1, 50)
  @Expose()
  @ApiPropertyOptional({
    minLength: 1,
    maxLength: 50,
    example: 'Release planning',
  })
  declare readonly name?: string;

  @IsOptional()
  @IsString()
  @Length(1, 500)
  @Expose()
  @ApiPropertyOptional({ minLength: 1, maxLength: 500, nullable: true })
  declare readonly description?: string | null;
}
