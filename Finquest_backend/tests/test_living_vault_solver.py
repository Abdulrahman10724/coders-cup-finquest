from pathlib import Path
from app.content.loader import load_content
from app.round3.solver import bounded_analysis

def test_bounded_solver_finds_multiple_outcomes_without_exposing_paths():
    root=Path(__file__).resolve().parents[2]/"competition-content"
    item=next(item for item in load_content(root) if item.key=="round-3-crisis-test")
    config={**item.public,**item.private["gameplay"]}
    result=bounded_analysis(config,[{"treasury_amount":"400","total_allocated":"200","remaining_treasury":"200","exposures":{"65000000-0000-4000-8000-000000000001":"100","65000000-0000-4000-8000-000000000002":"100"}}],100)
    assert result["feasible_paths"]>=2
    assert result["multiple_meaningful_strategies"] is True
    assert result["reference_paths_exposed"] is False
