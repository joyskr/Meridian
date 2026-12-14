export function resolvePostLoginDestination(user: {
  platform_admin?: boolean;
}): '/internal' | '/onboarding';
