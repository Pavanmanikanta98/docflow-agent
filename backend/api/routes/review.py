"""Routes: POST /{document_id}/review — human approval / rejection."""

from fastapi import APIRouter, Depends, HTTPException
from redis import Redis
from sqlalchemy.orm import Session

from backend.api.deps import get_db, get_owned_document, get_redis, require_person
from backend.core.corrections import CorrectionError, apply_corrections
from backend.core.file_buffer import read_text, release
from backend.models.db import Document, DocumentStatus, HumanReviewStatus
from backend.models.schemas import (
    DocumentReviewRequest,
    DocumentReviewResponse,
)
from backend.plugins import get_plugin

router = APIRouter(prefix='/documents', tags=['review'])


@router.post(
    "/{document_id}/review",
    response_model=DocumentReviewResponse,
    dependencies=[Depends(require_person)],
)
async def review_document(
    review: DocumentReviewRequest,
    doc: Document = Depends(get_owned_document),
    db: Session = Depends(get_db),
    redis: Redis = Depends(get_redis),
):
    if doc.status not in (DocumentStatus.awaiting_review, DocumentStatus.completed):
        raise HTTPException(
            status_code=400,
            detail=f"Document is not reviewable. Current status: {doc.status.value}"
        )

    if review.corrections:
        if review.human_review_status != HumanReviewStatus.approved:
            raise HTTPException(
                status_code=422, detail="Corrections can only be sent with an approval."
            )
        try:
            doc.extraction_results = apply_corrections(
                doc.extraction_results or {},
                review.corrections,
                get_plugin(doc.document_type),
                read_text(redis, doc.id),
            )
        except CorrectionError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    doc.human_review_comments = review.review_comments
    doc.human_review_rejection_reason = review.human_review_rejection_reason

    if review.human_review_status == HumanReviewStatus.approved:
        doc.human_review_status = HumanReviewStatus.approved
        doc.status = DocumentStatus.completed
    else:
        doc.human_review_status = HumanReviewStatus.rejected
        doc.status = DocumentStatus.awaiting_review

    db.commit()

    # The reviewer has decided: nobody needs the file any more.
    release(redis, doc.id)

    if review.human_review_status == HumanReviewStatus.approved and doc.webhook_url:
        from backend.core.connectors import dispatch_webhook
        await dispatch_webhook(
            document_id=doc.id,
            event="document.approved",
            payload={
                "document_id": doc.id,
                "status": doc.status.value,
                "extraction_results": doc.extraction_results,
                "confidence_score": doc.confidence_score,
                "human_review_status": "approved",
            },
            url=doc.webhook_url,
        )

    return DocumentReviewResponse(
        status=doc.status.value,
        message=f"Review recorded: {review.human_review_status}",
        document_type=doc.document_type,
        document_id=str(doc.id),
        document_url=doc.document_url,
        document_size=doc.document_size,
        document_mime_type=doc.document_mime_type,
        extraction_results=doc.extraction_results,
        confidence_score=doc.confidence_score,
    )
