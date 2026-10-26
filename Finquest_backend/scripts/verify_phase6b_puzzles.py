"""Run bounded offline Living Vault feasibility analysis without publishing solution paths."""
import json
from app.content.loader import load_content
from app.round3.solver import bounded_analysis
from scripts.content import CONTENT_ROOT

def main() -> int:
    item=next(item for item in load_content(CONTENT_ROOT) if item.key=="round-3-crisis-test")
    config={**item.public,**item.private["gameplay"]}
    baselines=[
        {"treasury_amount":"400","total_allocated":"200","remaining_treasury":"200","exposures":{"65000000-0000-4000-8000-000000000001":"100","65000000-0000-4000-8000-000000000002":"100"}},
        {"treasury_amount":"400","total_allocated":"350","remaining_treasury":"50","exposures":{"65000000-0000-4000-8000-000000000003":"200","65000000-0000-4000-8000-000000000004":"150"}},
    ]
    report=bounded_analysis(config,baselines,limit=200)
    print(json.dumps(report,indent=2))
    return 0 if report["feasible_paths"] and report["multiple_meaningful_strategies"] else 1

if __name__=="__main__": raise SystemExit(main())
