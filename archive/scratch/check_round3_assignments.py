import os

import psycopg
from psycopg.rows import dict_row

# Connection string comes from DATABASE_URL (root .env.local); never hard-code it.
conn = psycopg.connect(
    os.environ["DATABASE_URL"],
    row_factory=dict_row,
)
TEAM = "e3532919-b088-4258-b9d6-2d5709fd8a7a"
with conn:
    print("assignments", [
        r["borrower_id"]
        for r in conn.execute(
            "select borrower_id from public.round3_borrower_assignments where team_id=%s order by 1",
            (TEAM,),
        )
    ])
    print("contract lines", [
        (r["borrower_key"], str(r["approved_amount"]), r["decision"])
        for r in conn.execute(
            """
            select fb.borrower_key, l.approved_amount, l.decision
            from public.loan_contracts c
            join public.loan_contract_lines l on l.contract_id=c.id
            join public.financial_borrowers fb on fb.id=l.borrower_id
            where c.team_id=%s
            order by c.finalized_at desc, fb.sort_order
            """,
            (TEAM,),
        )
    ][:12])
    print("sessions", [
        r["borrower_id"]
        for r in conn.execute(
            "select borrower_id from public.round3_borrower_sessions where team_id=%s order by 1",
            (TEAM,),
        )
    ])
