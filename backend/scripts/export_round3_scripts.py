"""Write docs/round3/round3-episode-scripts.txt from the scripts the engine executes.

    python -m scripts.export_round3_scripts

The output is an export of app/round3/episodes/stories.py, not an independent source:
the organizer-approved verbatim scripts are still not in the repository.
"""

from __future__ import annotations

from pathlib import Path

from app.round3.episodes.stories import EPISODES, SCRIPT_VERSION

OUT = Path(__file__).resolve().parents[2] / "docs" / "round3" / "round3-episode-scripts.txt"


def _effects(trust: int, pressure: int) -> str:
    return f"trust {trust:+d} pressure {pressure:+d}"


def render() -> str:
    lines = [
        f"Round 3 Episode Scripts — server version {SCRIPT_VERSION}",
        "",
        "NOTE: The organizer verbatim file was not present in the repository or the task attachment.",
        "This file is an export of the story the FastAPI engine executes (scripts/export_round3_scripts.py).",
        "It is pending organizer approval. Settlement text credits only money received today.",
        "The crisis is day 15, not month 4. Continuity lines are appended only when their flag was discovered",
        "(at most two per reaction). 'route:restricted' is set server-side from Round 2 organizer truth.",
        "DEFAULT RULE: if Round 2 organizer data marks a funded loan's route as restricted, or its benchmark is 0 G,",
        "the borrower defaults: no interview, 0 G recovered, the whole Day-15 balance is written off, score 0.",
    ]
    for episode in EPISODES:
        lines += ["", "=" * 72, f"{episode.name} — {episode.business_name}", f"Entity: {episode.entity}",
                  f"Personality: {episode.personality}", "", "OPENING LETTER", *episode.opening_letter, "",
                  "OPENING LINE", episode.opening_line]
        if episode.restricted_letter:
            lines += ["", "RESTRICTED-ROUTE VARIANT (route:restricted)", "Letter paragraph:", *episode.restricted_letter,
                      f"Opening line adds: {episode.restricted_opening}"]
        lines += ["", "QUESTIONS"]
        for question in episode.questions:
            lines += [f"{question.question_id}: {question.prompt}", question.answer,
                      f"effects: trust {question.trust:+d}, pressure {question.pressure:+d}, flags {', '.join(question.flags)}", ""]
        lines.append("B1")
        for option in episode.b1_options:
            lines += [f"{option.option_id} -> {option.branch_id} | {_effects(option.trust, option.pressure)}", option.text]
        for branch_id, branch in episode.branches.items():
            lines += ["", f"{branch_id.upper()} REACTION", branch.reaction]
            for flag, text in episode.branch_acknowledgements.get("*", ()) + episode.branch_acknowledgements.get(branch_id, ()):
                lines.append(f"  + if {flag}: {text}")
            for option in branch.options:
                hidden = f" HIDDEN requires {option.requires_flag}" if option.hidden else ""
                lines += ["", f"{option.option_id}{hidden} -> {option.ending} | {_effects(option.trust, option.pressure)}",
                          option.text, option.reaction]
                for flag, text in episode.option_acknowledgements.get(option.option_id, ()):
                    lines.append(f"  + if {flag}: {text}")
                if option.clause:
                    lines.append(f"CLAUSE: {option.clause}")
        from app.round3.episodes.stories import DEFAULT_REASONS, default_notice
        for reason in DEFAULT_REASONS:
            notice = default_notice(episode, reason)
            label = "borrower-specific" if reason in episode.default_notices else "generic"
            lines += ["", f"DEFAULT NOTICE ({reason}, {label}) — 0 G recovered, full Day-15 balance written off",
                      *notice.letter, f"Line: {notice.line}", f"On acknowledgement: {notice.reaction}"]
        if episode.ending_acknowledgements:
            lines += ["", "EVERY ENDING"]
            lines += [f"  + if {flag}: {text}" for flag, text in episode.ending_acknowledgements]
        ranges = {key: (format(low, "f"), format(high, "f")) for key, (low, high) in episode.ranges.items()}
        bonuses = {key: format(value, "f") for key, value in episode.position_bonuses.items()}
        lines += ["", f"RANGES {ranges}", f"POSITION BONUSES {bonuses}"]
    return "\n".join(lines) + "\n"


def main() -> None:
    OUT.write_text(render(), encoding="utf-8")
    print(f"wrote {OUT}")


if __name__ == "__main__":
    main()
