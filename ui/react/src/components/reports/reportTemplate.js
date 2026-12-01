// The business report every chat gets: the sections a KPMG client deliverable needs, in reading order.
// Reports are stored by the backend (SQLite), one per conversation. KAI writes sections from the chat
// (its update_report tool) and drafts them on request from the Reports page; people edit and sign off here.
// backend/report_template.py mirrors SECTIONS and INTENDED_USES: keep the two in step.

export const SECTIONS = [
  {
    id: "executive-summary",
    title: "Executive summary",
    hint: "The answer in three to five sentences, for a partner or client lead who reads nothing else.",
  },
  {
    id: "scope",
    title: "Business question & scope",
    hint: "What the client asked, which decision this supports, and what is out of scope.",
  },
  {
    id: "findings",
    title: "Key findings",
    hint: "What the research says. Each finding is tied to a cited paper and given a confidence level.",
  },
  {
    id: "implications",
    title: "Business implications",
    hint: "What the findings mean for operations, finance, risk, customers and people.",
  },
  {
    id: "opportunities",
    title: "Opportunities & use cases",
    hint: "Where the client could apply this, from quick wins to strategic bets.",
  },
  {
    id: "risks",
    title: "Risks & regulatory considerations",
    hint: "Model, data, ethical and regulatory risks (e.g. EU AI Act, GDPR), with likelihood, impact and mitigation.",
  },
  {
    id: "recommendations",
    title: "Recommendations & roadmap",
    hint: "Actions with an owner and a horizon: now (0–3 months), next (3–12 months), later (12+ months).",
  },
  {
    id: "talking-points",
    title: "Internal enablement & client talking points",
    hint: "How to put this to work: a briefing for KPMG practitioners, and conversation starters for client discussions.",
  },
  {
    id: "sources",
    title: "Evidence & sources",
    hint: "The arXiv papers behind the findings and what each one was used for.",
  },
  {
    id: "methodology",
    title: "Methodology & limitations",
    hint: "How the research was gathered, how far it can be trusted, and what it doesn't cover.",
  },
];

export const CONFIDENCE_LEVELS = ["Low", "Medium", "High"];

// What the output will be used for. The further it travels from KPMG, the more the reviewer must confirm.
export const INTENDED_USES = [
  { id: "internal", label: "Internal decision-making", short: "internal use" },
  { id: "thought-leadership", label: "Thought leadership", short: "thought leadership" },
  { id: "client", label: "Client-facing discussion", short: "client-facing discussion" },
];

// What a KPMG stakeholder confirms before signing off.
const BASE_CHECKS = [
  { id: "sources", label: "Retrieved sources checked: every cited paper exists and supports the claim made" },
  { id: "summary", label: "Summaries reflect the sources accurately, with nothing overstated" },
  { id: "implications", label: "Business implications are reasonable for the intended audience" },
  { id: "limitations", label: "Scope, confidence and limitations are stated" },
];
const EXTRA_CHECKS = {
  "thought-leadership": [{ id: "attribution", label: "Original authors are credited; preprints are labelled as not peer-reviewed" }],
  client: [
    { id: "confidential", label: "No confidential KPMG or other-client information is included" },
    { id: "advice", label: "Nothing reads as legal, regulatory or investment advice" },
  ],
};
export const checklistFor = (use) => [...BASE_CHECKS, ...(EXTRA_CHECKS[use] ?? [])];

export function emptyReport() {
  return {
    client: "",
    preparedFor: "",
    reviewer: "",
    confidence: null,
    intendedUse: "internal",
    checklist: {}, // { [check id]: true }
    approval: null, // { by, at, use } once a stakeholder signs off; any later change withdraws it
    updatedAt: null,
    sections: Object.fromEntries(SECTIONS.map((s) => [s.id, { status: "empty", content: "", sample: false }])),
  };
}

// How far along a report is, for progress bars and stats.
export function reportProgress(report) {
  const statuses = SECTIONS.map((s) => report.sections[s.id]?.status ?? "empty");
  const filled = statuses.filter((s) => s !== "empty").length;
  const reviewed = statuses.filter((s) => s === "reviewed").length;
  return { total: SECTIONS.length, filled, reviewed, approved: Boolean(report.approval) };
}

// Where the report stands in review, and what is still missing before sign-off.
export function reviewState(report) {
  const { total, reviewed } = reportProgress(report);
  const checks = checklistFor(report.intendedUse);
  const missing = [];
  if (reviewed < total) missing.push(`${total - reviewed} section${total - reviewed === 1 ? "" : "s"} not yet reviewed`);
  const unchecked = checks.filter((c) => !report.checklist[c.id]).length;
  if (unchecked) missing.push(`${unchecked} checklist item${unchecked === 1 ? "" : "s"} open`);
  if (!report.reviewer.trim()) missing.push("reviewer name");
  return {
    status: report.approval ? "approved" : missing.length === 0 ? "ready" : "draft",
    missing,
  };
}

