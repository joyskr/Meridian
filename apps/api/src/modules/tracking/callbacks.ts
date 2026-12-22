import { open } from './postbacks.js';
import { AppError } from '../../platform/http/shared-error.js';
import { isIP } from 'node:net';
import { request } from 'node:https';
import { resolve4 } from 'node:dns/promises';
import ipaddr from 'ipaddr.js';
import type { Queryable } from '../../platform/database/database.js';
import type { ConversionRecord } from '../conversions/conversion-types.js';
import {
  attributionKeys,
  clickValues,
  expand,
  validTemplate,
} from './templates.js';

export async function enqueueCallback(db: Queryable, row: ConversionRecord,revive=false) {
  if (
    !row.postback_eligible ||
    !row.conversion_visible_to_publisher ||
    !row.click_id ||
    !row.offer_assignment_id ||
    !row.offer_id ||
    !row.publisher_id
  )
    return;
  const result = await db.query(
    `SELECT a.callback_mode,a.callback_method,a.callback_url,p.callback_url AS default_url,p.callback_method AS default_method,p.callback_auth,c.* FROM offer_assignments a JOIN publishers p ON p.id=a.publisher_id
 JOIN clicks c ON c.offer_assignment_id=a.id JOIN publisher_approved_conversions_v3 v ON v.click_id=c.id AND v.organization_id=a.organization_id AND v.publisher_id=p.id AND v.id=$4 WHERE a.id=$1 AND a.organization_id=$2 AND c.id=$3`,
    [row.offer_assignment_id, row.organization_id, row.click_id, row.id]
  );
  const click = result.rows[0];
  if (!click || click.callback_mode === 'disabled') return;
  const inherited = click.callback_mode === 'inherit';
  const template = inherited ? click.default_url : click.callback_url;
  if (!template) return;
  const attribution = Object.fromEntries(
    attributionKeys.map((k) => [k, click['attribution_' + k]])
  );
  const target = expand(template, {
    ...clickValues(
      {
        assignment_id: row.offer_assignment_id,
        publisher_id: row.publisher_id,
        offer_id: row.offer_id,
        advertiser_id: row.advertiser_id,
      },
      row.click_id,
      attribution
    ),
    conversion_id: row.id,
    event_type: row.event_type,
    payout: Number(row.publisher_payout).toFixed(2),
  });
  if(revive)await db.query("UPDATE publisher_callbacks SET state='pending',attempts=0,next_attempt=NOW(),target=$2,method=$3,auth=$4,inherited=$5,template=$6 WHERE conversion_id=$1 AND state='cancelled'",[row.id,target,inherited?click.default_method:click.callback_method,inherited?click.callback_auth:null,inherited,template]);
  await db.query(
    `INSERT INTO publisher_callbacks(conversion_id,assignment_id,organization_id,target,method,auth,inherited,template)
 VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(conversion_id) DO NOTHING`,
    [
      row.id,
      row.offer_assignment_id,
      row.organization_id,
      target,
      inherited ? click.default_method : click.callback_method,
      inherited ? click.callback_auth : null,
      inherited,
      template,
    ]
  );
}

// Resolve once and pin the TCP connection while retaining TLS hostname checks.

