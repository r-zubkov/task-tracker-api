import { IsUUID } from 'class-validator';

export class TransferProjectOwnerDto {
  @IsUUID('4')
  declare readonly userId: string;
}
