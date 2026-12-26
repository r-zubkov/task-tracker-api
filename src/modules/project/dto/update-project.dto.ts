import { Expose } from 'class-transformer';
import { IsOptional, IsString, Length, ValidateIf } from 'class-validator';

export class UpdateProjectDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(1, 50)
  @Expose()
  declare readonly name?: string;

  @IsOptional()
  @IsString()
  @Length(1, 500)
  @Expose()
  declare readonly description?: string | null;
}
