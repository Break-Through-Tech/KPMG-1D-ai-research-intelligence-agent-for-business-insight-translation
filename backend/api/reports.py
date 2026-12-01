"""Report routes: every conversation has one business report, stored in SQLite (Query_Lite).

The agent writes to it from the chat (update_report tool); the Reports page reads it, edits it,
and asks the agent to draft sections."""

from typing import Literal

import anthropic
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from agent import draft_report_sections
from api import Query_Lite
from report_template import SECTION_IDS

router = APIRouter()


class SectionPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal["empty", "drafted", "reviewed"] | None = None
    content: str | None = None
    sample: bool | None = None


class Approval(BaseModel):
    by: str = Field(min_length=1)
    at: str
    use: str


class ReportPatch(BaseModel):
    """Only the fields that changed. Sections are merged one by one; other fields are replaced."""
    model_config = ConfigDict(extra="forbid")
    client: str | None = None
    preparedFor: str | None = None
    reviewer: str | None = None
    confidence: Literal["Low", "Medium", "High"] | None = None
    intendedUse: Literal["internal", "thought-leadership", "client"] | None = None
    checklist: dict[str, bool] | None = None
    approval: Approval | None = None
    sections: dict[str, SectionPatch] | None = None


class DraftRequest(BaseModel):
    sections: list[str] = Field(min_length=1)


@router.get("/reports")
def list_reports():
    """Every saved report, keyed by conversation id (conversations without one aren't listed)."""
    return Query_Lite.list_reports()


@router.get("/conversations/{conversation_id}/report")
def get_report(conversation_id: str):
    """The conversation's report; an untouched one comes back empty."""
    return Query_Lite.read_report(conversation_id)


@router.patch("/conversations/{conversation_id}/report")
def patch_report(conversation_id: str, body: ReportPatch):
    """Save changes made on the Reports page."""
    patch = body.model_dump(exclude_unset=True)
    for key in ("client", "preparedFor", "reviewer", "intendedUse", "checklist", "sections"):
        if key in patch and patch[key] is None:
            raise HTTPException(422, f"{key} can't be null")
    if "sections" in patch:
        unknown = set(patch["sections"]) - set(SECTION_IDS)
        if unknown:
            raise HTTPException(422, f"Unknown report sections: {', '.join(sorted(unknown))}")
        patch["sections"] = {
            section_id: body.sections[section_id].model_dump(exclude_unset=True) for section_id in patch["sections"]
        }
    return Query_Lite.patch_report(conversation_id, patch)


@router.delete("/conversations/{conversation_id}/report")
def clear_report(conversation_id: str):
    """Clear every section and detail of the report."""
    Query_Lite.delete_report(conversation_id)
    return Query_Lite.read_report(conversation_id)


@router.post("/conversations/{conversation_id}/report/draft")
def draft_report(conversation_id: str, request: DraftRequest):
    """Ask the agent to write the given sections from the conversation and its sources.
    Returns the updated report and which parts the agent wrote."""
    unknown = set(request.sections) - set(SECTION_IDS)
    if unknown:
        raise HTTPException(422, f"Unknown report sections: {', '.join(sorted(unknown))}")
    history, _ = Query_Lite.read_transcript(conversation_id)
    if not history:
        raise HTTPException(409, "Ask KAI something in this chat first: the report is drafted from the conversation.")
    try:
        written, retrievals = draft_report_sections(conversation_id, history, request.sections)
    except (anthropic.APIError, RuntimeError) as error:
        raise HTTPException(502, f"Agent could not draft the report: {error}") from error
    Query_Lite.add_report_searches(conversation_id, retrievals, written)
    return {"report": Query_Lite.read_report(conversation_id), "written": written}


@router.get("/conversations/{conversation_id}/report/evidence")
def report_evidence(conversation_id: str):
    """The vector-database searches behind the report: each query's embedding and the passages it retrieved,
    with their stored embeddings and similarity scores. Grouped by chat reply or Reports-page draft."""
    return Query_Lite.read_evidence(conversation_id)
