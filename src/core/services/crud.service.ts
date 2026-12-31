import { ObjectLiteral, Repository, SelectQueryBuilder } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { User } from '../../modules/user/user.entity';
import { HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
import type { PageQueryDto } from '../../shared/dto/page-query.dto';
import { createdId } from '../../shared/helpers/created-id.helper';
import { Page, pageOptions, toPage } from '../../shared/helpers/page.helper';

export abstract class CrudService<Entity extends ObjectLiteral> {
  protected abstract entityAlias: string;

  protected constructor(protected repository: Repository<Entity>) {}

  protected abstract buildEntityReadQuery(
    user: User,
    uuid?: string,
  ): SelectQueryBuilder<Entity>;

  protected async getEntity(user: User, uuid: string): Promise<Entity> {
    const entity = await this.buildEntityReadQuery(user, uuid).getOne();
    if (!entity) {
      throw new NotFoundException('Entity not found');
    }
    return entity;
  }

  protected async getEntityList(
    user: User,
    page: PageQueryDto,
  ): Promise<Page<Entity>> {
    const { skip, take } = pageOptions(page);
    const rows = await this.buildEntityReadQuery(user)
      .orderBy(`${this.entityAlias}.created`, 'DESC')
      .addOrderBy(`${this.entityAlias}.id`, 'ASC')
      .skip(skip)
      .take(take)
      .getMany();
    return toPage(rows, page);
  }

  protected async createEntity(
    entity: QueryDeepPartialEntity<Entity>,
    repository = this.repository,
  ): Promise<{ id: string }> {
    const result = await repository.insert(entity).catch(() => {
      throw new HttpException(
        'An error occurred while creating entity',
        HttpStatus.BAD_REQUEST,
      );
    });
    return createdId(result.identifiers[0]?.id);
  }

  protected async updateEntity(
    entity: QueryDeepPartialEntity<Entity>,
    entityUUID: string,
  ): Promise<void> {
    if (Object.values(entity).every((value) => value === undefined)) {
      throw new HttpException('No fields to update', HttpStatus.BAD_REQUEST);
    }

    const result = await this.repository
      .update(entityUUID, entity)
      .catch(() => {
        throw new HttpException(
          'An error occurred while updating entity',
          HttpStatus.BAD_REQUEST,
        );
      });
    if (!result.affected) {
      throw new NotFoundException('Entity not found');
    }
  }

  protected async updateStatus(
    uuid: string,
    status: QueryDeepPartialEntity<Entity> & { isActive: boolean },
    entityName: string,
    progressingText: string,
    repository = this.repository,
  ): Promise<void> {
    const result = await repository
      .createQueryBuilder()
      .update()
      .set(status)
      .where({ id: uuid, isActive: !status.isActive })
      .execute()
      .catch(() => {
        throw new HttpException(
          `An error occurred while ${progressingText} ${entityName.toLowerCase()}`,
          HttpStatus.BAD_REQUEST,
        );
      });

    if (!result.affected) {
      // The update matches no rows if the record is missing or already in the
      // requested state. Check by ID alone to tell which happened.
      const exists = await repository
        .createQueryBuilder(this.entityAlias)
        .where(`${this.entityAlias}.id = :uuid`, { uuid })
        .getExists();
      if (!exists) {
        throw new NotFoundException(`${entityName} not found`);
      }
      throw new HttpException('Invalid request', HttpStatus.BAD_REQUEST);
    }
  }
}
