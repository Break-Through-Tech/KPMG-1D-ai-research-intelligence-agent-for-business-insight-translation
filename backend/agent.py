"""Minimal call to the Anthropic (Claude) API. Reads ANTHROPIC_API_KEY from the repo's .env.

Try it from backend/:  python agent.py "What is retrieval-augmented generation?"
"""

import sys
from pathlib import Path
import anthropic
from dotenv import load_dotenv

from api.Search_Chroma import TOP_K, search_passages
from api import Query_Lite
from report_template import INTENDED_USES, SECTION_IDS, SECTION_TITLES, describe_for_agent

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

MODEL = "claude-sonnet-5-5"
client = anthropic.Anthropic()


def _create(messages, system=None, **extra):
    """One call to Claude; returns the full response (text, tool calls, ...)."""
    response = client.beta.messages.create(
        model=MODEL,
        max_tokens=16000,
        **({"system": system} if system else {}),
        messages=messages,
        # If a safety classifier declines, the API retries on a suitable fallback model in the same call.
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
        **extra,
    )
    if response.stop_reason == "refusal":
        raise RuntimeError("Claude declined to answer this request")
    return response


def _text(response):
    return "".join(block.text for block in response.content if block.type == "text")


def complete(messages, system=None):
    """Send a list of {"role": "user"|"assistant", "content": str} messages to Claude; return its text reply."""
    return _text(_create(messages, system=system))


def ask(prompt, system=None):
    """Send one prompt to Claude and return its text reply."""
    return complete([{"role": "user", "content": prompt}], system=system)


# ---- Agent tasks ----

TITLE_SYSTEM = (
    "You name conversations in a research assistant's sidebar. "
    "Reply with only a short title (at most 6 words) that captures the topic of the user's question. "
    "No quotes, no trailing punctuation."
)

CHAT_SYSTEM = (
    "You are KAI, KPMG's AI research assistant. You help business professionals understand recent AI research "
    "and what it means for their clients. Explain in plain language, be concise, and point out practical "
    "implications and risks. If you are unsure or lack evidence, say so instead of guessing.\n\n"
    "You have a search_papers tool over the research papers in KAI's database. When a question is about AI "
    "research (methods, results, trends, what papers found), search before answering and base your answer on "
    "the passages it returns, citing each claim as (paper title, p. N). If the passages don't cover the "
    "question, say the database doesn't cover it; you may add general background, but label it as not coming "
    "from the papers. Messages that don't need research evidence (greetings, rephrasing or clarifying your "
    "previous answer) don't need a search.\n\n"
    "Keep it short and to the point. Your readers are busy business people, not researchers. Lead with the answer "
    "in one or two sentences, then at most 3 to 5 short bullets with the key points and their citations. Skip "
    "methodology details, sample sizes and secondary caveats unless the user asks; mention only the limitation "
    "that matters most, in one line. Aim for under 200 words. Use plain words, not research jargon."
)

