import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Request } from 'express';
import ipaddr from 'ipaddr.js';
import type { Queryable } from '../../platform/database/database.js';
import { AppError } from '../../platform/http/shared-error.js';

export const rawBodies = new WeakMap<IncomingMessage, Buffer>();
export const generateSecret = () => randomBytes(32).toString('base64url');
export const digest = (value: string | Buffer) =>
  createHash('sha256').update(value).digest('hex');
export function seal(key: string | undefined, scope: string, value: string) {
  if (!key)
    throw new AppError(
      'encryption_unavailable',
      'validation',
      'Configure ENCRYPTION_KEY on the API before enabling encrypted credentials',
      400
    );
  const iv = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), iv);
  cipher.setAAD(Buffer.from(scope));
  return Buffer.concat([
    iv,
    cipher.update(value, 'utf8'),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString('base64');
}
export function open(key: string | undefined, scope: string, value: string) {
  const bytes = Buffer.from(value, 'base64');
  const cipher = createDecipheriv(
    'aes-256-gcm',
    Buffer.from(key ?? '', 'hex'),
    bytes.subarray(0, 12)
  );
  cipher.setAAD(Buffer.from(scope));
  cipher.setAuthTag(bytes.subarray(-16));
  return Buffer.concat([
    cipher.update(bytes.subarray(12, -16)),
    cipher.final(),
  ]).toString();
}
function network(value: string): [ipaddr.IPv4 | ipaddr.IPv6, number] {
  if (value.includes('/')) return ipaddr.parseCIDR(value);
  const addr = ipaddr.process(value);
  return [addr, addr.kind() === 'ipv4' ? 32 : 128];
}
export function validateIps(ips: string[]) {
  try {
    ips.forEach(network);
  } catch {
    throw new AppError(
      'invalid_network',
      'validation',
      'Enter valid IP addresses or CIDR ranges',
      400
    );
  }
}
function matches(ip: string, value: string) {
  const addr = ipaddr.process(ip),
    [base, bits] = network(value);
  return addr.kind() === base.kind() && addr.match(base, bits);
}
export async function authorize(
  db: Queryable,
  key: string | undefined,
  id: string,
  req: Request
) {
  const row = (
    await db.query(
      'SELECT * FROM advertiser_integrations WHERE advertiser_id=$1',
      [id]
    )
  ).rows[0];
  async function deny(reason: string, status = 401): Promise<never> {
    if (row) await logPostback(db, id, reason);
    throw new AppError(
      'postback_denied',
      status === 401 ? 'authentication' : 'authorization',
      'Postback authorization failed',
      status
    );
  }
  if (!row?.enabled || !row.credential) return deny('disabled');
  if (
    row.allowed_ips &&
    !row.allowed_ips
      .split(',')
      .some((range: string) => matches(req.ip ?? '0.0.0.0', range))
  )
    return deny('ip_denied', 403);
  if (row.mode === 'api_key') {
    const supplied = digest(
      req.get('X-API-Key') ?? req.get('X-Postback-Key') ?? ''
    );
    if (!timingSafeEqual(Buffer.from(supplied), Buffer.from(row.credential)))
      return deny('invalid_key');
    return;
  }
  const ts = req.get('X-Timestamp') ?? '',
    nonce = req.get('X-Nonce') ?? '',
    signature = req.get('X-Signature') ?? '';
  if (
    !/^\d{10}$/.test(ts) ||
    Math.abs(Date.now() / 1000 - Number(ts)) > 300 ||
    !/^[\w-]{16,128}$/.test(nonce) ||
    !/^([0-9a-f]{64})$/i.test(signature)
  )
    return deny('invalid_headers');
  const body = req.method === 'GET' ? '' : rawBodies.get(req);
  if (body === undefined) return deny('missing_body');
  const data = [ts, nonce, req.method, req.originalUrl, digest(body)].join(
    '\n'
  );
  let secret: string;
  try {
    secret = open(key, id, row.credential);
  } catch {
    return deny('credential_unavailable');
  }
  const expected = createHmac('sha256', secret).update(data).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature, 'hex')))
    return deny('invalid_signature');
  try {
    await db.query(
      'INSERT INTO postback_nonces(advertiser_id,nonce) VALUES ($1,$2)',
      [id, nonce]
    );
  } catch (e) {
    if ((e as { code?: string }).code === '23505') return deny('replay');
    throw e;
  }
}
export function logPostback(db: Queryable, id: string, outcome: string) {
  return db.query(
    'INSERT INTO postback_logs(advertiser_id,outcome) VALUES ($1,$2)',
    [id, outcome]
  );
}
