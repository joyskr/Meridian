export const attributionKeys = [
  'sub1',
  'sub2',
  'sub3',
  'sub4',
  'sub5',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
];
const clickKeys = [
  'click_id',
  'assignment_id',
  'advertiser_id',
  'offer_id',
  'publisher_id',
  ...attributionKeys,
];
const callbackKeys = [...clickKeys, 'conversion_id', 'event_type', 'payout'];
type Tokens = Record<string, string | null | undefined>;

export function validTemplate(value: string, callback = false) {
  try {
    const url = new URL(value);
    if (
      url.username ||
      url.password ||
      !/^https?:\/\//i.test(value) ||
      /[\\\r\n]/.test(value)
    )
      return false;
    if (callback && (url.protocol !== 'https:' || url.port || url.hash))
      return false;
    const [root, ...rest] = value.split('?');
    if (
      /[{}]/.test(root) ||
      (value.includes('#') && /[{}]/.test(value.slice(value.indexOf('#'))))
    )
      return false;
    const keys = callback ? callbackKeys : clickKeys;
    return rest
      .join('?')
      .split('&')
      .every((pair) => {
        const sep = pair.indexOf('=');
        if (sep < 0) return !/[{}]/.test(pair);
        return (
          !/[{}]/.test(pair.slice(0, sep)) &&
          !/[{}]/.test(
            pair
              .slice(sep + 1)
              .replace(/\{(\w+)\}/g, (match, key) =>
                keys.includes(key) ? '' : match
              )
          )
        );
      });
  } catch {
    return false;
  }
}

export function expand(template: string, values: Tokens) {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    encodeURIComponent(Object.hasOwn(values, key) ? (values[key] ?? '') : '')
  );
}
export function clickValues(
  row: {
    assignment_id: string;
    offer_id: string;
    publisher_id: string;
    advertiser_id: string;
  },
  clickId: string,
  attribution: Tokens
) {
  return {
    ...attribution,
    click_id: clickId,
    assignment_id: row.assignment_id,
    offer_id: row.offer_id,
    publisher_id: row.publisher_id,
    advertiser_id: row.advertiser_id,
  };
}
