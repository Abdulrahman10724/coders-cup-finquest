begin;

create table public.round3_borrower_scoring_weights (
  weight_key text primary key,
  financial_recovery numeric(4,2) not null check (financial_recovery >= 0 and financial_recovery <= 1),
  deal_quality numeric(4,2) not null check (deal_quality >= 0 and deal_quality <= 1),
  negotiation_effectiveness numeric(4,2) not null check (negotiation_effectiveness >= 0 and negotiation_effectiveness <= 1),
  updated_at timestamptz not null default now(),
  check (financial_recovery + deal_quality + negotiation_effectiveness = 1.00)
);

insert into public.round3_borrower_scoring_weights (
  weight_key, financial_recovery, deal_quality, negotiation_effectiveness
) values ('default', 0.50, 0.30, 0.20);

alter table public.round3_borrower_scoring_weights enable row level security;
revoke all on public.round3_borrower_scoring_weights from public, anon, authenticated;
grant all on public.round3_borrower_scoring_weights to service_role;

create policy borrower_weights_staff_read on public.round3_borrower_scoring_weights
  for select to authenticated using ((select private.is_staff()));

commit;
