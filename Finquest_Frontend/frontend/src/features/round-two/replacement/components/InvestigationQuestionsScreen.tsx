import type { BorrowerScenario, InvestigationQuestion } from '../data/contracts';

interface InvestigationQuestionsScreenProps {
  borrower: BorrowerScenario;
  questions: InvestigationQuestion[];
  answers: Record<string, string>;
  onChangeAnswer: (questionId: string, value: string) => void;
  onOpenDossier: () => void;
  onOpenDecisionSlip: () => void;
}

export function InvestigationQuestionsScreen({
  borrower,
  questions,
  answers,
  onChangeAnswer,
  onOpenDossier,
  onOpenDecisionSlip,
}: InvestigationQuestionsScreenProps) {
  const answered = questions.filter((question) => String(answers[question.id] ?? '').trim()).length;

  return (
    <section className="h-full overflow-hidden bg-[#140e0b] p-5 text-[#F4EFE6]" aria-labelledby="investigation-title">
      <div className="mx-auto flex h-full max-w-[1500px] flex-col overflow-hidden border border-[#8C6D3F]/55 bg-[#1C130E] shadow-2xl">
        <header className="flex shrink-0 items-center justify-between gap-6 border-b border-[#8C6D3F]/45 px-6 py-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#D4AF37]">
              Investigation record · {borrower.borrowerId} · {borrower.applicationRef}
            </p>
            <h1 id="investigation-title" className="mt-1 font-display text-2xl text-[#F4EFE6]">
              {borrower.fullName}: evidence questions
            </h1>
            <p className="mt-1 text-sm text-[#D7C9B1]">
              Answers support your decision but do not add a separate hidden score category.
            </p>
          </div>
          <div className="text-right">
            <div className="font-mono text-sm text-[#D4AF37]">{answered} / {questions.length} answered</div>
            <div className="mt-2 h-1.5 w-48 overflow-hidden rounded-full bg-[#0d0907]">
              <div className="h-full bg-[#D4AF37] transition-[width]" style={{ width: `${questions.length ? (answered / questions.length) * 100 : 0}%` }} />
            </div>
          </div>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-[240px_minmax(0,1fr)]">
          <aside className="border-r border-[#8C6D3F]/35 bg-[#17100c] p-5">
            <p className="text-sm leading-6 text-[#D7C9B1]">
              Review the seven dossier documents, record your findings, then transfer the conclusion to the Decision Slip.
            </p>
            <button type="button" onClick={onOpenDossier} className="mt-5 w-full border border-[#8C6D3F]/60 px-3 py-2 text-sm text-[#D4AF37] hover:bg-[#2A1D17]">
              Return to dossier
            </button>
            <button type="button" onClick={onOpenDecisionSlip} className="mt-2 w-full bg-[#D4AF37] px-3 py-2 text-sm font-semibold text-[#1C130E] hover:bg-[#e2c460]">
              Open Decision Slip
            </button>
          </aside>

          <div className="min-h-0 overflow-y-auto p-6">
            {questions.length === 0 ? (
              <div role="status" className="border border-[#8C6D3F]/45 p-6 text-[#D7C9B1]">No published investigation questions are available for this borrower.</div>
            ) : (
              <ol className="space-y-4">
                {questions.map((question, index) => {
                  const value = answers[question.id] ?? '';
                  const inputId = `investigation-${question.id}`;
                  const options = question.validation.allowed_values ?? [];
                  return (
                    <li key={question.id} className="border border-[#8C6D3F]/45 bg-[#211711] p-5">
                      <div className="flex items-start gap-4">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-[#D4AF37]/60 font-mono text-xs text-[#D4AF37]">{index + 1}</span>
                        <div className="min-w-0 flex-1">
                          <label htmlFor={inputId} className="block font-serif text-lg leading-7 text-[#F4EFE6]">{question.prompt}</label>
                          <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-[#9f8b75]">
                            Evidence: {question.evidence_document_ids.join(' · ')}{question.calculation_required ? ' · calculation required' : ''}
                          </p>
                          {question.answer_type === 'short_text' ? (
                            <textarea id={inputId} value={value} maxLength={question.validation.maximum_length ?? 800} onChange={(event) => onChangeAnswer(question.id, event.target.value)} rows={3} className="mt-3 w-full resize-y border border-[#8C6D3F]/60 bg-[#120c09] px-3 py-2 text-sm text-[#F4EFE6] outline-none focus:border-[#D4AF37]" />
                          ) : options.length ? (
                            <select id={inputId} value={value} onChange={(event) => onChangeAnswer(question.id, event.target.value)} className="mt-3 w-full border border-[#8C6D3F]/60 bg-[#120c09] px-3 py-2 text-sm text-[#F4EFE6] outline-none focus:border-[#D4AF37]">
                              <option value="">Select an evidence-supported answer</option>
                              {options.map((option) => <option key={option} value={option}>{option}</option>)}
                            </select>
                          ) : (
                            <input id={inputId} type={question.answer_type === 'numeric' ? 'number' : 'text'} value={value} min={question.validation.minimum} max={question.validation.maximum} onChange={(event) => onChangeAnswer(question.id, event.target.value)} className="mt-3 w-full border border-[#8C6D3F]/60 bg-[#120c09] px-3 py-2 text-sm text-[#F4EFE6] outline-none focus:border-[#D4AF37]" />
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
