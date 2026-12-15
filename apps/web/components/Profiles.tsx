'use client';

import { useEffect, useState } from 'react';
import type { ListMembershipsResponse } from '@meridian/contracts';
import { apiFetch } from '../lib/api';

export type Kind = 'Advertisers' | 'Publishers' | 'Offers';
export type Profile = Record<string, string | null>;
type Field = [
  key: string,
  label: string,
  options?:
    | string[]
    | 'area'
    | 'manager'
    | 'url'
    | 'money'
    | 'days'
    | 'country',
  privateField?: boolean,
];

const terms: Field = [
  'payment_terms',
  'Payment terms',
  [
    'Prepaid',
    'Due on receipt',
    'Net 15',
    'Net 30',
    'Net 45',
    'Net 60',
    'Net 90',
  ],
];
const manager: Field = [
  'account_manager_id',
  'Account manager',
  'manager',
  true,
];
const tags: Field = ['tags', 'Tags (comma separated)'];
const logo: Field = ['logo_url', 'Logo URL', 'url'];
export const groups: Record<Kind, Record<string, Field[]>> = {
  Advertisers: {
    'Company and ownership': [
      ['legal_name', 'Legal company name'],
      ['country', 'Country', 'country'],
      ['phone', 'Phone number'],
      logo,
      ['reference_id', 'Internal reference ID'],
      manager,
      tags,
    ],
    'Payment and tax': [
      terms,
      ['billing_address', 'Billing address', 'area', true],
      ['tax_id', 'Tax ID / GST / VAT', undefined, true],
    ],
  },
  Publishers: {
    'Partner and channels': [
      manager,
      ['business_type', 'Business type', ['Individual', 'Company']],
      ['traffic_sources', 'Traffic sources'],
      ['vertical', 'Vertical'],
      tags,
    ],
    'Payment and verification': [
      terms,
      ['minimum_payout', 'Minimum payout (USD)', 'money'],
      ['payment_method', 'Preferred payment method'],
      [
        'kyc_status',
        'KYC status',
        ['Pending', 'Verified', 'Rejected', 'Expired'],
        true,
      ],
    ],
    Messaging: [
      ['telegram', 'Telegram'],
      ['skype', 'Skype'],
      ['whatsapp', 'WhatsApp'],
    ],
  },
  Offers: {
    'Brand and visibility': [
      logo,
      [
        'visibility',
        'Planned visibility',
        ['Private', 'Public', 'Approval required'],
      ],
      ['test_offer', 'Test offer label', ['Yes', 'No']],
      tags,
    ],
    'Targeting guidelines': [
      ['allowed_countries', 'Allowed countries', 'area'],
      ['devices', 'Allowed devices'],
      ['operating_systems', 'Allowed operating systems'],
      ['allowed_sources', 'Allowed traffic sources', 'area'],
      ['restricted_sources', 'Restricted traffic sources', 'area'],
      ['incentivized', 'Incentivized traffic', ['Allowed', 'Prohibited']],
      ['attribution_days', 'Attribution window (days)', 'days'],
    ],
    'Private notes': [['internal_notes', 'Internal notes', 'area', true]],
  },
};
export function fieldsFor(kind: Kind, admin: boolean) {
  return Object.values(groups[kind])
    .flat()
    .filter((f) => admin || !f[3]);
}
const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
const countries =
  'AW AF AO AI AX AL AD AE AR AM AS AQ TF AG AU AT AZ BI BE BJ BQ BF BD BG BH BS BA BL BY BZ BM BO BR BB BN BT BV BW CF CA CC CH CL CN CI CM CD CG CK CO KM CV CR CU CW CX KY CY CZ DE DJ DM DK DO DZ EC EG ER EH ES EE ET FI FJ FK FR FO FM GA GB GE GG GH GI GN GP GM GW GQ GR GD GL GT GF GU GY HK HM HN HR HT HU ID IM IN IO IE IR IQ IS IL IT JM JE JO JP KZ KE KG KH KI KN KR KW LA LB LR LY LC LI LK LS LT LU LV MO MF MA MC MD MG MV MX MH MK ML MT MM ME MN MP MZ MR MS MQ MU MW MY YT NA NC NE NF NG NI NU NL NO NP NR NZ OM PK PA PN PE PH PW PG PL PR KP PT PY PS PF QA RE RO RU RW SA SD SN SG GS SH SJ SB SL SV SM SO PM RS SS ST SR SK SI SE SZ SX SC SY TC TD TG TH TJ TK TM TL TO TT TN TR TV TW TZ UG UA UM UY US UZ VA VC VE VG VI VN VU WF WS YE ZA ZM ZW'
    .split(' ')
    .map((c) => regionNames.of(c) ?? c)
    .sort();
