import { ResetPasswordClient } from './reset-password-client';

type ResetPasswordPageProps = {
  searchParams?: Promise<{
    token?: string | string[];
  }>;
};

async function normalizeToken(searchParams?: ResetPasswordPageProps['searchParams']) {
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const token = resolvedSearchParams?.token;

  if (Array.isArray(token)) {
    return token[0] ?? '';
  }

  return token ?? '';
}

export default async function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
  return <ResetPasswordClient initialToken={await normalizeToken(searchParams)} />;
}
