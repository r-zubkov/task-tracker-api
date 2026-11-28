import {
  ApiActionResponse,
  ApiEntityResponse,
  ApiListResponse,
} from '../../shared/helpers/api-response.helper';
import { HttpException } from '@nestjs/common';
import type { User } from '../../modules/user/user.entity';

export interface CrudInterface<CreateArgs extends unknown[], UpdateDto> {
  getAll(user: User): Promise<ApiListResponse>;
  get(user: User, uuid: string): Promise<ApiEntityResponse | HttpException>;
  create(...args: CreateArgs): Promise<ApiActionResponse | HttpException>;
  update(
    entity: UpdateDto,
    uuid: string,
  ): Promise<ApiActionResponse | HttpException>;
  delete(uuid: string): Promise<ApiActionResponse | HttpException>;
  restore(uuid: string): Promise<ApiActionResponse | HttpException>;
}
