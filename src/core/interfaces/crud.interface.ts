import type { User } from '../../modules/user/user.entity';
import type { PageQueryDto } from '../../shared/dto/page-query.dto';
import type { Page } from '../../shared/helpers/page.helper';

export interface CrudInterface<
  Entity,
  CreateArgs extends unknown[],
  UpdateDto,
> {
  getAll(user: User, page: PageQueryDto): Promise<Page<Entity>>;
  get(user: User, uuid: string): Promise<Entity>;
  create(...args: CreateArgs): Promise<{ id: string }>;
  update(entity: UpdateDto, uuid: string): Promise<void>;
  delete(uuid: string): Promise<void>;
  restore(uuid: string): Promise<void>;
}