export function Suggestions() {
  return (
    <>
      <datalist id="country-options">
        {countries.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <datalist id="vertical-options">
        {[
          'E-commerce',
          'Finance',
          'Gaming',
          'Education',
          'Health',
          'Retail',
          'Travel',
          'Technology',
          'Insurance',
          'Entertainment',
        ].map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>
      <datalist id="goal-options">
        {[
          'Sale',
          'Lead',
          'Install',
          'Registration',
          'Trial',
          'Subscription',
          'Deposit',
        ].map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>
    </>
  );
}
function ManagerSelect({
  value,
  change,
}: {
  value: string;
  change: (s: string) => void;
}) {
  const [members, setMembers] = useState<
    ListMembershipsResponse['memberships']
  >([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    apiFetch<ListMembershipsResponse>('/memberships')
      .then((r) => {
        if (live)
          setMembers(
            r.memberships.filter(
              ({ membership: m }) =>
                m.status === 'active' &&
                ['owner', 'admin', 'manager'].includes(m.role)
            )
          );
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, []);
  return (
    <>
      <select
        className="text-input"
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        <option value="">Unassigned</option>
        {value && !members.some((m) => m.membership.id === value) && (
          <option value={value}>{value}</option>
        )}
        {members.map(({ user, membership: m }) => (
          <option key={m.id} value={m.id}>
            {user.email} · {m.role}
          </option>
        ))}
      </select>
      {failed && <small>Could not load team members.</small>}
    </>
  );
}
export function ProfileFields({
  kind,
  admin,
  profile,
  onChange,
  disabled,
}: {
  kind: Kind;
  admin: boolean;
  profile: Profile;
  onChange: (v: Profile) => void;
  disabled: boolean;
}) {
  return (
    <>
      <Suggestions />
      {Object.entries(groups[kind]).map(([label, items]) => {
        const visible = items.filter((f) => admin || !f[3]);
        if (!visible.length) return null;
        return (
          <details className="profileGroup" key={label}>
            <summary>{label}</summary>
            <fieldset disabled={disabled}>
              {kind === 'Offers' && label !== 'Private notes' && (
                <small>
                  For planning only. These settings do not change delivery,
                  access, attribution or reporting. Test offers still record
                  live activity.
                </small>
              )}
              {label.startsWith('Payment') && (
                <small>
                  For reference only. No automatic payments or identity checks.
                </small>
              )}
              {visible.map(([key, title, options]) => {
                const value = profile[key] ?? '';
                const change = (v: string) =>
                  onChange({ ...profile, [key]: v || null });
                return (
                  <label className="form-field" key={key}>
                    <span>{title}</span>
                    {options === 'manager' ? (
                      <ManagerSelect value={value} change={change} />
                    ) : Array.isArray(options) ? (
                      <select
                        className="text-input"
                        value={value}
                        onChange={(e) => change(e.target.value)}
                      >
                        <option value="">Not set</option>
                        {options.map((o) => (
                          <option key={o}>{o}</option>
                        ))}
                      </select>
                    ) : options === 'area' ? (
                      <textarea
                        className="text-input"
                        rows={3}
                        maxLength={2000}
                        value={value}
                        onChange={(e) => change(e.target.value)}
                      />
                    ) : (
                      <input
                        className="text-input"
                        type={
                          options === 'url'
                            ? 'url'
                            : options === 'money' || options === 'days'
                              ? 'number'
                              : 'text'
                        }
                        list={
                          options === 'country'
                            ? 'country-options'
                            : key === 'vertical'
                              ? 'vertical-options'
                              : undefined
                        }
                        min={options === 'days' ? 1 : 0}
                        max={options === 'days' ? 9999 : 9999999999.99}
                        step={options === 'money' ? '0.01' : 1}
                        maxLength={options === 'url' ? 2048 : 200}
                        value={value}
                        onChange={(e) => change(e.target.value)}
                      />
                    )}
                  </label>
                );
              })}
            </fieldset>
          </details>
        );
      })}
    </>
  );
}
export function RecordSummary({
  kind,
  id,
  profile,
}: {
  kind: Kind;
  id: string;
  profile: Profile;
}) {
  const [notice, setNotice] = useState('Copy ID');
  return (
    <>
      <p>
        <code>{id}</code>{' '}
        <button
          type="button"
          className="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(id);
              setNotice('Copied');
            } catch {
              setNotice('Select the ID to copy');
            }
          }}
        >
          {notice}
        </button>
      </p>
      {fieldsFor(kind, true).map(([k, label]) =>
        profile[k] ? (
          <p key={k}>
            <strong>{label}</strong> · {profile[k]}
          </p>
        ) : null
      )}
    </>
  );
}