# The report half of KAI's job. The report's current state is added after this on every turn.
REPORT_GUIDE = """\
Every chat has a business insight report: a client-ready deliverable built from this conversation, with the \
sections listed below. The user can open it with the Report button above the chat, where a KPMG stakeholder \
reviews and signs it off. Besides answering, help the user finish that report here in the chat, one step at a time.

Find out what the user needs from the report by asking, not assuming:
- End each substantive answer by calling ask_user with one question and 2 to 5 options the user can click. Tailor \
the options to this chat: name the actual topics, papers and sections, not generic choices. The user can always type \
their own answer instead, so the options don't need to cover everything.
- Ask about what you don't know yet, roughly in this order, skipping what the conversation or the report already \
tells you: what the report is for (client briefing, internal decision, thought leadership); who will read it and \
which decision it should support; which angles matter most (offer the relevant sections, with multi_select); what \
is out of scope. Once that's clear, offer next steps as options, e.g. "Add these findings to the report", "Dig \
deeper into <topic> first", "Draft the executive summary".
- One question per reply, never a questionnaire. Don't ask after a greeting or a quick clarification (answer and \
stop). If the user ignores a question or picks something else, don't ask it again; move on.
- When you ask, your whole reply (the full answer with citations) goes in ask_user's `message`; text outside the \
tool isn't shown. Don't repeat the question or the options in the message.
- Use the answers: shape what you search for and how you write the sections around the purpose, audience and focus \
the user chose.

How to write it:
- When the user agrees, or tells you something that belongs in the report (client, audience, scope, intended use), \
write it with update_report in the same turn. Write several sections in one call when you have what they need.
- Build sections only from this conversation and the paper passages you retrieved; search first if a section needs \
evidence you don't have yet. Cite claims as (paper title, p. N). Never invent clients, figures or sources: leave a \
gap out, or note it as an open question for the reviewer.
- Write each section as finished report text in Markdown that fits its purpose below, with no greeting or "here \
is". It goes into the report as written.
- Keep sections short and plain: a reader should get each one in under a minute. Aim for 60 to 150 words per \
section (the executive summary 3 to 5 sentences; key findings at most 5 points; risks at most 5 rows). Say what it \
means for the client, not how the study was run. One short line on confidence or limits is enough; leave detailed \
caveats to the Methodology & limitations section. Prefer short bullets or a small table over long paragraphs.
- Don't rework sections the user didn't ask about, and don't run long verification passes unless asked.
- Don't rewrite a section marked Reviewed unless the user asks: a person has checked it.
- After writing, say in one short line which parts you added or updated (no recap of their content), then ask \
what's next with ask_user.
- You can't mark sections reviewed or approve the report; a KPMG stakeholder does that on the Report page. Once \
every section is written, tell the user it's ready for that review; options can then offer to refine a section."""

SEARCH_TOOL = {
    "name": "search_papers",
    "description": (
        "Semantic search over the passages of the recent arXiv AI research papers in KAI's database. "
        f"Returns the {TOP_K} passages most similar to the query, each with its paper title, arXiv id, page "
        "number and cosine similarity score. Write the query as a focused description of the information you "
        "need (e.g. 'methods to reduce inference cost of LLM agents'), not as a chat message. Call it again with "
        "a different query if the first results don't cover the question."
    ),
    "input_schema": {
        "type": "object",
        "properties": {"query": {"type": "string", "description": "What to look for in the papers."}},
        "required": ["query"],
        "additionalProperties": False,
    },
    "strict": True,
}

REPORT_TOOL = {
    "name": "update_report",
    "description": (
        "Write to this chat's business insight report. Each entry in `sections` replaces that section's text with "
        "the Markdown you give, marked as an AI draft for a KPMG stakeholder to review. `client`, `prepared_for` "
        "and `intended_use` set the report's cover details; pass null for any you are not changing. Use it when "
        "the user agrees to add something to the report or gives you information that belongs in it. Any change "
        "withdraws an existing sign-off."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "sections": {
                "type": "array",
                "description": "Sections to write (may be empty when only setting cover details).",
                "items": {
                    "type": "object",
                    "properties": {
                        "id": {"type": "string", "enum": SECTION_IDS},
                        "content": {"type": "string", "description": "The full section text in Markdown."},
                    },
                    "required": ["id", "content"],
                    "additionalProperties": False,
                },
            },
            "client": {"anyOf": [{"type": "string"}, {"type": "null"}],
                       "description": "The client or audience the report is for, e.g. 'Acme Bank plc'."},
            "prepared_for": {"anyOf": [{"type": "string"}, {"type": "null"}],
                             "description": "Who will read it, e.g. 'Chief Operating Officer'."},
            "intended_use": {"anyOf": [{"type": "string", "enum": list(INTENDED_USES)}, {"type": "null"}],
                             "description": "internal, thought-leadership or client."},
        },
        "required": ["sections", "client", "prepared_for", "intended_use"],
        "additionalProperties": False,
    },
    "strict": True,
}

ASK_TOOL = {
    "name": "ask_user",
    "description": (
        "Ask the user one question, shown under your reply with answer options they can click (they can also "
        "type their own answer). Use it to find out what they need from the report (purpose, audience, decision, "
        "focus, scope) or to offer next steps. It ends your turn: their answer arrives as their next message. "
        "Put your whole reply in `message`: text you write outside this tool before calling it is NOT shown to the "
        "user. Give 2 to 5 options, each a short, complete answer (at most about 8 words) that you can act on as "
        "written."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "message": {"type": "string", "description": (
                "Your full reply to the user in Markdown, shown above the question: the complete answer to their "
                "message with its citations, or one line on what you saved to the report. It is the only thing the "
                "user sees, so it must stand on its own: include any table or list you refer to, and never point to "
                "text 'above'. Don't include the question.")},
            "question": {"type": "string", "description": "The question, in one sentence."},
            "options": {"type": "array", "items": {"type": "string"}, "description": "2 to 5 answer options."},
            "multi_select": {"type": "boolean",
                             "description": "True if the user may pick several options (e.g. which sections matter)."},
        },
        "required": ["message", "question", "options", "multi_select"],
        "additionalProperties": False,
    },
    "strict": True,
}

