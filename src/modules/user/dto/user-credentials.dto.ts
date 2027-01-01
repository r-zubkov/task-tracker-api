import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, Length } from 'class-validator';
import { Expose } from 'class-transformer';

export class UserCredentialsDto {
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
}
