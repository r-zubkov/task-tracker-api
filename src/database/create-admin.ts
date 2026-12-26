import { readFile } from 'node:fs/promises';
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { parseArgs } from 'node:util';
import { createFirstAdmin } from '../modules/user/create-first-admin';
import { UserSubscriber } from '../modules/user/user.subscriber';
import dataSource from './data-source';

async function promptForCredentials() {
  if (!stdin.isTTY || !stdout.isTTY) {
    throw new Error(
      'Use an interactive terminal or pass --email and --password-file.',
    );
  }

  let hidden = false;
  const output = new Writable({
    write(chunk: Buffer, _encoding, done) {
      if (!hidden) stdout.write(chunk);
      done();
    },
  });
  const terminal = createInterface({
    input: stdin,
    output,
    terminal: true,
    historySize: 0,
  });
  const controller = new AbortController();
  terminal.on('SIGINT', () => terminal.close());
  terminal.on('close', () => controller.abort());
  const options = { signal: controller.signal };
  try {
    const email = (await terminal.question('Email: ', options)).trim();
    hidden = true;
    stdout.write('Password: ');
    const password = await terminal.question('', options);
    stdout.write('\nRepeat password: ');
    const confirmation = await terminal.question('', options);
    stdout.write('\n');
    if (password !== confirmation) {
      throw new Error('Passwords do not match.');
    }
    return { email, password };
  } finally {
    terminal.close();
  }
}

async function readCredentials() {
  const { values } = parseArgs({
    options: {
      email: { type: 'string' },
      'password-file': { type: 'string' },
    },
  });
  const email = values.email?.trim();
  const path = values['password-file'];
  if (email === undefined && path === undefined) {
    return promptForCredentials();
  }
  if (!email || !path) {
    throw new Error('Pass --email and --password-file together.');
  }
  const password = await readFile(path, 'utf8');
  return { email, password: password.replace(/\r?\n$/, '') };
}

async function main() {
  const credentials = await readCredentials();
  dataSource.setOptions({ logging: false });
  await dataSource.initialize();
  try {
    // The standalone data source runs outside Nest's UserModule.
    new UserSubscriber(dataSource);
    const created = await createFirstAdmin(dataSource, credentials);
    console.log(
      created
        ? `Administrator created for ${credentials.email}.`
        : 'An administrator already exists. Skipping setup.',
    );
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Administrator setup failed.',
  );
  process.exitCode = 1;
});
