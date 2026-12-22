"""ADR 009: a reviewer can fix a field, see the source text, and export cleanly."""

import csv
import io

import pytest
from fastapi.testclient import TestClient

from backend.models.db import Document, DocumentStatus
from backend.tests.integration.conftest import SESSION_A, SESSION_B, session_headers

TEXT = "Acme Corp\nSubtotal 650.00\nTax 65.00\nTotal 715.00"


@pytest.fixture()
def held(client: TestClient, test_db, mock_redis) -> int:
    doc = Document(
        tenant_id=SESSION_A,
        document_type="invoice",
        document_url="a.pdf",
        document_size=1,
        document_mime_type="application/pdf",
        status=DocumentStatus.awaiting_review,
        confidence_score=0.0,
        extraction_results={
            "vendor_name": "=cmd()",
            "total_amount": 751.0,
            "line_items": ["Widget A", "Widget B"],
            "_evidence": {"total_amount": {"status": "not_found"}},
            "_review_reasons": ["not_found:total_amount"],
        },
    )
    test_db.add(doc)
    test_db.commit()
    mock_redis.get.return_value = TEXT.encode()
    return doc.id


def _review(client: TestClient, doc_id: int, **body: object):
    return client.post(
        f"/api/v1/documents/{doc_id}/review",
        json={"job_id": str(doc_id), "human_review_status": "approved", **body},
        headers=session_headers(SESSION_A),
    )


def test_a_correction_is_saved_with_the_original_and_new_evidence(
    client: TestClient, held: int
) -> None:
    response = _review(client, held, corrections={"total_amount": "715.00"})

    assert response.status_code == 200, response.text
    results = response.json()["extraction_results"]
    assert results["total_amount"] == 715.0
    assert results["_corrections"] == {"total_amount": {"from": 751.0, "to": 715.0}}
    assert results["_evidence"]["total_amount"]["quote"] == "Total 715.00"


def test_a_second_correction_still_shows_what_the_model_said(
    client: TestClient, held: int
) -> None:
    _review(client, held, corrections={"total_amount": 700.0})
    response = _review(client, held, corrections={"total_amount": 715.0})

    assert response.json()["extraction_results"]["_corrections"] == {
        "total_amount": {"from": 751.0, "to": 715.0}
    }


@pytest.mark.parametrize(
    ("corrections", "message"),
    [
        ({"total_amount": "lots"}, "Wrong kind of value for: total_amount"),
        ({"_review_reasons": []}, "Unknown field: _review_reasons"),
        ({"confidence_score": 1}, "Unknown field: confidence_score"),
    ],
)
def test_a_bad_correction_changes_nothing(
    client: TestClient, test_db, held: int, corrections: dict, message: str
) -> None:
    response = _review(client, held, corrections=corrections)

    assert response.status_code == 422
    assert response.json()["detail"] == message
    test_db.expire_all()
    assert test_db.get(Document, held).status == DocumentStatus.awaiting_review


def test_corrections_cannot_ride_on_a_rejection(client: TestClient, held: int) -> None:
    response = _review(
        client,
        held,
        human_review_status="rejected",
        corrections={"total_amount": 715.0},
    )
    assert response.status_code == 422


def test_the_text_is_served_to_its_owner_only(client: TestClient, held: int) -> None:
    url = f"/api/v1/documents/{held}/text"
    mine = client.get(url, headers=session_headers(SESSION_A))
    assert mine.json() == {"text": TEXT, "instructions": []}
    assert client.get(url, headers=session_headers(SESSION_B)).status_code == 404


def test_csv_export_is_readable_and_cannot_run_a_formula(
    client: TestClient, held: int
) -> None:
    _review(client, held)
    response = client.get(
        f"/api/v1/documents/{held}/export?format=csv",
        headers=session_headers(SESSION_A),
    )
    rows = dict(csv.reader(io.StringIO(response.text)))
    assert rows == {
        "key": "value",
        "vendor_name": "'=cmd()",
        "total_amount": "751.0",
        "line_items": "Widget A; Widget B",
    }
