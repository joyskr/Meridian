export function resolvePostLoginDestination(user) {
  return user.platform_admin === true ? '/internal' : '/onboarding';
}
