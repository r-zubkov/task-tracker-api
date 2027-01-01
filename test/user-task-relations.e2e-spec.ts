import { strict as assert } from 'node:assert';
import { DataSource } from 'typeorm';
import { createDatabaseOptions } from '../src/database/database-options';
import { TaskComment } from '../src/modules/task-comment/task-comment.entity';
import { TaskTimeEntry } from '../src/modules/task-time-entry/task-time-entry.entity';
import { User } from '../src/modules/user/user.entity';

class UserTaskTestDataSource extends DataSource {
  public override buildMetadatas(): Promise<void> {
    return super.buildMetadatas();
  }
}

// The project builds with Node 20 typings and runs on Node 24.
const { DatabaseSync } = jest.requireActual<{
  DatabaseSync: new (path: string) => {
    exec(sql: string): void;
    prepare(sql: string): { all(...values: unknown[]): object[] };
    close(): void;
  };
}>('node:sqlite');

describe('User task relations', () => {
  it('keeps authored tasks, comments and time entries separate from assignments', async () => {
    const options = createDatabaseOptions();
    assert(options.type === 'mysql');
    const dataSource = new UserTaskTestDataSource({
      ...options,
      database: 'main',
      migrations: [],
    });
    await dataSource.buildMetadatas();
    const userMetadata = dataSource.getMetadata(User);
    for (const entity of [TaskComment, TaskTimeEntry]) {
      const author = dataSource
        .getMetadata(entity)
        .findRelationWithPropertyPath('author');
      expect(author?.inverseRelation?.entityMetadata).toBe(userMetadata);
      expect(author?.inverseRelation?.inverseEntityMetadata.target).toBe(
        entity,
      );
    }
    const db = new DatabaseSync(':memory:');

    try {
      db.exec(`
        CREATE TABLE user (id TEXT PRIMARY KEY);
        CREATE TABLE task (
          id TEXT PRIMARY KEY, authorId TEXT, assigneeId TEXT
        );
        INSERT INTO user VALUES ('alice'), ('bob'), ('carol');
        INSERT INTO task VALUES
          ('authored', 'alice', 'bob'),
          ('assigned', 'carol', 'alice'),
          ('unrelated', 'bob', 'carol');
      `);

      const queryRunner = dataSource.createQueryRunner();
      // Execute TypeORM's MySQL SELECT against the in-memory fixtures.
      jest
        .spyOn(queryRunner, 'query')
        .mockImplementation((sql, params: unknown[] = []) => {
          const rows = db.prepare(sql).all(...params);
          return Promise.resolve({ raw: rows, records: rows });
        });

      const user = await queryRunner.manager
        .getRepository(User)
        .createQueryBuilder('user')
        .leftJoin('user.authoredTasks', 'authored')
        .leftJoin('user.assignedTasks', 'assigned')
        .select(['user.id', 'authored.id', 'assigned.id'])
        .where('user.id = :id', { id: 'alice' })
        .getOneOrFail();

      expect(user.authoredTasks.map((task) => task.id)).toEqual(['authored']);
      expect(user.assignedTasks.map((task) => task.id)).toEqual(['assigned']);
    } finally {
      db.close();
    }
  });
});
