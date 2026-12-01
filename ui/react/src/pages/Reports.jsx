import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import KaiFace from "../components/KaiFace.jsx";
import ReportView from "../components/reports/ReportView.jsx";
import {
  SECTIONS,
  clearReport,
  diffReport,
  draftSections,
  emptyReport,
  fetchAllReports,
  fetchEvidence,
  fetchReport,
  flushAllOnExit,
  flushSave,
  migrateLegacyReport,
  queueSave,
  reportProgress,
} from "../components/reports/reportTemplate.js";

// Every chat has a report. Pick a chat on the left; its report opens on the right (?c=<conversation id>).
// KAI fills reports in from the chat; here people draft the rest, edit, review and sign off.
export default function Reports() {
  const [params, setParams] = useSearchParams();
  const [state, setState] = useState({ status: "loading" });
  const [reports, setReports] = useState({}); // conversation id -> report
  const [drafting, setDrafting] = useState(() => new Set()); // "conversationId|sectionId" KAI is writing
  const [notice, setNotice] = useState(null); // a save or draft that failed
  const [evidence, setEvidence] = useState({ id: null, groups: null }); // searches behind the open report

  const conversations = state.items ?? [];
  const activeId = params.get("c") ?? conversations[0]?.id ?? null;
  const active = conversations.find((c) => c.id === activeId);
  const reportsRef = useRef(reports);
  reportsRef.current = reports;

  const setReportFor = (conversationId, report) => setReports((all) => ({ ...all, [conversationId]: report }));
  const loadEvidence = (conversationId) =>
    fetchEvidence(conversationId)
      .then((groups) => setEvidence((current) => (conversationId === activeRefId.current ? { id: conversationId, groups } : current)))
      .catch(() => {});
  const activeRefId = useRef(null);
  activeRefId.current = activeId;

  // The chat list and every saved report (for the progress bars). Reports still in this browser move to the backend.
  useEffect(() => {
    Promise.all([
      fetch("/api/conversations").then((res) => {
        if (!res.ok) throw new Error(`Backend returned ${res.status}`);
        return res.json();
      }),
      fetchAllReports(),
    ])
      .then(async ([list, saved]) => {
        const items = list.map((c) => ({ id: c.id, title: c.title ?? "Untitled chat" }));
        setReports(saved);
        setState({ status: "ready", items });
        for (const c of items.filter((c) => !saved[c.id])) {
          const migrated = await migrateLegacyReport(c.id).catch(() => null);
          if (migrated) setReportFor(c.id, migrated);
        }
      })
      .catch((error) => setState({ status: "error", message: error.message }));

    window.addEventListener("pagehide", flushAllOnExit);
    return () => {
      window.removeEventListener("pagehide", flushAllOnExit);
      flushAllOnExit();
    };
  }, []);

  // Opening a report: fetch it fresh, since KAI may have written to it from the chat since the page loaded.
  useEffect(() => {
    if (!activeId || state.status !== "ready") return;
    setNotice(null);
    flushSave(activeId).then(() =>
      fetchReport(activeId)
        .then((report) => setReportFor(activeId, report))
        .catch(() => {})
    );
    loadEvidence(activeId);
  }, [activeId, state.status]);

  const onSaveError = (error) => setNotice(`Your last change wasn't saved: ${error.message}`);

  // Change a report: show it at once, save it shortly after.
  const patch = (conversationId, change) => {
    const before = reportsRef.current[conversationId] ?? emptyReport();
    const after = { ...change(before), updatedAt: new Date().toISOString() };
    setReportFor(conversationId, after);
    queueSave(conversationId, diffReport(before, after), onSaveError);
  };

  // KAI writes the sections from the chat and its sources. A draft that finishes after you've
  // switched chats still lands in the right report.
  const draft = async (sectionIds) => {
    const conversationId = activeId;
    const keys = sectionIds.map((id) => `${conversationId}|${id}`);
    setNotice(null);
    setDrafting((all) => new Set([...all, ...keys]));
    try {
      await flushSave(conversationId); // KAI reads the report as you left it
      const { report } = await draftSections(conversationId, sectionIds);
      setReports((all) => {
        const current = all[conversationId] ?? emptyReport();
        const sections = { ...current.sections };
        for (const id of sectionIds) sections[id] = report.sections[id];
        return { ...all, [conversationId]: { ...current, sections, approval: report.approval, updatedAt: report.updatedAt } };
      });
      if (conversationId === activeRefId.current) loadEvidence(conversationId); // the draft's searches
      const missed = sectionIds.filter((id) => report.sections[id].status === "empty");
      if (missed.length) {
        const titles = missed.map((id) => SECTIONS.find((s) => s.id === id).title).join(", ");
        setNotice(`KAI didn't have enough from this chat to write: ${titles}. Ask about it in the chat, or write it yourself.`);
      }
    } catch (error) {
      setNotice(error.message);
    } finally {
      setDrafting((all) => new Set([...all].filter((key) => !keys.includes(key))));
    }
  };

  const clear = () => {
    const conversationId = activeId;
    setReportFor(conversationId, emptyReport());
    flushSave(conversationId)
      .then(() => clearReport(conversationId))
      .then((report) => setReportFor(conversationId, report))
      .catch((error) => setNotice(error.message));
  };

  const activeReport = (activeId && reports[activeId]) || emptyReport();
  const activeDrafting = new Set([...drafting].filter((key) => key.startsWith(`${activeId}|`)).map((key) => key.split("|")[1]));

  return (
    <div className="flex items-start">
      <title>Reports · KPMG AI Research Intelligence</title>

      {/* Chat list, styled like the home page's conversation sidebar */}
      <div className="shrink-0 self-stretch bg-kpmg-navy max-tab:hidden">
        <aside aria-label="Chats" className="sticky top-0 h-[calc(100vh-var(--header-h))] w-[280px] flex flex-col text-white">
          <h2 className="px-5 pt-6 pb-3 text-[11px] font-extrabold tracking-[.1em] uppercase text-white/40">Reports by chat</h2>
          <nav className="flex-1 min-h-0 overflow-y-auto px-2 pb-4 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,.18)_transparent]">
            {state.status === "ready" && conversations.length > 0 ? (
              <ul className="m-0 p-0 flex flex-col gap-0.5">
                {conversations.map((c) => (
                  <li key={c.id}>
                    <ChatItem
                      conversation={c}
                      active={c.id === activeId}
                      progress={reportProgress(reports[c.id] ?? emptyReport())}
                      onSelect={() => setParams({ c: c.id })}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-3 text-[13px] leading-[1.5] text-white/40">
                {state.status === "loading" ? "Loading chats…" : "Each chat with KAI gets a report here."}
              </p>
            )}
          </nav>
        </aside>
      </div>

      <main className="flex-1 min-w-0 min-h-[calc(100vh-var(--header-h))] bg-banner px-8 pt-10 pb-12 max-phone:px-5 max-phone:pt-8">
        <div className="max-w-[900px] mx-auto">
          <div className="flex flex-wrap items-end justify-between gap-4 text-white">
            <div>
              <p className="text-[12.5px] font-extrabold tracking-[.12em] uppercase text-white/75">Reports</p>
              <h1 className="mt-2 text-[clamp(28px,2.6vw,38px)] font-extrabold leading-[1.15] tracking-[-0.01em]">
                Turn a chat into a client-ready report
              </h1>
              <p className="mt-2 text-[15.5px] text-white/85">
                KAI fills each section in from the conversation and its sources, as you talk or when you ask it to draft here.
                A KPMG stakeholder reviews the sources, summaries and implications, then signs it off for internal use, thought
                leadership or client discussions.
              </p>
            </div>
          </div>

          {/* On narrower screens the sidebar is hidden, so pick the chat here instead. */}
          {conversations.length > 0 && (
            <label className="hidden max-tab:flex flex-col gap-1.5 mt-6 text-[11px] font-extrabold tracking-[.1em] uppercase text-white/65">
              Chat
              <select
                value={activeId ?? ""}
                onChange={(e) => setParams({ c: e.target.value })}
                className="h-10 px-4 text-[14px] font-bold normal-case tracking-normal text-kpmg-navy bg-white rounded-full"
              >
                {conversations.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
            </label>
          )}

          <div className="mt-8">
            {notice && (
              <p role="alert" className="mb-3 px-4 py-2.5 text-[13.5px] font-semibold text-white bg-danger/85 rounded-2xl">
                {notice}
              </p>
            )}
            {state.status === "loading" && <Message title="Loading reports…" />}
            {state.status === "error" && (
              <Message title="Can't reach the backend" mood="sleepy">
                Reports are listed per chat, so the backend needs to be running. ({state.message})
              </Message>
            )}
            {state.status === "ready" && conversations.length === 0 && (
              <Message title="No chats yet">
                Ask KAI a question first; every chat gets a report you can build here.{" "}
                <Link to="/" className="font-bold text-kpmg-blue underline underline-offset-4 decoration-2">Start a chat</Link>
              </Message>
            )}
            {state.status === "ready" && active && (
              <ReportView
                key={active.id}
                conversationId={active.id}
                title={active.title}
                report={activeReport}
                drafting={activeDrafting}
                evidence={evidence.id === active.id ? evidence.groups : null}
                onPatch={(change) => patch(active.id, change)}
                onDraft={draft}
                onClear={clear}
              />
            )}
            {state.status === "ready" && conversations.length > 0 && !active && (
              <Message title="Report not found">That chat may have been deleted. Pick another one.</Message>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

function ChatItem({ conversation, active, progress, onSelect }) {
  const pct = (progress.filled / progress.total) * 100;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active ? "true" : undefined}
      title={conversation.title}
      className={
        "w-full flex flex-col gap-2 px-3 py-2.5 text-left text-[14px] rounded-[14px] cursor-pointer transition-colors duration-200 " +
        (active ? "font-bold text-white bg-white/[.12]" : "text-white/75 hover:text-white hover:bg-white/[.07]")
      }
    >
      <span className="flex items-center gap-2.5 min-w-0">
        {active && <span aria-hidden="true" className="shrink-0 size-1.5 bg-kpmg-cyan rounded-full" />}
        <span className="min-w-0 truncate">{conversation.title}</span>
        {progress.approved && (
          <span className="ml-auto shrink-0 px-2 py-px text-[10.5px] font-extrabold text-kpmg-navy bg-kpmg-cyan rounded-full">Approved</span>
        )}
      </span>
      <span className="flex items-center gap-2.5">
        <span aria-hidden="true" className="flex-1 h-1 bg-white/10 rounded-full overflow-hidden">
          <span className="block h-full bg-kpmg-cyan rounded-full transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </span>
        <span className="text-[11.5px] font-semibold tabular-nums text-white/50">
          {progress.filled}/{progress.total}
        </span>
      </span>
    </button>
  );
}

function Message({ title, mood = "awake", children }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 min-h-[300px] p-8 text-center text-[14px] text-muted bg-white rounded-3xl shadow-soft">
      <span className="grid place-items-center size-16 mb-2 bg-kpmg-lavender rounded-full">
        <KaiFace mood={mood} className="size-11" />
      </span>
      <p className="text-[17px] font-extrabold text-kpmg-navy">{title}</p>
      {children && <p className="max-w-[60ch]">{children}</p>}
    </div>
  );
}
