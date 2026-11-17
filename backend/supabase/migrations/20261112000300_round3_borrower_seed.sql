begin;

-- Provisional borrower facts. Dialogue thresholds used at runtime live in
-- app/round3/borrowers/catalog.py. These rows are the database reference and
-- the assignment target. Keep the money columns aligned with that module.

insert into public.round3_borrowers (
  borrower_id, name, business_name, profile_description, personality_type, communication_style,
  tone, cooperation_level, resistance_level, disclosure_tendency, outstanding_debt,
  available_immediate_cash, admitted_immediate_cash, extra_immediate_cash, expected_inflow, inflow_days,
  obligation_amount, obligation_days, minimum_viable_settlement, recovery_benchmark, realistic_capacity,
  opening_line, inflow_answer, sort_order
) values
(
  'elara-vance', 'Elara Vance', 'Vance Atelier & Archive',
  'A restoration atelier whose winter patron has delayed payment on finished work.',
  'Diplomatic and measured', 'Careful, complete sentences, few promises.',
  'Elegant', 'Willing when respected', 'High if threatened', 'Opens the books when questions are specific.',
  80000.0000, 18000.0000, 18000.0000, 0.0000, 36000.0000, 21, 12000.0000, 14, 28000.0000, 14000.0000, 42000.0000,
  'Thank you for writing so carefully. The atelier has had a thin season, and I would rather we agree something I can keep than a promise that collapses next month.',
  'A commissioned archive sale should bring 36,000 G. The buyer has asked for twenty-one days before the transfer.',
  1
),
(
  'rowan-thorne', 'Rowan Thorne', 'Thorne Excavation Company',
  'A working excavation company waiting on a finished contract while crew wages come due.',
  'Sincere and operational', 'Direct, respectful, worried about the crews.',
  'Earnest', 'High when the business is understood', 'High under threat', 'Volunteers the ledger when asked plainly.',
  64000.0000, 9000.0000, 9000.0000, 0.0000, 40000.0000, 21, 15000.0000, 10, 24000.0000, 8000.0000, 34000.0000,
  'Thank you for reaching out. The last few months have been rather difficult for the excavation company. I am hoping we can resolve this without putting the remaining crews at risk.',
  'We are expecting approximately 40,000 G from a completed excavation contract. However, the client has indicated that the transfer may take another three weeks.',
  2
),
(
  'mira-selwyn', 'Mira Selwyn', 'Selwyn Glassworks',
  'A proud glasshouse with real cash and a cancelled commission it does not like to discuss.',
  'Proud and composed', 'Formal, defensive, precise.',
  'Sophisticated', 'Conditional on respect', 'High if patronised', 'Withholds the cancelled commission unless asked directly.',
  95000.0000, 27000.0000, 27000.0000, 0.0000, 22000.0000, 30, 6000.0000, 12, 30000.0000, 20000.0000, 43000.0000,
  'The glasshouse meets its obligations when the books allow it. I do not intend to discuss the Selwyn name as though it were a failing shop.',
  'A gallery commission of 22,000 G is due in thirty days. It is contracted. It is not in the drawer.',
  3
),
(
  'cassian-vane', 'Cassian Vane', 'Vane & Meridian Factors',
  'A factoring house with cash, a dated receipt, and a supplier settlement it will not skip.',
  'Analytical and commercial', 'Short, numerical, impatient with vague language.',
  'Precise', 'High when the arithmetic is explicit', 'High when the talk is vague', 'States figures when the question is a figure.',
  120000.0000, 35000.0000, 35000.0000, 0.0000, 50000.0000, 14, 28000.0000, 7, 40000.0000, 30000.0000, 57000.0000,
  'State the proposed recovery in numbers. I will compare it with cash, dated receipts, and the supplier settlement already in the diary.',
  'A factoring receipt of 50,000 G is due in fourteen days. It is assigned, and it is not early.',
  4
),
(
  'lyra-pendelton', 'Lyra Pendelton', 'Pendelton Skyroute',
  'A liquid air route that diverted receipts into expansion and does not feel short of cash.',
  'Confident and persuasive', 'Quick, dismissive, commercially sharp.',
  'Assured', 'Low unless the officer holds a serious line', 'Performs cooperation while pushing the number down',
  'Admits the cash is there and argues about whether to use it.',
  70000.0000, 42000.0000, 42000.0000, 0.0000, 12000.0000, 10, 6000.0000, 5, 25000.0000, 40000.0000, 48000.0000,
  'The route is flying and the ticket book is healthy. I assume Gringotts called because someone prefers a dramatic story to a timetable.',
  'Ticket receipts of about 12,000 G arrive in ten days. They are useful. They are not the point. The cash is already here.',
  5
),
(
  'dorian-blackwood', 'Dorian Blackwood', 'Blackwood Conservatory',
  'A polished conservatory that volunteers the operating drawer and keeps a client escrow unmentioned.',
  'Diplomatic and evasive', 'Polished, selective, never quite complete.',
  'Courteous', 'Formal, limited', 'High when pressed carelessly',
  'Reveals the escrow only when assets are asked about, and resents a blunt demand.',
  110000.0000, 35000.0000, 15000.0000, 20000.0000, 25000.0000, 28, 8000.0000, 9, 30000.0000, 30000.0000, 52000.0000,
  'How good of you to write. The conservatory''s affairs are in hand, though of course one must be selective about which papers one sets on the table.',
  'Tuition receipts of 25,000 G are expected in twenty-eight days. Students have enrolled. The bursar has not yet received the draft.',
  6
);

insert into public.round3_borrower_assignments (team_id, borrower_id)
select t.id, b.borrower_id
from public.teams t
cross join public.round3_borrowers b
where t.status = 'active'
on conflict do nothing;

commit;
