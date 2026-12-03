import { IsEmail, IsOptional, IsString, Length } from 'class-validator';
import { Expose } from 'class-transformer';
import { IsDate } from '../../../core/decorators/date.decorator';

export class CreateUserDto {
  @IsString()
  @Length(5, 32)
  @IsEmail()
  @Expose()
  declare readonly email: string;

  @IsString()
  @Length(5, 20)
  @Expose()
  declare readonly password: string;

  @IsString()
  @Length(1, 30)
  @Expose()
  declare readonly firstName: string;

  @IsString()
  @Length(1, 30)
  @Expose()
  @IsOptional()
  declare readonly middleName?: string;

  @IsString()
  @Length(1, 30)
  @Expose()
  declare readonly lastName: string;

  @IsDate()
  @Expose()
  @IsOptional()
  declare readonly birthDate?: string | null;

  @IsString()
  @Length(1, 15)
  @Expose()
  @IsOptional()
  declare readonly number?: string;

  @IsString()
  @Length(1, 500)
  @Expose()
  @IsOptional()
  declare readonly description?: string;
}
