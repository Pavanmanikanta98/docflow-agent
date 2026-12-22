"""Measure the evidence check (ADR 009). No model calls, so it is free to run.

Two questions, both answered from files already in this repo:

1. False alarms: the hand-written labels are correct by definition. How many of
   them does the check fail to find in the document?
2. Catches: the 28 and 29 Sep runs recorded what the model really answered. How
   many of its wrong answers does the check flag, and which slip past?

    uv run python -m backend.tests.evaluation.run_evidence_eval
"""

from __future__ import annotations

import ast
import json
import re
from collections import Counter
from datetime import date
from pathlib import Path
from typing import Any

from backend.agents.validator import check_arithmetic
from backend.core.evidence import UNSUPPORTED, evidence_reasons, locate_fields
from backend.plugins import get_plugin

ROOT = Path(__file__).resolve().parents[3]
GOLDEN = Path(__file__).parent / "golden"
RESULTS = ROOT / "evals" / "results"
RECORDED_RUNS = (
    "2026-09-28-openai-gpt-oss-20b.json",
    "2026-09-29-openai-gpt-oss-120b.json",
)
FLAGGED = UNSUPPORTED


def load_golden() -> dict[str, tuple[str, dict[str, Any]]]:
    cases = {}
    for kind in ("invoice", "contract"):
        for case in json.loads((GOLDEN / f"{kind}s.json").read_text()):
            cases[case["case_id"]] = (kind, case)
    return cases


def recorded_value(detail: str) -> Any:
    """The model's answer out of "actual=..., expected=..."."""
    match = re.match(r"actual=(.*), expected=", detail, re.DOTALL)
    return ast.literal_eval(match.group(1)) if match else None


def recorded_answers(case: dict[str, Any]) -> tuple[dict[str, Any], set[str]]:
    """(what the model answered, which of those fields were wrong)."""
    fields = {}
    wrong = set()
    for result in case["field_results"]:
        fields[result["field_name"]] = recorded_value(result["detail"])
        if not result["passed"]:
            wrong.add(result["field_name"])
    return fields, wrong


def measure_labels(cases: dict[str, tuple[str, dict[str, Any]]]) -> dict[str, Any]:
    statuses: Counter[str] = Counter()
    missed, held = [], []
    for case_id, (kind, case) in cases.items():
        plugin = get_plugin(kind)
        evidence = locate_fields(case["input"], case["expected"], plugin)
        for field, entry in evidence.items():
            statuses[entry["status"]] += 1
            if entry["status"] in FLAGGED:
                missed.append(f"{case_id}.{field}")
        reasons = evidence_reasons(case["input"], evidence, plugin)
        if reasons:
            held.append({"case": case_id, "reasons": reasons})
    return {
        "statuses": dict(statuses),
        "correct_values_flagged": missed,
        "documents_held_by_evidence_alone": held,
    }


def measure_run(
    path: Path, cases: dict[str, tuple[str, dict[str, Any]]]
) -> dict[str, Any]:
    flagged, passed, docs_held, docs_wrong = [], [], 0, 0
    for case in json.loads(path.read_text())["cases"]:
        kind, golden = cases[case["case_id"]]
        plugin = get_plugin(kind)
        fields, wrong = recorded_answers(case)
        evidence = locate_fields(golden["input"], fields, plugin)
        reasons = evidence_reasons(golden["input"], evidence, plugin)
        reasons += check_arithmetic(fields)
        wrong = {
            f
            for f in wrong
            if fields.get(f) is not None and f not in plugin.summarised_fields
        }
        for field in sorted(wrong):
            status = evidence[field]["status"]
            name = f"{case['case_id']}.{field}: {fields[field]!r} ({status})"
            (flagged if status in FLAGGED else passed).append(name)
        docs_wrong += bool(wrong)
        docs_held += bool(wrong and reasons)
    return {
        "source": path.name,
        "wrong_values_checked": len(flagged) + len(passed),
        "flagged": flagged,
        "slipped_past": passed,
        "documents_with_a_wrong_value": docs_wrong,
        "of_which_held_by_code": docs_held,
    }


def measure_copied_total(
    cases: dict[str, tuple[str, dict[str, Any]]],
) -> dict[str, Any]:
    """The most common recorded error (docs/error-analysis.md), done on purpose.

    On every invoice where it would be wrong, put the total into the subtotal.
    """
    tried, missed = 0, []
    plugin = get_plugin("invoice")
    for case_id, (kind, case) in cases.items():
        expected = case["expected"]
        total = expected.get("total_amount")
        if kind != "invoice" or total in (None, expected.get("subtotal")):
            continue
        tried += 1
        copied = {**expected, "subtotal": total}
        entry = locate_fields(case["input"], copied, plugin)["subtotal"]
        if entry["status"] not in FLAGGED:
            missed.append(case_id)
    return {"invoices": tried, "flagged": tried - len(missed), "missed": missed}


def main() -> None:
    cases = load_golden()
    report = {
        "date": date.today().isoformat(),
        "what": "deterministic evidence check; no model calls",
        "documents": len(cases),
        "labels": measure_labels(cases),
        "total_copied_into_subtotal": measure_copied_total(cases),
        "recorded_runs": [measure_run(RESULTS / r, cases) for r in RECORDED_RUNS],
    }
    out = RESULTS / f"{report['date']}-evidence.json"
    out.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n")
    print(json.dumps(report, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
