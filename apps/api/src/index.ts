import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRuntime } from './app-runtime.js';
import { createApp } from './platform/http/create-app.js';
import { createLogger } from './platform/logging/logger.js';

loadLocalEnvFiles();

const logger = createLogger('api');

async function bootstrap() {
  try {
    logger.info('server_boot_start');
    const runtime = await createRuntime();
    const app = createApp(runtime);

    let draining = false;
    setInterval(async () => {
      if (draining) return;
      draining = true;
      try {
        await runtime.integrations.drain();
      } catch {
        logger.error('callback_worker_failed', {});
      } finally {
        draining = false;
      }
    }, 5000).unref();
    app.listen(runtime.config.apiPort, () => {
      logger.info('server_started', { port: runtime.config.apiPort });
    });
  } catch (error) {
    const bootError = error instanceof Error ? error : new Error(String(error));
    logger.error('server_boot_failed', {
      message: bootError.message,
      stack: bootError.stack,
    });
    throw bootError;
  }
}

bootstrap().catch((error: Error) => {
  logger.error('server_boot_failed', {
    message: error.message,
    stack: error.stack,
  });
  process.exitCode = 1;
});

function loadLocalEnvFiles() {
  const cwd = process.cwd();
  for (const fileName of ['.env', '.env.local']) {
    const path = resolve(cwd, fileName);
    if (!existsSync(path)) {
      continue;
    }

    const contents = readFileSync(path, 'utf8');
    for (const line of contents.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) {
        continue;
      }

      const equalsIndex = trimmed.indexOf('=');
      if (equalsIndex <= 0) {
        continue;
      }

      const key = trimmed.slice(0, equalsIndex).trim();
      if (!key || process.env[key] !== undefined) {
        continue;
      }

      const value = unquote(trimmed.slice(equalsIndex + 1).trim());
      process.env[key] = value;
    }
  }
}

function unquote(value: string) {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }

  return value;
}
