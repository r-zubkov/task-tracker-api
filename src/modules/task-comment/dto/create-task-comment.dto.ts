import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';
import { Expose } from 'class-transformer';

export class CreateTaskCommentDto {
  @IsString()
  @Length(1, 1000)
  @Expose()
  @ApiProperty({
    minLength: 1,
    maxLength: 1000,
    example: 'The release is scheduled for December 2.',
  })
  declare readonly text: string;
}
