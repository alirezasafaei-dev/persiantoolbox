// Phase 1: deploy annual verification and coverage protection before offering
// new annual orders. Phase 2 only flips this code gate after rollback is safe.
export function isAnnualCheckoutEnabled(): boolean {
  return false;
}
