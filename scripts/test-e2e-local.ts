import { spawn, spawnSync } from 'node:child_process';

const composeFile = 'docker-compose.test.yml';
const postgresService = 'postgres-test-clean';
const postgresDatabase = 'matchit_test_clean';
const databaseName = 'matchit_e2e';
const databaseUrl = 'postgresql://postgres:postgres@localhost:5434/matchit_e2e';

const composeArgs = ['compose', '-f', composeFile];
const isWindows = process.platform === 'win32';
const npmCommand = isWindows ? 'npm.cmd' : 'npm';

const testEnvironment: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'test',
  DATABASE_URL: databaseUrl,
  JWT_SECRET: 'local-e2e-test-secret',
  E2E_ADMIN_PASSWORD: 'Admin12345!',
  E2E_CANDIDATE_PASSWORD: 'Candidate12345!',
  E2E_RECRUITER_PASSWORD: 'Recruiter12345!',
};

function runCommand(
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv = testEnvironment,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: 'inherit',
      env,
      shell: isWindows && command === 'npm.cmd',
    });

    child.on('error', (error) => {
      reject(new Error(`Could not start "${command}": ${error.message}`));
    });

    child.on('close', (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(
        new Error(
          `${command} ${args.join(' ')} failed with ${
            signal ? `signal ${signal}` : `exit code ${code}`
          }.`,
        ),
      );
    });
  });
}

function runDockerSync(args: string[]): string {
  const result = spawnSync('docker', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  if (result.error) {
    throw new Error(`Could not run Docker: ${result.error.message}`);
  }

  if (result.status !== 0) {
    throw new Error(
      result.stderr?.trim() ||
        `docker ${args.join(' ')} failed with exit code ${result.status}.`,
    );
  }

  return result.stdout.trim();
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function waitForPostgres(): Promise<void> {
  console.log('Waiting for the E2E PostgreSQL service...');

  for (let attempt = 1; attempt <= 30; attempt++) {
    const result = spawnSync(
      'docker',
      [
        ...composeArgs,
        'exec',
        '-T',
        postgresService,
        'pg_isready',
        '-U',
        'postgres',
        '-d',
        postgresDatabase,
      ],
      { stdio: 'ignore' },
    );

    if (result.error) {
      throw new Error(
        `Could not check PostgreSQL readiness: ${result.error.message}`,
      );
    }

    if (result.status === 0) {
      console.log('E2E PostgreSQL is ready.');
      return;
    }

    await delay(2000);
  }

  throw new Error(
    'E2E PostgreSQL did not become ready within 60 seconds. Check Docker Desktop and port 5434.',
  );
}

function ensureE2EDatabase(): void {
  const exists = runDockerSync([
    ...composeArgs,
    'exec',
    '-T',
    postgresService,
    'psql',
    '-U',
    'postgres',
    '-tAc',
    `SELECT 1 FROM pg_database WHERE datname = '${databaseName}'`,
  ]);

  if (exists === '1') {
    console.log(`Database "${databaseName}" already exists; keeping it.`);
    return;
  }

  console.log(`Creating isolated database "${databaseName}"...`);

  runDockerSync([
    ...composeArgs,
    'exec',
    '-T',
    postgresService,
    'createdb',
    '-U',
    'postgres',
    databaseName,
  ]);

  console.log(`Database "${databaseName}" created successfully.`);
}

async function main(): Promise<void> {
  console.log('');
  console.log('===================================');
  console.log('     MatchIT Local E2E Tests');
  console.log('===================================');
  console.log('');
  console.log('Using the dedicated local E2E database on localhost:5434.');
  console.log('No development or production database will be used.');
  console.log('');

  console.log('Step 1/7: Starting the dedicated PostgreSQL test service...');

  await runCommand(
    'docker',
    [...composeArgs, 'up', '-d', postgresService],
    process.env,
  );

  console.log('');
  console.log('Step 2/7: Waiting for PostgreSQL...');
  await waitForPostgres();

  console.log('');
  console.log('Step 3/7: Ensuring the isolated E2E database exists...');
  ensureE2EDatabase();

  console.log('');
  console.log('Step 4/7: Generating Prisma Client...');
  await runCommand(npmCommand, ['run', 'db:generate']);

  console.log('');
  console.log('Step 5/7: Applying migrations and base seed...');
  await runCommand(npmCommand, ['run', 'db:migrate:deploy']);
  await runCommand(npmCommand, ['run', 'db:seed']);

  console.log('');
  console.log('Step 6/7: Creating E2E fixtures...');
  await runCommand(npmCommand, ['run', 'db:seed:e2e']);

  console.log('');
  console.log('Step 7/7: Running E2E tests...');
  await runCommand(npmCommand, ['run', 'test:e2e:jest']);

  console.log('');
  console.log('===================================');
  console.log('All local E2E tests passed.');
  console.log('===================================');
}

main().catch((error: unknown) => {
  console.error('');
  console.error('Local E2E setup or tests failed.');

  if (error instanceof Error) {
    console.error(error.message);
  } else {
    console.error('An unexpected error occurred.');
  }

  process.exitCode = 1;
});
