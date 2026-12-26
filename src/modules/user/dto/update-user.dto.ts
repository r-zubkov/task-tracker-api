import { IsOptional, IsString, Length, ValidateIf } from 'class-validator';
import { Expose } from 'class-transformer';
import { IsDate } from '../../../core/decorators/date.decorator';

export class UpdateUserDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(1, 30)
  @Expose()
  declare readonly firstName?: string;

  @IsString()
  @Length(1, 30)
  @Expose()
  @IsOptional()
  declare readonly middleName?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(1, 30)
  @Expose()
  declare readonly lastName?: string;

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
