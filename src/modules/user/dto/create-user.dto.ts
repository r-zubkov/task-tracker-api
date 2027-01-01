import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, Length } from 'class-validator';
import { Expose } from 'class-transformer';
import { datePattern, IsDate } from '../../../core/decorators/date.decorator';

export class CreateUserDto {
  @IsString()
  @Length(5, 32)
  @IsEmail()
  @Expose()
  @ApiProperty({
    minLength: 5,
    maxLength: 32,
    example: 'alex@example.com',
    format: 'email',
  })
  declare readonly email: string;

  @IsString()
  @Length(5, 20)
  @Expose()
  @ApiProperty({
    minLength: 5,
    maxLength: 20,
    example: 'example-pass',
    format: 'password',
    writeOnly: true,
  })
  declare readonly password: string;

  @IsString()
  @Length(1, 30)
  @Expose()
  @ApiProperty({ minLength: 1, maxLength: 30, example: 'Alex' })
  declare readonly firstName: string;

  @IsString()
  @Length(1, 30)
  @Expose()
  @IsOptional()
  @ApiPropertyOptional({ minLength: 1, maxLength: 30, nullable: true })
  declare readonly middleName?: string;

  @IsString()
  @Length(1, 30)
  @Expose()
  @ApiProperty({ minLength: 1, maxLength: 30, example: 'Lee' })
  declare readonly lastName: string;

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
