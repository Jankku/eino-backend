// Entry point of the compiled executable. Without a command, it migrates the database and
// starts the app.
import { Logger, logError } from './util/logger.ts';

const command = process.argv[2];

switch (command) {
  case undefined: {
    const { migrateUp } = await import('./scripts/migrate.ts');
    try {
      await migrateUp();
    } catch (error) {
      logError(error);
      process.exitCode = 1;
      break;
    }
    await import('./app.ts');
    break;
  }
  case 'healthcheck': {
    const { healthcheck } = await import('./scripts/healthcheck.ts');
    process.exitCode = (await healthcheck()) ? 0 : 1;
    break;
  }
  case 'create-admin': {
    await import('./scripts/createadmin.ts');
    break;
  }
  default: {
    Logger.error(`Unknown command ${command}. Commands: healthcheck, create-admin`);
    process.exitCode = 1;
  }
}
