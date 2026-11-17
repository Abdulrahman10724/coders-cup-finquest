import type { ComplianceStampOption } from '../types/gameState';

export function getComplianceDecisionLabel(
  decision: ComplianceStampOption | null | undefined,
): string {
  switch (decision) {
    case 'Eligible under the published policy':
      return 'Eligible';
    case 'Restricted under the published policy':
      return 'Restricted';
    case 'Insufficient evidence for a definitive conclusion':
      return 'Needs Investigation';
    default:
      return '—';
  }
}

// Compliance classification and allocation are independent participant
// decisions: no warning may hint at the expected classification.
