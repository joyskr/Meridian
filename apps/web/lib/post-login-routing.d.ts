export function resolvePostLoginDestination(input: {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  email?: string;
  platformAdminEmails?: string;
}): Promise<'/internal' | '/onboarding'>;
