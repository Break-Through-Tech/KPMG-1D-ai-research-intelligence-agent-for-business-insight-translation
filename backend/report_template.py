"""The business report every chat gets. Mirrors ui/react/src/components/reports/reportTemplate.js:
keep SECTIONS (ids, titles, purpose) and INTENDED_USES in step with it."""

SECTIONS = [
    ("executive-summary", "Executive summary",
     "The answer in three to five sentences, for a partner or client lead who reads nothing else."),
    ("scope", "Business question & scope",
     "What the client asked, which decision this supports, and what is out of scope."),
    ("findings", "Key findings",
     "What the research says. Each finding is tied to a cited paper and given a confidence level."),
    ("implications", "Business implications",
     "What the findings mean for operations, finance, risk, customers and people."),
    ("opportunities", "Opportunities & use cases",
     "Where the client could apply this, from quick wins to strategic bets."),
    ("risks", "Risks & regulatory considerations",
     "Model, data, ethical and regulatory risks (e.g. EU AI Act, GDPR), with likelihood, impact and mitigation."),
    ("recommendations", "Recommendations & roadmap",
     "Actions with an owner and a horizon: now (0-3 months), next (3-12 months), later (12+ months)."),
    ("talking-points", "Internal enablement & client talking points",
     "How to put this to work: a briefing for KPMG practitioners, and conversation starters for client discussions."),
    ("sources", "Evidence & sources",
     "The arXiv papers behind the findings and what each one was used for."),
    ("methodology", "Methodology & limitations",
     "How the research was gathered, how far it can be trusted, and what it doesn't cover."),
]
SECTION_IDS = [section_id for section_id, _, _ in SECTIONS]
SECTION_TITLES = {section_id: title for section_id, title, _ in SECTIONS}

INTENDED_USES = {"internal": "internal use", "thought-leadership": "thought leadership", "client": "client-facing discussion"}

STATUS_LABELS = {"empty": "Empty", "drafted": "AI draft", "reviewed": "Reviewed"}


def empty_report():
    return {
        "client": "",
        "preparedFor": "",
        "reviewer": "",
        "confidence": None,
        "intendedUse": "internal",
        "checklist": {},
        "approval": None,
        "updatedAt": None,
        "sections": {section_id: {"status": "empty", "content": "", "sample": False} for section_id in SECTION_IDS},
    }


def merge_report(report, patch):
    """Apply a partial update: top-level fields are replaced, sections are merged one by one."""
    merged = {**report, "sections": dict(report["sections"])}
    for key, value in patch.items():
        if key == "sections":
            for section_id, changes in value.items():
                merged["sections"][section_id] = {**merged["sections"].get(section_id, {}), **changes}
        else:
            merged[key] = value
    return merged


def normalize(saved):
    """A stored report on top of the empty template, so missing fields and sections have defaults."""
    return merge_report(empty_report(), saved or {})


def describe_for_agent(report):
    """The report's current state, as the agent reads it in its system prompt. Sections are given in full:
    the agent rewrites a section by replacing it, so it must see all of what's there."""
    sections = report["sections"]
    statuses = [sections[section_id]["status"] for section_id in SECTION_IDS]
    drafted = sum(status != "empty" for status in statuses)
    reviewed = statuses.count("reviewed")
    use = INTENDED_USES.get(report["intendedUse"], report["intendedUse"])

    lines = [
        "## This chat's report (current state)",
        f"Client / audience: {report['client'] or '(not set)'}",
        f"Prepared for: {report['preparedFor'] or '(not set)'}",
        f"Intended use: {use}",
        f"Sign-off: {'approved by ' + report['approval']['by'] if report.get('approval') else 'not signed off'}",
        f"Progress: {drafted} of {len(SECTIONS)} sections written, {reviewed} reviewed by a person.",
        "",
    ]
    for number, (section_id, title, purpose) in enumerate(SECTIONS, start=1):
        section = sections[section_id]
        lines.append(f"{number}. {title} [id: {section_id}] [{STATUS_LABELS.get(section['status'], section['status'])}]")
        lines.append(f"   Purpose: {purpose}")
        content = section["content"].strip()
        if content:
            lines.append("   Current content:\n" + "\n".join("   | " + line for line in content.splitlines()))
    return "\n".join(lines)
