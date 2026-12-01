"""Chat and sidebar routes backed by durable SQLite transcripts."""

import anthropic
import redis
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from agent import chat, name_conversation
from api import Query_Lite, Query_Redis

router = APIRouter()


class TitleRequest(BaseModel):
    question: str = Field(min_length=1)
    context: str | None = None


class OpenRequest(BaseModel):
    previous_id: str | None = None


class ChatRequest(BaseModel):
    content: str = Field(min_length=1)


def _read_transcript(conversation_id):
    """Recover completed turns left in Redis by older versions of the backend."""
    messages, revision = Query_Lite.read_transcript(conversation_id)
    try:
        legacy = Query_Redis.get_messages(conversation_id)
    except (redis.ConnectionError, redis.TimeoutError):
        return messages, revision

    # Only recover an extension of the saved transcript. A previous version
    # could also have left an unanswered user turn at the end of the cache.
    if legacy[:len(messages)] != messages:
        return messages, revision
    pending = legacy[len(messages):]
    if pending and pending[-1]["role"] == "user":
        pending.pop()
    if pending and [message["role"] for message in pending] == ["user", "agent"] * (len(pending) // 2):
        Query_Lite.append_messages(conversation_id, pending, revision)
        return Query_Lite.read_transcript(conversation_id)
    return messages, revision


@router.post("/conversations/title")
def conversation_title(request: TitleRequest):
    """Ask the agent for a short title for a conversation, based on its first question."""
    try:
        return {"title": name_conversation(request.question, request.context)}
    except anthropic.APIError as error:
        raise HTTPException(502, f"Agent could not name the conversation: {error}") from error


@router.post("/conversations/{conversation_id}/open")
def open_conversation(conversation_id: str, request: OpenRequest):
    """Open a conversation from durable storage."""
    if request.previous_id and request.previous_id != conversation_id:
        _read_transcript(request.previous_id)
    messages, _ = _read_transcript(conversation_id)
    return {"id": conversation_id, "messages": messages}


@router.post("/conversations/{conversation_id}/dump")
def dump_conversation(conversation_id: str):
    """Keep the existing close endpoint and recover any legacy Redis history."""
    _read_transcript(conversation_id)
    return {"id": conversation_id, "dumped": True}


@router.delete("/conversations/{conversation_id}")
def delete_conversation(conversation_id: str):
    """Delete a conversation for good from durable storage (SQLite).
    Any legacy Redis copy goes first, or _read_transcript could recover it back into SQLite."""
    try:
        Query_Redis.delete_messages(conversation_id)
    except (redis.ConnectionError, redis.TimeoutError):
        pass  # Redis is optional now: if it isn't running there is no legacy copy to recover
    Query_Lite.delete_conversation(conversation_id)
    return {"id": conversation_id, "deleted": True}


@router.post("/conversations/{conversation_id}/chat")
def send_message(conversation_id: str, request: ChatRequest):
    """Generate a reply from the saved transcript and persist the completed exchange."""
    history, revision = _read_transcript(conversation_id)
    question = {"role": "user", "content": request.content}
    try:
        reply = {"role": "agent", **chat(conversation_id, [*history, question])}
    except (anthropic.APIError, RuntimeError) as error:
        raise HTTPException(502, f"Agent could not reply: {error}") from error
    Query_Lite.append_messages(conversation_id, [question, reply], revision)
    return reply
