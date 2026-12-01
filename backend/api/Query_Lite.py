"""Query_Lite: plain storage in SQLite (data/database/sqllite/kai.db), separate from the research pipeline.

Saves conversations: each one's title and the messages between the user and the agent,
and each conversation's business report (written by the agent in chat and edited on the Reports page).
"""

import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from report_template import merge_report, normalize

DB_PATH = Path(__file__).resolve().parents[2] / "data" / "database" / "sqllite" / "kai.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS conversations (
    id          TEXT PRIMARY KEY,                       -- id chosen by the UI (a UUID)
    title       TEXT,                                   -- NULL until the agent names it
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS messages (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id  TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    role             TEXT NOT NULL CHECK (role IN ('user', 'agent')),
    content          TEXT NOT NULL,
    created_at       TEXT NOT NULL DEFAULT (datetime('now')),
    retrievals       TEXT,                                   -- JSON: the agent's vector-database searches; NULL if none
    report_updates   TEXT,                                   -- JSON: report parts the agent wrote in this reply; NULL if none
    question         TEXT                                    -- JSON: question the agent asked, with clickable options; NULL if none
);

CREATE TABLE IF NOT EXISTS report_searches (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id  TEXT NOT NULL,                          -- searches the agent ran while drafting from the Reports page
    retrievals       TEXT NOT NULL,                          -- JSON, same shape as messages.retrievals
    sections         TEXT,                                   -- JSON: report parts that draft wrote
    created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS reports (
    conversation_id  TEXT PRIMARY KEY,                       -- one report per conversation
    data             TEXT NOT NULL,                          -- JSON, same shape as the UI's report (reportTemplate.js)
    updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS messages_by_conversation ON messages (conversation_id, id);
"""

router = APIRouter()


def _connect():
    """Open kai.db (creating the tables if needed); rows behave like dicts."""
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.executescript(SCHEMA)
    columns = [row["name"] for row in conn.execute("PRAGMA table_info(messages)")]
    if "retrievals" not in columns:
        conn.execute("ALTER TABLE messages ADD COLUMN retrievals TEXT")  # kai.db created before retrieval existed
    if "report_updates" not in columns:
        conn.execute("ALTER TABLE messages ADD COLUMN report_updates TEXT")  # kai.db created before reports existed
    if "question" not in columns:
        conn.execute("ALTER TABLE messages ADD COLUMN question TEXT")  # kai.db created before the agent asked questions
    return conn


def _message(row):
    """A message row as a dict, with its JSON columns decoded (and left out when empty)."""
    message = dict(row)
    for key in ("retrievals", "report_updates", "question"):
        value = message.pop(key, None)
        if value:
            message[key] = json.loads(value)
    return message


def _get_conversation(conn, conversation_id):
    row = conn.execute("SELECT * FROM conversations WHERE id = ?", (conversation_id,)).fetchone()
    if row is None:
        raise HTTPException(404, f"Conversation {conversation_id} not found")
    return dict(row)


# ---- Transcript storage used by the chat flow ----

def read_transcript(conversation_id):
    """Return the ordered transcript and its latest message ID from one snapshot."""
    with _connect() as conn:
        rows = conn.execute(
            "SELECT id, role, content, retrievals, report_updates, question FROM messages WHERE conversation_id = ? ORDER BY id",
            (conversation_id,),
        ).fetchall()
    revision = rows[-1]["id"] if rows else None
    messages = []
    for row in rows:
        message = _message(row)
        del message["id"]
        messages.append(message)
    return messages, revision


def append_messages(conversation_id, messages, expected_revision):
    """Commit all messages together if the transcript still matches the agent's snapshot."""
    rows = [
        (conversation_id, message["role"], message["content"],
         json.dumps(message["retrievals"]) if message.get("retrievals") else None,
         json.dumps(message["report_updates"]) if message.get("report_updates") else None,
         json.dumps(message["question"]) if message.get("question") else None)
        for message in messages
    ]
    with _connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        revision = conn.execute(
            "SELECT MAX(id) FROM messages WHERE conversation_id = ?", (conversation_id,)
        ).fetchone()[0]
        if revision != expected_revision:
            raise HTTPException(409, "The conversation changed while processing. Please try again.")
        conn.execute("INSERT OR IGNORE INTO conversations (id) VALUES (?)", (conversation_id,))
        conn.executemany(
            "INSERT INTO messages (conversation_id, role, content, retrievals, report_updates, question) VALUES (?, ?, ?, ?, ?, ?)",
            rows,
        )
        conn.execute("UPDATE conversations SET updated_at = datetime('now') WHERE id = ?", (conversation_id,))


def delete_conversation(conversation_id):
    """Remove a conversation and all its messages for good. Deleting one that doesn't exist does nothing."""
    with _connect() as conn:
        conn.execute("DELETE FROM messages WHERE conversation_id = ?", (conversation_id,))
        conn.execute("DELETE FROM reports WHERE conversation_id = ?", (conversation_id,))
        conn.execute("DELETE FROM report_searches WHERE conversation_id = ?", (conversation_id,))
        conn.execute("DELETE FROM conversations WHERE id = ?", (conversation_id,))


# ---- Report storage (one per conversation) ----

def read_report(conversation_id):
    """The conversation's report, filled out with defaults (an untouched report is all empty)."""
    with _connect() as conn:
        row = conn.execute("SELECT data FROM reports WHERE conversation_id = ?", (conversation_id,)).fetchone()
    return normalize(json.loads(row["data"]) if row else None)


def list_reports():
    """Every saved report, keyed by conversation id."""
    with _connect() as conn:
        rows = conn.execute("SELECT conversation_id, data FROM reports").fetchall()
    return {row["conversation_id"]: normalize(json.loads(row["data"])) for row in rows}


def patch_report(conversation_id, patch):
    """Merge a partial update into the report in one transaction, so the agent and the Reports page
    can each change different parts without overwriting the other. Returns the updated report."""
    with _connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT data FROM reports WHERE conversation_id = ?", (conversation_id,)).fetchone()
        report = merge_report(normalize(json.loads(row["data"]) if row else None), patch)
        report["updatedAt"] = datetime.now(timezone.utc).isoformat()
        conn.execute(
            "INSERT INTO reports (conversation_id, data) VALUES (?, ?) "
            "ON CONFLICT(conversation_id) DO UPDATE SET data = excluded.data, updated_at = datetime('now')",
            (conversation_id, json.dumps(report)),
        )
    return report


def delete_report(conversation_id):
    """Clear a report back to empty, with the searches made to draft it (the chat's own searches stay)."""
    with _connect() as conn:
        conn.execute("DELETE FROM reports WHERE conversation_id = ?", (conversation_id,))
        conn.execute("DELETE FROM report_searches WHERE conversation_id = ?", (conversation_id,))


def add_report_searches(conversation_id, retrievals, sections):
    """Keep the searches the agent ran while drafting on the Reports page, so the report shows its evidence."""
    if not retrievals:
        return
    with _connect() as conn:
        conn.execute("INSERT INTO report_searches (conversation_id, retrievals, sections) VALUES (?, ?, ?)",
                     (conversation_id, json.dumps(retrievals), json.dumps(sections)))


def read_evidence(conversation_id):
    """Every vector-database search behind a conversation's report, oldest first: one group per chat reply
    that searched (with the user message it answered) and one per draft made from the Reports page."""
    with _connect() as conn:
        rows = conn.execute(
            "SELECT id, role, content, retrievals, created_at FROM messages WHERE conversation_id = ? ORDER BY id",
            (conversation_id,),
        ).fetchall()
        drafts = conn.execute(
            "SELECT retrievals, sections, created_at FROM report_searches WHERE conversation_id = ? ORDER BY id",
            (conversation_id,),
        ).fetchall()
    groups, asked, turn = [], None, 0
    for row in rows:
        if row["role"] == "user":
            asked, turn = row["content"], turn + 1
        elif row["retrievals"]:
            groups.append({"source": "chat", "turn": turn, "asked": asked, "at": row["created_at"],
                           "retrievals": json.loads(row["retrievals"])})
    for row in drafts:
        groups.append({"source": "draft", "sections": json.loads(row["sections"] or "[]"), "at": row["created_at"],
                       "retrievals": json.loads(row["retrievals"])})
    return sorted(groups, key=lambda group: group["at"])


# ---- Routes ----

class NewConversation(BaseModel):
    id: str = Field(min_length=1)
    title: str | None = None


class TitleUpdate(BaseModel):
    title: str = Field(min_length=1)


class NewMessage(BaseModel):
    role: Literal["user", "agent"]
    content: str = Field(min_length=1)


@router.get("/conversations")
def list_conversations():
    """All saved conversations, most recently active first."""
    with _connect() as conn:
        rows = conn.execute("SELECT * FROM conversations ORDER BY updated_at DESC, created_at DESC").fetchall()
    return [dict(row) for row in rows]


@router.post("/conversations", status_code=201)
def create_conversation(body: NewConversation):
    """Save a new conversation (title may be empty until the agent names it)."""
    with _connect() as conn:
        try:
            conn.execute("INSERT INTO conversations (id, title) VALUES (?, ?)", (body.id, body.title))
        except sqlite3.IntegrityError as error:
            raise HTTPException(409, f"Conversation {body.id} already exists") from error
        return _get_conversation(conn, body.id)


@router.patch("/conversations/{conversation_id}")
def rename_conversation(conversation_id: str, body: TitleUpdate):
    """Save the conversation's title (e.g. once the agent has named it)."""
    with _connect() as conn:
        _get_conversation(conn, conversation_id)
        conn.execute("UPDATE conversations SET title = ? WHERE id = ?", (body.title, conversation_id))
        return _get_conversation(conn, conversation_id)


@router.get("/conversations/{conversation_id}")
def get_conversation(conversation_id: str):
    """One conversation with all its messages, in the order they were sent."""
    with _connect() as conn:
        conversation = _get_conversation(conn, conversation_id)
        rows = conn.execute(
            "SELECT id, role, content, created_at, retrievals, report_updates, question FROM messages WHERE conversation_id = ? ORDER BY id",
            (conversation_id,),
        ).fetchall()
    return {**conversation, "messages": [_message(row) for row in rows]}


@router.post("/conversations/{conversation_id}/messages", status_code=201)
def add_message(conversation_id: str, body: NewMessage):
    """Save one message from the user or the agent."""
    with _connect() as conn:
        _get_conversation(conn, conversation_id)
        cursor = conn.execute(
            "INSERT INTO messages (conversation_id, role, content) VALUES (?, ?, ?)",
            (conversation_id, body.role, body.content),
        )
        conn.execute("UPDATE conversations SET updated_at = datetime('now') WHERE id = ?", (conversation_id,))
        row = conn.execute("SELECT id, role, content, created_at FROM messages WHERE id = ?",
                           (cursor.lastrowid,)).fetchone()
    return dict(row)
