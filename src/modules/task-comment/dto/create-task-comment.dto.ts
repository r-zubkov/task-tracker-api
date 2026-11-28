import { IsString, IsUUID, Length } from 'class-validator';
import { Expose } from 'class-transformer';

export class CreateTaskCommentDto {

  @IsString()
  @Length(1, 1000)
  @Expose()
  declare readonly text: string;

  @IsUUID()
  declare readonly task: string;

  @IsUUID()
  declare readonly author: string;
}
