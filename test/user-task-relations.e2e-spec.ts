import { DataSource } from 'typeorm';
import { createDatabaseOptions } from '../src/database/database-options';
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
  it('loads separate collections for authored, assigned and reviewed tasks', async () => {
    const dataSource = new UserTaskTestDataSource({
      ...createDatabaseOptions(),
      database: 'main',
      migrations: [],
    });
    await dataSource.buildMetadatas();
    const db = new DatabaseSync(':memory:');

    try {
      db.exec(`
        CREATE TABLE user (id TEXT PRIMARY KEY);
        CREATE TABLE task (
          id TEXT PRIMARY KEY, authorId TEXT, executorId TEXT, checkerId TEXT
        );
        INSERT INTO user VALUES ('alice'), ('bob'), ('carol');
        INSERT INTO task VALUES
          ('authored', 'alice', 'bob', 'carol'),
          ('assigned', 'carol', 'alice', 'bob'),
          ('reviewed', 'bob', 'carol', 'alice');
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
        .leftJoin('user.taskAuthor', 'authored')
        .leftJoin('user.taskExecutor', 'assigned')
        .leftJoin('user.taskChecker', 'reviewed')
        .select(['user.id', 'authored.id', 'assigned.id', 'reviewed.id'])
        .where('user.id = :id', { id: 'alice' })
        .getOneOrFail();

      expect(user.taskAuthor.map((task) => task.id)).toEqual(['authored']);
      expect(user.taskExecutor.map((task) => task.id)).toEqual(['assigned']);
      expect(user.taskChecker.map((task) => task.id)).toEqual(['reviewed']);
    } finally {
      db.close();
    }
  });
});
