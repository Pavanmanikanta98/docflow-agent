"""Turns API answers into what an assistant should be told."""

from typing import Any

REASONS = {
    "math_mismatch": "Subtotal plus tax does not equal the total.",
    "embedded_instructions": "The document contains text written to steer an AI.",
    "not_found": "{field}: this value is not in the document.",
    "instruction_only": "{field}: only found in text written to steer an AI.",
    "other_label": "{field}: this amount is only printed as a different field.",
    "missing_field": "{field}: nothing was found.",
    "unscored_field": "{field}: the second pass gave it no score.",
    "low_field": "{field}: the second pass was not sure.",
    "low_confidence": "The second pass was not sure overall.",
    "chunk_conflict": "{field}: different pages give different values.",
}
SOURCE_KEYS = ("status", "quote", "line", "page")


def describe_reason(reason: str) -> str:
    kind, _, rest = reason.partition(":")
    field = rest.partition(":")[0].replace("_", " ")
    return REASONS.get(kind, reason).format(field=field)


def describe_status(document: dict[str, Any], site_url: str) -> dict[str, Any]:
    """Where a document stands. Never includes values nobody has accepted."""
    result: dict[str, Any] = {"document_id": document["id"]}
    status = document["status"]
    if status == "completed":
        return {**result, "status": "ready", "next": "Call get_approved_data."}
    if status == "failed":
        return {**result, "status": "failed", "next": "The file could not be read."}
    if status != "awaiting_review":
        return {**result, "status": "working", "next": "Check again in a moment."}
    if document.get("human_review_status") == "rejected":
        why = document.get("human_review_rejection_reason") or "none given"
        return {**result, "status": "rejected", "reason": why}
    reasons = (document.get("extraction_results") or {}).get("_review_reasons", [])
    return {
        **result,
        "status": "needs_a_person",
        "reasons": [describe_reason(reason) for reason in reasons],
        "review_link": f"{site_url.rstrip('/')}/review/{document['id']}",
        "next": (
            "Ask the user to open the link in the browser they connected from. "
            "You cannot approve it."
        ),
    }


def _source(evidence: dict[str, Any] | None) -> dict[str, Any] | None:
    if not evidence:
        return None
    source = {key: evidence[key] for key in SOURCE_KEYS if key in evidence}
    if "items" in evidence:
        source["items"] = [_source(item) for item in evidence["items"]]
    return source


def approved_data(document: dict[str, Any], export: dict[str, Any]) -> dict[str, Any]:
    """The accepted values, each with the line it came from."""
    evidence = export.get("_evidence", {})
    by_person = document.get("human_review_status") == "approved"
    return {
        "document_id": document["id"],
        "status": "ready",
        "decided_by": "person" if by_person else "checks",
        "values": {
            field: {"value": value, "source": _source(evidence.get(field))}
            for field, value in export.items()
            if not field.startswith("_")
        },
        "changed_by_person": sorted(export.get("_corrections") or {}),
    }
