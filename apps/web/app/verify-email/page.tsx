import { VerifyEmailClient } from './verify-email-client';

type VerifyEmailPageProps = {
  searchParams?: Promise<{
    token?: string | string[];
  }>;
};

async function normalizeToken(searchParams?: VerifyEmailPageProps['searchParams']) {
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const token = resolvedSearchParams?.token;

  if (Array.isArray(token)) {
    return token[0] ?? '';
  }

  return token ?? '';
}

export default async function VerifyEmailPage({ searchParams }: VerifyEmailPageProps) {
  return <VerifyEmailClient initialToken={await normalizeToken(searchParams)} />;
}
