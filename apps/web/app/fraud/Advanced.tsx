'use client';
import { useEffect, useState } from 'react';
import { apiFetch, getErrorMessage } from '../../lib/api';
import { Overrides, type Option } from './Overrides';
import { Verification } from './Verification';
import { Analytics } from './Analytics';
export function Advanced({
  section,
  canWrite,
}: {
  section: string;
  canWrite: boolean;
}) {
  const [options, setOptions] = useState<{
      offers: Option[];
      publishers: Option[];
      advertisers: Option[];
    }>(),
    [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    Promise.all([
      apiFetch<{ offers: Option[] }>('/offers?status=all'),
      apiFetch<{ publishers: Option[] }>('/publishers?status=all'),
      apiFetch<{ advertisers: Option[] }>('/advertisers?status=all'),
    ])
      .then(([o, p, a]) => {
        if (live)
          setOptions({
            offers: o.offers,
            publishers: p.publishers,
            advertisers: a.advertisers,
          });
      })
      .catch((e) => {
        if (live) setError(getErrorMessage(e));
      });
    return () => {
      live = false;
    };
  }, []);
  if (error) return <p role="alert">{error}</p>;
  if (!options) return <p>Loading workspace options…</p>;
  return section === 'overrides' ? (
    <Overrides
      offers={options.offers}
      publishers={options.publishers}
      canWrite={canWrite}
    />
  ) : section === 'verification' ? (
    <Verification
      offers={options.offers}
      advertisers={options.advertisers}
      canWrite={canWrite}
    />
  ) : (
    <Analytics
      offers={options.offers}
      publishers={options.publishers}
      canWrite={canWrite}
    />
  );
}
