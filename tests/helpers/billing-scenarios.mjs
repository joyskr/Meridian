export async function createBillingFixture(agent) {
  const plansResponse = await agent.get('/billing/plans');

  if (plansResponse.status !== 200) {
    throw new Error(`Expected billing plan fixture, got ${plansResponse.status}`);
  }

  const activePlans = plansResponse.body.plans.filter((plan) => plan.status === 'active');
  const archivedPlans = plansResponse.body.plans.filter((plan) => plan.status === 'archived');

  return {
    plans: plansResponse.body.plans,
    primaryPlan: activePlans[0] ?? null,
    secondaryPlan: activePlans[1] ?? null,
    archivedPlan: archivedPlans[0] ?? null
  };
}

export async function patchBillingSubscription(agent, payload) {
  return agent.patch('/billing/subscription').send(payload);
}
