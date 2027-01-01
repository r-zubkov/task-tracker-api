import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DataSource } from 'typeorm';
import { UserCredentialsDto } from './dto/user-credentials.dto';
import { User, UserRole } from './user.entity';

export async function createFirstAdmin(
  dataSource: DataSource,
  credentials: UserCredentialsDto,
): Promise<boolean> {
  const login = plainToInstance(UserCredentialsDto, credentials, {
    excludeExtraneousValues: true,
  });
  const errors = await validate(login);
  if (errors.some(({ property }) => property === 'email')) {
    throw new Error('Enter a valid email address of 5 to 32 characters.');
  }
  if (errors.length) {
    throw new Error('The password must be 5 to 20 characters long.');
  }

  // An empty user table has no row to lock. Keep the named lock and the
  // transaction on the same connection until the insert has committed.
  const runner = dataSource.createQueryRunner();
  const lock = 'task-tracker:first-admin';
  try {
    const [result] = await runner.manager.query<
      { acquired: string | number | null }[]
    >('SELECT GET_LOCK(?, 10) AS acquired', [lock]);
    if (Number(result?.acquired) !== 1) {
      throw new Error(
        'Could not acquire the administrator setup lock. Try again.',
      );
    }
    try {
      return await runner.manager.transaction(async (manager) => {
        const users = manager.getRepository(User);
        if (await users.existsBy({ role: UserRole.admin })) {
          return false;
        }
        if (await users.existsBy({ email: login.email })) {
          throw new Error('This email address is already registered.');
        }
        await users.insert({
          email: login.email,
          password: login.password,
          firstName: 'System',
          lastName: 'Administrator',
          role: UserRole.admin,
        });
        return true;
      });
    } finally {
      await runner.query('SELECT RELEASE_LOCK(?)', [lock]);
    }
  } finally {
    await runner.release();
  }
}
