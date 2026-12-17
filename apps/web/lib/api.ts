export function getApiBaseUrl() {
  if (process.env.NEXT_PUBLIC_API_PROXY_PATH) return process.env.NEXT_PUBLIC_API_PROXY_PATH;
  const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3001';
  return baseUrl.trim().replace(/\/+$/, '');
}

type ErrorResponse = {
  error?: {
    message?: string;
    details?: { issues?: Array<{ path: string; message: string }> };
  };
};

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit) {
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {})
    }
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ErrorResponse | null;
    const issue = body?.error?.details?.issues?.[0];
    if (issue?.path && issue.message) {
      throw new Error(issue.path.replace(/^profile\./, '').replaceAll('_', ' ') + ' — ' + issue.message);
    }
    throw new ApiError(body?.error?.message ?? `Request failed with status ${response.status}`, response.status);
  }

  if (response.status === 204) {
    return null as T;
  }

  return (await response.json()) as T;
}

export function getErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return 'Unexpected request error';
}
