export async function resolvePostLoginDestination({
  baseUrl,
  fetchImpl = fetch,
  email,
  platformAdminEmails = ''
}) {
  if (isPlatformAdminEmail(email, platformAdminEmails)) {
    return '/internal';
  }

  const response = await fetchImpl(
    `${baseUrl}/internal/organizations?sort_by=name&sort_direction=asc&page=1&page_size=1`,
    {
      method: 'GET',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json'
      }
    }
  );

  if (response.ok) {
    return '/internal';
  }

  if (response.status === 403) {
    return '/onboarding';
  }

  return '/onboarding';
}

function isPlatformAdminEmail(email, platformAdminEmails) {
  if (!email) {
    return false;
  }

  const normalizedEmail = email.trim().toLowerCase();

  if (!normalizedEmail) {
    return false;
  }

  return platformAdminEmails
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean)
    .includes(normalizedEmail);
}
