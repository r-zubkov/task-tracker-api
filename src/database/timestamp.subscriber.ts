import {
  EntitySubscriberInterface,
  EventSubscriber,
  InsertEvent,
  ObjectLiteral,
  UpdateEvent,
} from 'typeorm';

// Use the application clock even when the MySQL session runs outside UTC.
@EventSubscriber()
export class TimestampSubscriber implements EntitySubscriberInterface {
  beforeInsert({ entity, metadata }: InsertEvent<ObjectLiteral>) {
    const now = new Date();
    if (metadata.createDateColumn) {
      metadata.createDateColumn.setEntityValue(entity, now);
      metadata.updateDateColumn?.setEntityValue(entity, now);
      return;
    }

    metadata
      .findColumnWithPropertyName('createdAt')
      ?.setEntityValue(entity, now);
    metadata
      .findColumnWithPropertyName('updatedAt')
      ?.setEntityValue(entity, null);
  }

  beforeUpdate({ entity, metadata }: UpdateEvent<ObjectLiteral>) {
    if (!entity) return;
    const column =
      metadata.updateDateColumn ??
      metadata.findColumnWithPropertyName('updatedAt');
    column?.setEntityValue(entity, new Date());
  }
}
