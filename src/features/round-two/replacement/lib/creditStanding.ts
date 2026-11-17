import type { BorrowerDocument, BorrowerScenario, DocumentFieldItem } from '../data/contracts';

/**
 * Every Financial Statement shows the borrower's credit score as a visible line
 * ("Credit Bureau Standing"), not only inside lens fine print. The score comes from
 * the published borrower file (declaredPetition.creditScore); nothing is invented.
 * A statement that already shows the score in a visible value is left unchanged.
 */
export function fieldsWithCreditStanding(
  doc: BorrowerDocument,
  borrower: BorrowerScenario,
): DocumentFieldItem[] {
  if (doc.tab !== 'Financial Statement') return doc.fields;
  const score = borrower.declaredPetition?.creditScore;
  if (typeof score !== 'number' || !Number.isFinite(score)) return doc.fields;
  if (doc.fields.some((field) => /credit score/i.test(field.value))) return doc.fields;
  return [
    ...doc.fields,
    {
      id: `${doc.id}-credit-standing`,
      label: 'Credit Bureau Standing',
      value: `Credit Score: ${score}`,
    },
  ];
}
