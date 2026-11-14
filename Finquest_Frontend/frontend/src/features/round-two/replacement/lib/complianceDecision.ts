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

export function getComplianceContradictionWarning(
  decision: ComplianceStampOption | null | undefined,
  allocation: number,
): string | null {
  if (!Number.isFinite(allocation) || allocation <= 0) return null;

  const label = getComplianceDecisionLabel(decision);
  if (label !== 'Restricted' && label !== 'Needs Investigation') return null;

  return `You marked this borrower as ${label} but allocated ${allocation} G. Please review your decision before submission.`;
}
