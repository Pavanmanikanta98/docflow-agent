"""Apply a reviewer's corrections to an extraction result (ADR 009)."""

from __future__ import annotations

from typing import Any

from pydantic import ValidationError

from backend.core.evidence import locate_fields
from backend.plugins.base import DocumentPlugin


class CorrectionError(ValueError):
    """The correction names an unknown field or has the wrong type."""


def apply_corrections(
    results: dict[str, Any],
    corrections: dict[str, Any],
    plugin: DocumentPlugin,
    text: str | None,
) -> dict[str, Any]:
    """Return new results with the corrections in place.

    The plugin's own schema checks the types, so a corrected total is a number
    just like an extracted one. The value the model gave is kept under
    `_corrections`, and the evidence is looked up again for what changed.
    """
    schema = plugin.extraction_schema
    editable = set(schema.model_fields) - {"confidence_score"}
    unknown = sorted(set(corrections) - editable)
    if unknown:
        raise CorrectionError(f"Unknown field: {', '.join(unknown)}")

    current = {k: v for k, v in results.items() if k in editable}
    try:
        checked = schema.model_validate(
            {**current, **corrections, "confidence_score": 1.0}
        ).model_dump(exclude={"confidence_score"})
    except ValidationError as exc:
        fields = sorted({str(e["loc"][0]) for e in exc.errors()})
        raise CorrectionError(f"Wrong kind of value for: {', '.join(fields)}") from exc

    changed = {f: checked[f] for f in corrections if checked[f] != current.get(f)}
    history = dict(results.get("_corrections") or {})
    for field, value in changed.items():
        original = history.get(field, {}).get("from", current.get(field))
        history[field] = {"from": original, "to": value}

    evidence = dict(results.get("_evidence") or {})
    for field in changed:
        evidence.pop(field, None)
    if text:
        evidence.update(locate_fields(text, changed, plugin))

    updated = {**results, **changed}
    if history:
        updated["_corrections"] = history
    if evidence:
        updated["_evidence"] = evidence
    return updated
