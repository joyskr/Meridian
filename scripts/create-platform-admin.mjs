import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { hash } from 'bcryptjs';
import { Pool } from 'pg';

const PASSWORD_MIN_LENGTH = 8;

const isDirectExecution =
  process.argv[1] != null && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  main().catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    process.exitCode = 1;
  });
}

export async function main(argv = process.argv.slice(2)) {
  loadLocalEnvFiles();

  const { email, password } = parseArgs(argv);
  await assertRequiredInputs(email, password);

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required');
  }

  const pool = new Pool({
    connectionString: databaseUrl
  });

  try {
    const result = await seedPlatformAdmin(pool, { email, password });

    if (result.created) {
      console.log(`Created Platform Admin user ${result.user.id} (${result.user.email})`);
    } else {
      console.log(`Platform Admin user already exists: ${result.user.id} (${result.user.email})`);
      console.log('Password was not modified.');
    }

    console.log(`Add this email to PLATFORM_ADMIN_EMAILS: ${result.user.email}`);
    return result;
  } finally {
    await pool.end();
  }
}

export async function seedPlatformAdmin(pool, input) {
  const email = normalizeEmail(input.email);
  const password = input.password;
  const existing = await pool.query(
    `SELECT id, email
     FROM users
     WHERE email = $1
     LIMIT 1`,
    [email]
  );

  if (existing.rows[0]) {
    return {
      created: false,
      user: existing.rows[0]
    };
  }

  const passwordHash = await hashPassword(password);

  try {
    const created = await pool.query(
      `INSERT INTO users (id, email, password_hash, email_verified_at)
       VALUES ($1, $2, $3, NOW())
       RETURNING id, email`,
      [createPublicId('usr'), email, passwordHash]
    );

    return {
      created: true,
      user: created.rows[0]
    };
  } catch (error) {
    const afterInsert = await pool.query(
      `SELECT id, email
       FROM users
       WHERE email = $1
       LIMIT 1`,
      [email]
    );

    if (afterInsert.rows[0]) {
      return {
        created: false,
        user: afterInsert.rows[0]
      };
    }

    throw error;
  }
}

function parseArgs(argv) {
  const result = {
    email: null,
    password: null
  };

  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === '--email') {
      result.email = argv[index + 1] ?? null;
      index += 1;
      continue;
    }

    if (value === '--password') {
      result.password = argv[index + 1] ?? null;
      index += 1;
      continue;
    }

    if (!result.email) {
      result.email = value;
      continue;
    }

    if (!result.password) {
      result.password = value;
    }
  }

  return result;
}

async function assertRequiredInputs(email, password) {
  if (!email) {
    throw new Error('Email is required');
  }

  if (!password) {
    throw new Error('Password is required');
  }

  if (normalizeEmail(email).length === 0) {
    throw new Error('Email is required');
  }

  if (password.length < PASSWORD_MIN_LENGTH) {
    throw new Error(`Password must be at least ${PASSWORD_MIN_LENGTH} characters long`);
  }
}

function loadLocalEnvFiles() {
  const scriptDirectory = dirname(fileURLToPath(import.meta.url));
  const repoRoot = resolve(scriptDirectory, '..');
  const candidateFiles = [
    resolve(repoRoot, '.env'),
    resolve(repoRoot, '.env.local'),
    resolve(repoRoot, 'apps', 'api', '.env'),
    resolve(repoRoot, 'apps', 'api', '.env.local')
  ];

  for (const filePath of candidateFiles) {
    if (!existsSync(filePath)) {
      continue;
    }

    const contents = readFileSync(filePath, 'utf8');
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

function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

async function hashPassword(password) {
  return hash(password, 12);
}

function createPublicId(prefix) {
  return `${prefix}_${randomBytes(10).toString('hex')}`;
}

function unquote(value) {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }

  return value;
}
