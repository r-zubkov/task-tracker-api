import { IsEmail, IsString, Length } from 'class-validator';
import { Expose } from 'class-transformer';

export class UserCredentialsDto {
  @IsString()
  @Length(5, 32)
  @IsEmail()
  @Expose()
  declare readonly email: string;

  @IsString()
  @Length(5, 20)
  @Expose()
  declare readonly password: string;
}
