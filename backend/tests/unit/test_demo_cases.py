"""The landing page replays must be what the current code says, not old copy."""

import json

from scripts.build_demo_cases import OUT, build


def test_the_committed_replays_match_the_code() -> None:
    assert OUT.read_text() == build(), "run: uv run python scripts/build_demo_cases.py"


def test_each_replay_tells_the_story_the_page_claims() -> None:
    cases = {c["id"]: c for c in json.loads(OUT.read_text())}

    assert "math_mismatch" in cases["hacked"]["reasons"]
    assert "instruction_only:vendor_name" in cases["hacked"]["reasons"]
    assert cases["clean"]["reasons"] == [] and cases["clean"]["expected"] == {}
    assert cases["clean"]["fields"]["subtotal"] is None
    # The honest one: a wrong answer that no check in the code catches.
    assert cases["missed"]["reasons"] == []
    assert list(cases["missed"]["expected"]) == ["invoice_number"]
