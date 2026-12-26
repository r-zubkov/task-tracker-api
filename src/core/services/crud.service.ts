import { ObjectLiteral, Repository, SelectQueryBuilder } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { User } from '../../modules/user/user.entity';
import { HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
import {
  ApiActionResponse,
  ApiEntityResponse,
  ApiListResponse,
  ApiResponseHelper,
} from '../../shared/helpers/api-response.helper';

export abstract class CrudService<Entity extends ObjectLiteral> {
  protected abstract entityAlias: string;

  protected constructor(protected repository: Repository<Entity>) {}

  protected abstract buildEntityReadQuery(
    user: User,
    uuid?: string,
  ): SelectQueryBuilder<Entity>;

  async getEntity(
    user: User,
    uuid: string,
    notFoundMsg?: string,
  ): Promise<ApiEntityResponse | HttpException> {
    const entity = await this.buildEntityReadQuery(user, uuid).getOne();

    if (!entity) {
      throw new HttpException(
        notFoundMsg || 'Entity not found',
        HttpStatus.NOT_FOUND,
      );
    }

    return ApiResponseHelper.entity(entity);
  }

  async getEntityList(user: User): Promise<ApiListResponse> {
    const query = this.buildEntityReadQuery(user);

    const result = await query
      .orderBy(`${this.entityAlias}.created`, 'DESC')
      .getMany();
    return ApiResponseHelper.list(result);
  }

  async createEntity(
    entity: QueryDeepPartialEntity<Entity>,
  ): Promise<ApiActionResponse | HttpException> {
    try {
      const result = await this.repository.insert(entity);
      return ApiResponseHelper.successAction(
        'Entity successfully created',
        result,
      );
    } catch {
      throw new HttpException(
        'An error occurred while creating entity',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  async updateEntity(
    entity: QueryDeepPartialEntity<Entity>,
    entityUUID: string,
  ): Promise<ApiActionResponse | HttpException> {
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
    return ApiResponseHelper.successAction(
      'Entity successfully updated',
      result,
    );
  }

  protected async updateStatus(
    uuid: string,
    status: QueryDeepPartialEntity<Entity> & { isActive: boolean },
    entityName: string,
    completedText: string,
    progressingText: string,
    repository = this.repository,
  ): Promise<ApiActionResponse | HttpException> {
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

    return ApiResponseHelper.successAction(
      `${entityName} successfully ${completedText}`,
      result,
    );
  }
}
