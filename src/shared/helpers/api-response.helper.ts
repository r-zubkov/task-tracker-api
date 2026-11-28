import { InsertResult, UpdateResult } from 'typeorm';
import { instanceToPlain } from 'class-transformer';

type SerializedEntity = Record<string, unknown>;

export interface ApiActionResponse extends ActionAdditionalFields {
  success: boolean;
  message?: string;
  entity?: SerializedEntity;
}

export interface ApiAuthToken {
  accessToken: string;
  expiresIn: string | undefined;
}

export interface ActionAdditionalFields {
  authToken?: ApiAuthToken;
}

export interface ApiEntityResponse {
  success: boolean;
  entity: SerializedEntity;
}

export interface ApiListResponse {
  success: boolean;
  entityList: SerializedEntity[];
}

export class ApiResponseHelper {
  static successAction(
    message: string,
    entity: InsertResult | UpdateResult | null = null,
    additionalFields: ActionAdditionalFields | null = null,
  ): ApiActionResponse {
    let response: ApiActionResponse = {
      success: true,
      message: message,
    };

    if (entity) {
      response = {
        ...response,
        entity: instanceToPlain(entity.generatedMaps[0]),
      };
    }
    if (additionalFields) {
      response = { ...response, ...additionalFields };
    }

    return response;
  }

  static entity(entityData: object): ApiEntityResponse {
    return {
      success: true,
      entity: instanceToPlain(entityData),
    };
  }

  static list(listData: object[]): ApiListResponse {
    return {
      success: true,
      entityList: listData.map((entity) => instanceToPlain(entity)),
    };
  }
}
