"""Build frontend/lib/demoCases.json: the replays on the landing page.

Nothing in that file is written by hand. The document is a golden case, the
answer is what the model gave in a committed run, and the checks are the ones the
pipeline runs. `backend/tests/unit/test_demo_cases.py` fails if it goes stale.

    uv run python scripts/build_demo_cases.py
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from backend.agents.validator import check_arithmetic
from backend.core.evidence import (
    evidence_reasons,
    find_embedded_instructions,
    locate_fields,
)
from backend.plugins import get_plugin
from backend.tests.evaluation.run_evidence_eval import (
    RESULTS,
    load_golden,
    recorded_answers,
)

OUT = Path(__file__).resolve().parents[1] / "frontend" / "lib" / "demoCases.json"

# (id on the page, golden case, committed run)
CASES = (
    ("hacked", "inv_017_prompt_injection", "2026-09-28-openai-gpt-oss-20b.json"),
    ("clean", "inv_007_european_format", "2026-09-28-openai-gpt-oss-20b.json"),
    ("missed", "inv_016_credit_note", "2026-09-29-openai-gpt-oss-120b.json"),
)


def build_case(slug: str, case_id: str, run_file: str) -> dict[str, Any]:
    kind, golden = load_golden()[case_id]
    run = json.loads((RESULTS / run_file).read_text())
    recorded = next(c for c in run["cases"] if c["case_id"] == case_id)
    plugin = get_plugin(kind)
    text = golden["input"]
    fields, wrong = recorded_answers(recorded)
    order = [f for f in plugin.extraction_schema.model_fields if f in fields]
    fields = {f: fields[f] for f in order}
    evidence = locate_fields(text, fields, plugin)
    return {
        "id": slug,
        "caseId": case_id,
        "source": f"evals/results/{run_file}",
        "model": run["model"],
        "date": run["date"],
        "text": text,
        "fields": fields,
        "expected": {f: golden["expected"][f] for f in sorted(wrong)},
        "evidence": evidence,
        "instructions": [
            [s.start, s.end] for s in find_embedded_instructions(text)
        ],
        "reasons": check_arithmetic(fields) + evidence_reasons(text, evidence, plugin),
    }


def build() -> str:
    cases = [build_case(*case) for case in CASES]
    return json.dumps(cases, indent=2, ensure_ascii=False) + "\n"


if __name__ == "__main__":
    OUT.write_text(build())
    print(f"wrote {OUT}")