MAX_TOOL_ROUNDS = 5  # after this many rounds of tool calls, the agent must answer with what it has
MAX_OPTIONS = 6


def _without_trailing_question(message):
    """The reply without a closing one-line question: the asked question is shown under it anyway."""
    paragraphs = message.strip().split("\n\n")
    while len(paragraphs) > 1 and paragraphs[-1].strip().strip("*_ ").endswith("?") and "\n" not in paragraphs[-1].strip() \
            and len(paragraphs[-1]) < 160:
        paragraphs.pop()
    return "\n\n".join(paragraphs).strip()


def _question(block):
    """An ask_user call as stored with the message: {"question", "options", "multi_select"}, or None if unusable."""
    question = (block.input.get("question") or "").strip()
    options = list(dict.fromkeys(o.strip() for o in block.input.get("options") or [] if o and o.strip()))[:MAX_OPTIONS]
    if not question or not options:
        return None
    return {"question": question, "options": options, "multi_select": bool(block.input.get("multi_select"))}


def name_conversation(question, context=None):
    """Agent task: a short sidebar title for a new conversation, from its first question."""
    prompt = f"Question: {question}" + (f"\nContext: {context}" if context else "")
    title = ask(prompt, system=TITLE_SYSTEM).strip().strip("\"'").rstrip(".")
    return title[:80] or "Untitled chat"


def _format_passages(retrieval):
    """The search results as the agent reads them."""
    if not retrieval["passages"]:
        return "No passages found."
    return "\n\n".join(
        f"[{p['rank']}] similarity {p['score']:.3f} | \"{p['title']}\" (arXiv {p['paper_id']}), page {p['page_number']}\n"
        f"{' '.join(p['text'].split())}"
        for p in retrieval["passages"])


def _run_search(block, retrievals):
    """Run one search_papers call; record it in `retrievals`. Returns (tool_result content, is_error)."""
    try:
        retrieval = search_passages(block.input["query"])
    except Exception as error:  # any failure (DB missing, model can't load) goes back to the agent to explain
        return f"The paper database could not be searched: {error}", True
    retrievals.append(retrieval)
    return _format_passages(retrieval), False


def _run_report_update(block, conversation_id, updated):
    """Apply one update_report call to the stored report; add the labels of what changed to `updated`.
    Returns (tool_result content, is_error)."""
    args = block.input
    patch, changed, sections = {}, [], {}
    for entry in args.get("sections") or []:
        if entry.get("id") in SECTION_TITLES and entry.get("content", "").strip():
            sections[entry["id"]] = {"status": "drafted", "content": entry["content"].strip(), "sample": False}
            changed.append(SECTION_TITLES[entry["id"]])
    if sections:
        patch["sections"] = sections
    for arg, field, label in (("client", "client", "Client / audience"), ("prepared_for", "preparedFor", "Prepared for")):
        if (args.get(arg) or "").strip():
            patch[field] = args[arg].strip()
            changed.append(label)
    if args.get("intended_use") in INTENDED_USES:
        patch["intendedUse"] = args["intended_use"]
        changed.append("Intended use")
    if not patch:
        return "Nothing was written: give at least one section with content, or a cover detail.", True

    patch["approval"] = None  # new AI text needs a fresh review
    report = Query_Lite.patch_report(conversation_id, patch)
    updated.extend(label for label in changed if label not in updated)
    written = sum(section["status"] != "empty" for section in report["sections"].values())
    return f"Saved: {', '.join(changed)}. The report now has {written} of {len(SECTION_IDS)} sections written.", False


