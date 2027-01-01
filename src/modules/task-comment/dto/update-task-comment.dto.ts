import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';
import { Expose } from 'class-transformer';

export class UpdateTaskCommentDto {
  @IsString()
  @Length(1, 1000)
  @Expose()
  @ApiProperty({
    minLength: 1,
    maxLength: 1000,
    example: 'The release is scheduled for December 2.',
  })
  declare readonly text: string;

  @IsString()
  @Length(1, 150)
  @Expose()
  @ApiProperty({
    minLength: 1,
    maxLength: 150,
    example: 'Corrected the release date',
  })
  declare readonly changeReason: string;
}
