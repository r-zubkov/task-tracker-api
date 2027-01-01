import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Length } from 'class-validator';
import { Expose } from 'class-transformer';

export class CreateProjectDto {
  @IsString()
  @Length(1, 50)
  @Expose()
  @ApiProperty({ minLength: 1, maxLength: 50, example: 'Release planning' })
  declare readonly name: string;

  @IsString()
  @Length(1, 500)
  @Expose()
  @IsOptional()
  @ApiPropertyOptional({ minLength: 1, maxLength: 500, nullable: true })
  declare readonly description?: string;
}
