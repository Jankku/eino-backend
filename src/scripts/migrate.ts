import { fileURLToPath } from 'node:url';
import { runner, type RunnerOption } from 'node-pg-migrate';
import { config } from '../config.ts';
import { Logger } from '../util/logger.ts';
import { isCompiled } from '../util/compiled.ts';

// node-pg-migrate doesn't export its loader types.
type MigrationLoader = Extract<
  NonNullable<RunnerOption['migrationLoaderStrategies']>[number]['loader'],
  (...args: never[]) => unknown
>;
type MigrationActions = Awaited<ReturnType<MigrationLoader>>[number]['actions'];

// Bundled at build time, so a compiled executable runs migrations without loading code from disk.
const modules = import.meta.glob<MigrationActions>('../../migrations/*.ts', { eager: true });
const actionsByName = new Map(
  Object.entries(modules).map(([file, actions]) => [file.split('/').at(-1)!, actions]),
);

// node-pg-migrate lists this directory for migration names. In a compiled executable, it's
// embedded with --asset at the root.
const dir = isCompiled
  ? '/$bunfs/root/migrations'
  : fileURLToPath(new URL('../../migrations', import.meta.url));

export const migrateUp = () =>
  runner({
    databaseUrl: config.DATABASE_URL,
    dir,
    direction: 'up',
    migrationsTable: 'pgmigrations',
    checkOrder: true,
    singleTransaction: true,
    logger: {
      debug: () => {},
      info: (message: string) => Logger.info(message),
      warn: (message: string) => Logger.warn(message),
      error: (message: string) => Logger.error(message),
    },
    migrationLoaderStrategies: [
      {
        extensions: ['.ts'],
        loader: (filePaths) =>
          Promise.resolve(
            filePaths.map((filePath) => {
              const actions = actionsByName.get(filePath.split('/').at(-1)!);
              if (!actions) throw new Error(`Migration ${filePath} isn't bundled`);
              return { id: filePath, filePaths: [filePath], actions };
            }),
          ),
      },
    ],
  });