export async function publicAddress(host: string) {
  const addresses = await resolve4(host);
  if (
    !addresses.length ||
    addresses.some((ip) => ipaddr.parse(ip).range() !== 'unicast')
  )
    throw new Error('Nonpublic address');
  return addresses[0];
}
function safeTemplate(value: string) {
  if (!validTemplate(value, true)) return false;
  const host = new URL(value).hostname;
  return (
    host.includes('.') &&
    !isIP(host) &&
    !host.startsWith('[') &&
    !host.endsWith('.local') &&
    !host.endsWith('.localhost')
  );
}
export async function validateDestination(
  value: string,
  lookup = publicAddress
) {
  try {
    if (safeTemplate(value) && (await lookup(new URL(value).hostname))) return;
  } catch {
    // Return the same validation error for DNS failures and private addresses.
  }
  throw new AppError(
    'invalid_callback',
    'validation',
    'Use a public HTTPS hostname with valid query macros and public IPv4 DNS',
    400
  );
}
export async function deliver(
  url: URL,
  id: string,
  method: string,
  token?: string
) {
  const address = await publicAddress(url.hostname);
  const body = method === 'POST' ? url.search.slice(1) : undefined;
  if (method === 'POST') url.search = '';
  return new Promise<number>((resolve, reject) => {
    const req = request(
      url,
      {
        agent: false,
        family: 4,
        lookup: (_host, _opts, done) => done(null, address, 4),
        method,
        headers: {
          'Idempotency-Key': id,
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
          ...(method === 'POST'
            ? { 'Content-Type': 'application/x-www-form-urlencoded' }
            : {}),
        },
        signal: AbortSignal.timeout(5000),
      },
      (res) => {
        resolve(res.statusCode ?? 0);
        res.destroy();
      }
    );
    req.on('error', reject);
    req.end(body);
  });
}
export async function drainCallbacks(
  db: Queryable,
  key: string | undefined,
  send = deliver
) {
  const due = await db.query(
    `SELECT conversion_id,attempts FROM publisher_callbacks WHERE state IN ('pending','sending') AND next_attempt<=NOW() ORDER BY next_attempt LIMIT 10`
  );
  for (const item of due.rows) {
    const id = item.conversion_id;
    const claimed = await db.query(
      `UPDATE publisher_callbacks SET state='sending', attempts=attempts+1,next_attempt=$3
 WHERE conversion_id=$1 AND attempts=$2 AND state IN ('pending','sending') AND next_attempt<=NOW() RETURNING target,attempts,method,auth,assignment_id,inherited,template`,
      [id, item.attempts, new Date(Date.now() + 120000)]
    );
    if (!claimed.rows.length) continue;
    const {
      target,
      attempts,
      method,
      auth,
      assignment_id,
      inherited,
      template,
    } = claimed.rows[0];

    let status = 0;
    const approved =
      safeTemplate(target) &&
      (
        await db.query(
          'SELECT id FROM publisher_approved_conversions_v3 WHERE id=$1',
          [id]
        )
      ).rows.length === 1;
    if (approved && attempts <= 3) {
      try {
        const current = (
          await db.query(
            'SELECT a.callback_mode,a.callback_url,a.callback_method,p.callback_url AS default_url,p.callback_method AS default_method,p.id,p.callback_auth FROM offer_assignments a JOIN publishers p ON p.id=a.publisher_id WHERE a.id=$1',
            [assignment_id]
          )
        ).rows[0];
        if (
          (template &&
            template !==
              (inherited ? current.default_url : current.callback_url)) ||
          method !==
            (inherited ? current.default_method : current.callback_method) ||
          current.callback_mode !== (inherited ? 'inherit' : 'custom') ||
          (inherited && current.callback_auth !== auth)
        ) {
          await db.query(
            "UPDATE publisher_callbacks SET state='cancelled' WHERE conversion_id=$1",
            [id]
          );
          continue;
        }
        status = await send(
          new URL(target),
          id,
          method,
          auth ? open(key, current.id, auth) : undefined
        );
      } catch {
        status = 0;
      }
    }
    const retryable = !status || status === 429 || status >= 500;
    const state = !approved
      ? 'blocked'
      : status >= 200 && status < 300
        ? 'delivered'
        : retryable && attempts < 3
          ? 'pending'
          : 'failed';
    await db.query(
      `UPDATE publisher_callbacks SET state=$2,http_status=$3,next_attempt=$4 WHERE conversion_id=$1 AND attempts=$5 AND state='sending'`,
      [
        id,
        state,
        status || null,
        new Date(Date.now() + attempts * 30000),
        attempts,
      ]
    );
  }
}
