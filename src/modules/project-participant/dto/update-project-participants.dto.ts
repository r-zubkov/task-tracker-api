import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsUUID,
} from 'class-validator';

export class UpdateProjectParticipantsDto {
  @IsArray()
  @ArrayUnique()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  @ApiProperty({
    type: 'array',
    items: {
      type: 'string',
      format: 'uuid',
      pattern:
        '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89aAbB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$',
    },
    minItems: 1,
    maxItems: 100,
    uniqueItems: true,
    example: ['e5cfca96-bc87-4d4a-9b6b-65933ccbdf8f'],
  })
  declare userIds: string[];
}
