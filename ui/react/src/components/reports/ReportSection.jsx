import { useState } from "react";
import Markdown from "../Markdown.jsx";

const smallButton =
  "inline-flex items-center gap-1.5 h-8 px-3.5 text-[13px] font-bold rounded-full cursor-pointer " +
  "transition duration-200 ease-spring active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100";
const primaryButton = `${smallButton} text-white bg-kpmg-blue hover:bg-kpmg-navy`;
const quietButton = `${smallButton} text-kpmg-navy bg-mist hover:bg-kpmg-lavender`;

// One dropdown section of the report. Collapsed it shows its number, title and status;
// open it shows the content (Markdown), or an empty state inviting KAI to draft it.
export default function ReportSection({ index, section, data, open, drafting, onToggle, onDraft, onSave, onToggleReviewed }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const status = drafting ? "drafting" : data.status;
  const panelId = `report-section-${section.id}`;

  const startEditing = () => {
    setText(data.content);
    setEditing(true);
  };
  const save = () => {
    onSave(text);
    setEditing(false);
  };

  return (
    <section className={`bg-white rounded-3xl transition-shadow duration-200 ${open ? "shadow-float" : "shadow-soft"}`}>
      <h3>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={panelId}
          className="group w-full flex items-center gap-4 px-6 py-4 text-left rounded-3xl cursor-pointer max-phone:px-4 max-phone:gap-3"
        >
          <span
            aria-hidden="true"
            className={
              "shrink-0 grid place-items-center size-8 text-[13px] font-extrabold tabular-nums rounded-full transition-colors duration-200 " +
              (status === "empty" ? "text-faint bg-mist" : "text-white bg-kpmg-blue")
            }
          >
            {index + 1}
          </span>
          <span className="flex-1 min-w-0 text-[16px] font-extrabold leading-[1.35] text-kpmg-navy">{section.title}</span>
          <StatusPill status={status} />
          <span
            aria-hidden="true"
            className={
              "shrink-0 grid place-items-center size-7 rounded-full transition duration-200 ease-spring " +
              (open ? "rotate-180 text-white bg-kpmg-blue" : "text-kpmg-blue bg-kpmg-lavender group-hover:bg-line/70")
            }
          >
            <svg viewBox="0 0 16 16" className="size-3 fill-none stroke-current stroke-[2.2]">
              <path d="M3.5 6l4.5 4.5L12.5 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </button>
      </h3>

      {open && (
        <div id={panelId} className="px-6 pb-6 pl-[72px] animate-fade-in-fast max-phone:px-4">
          <p className="text-[13px] leading-[1.55] text-faint">{section.hint}</p>

          {editing ? (
            <div className="mt-4">
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={12}
                autoFocus
                aria-label={`${section.title} (Markdown)`}
                className={
                  "w-full px-4 py-3 font-mono text-[13px] leading-[1.6] text-ink bg-mist border border-line rounded-2xl resize-y " +
                  "focus:outline-2 focus:outline-kpmg-cyan focus:outline-offset-2"
                }
              />
              <p className="mt-1.5 text-[12px] text-faint">Markdown: **bold**, lists, and | tables | work.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={save} className={primaryButton}>Save</button>
                <button type="button" onClick={() => setEditing(false)} className={quietButton}>Cancel</button>
              </div>
            </div>
          ) : drafting ? (
            <DraftingPlaceholder />
          ) : data.content ? (
            <>
              {data.sample && (
                <p className="mt-4 inline-flex items-center gap-2 px-3 py-1 text-[12px] font-bold text-kpmg-purple bg-kpmg-purple/[.08] rounded-full">
                  <SparkIcon /> Sample text, not written from this chat
                </p>
              )}
              <div className="mt-4">
                <Markdown>{data.content}</Markdown>
              </div>
              <div className="mt-5 pt-4 flex flex-wrap items-center gap-2 border-t border-line/60">
                <button type="button" onClick={onToggleReviewed} className={data.status === "reviewed" ? quietButton : primaryButton}>
                  <CheckIcon /> {data.status === "reviewed" ? "Mark as draft" : "Mark reviewed"}
                </button>
                <button type="button" onClick={startEditing} className={quietButton}>
                  <PencilIcon /> Edit
                </button>
                <button type="button" onClick={onDraft} className={quietButton}>
                  <SparkIcon /> Redraft with KAI
                </button>
              </div>
            </>
          ) : (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 px-5 py-4 bg-mist rounded-2xl border border-dashed border-line">
              <p className="text-[14px] text-muted">Nothing here yet. Ask KAI about it in the chat, let KAI draft it, or write it yourself.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={onDraft} className={primaryButton}>
                  <SparkIcon /> Draft with KAI
                </button>
                <button type="button" onClick={startEditing} className={`${quietButton} bg-white!`}>
                  <PencilIcon /> Write
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export function StatusPill({ status }) {
  const styles = {
    empty: ["Empty", "text-faint bg-mist"],
    drafting: ["Drafting…", "text-kpmg-blue bg-kpmg-lavender animate-pulse"],
    drafted: ["AI draft", "text-kpmg-purple bg-kpmg-purple/10"],
    reviewed: ["Reviewed", "text-kpmg-navy bg-kpmg-cyan/20"],
  };
  const [label, className] = styles[status] ?? styles.empty;
  return (
    <span className={`shrink-0 inline-flex items-center h-6 px-2.5 text-[11.5px] font-extrabold rounded-full max-phone:hidden ${className}`}>
      {label}
    </span>
  );
}

// Shimmering lines while KAI "writes" the section.
function DraftingPlaceholder() {
  return (
    <div role="status" className="mt-4 flex flex-col gap-2.5">
      <span className="sr-only">KAI is drafting this section…</span>
      {[92, 78, 85, 60].map((w, i) => (
        <span key={i} aria-hidden="true" className="h-3 bg-kpmg-lavender rounded-full animate-pulse" style={{ width: `${w}%`, animationDelay: `${i * 0.12}s` }} />
      ))}
    </div>
  );
}

export function SparkIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="w-3.5 h-3.5 fill-current">
      <path d="M10 1.5l1.9 5.1 5.1 1.9-5.1 1.9L10 15.5l-1.9-5.1L3 8.5l5.1-1.9zM16 13l.8 2.2 2.2.8-2.2.8L16 19l-.8-2.2-2.2-.8 2.2-.8z" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="w-3.5 h-3.5 fill-none stroke-current stroke-[2.2]">
      <path d="M4.5 10.5l3.5 3.5 7.5-8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="w-3.5 h-3.5 fill-none stroke-current stroke-[1.8]">
      <path d="M13.5 3.5l3 3L8 15H5v-3z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
