import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class TransferProjectOwnerDto {
  @IsUUID('4')
  @ApiProperty({
    format: 'uuid',
    pattern:
      '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89aAbB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$',
    example: 'e5cfca96-bc87-4d4a-9b6b-65933ccbdf8f',
  })
  declare readonly userId: string;
}
