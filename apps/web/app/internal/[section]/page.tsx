import { InternalClient, type InternalOpsSection } from '../internal-client';

const VALID_SECTIONS = new Set<InternalOpsSection>([
  'overview',
  'organizations',
  'users',
  'subscriptions',
  'support',
  'investigations',
  'audit',
  'jobs',
  'email-deliveries',
  'feature-flags',
  'configuration',
  'system-health'
]);

type InternalSectionPageProps = {
  params: Promise<{
    section: string;
  }>;
};

export default async function InternalSectionPage({ params }: InternalSectionPageProps) {
  const resolvedParams = await params;
  const section = VALID_SECTIONS.has(resolvedParams.section as InternalOpsSection)
    ? (resolvedParams.section as InternalOpsSection)
    : 'investigations';

  return <InternalClient section={section} />;
}