// ---- Backend storage ----

// A stored report on top of the empty template, so missing fields and sections have defaults.
export function normalizeReport(saved) {
  const report = emptyReport();
  return saved ? { ...report, ...saved, sections: { ...report.sections, ...saved.sections } } : report;
}

async function request(method, url, data) {
  const res = await fetch(url, {
    method,
    headers: data ? { "Content-Type": "application/json" } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.detail || `Backend returned ${res.status}`);
  return body;
}

const reportUrl = (conversationId) => `/api/conversations/${encodeURIComponent(conversationId)}/report`;

export const fetchReport = (conversationId) => request("GET", reportUrl(conversationId)).then(normalizeReport);

// { [conversation id]: report } for every chat that has a saved report.
export const fetchAllReports = () =>
  request("GET", "/api/reports").then((all) =>
    Object.fromEntries(Object.entries(all).map(([id, report]) => [id, normalizeReport(report)]))
  );

// The vector-database searches behind a report, grouped by chat reply or draft (see ReportEvidence).
export const fetchEvidence = (conversationId) => request("GET", `${reportUrl(conversationId)}/evidence`);

export const clearReport = (conversationId) => request("DELETE", reportUrl(conversationId)).then(normalizeReport);

// Ask KAI to write these sections from the chat and its sources. Resolves to { report, written }.
export const draftSections = (conversationId, sectionIds) =>
  request("POST", `${reportUrl(conversationId)}/draft`, { sections: sectionIds }).then(({ report, written }) => ({
    report: normalizeReport(report),
    written,
  }));

// What changed between two versions of a report, as the partial update the backend merges:
// changed top-level fields, and only the sections that changed.
export function diffReport(before, after) {
  const patch = {};
  for (const key of Object.keys(after)) {
    if (key === "updatedAt" || key === "sections") continue;
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) patch[key] = after[key];
  }
  const sections = {};
  for (const [id, section] of Object.entries(after.sections)) {
    if (JSON.stringify(before.sections[id]) !== JSON.stringify(section)) sections[id] = section;
  }
  if (Object.keys(sections).length) patch.sections = sections;
  return patch;
}

const mergePatch = (a, b) => ({ ...a, ...b, sections: { ...a.sections, ...b.sections } });

// Edits are saved shortly after the last change (typing in a field doesn't send a request per key).
// Saves for one report go out one at a time, in order.
const pending = new Map(); // conversation id -> { patch, timer }
const inFlight = new Map(); // conversation id -> promise of the save being sent

export function queueSave(conversationId, patch, onError) {
  if (!Object.keys(patch).length) return;
  const entry = pending.get(conversationId);
  clearTimeout(entry?.timer);
  const merged = entry ? mergePatch(entry.patch, patch) : patch;
  if (!merged.sections || !Object.keys(merged.sections).length) delete merged.sections;
  pending.set(conversationId, { patch: merged, timer: setTimeout(() => flushSave(conversationId, onError), 400) });
}

export function flushSave(conversationId, onError) {
  const entry = pending.get(conversationId);
  if (!entry) return inFlight.get(conversationId) ?? Promise.resolve();
  clearTimeout(entry.timer);
  pending.delete(conversationId);
  const previous = inFlight.get(conversationId) ?? Promise.resolve();
  const save = previous
    .catch(() => {})
    .then(() => request("PATCH", reportUrl(conversationId), entry.patch))
    .catch((error) => onError?.(error));
  inFlight.set(conversationId, save);
  return save;
}

// Leaving the page: send what's left, even as the tab closes.
export function flushAllOnExit() {
  for (const [conversationId, entry] of pending) {
    clearTimeout(entry.timer);
    fetch(reportUrl(conversationId), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(entry.patch),
      keepalive: true,
    }).catch(() => {});
  }
  pending.clear();
}

// Reports used to live in this browser (localStorage). Move one to the backend the first time it's opened.
const legacyKey = (conversationId) => `kai-report:${conversationId}`;

export async function migrateLegacyReport(conversationId) {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(legacyKey(conversationId)));
  } catch {
    return null; // storage blocked or corrupt: nothing to move
  }
  if (!saved) return null;
  const { updatedAt, ...report } = normalizeReport(saved);
  const uploaded = normalizeReport(await request("PATCH", reportUrl(conversationId), report));
  try {
    localStorage.removeItem(legacyKey(conversationId));
  } catch {
    // Already uploaded; a leftover copy is harmless because the backend one now exists.
  }
  return uploaded;
}