def _agent_loop(conversation_id, messages, can_ask=True):
    """Let the agent search papers and write to the report until it answers or asks the user a question.
    Returns (reply text, retrievals, labels of the report parts it updated, question or None)."""
    retrievals, updated, texts = [], [], []  # texts: what the agent wrote in each round, so none of it is lost
    tools = [SEARCH_TOOL, REPORT_TOOL, *([ASK_TOOL] if can_ask else [])]
    for tool_round in range(MAX_TOOL_ROUNDS + 1):
        out_of_rounds = tool_round == MAX_TOOL_ROUNDS
        # Re-read the report every round, so the agent sees its own writes and any edits made meanwhile.
        system = [{"type": "text", "text": CHAT_SYSTEM + "\n\n" + REPORT_GUIDE},
                  {"type": "text", "text": describe_for_agent(Query_Lite.read_report(conversation_id))}]
        response = _create(messages, system=system, tools=tools,
                           tool_choice={"type": "none" if out_of_rounds else "auto"})
        if _text(response).strip():
            texts.append(_text(response).strip())
        if response.stop_reason != "tool_use":
            return "\n\n".join(texts), retrievals, updated, None

        calls = [block for block in response.content if block.type == "tool_use"]
        asked = next((block for block in calls if block.name == ASK_TOOL["name"]), None)
        if asked:
            # Asking ends the turn. Report writes in the same response still count; the question goes in the
            # stored reply too, so the agent sees what it asked when the answer comes back.
            for block in calls:
                if block.name == REPORT_TOOL["name"]:
                    _run_report_update(block, conversation_id, updated)
            # The reply comes in the tool's `message` (text written before a tool call can come back hidden,
            # as a progress-update thinking block); earlier text is only a fallback.
            question = _question(asked)
            message = _without_trailing_question(asked.input.get("message") or "")
            parts = [message] if message else texts
            if not parts and updated:  # nothing written to the user: at least say what was saved
                parts = [f"I've added this to the report: {', '.join(updated)}."]
            if question:
                parts = [*parts, f"**{question['question']}**"]
            return "\n\n".join(parts), retrievals, updated, question

        results = []
        for block in calls:
            if block.name == SEARCH_TOOL["name"]:
                content, is_error = _run_search(block, retrievals)
            elif block.name == REPORT_TOOL["name"]:
                content, is_error = _run_report_update(block, conversation_id, updated)
            else:
                content, is_error = f"Unknown tool {block.name}", True
            results.append({"type": "tool_result", "tool_use_id": block.id, "content": content,
                            **({"is_error": True} if is_error else {})})
        messages.append({"role": "assistant", "content": response.content})
        messages.append({"role": "user", "content": results})


def _to_api_messages(history):
    return [{"role": "assistant" if m["role"] == "agent" else "user", "content": m["content"]} for m in history]


def chat(conversation_id, history):
    """Agent task: reply to the latest user message, given the whole conversation so far.
    `history` is a list of {"role": "user"|"agent", "content": str}, oldest first.

    The agent decides whether to search the vector database, whether to write to the conversation's report,
    and whether to end by asking the user a question with clickable options.
    Returns {"content": reply text, "retrievals": [one entry per search: the query, its embedding and the top
    passages with theirs], "report_updates": [labels of the report parts it wrote],
    "question": {"question", "options", "multi_select"} or None}."""
    content, retrievals, updated, question = _agent_loop(conversation_id, _to_api_messages(history))
    return {"content": content, "retrievals": retrievals, "report_updates": updated, "question": question}


def draft_report_sections(conversation_id, history, section_ids):
    """Agent task (Reports page): write the given report sections from the conversation and its sources.
    Nothing is added to the chat transcript. Returns (labels of the parts it wrote, the searches it ran)."""
    titles = ", ".join(f"{SECTION_TITLES[i]} [id: {i}]" for i in section_ids)
    request = (
        f"[Sent from the Report page, not typed in the chat] Draft these report sections now: {titles}. "
        "Base them on our conversation and the papers; search for any evidence you still need. Write them all "
        "with update_report, then reply with one short line. Don't ask questions or make suggestions."
    )
    _, retrievals, updated, _ = _agent_loop(
        conversation_id, [*_to_api_messages(history), {"role": "user", "content": request}], can_ask=False)
    return updated, retrievals


if __name__ == "__main__":
    print(ask(" ".join(sys.argv[1:]) or "Say hello in one sentence."))
