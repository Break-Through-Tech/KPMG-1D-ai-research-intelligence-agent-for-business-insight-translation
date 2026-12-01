import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import Composer from "./Composer.jsx";
import RetrievalTrace from "./RetrievalTrace.jsx";
import KaiFace from "../KaiFace.jsx";
import Markdown from "../Markdown.jsx";

// An open conversation: the messages so far, then a follow-up box pinned to the bottom.
// `report` is the chat's report progress ({ filled, total, approved }), shown on the Report button.
export default function ChatView({ conversationId, messages, busy, loading, error, report, onAsk }) {
  const reportLink = `/reports?c=${encodeURIComponent(conversationId)}`;
  const endRef = useRef(null);
  const last = messages[messages.length - 1];
  const openQuestion = last?.role === "agent" ? last.question : null; // only the latest question can be answered

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  return (
    <div className="w-full max-w-[820px] mx-auto h-[calc(100vh-var(--header-h))] flex flex-col">
      {/* Every chat has a report; KAI fills it in as you talk. This opens it on the Reports page. */}
      <div className="flex justify-end pt-4">
        <Link
          to={reportLink}
          className={
            "inline-flex items-center gap-2 h-8 px-3.5 text-[13px] font-bold text-white/85 border border-white/20 rounded-full " +
            "transition duration-200 ease-spring hover:text-white hover:bg-white/10 hover:border-white/35 active:scale-95"
          }
        >
          <svg viewBox="0 0 20 20" aria-hidden="true" className="w-4 h-4 fill-none stroke-current stroke-[1.8]">
            <path d="M5.5 2.5h6l3.5 3.5v10a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 4 16V4a1.5 1.5 0 0 1 1.5-1.5zM11 2.5V6.5h4M7 10.5h6M7 13.5h4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Report
          {report && (
            <span className="inline-flex items-center gap-1.5 pl-2 ml-0.5 border-l border-white/25 tabular-nums">
              <span aria-hidden="true" className="w-10 h-1 bg-white/15 rounded-full overflow-hidden">
                <span
                  className="block h-full bg-kpmg-cyan rounded-full transition-[width] duration-500"
                  style={{ width: `${(report.filled / report.total) * 100}%` }}
                />
              </span>
              <span className="text-[12px] font-semibold text-white/70">
                {report.approved ? "Approved" : `${report.filled}/${report.total}`}
                <span className="sr-only"> sections written</span>
              </span>
            </span>
          )}
        </Link>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto pt-4 pb-6 px-1 flex flex-col gap-5 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,.25)_transparent]">
        {loading && <p className="text-center text-[14px] text-white/70 animate-pulse">Loading conversation…</p>}

        {messages.map((m, i) =>
          m.role === "user" ? (
            <UserMessage key={i} content={m.content} />
          ) : (
            <AgentMessage key={i} content={m.content} retrievals={m.retrievals} reportUpdates={m.report_updates} reportLink={reportLink} />
          )
        )}

        {/* KAI's open question: answer with a click, or type your own answer below. */}
        {openQuestion && !busy && !loading && <AnswerOptions key={messages.length} question={openQuestion} onAnswer={onAsk} />}

        {busy && <AgentMessage thinking />}

        {error && (
          <p role="alert" className="self-center px-4 py-2 text-[13.5px] font-semibold text-white bg-danger/85 rounded-2xl">
            {error}
          </p>
        )}
        <div ref={endRef} />
      </div>

      <div className="pb-6">
        <Composer
          onAsk={onAsk}
          compact
          busy={busy || loading}
          placeholder={openQuestion ? "Or type your own answer…" : undefined}
        />
      </div>
    </div>
  );
}

// Answer buttons for KAI's question, under its reply. One option sends at once; with multi_select
// you pick several and send them together. Typing in the box below works as an answer too.
function AnswerOptions({ question, onAnswer }) {
  const [picked, setPicked] = useState(() => new Set());
  const multi = question.multi_select;

  const toggle = (option) =>
    setPicked((current) => {
      const next = new Set(current);
      next.has(option) ? next.delete(option) : next.add(option);
      return next;
    });
  const sendPicked = () => onAnswer(question.options.filter((o) => picked.has(o)).join("; "));

  const chip =
    "inline-flex items-center gap-2 min-h-9 px-4 py-1.5 text-left text-[14px] font-bold leading-[1.35] rounded-full cursor-pointer " +
    "transition duration-200 ease-spring active:scale-95";

  return (
    <div role="group" aria-label={question.question} className="flex flex-col gap-2.5 pl-[52px] -mt-1 animate-fade-in-fast max-phone:pl-0">
      <p className="text-[12px] font-bold text-white/65">{multi ? "Pick any that apply, or type your own answer" : "Pick one, or type your own answer"}</p>
      <div className="flex flex-wrap gap-2">
        {question.options.map((option) => {
          const on = picked.has(option);
          return (
            <button
              key={option}
              type="button"
              aria-pressed={multi ? on : undefined}
              onClick={() => (multi ? toggle(option) : onAnswer(option))}
              className={
                chip +
                (on
                  ? " text-kpmg-navy bg-white shadow-soft"
                  : " text-white bg-white/10 border border-white/30 hover:bg-white/20 hover:border-white/50")
              }
            >
              {multi && (
                <span
                  aria-hidden="true"
                  className={
                    "grid place-items-center size-4 shrink-0 rounded-[5px] border-2 " +
                    (on ? "bg-kpmg-blue border-kpmg-blue text-white" : "border-white/60")
                  }
                >
                  {on && (
                    <svg viewBox="0 0 20 20" className="size-3 fill-none stroke-current stroke-[3]">
                      <path d="M4.5 10.5l3.5 3.5 7.5-8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </span>
              )}
              {option}
            </button>
          );
        })}
        {multi && (
          <button
            type="button"
            onClick={sendPicked}
            disabled={picked.size === 0}
            className={`${chip} text-white bg-kpmg-blue hover:bg-kpmg-navy disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100`}
          >
            Send{picked.size > 0 && ` (${picked.size})`}
          </button>
        )}
      </div>
    </div>
  );
}

function UserMessage({ content }) {
  return (
    <div className="self-end max-w-[80%] px-[18px] py-3 text-[15.5px] leading-[1.6] text-white bg-white/15 rounded-[22px] rounded-br-lg whitespace-pre-wrap animate-fade-in-fast">
      {content}
    </div>
  );
}

function AgentMessage({ content, retrievals, reportUpdates, reportLink, thinking = false }) {
  return (
    <div className="self-start max-w-[92%] flex items-start gap-3 animate-fade-in-fast">
      <span className="shrink-0 grid place-items-center size-10 bg-white rounded-full shadow-soft max-phone:hidden">
        <KaiFace className="size-8" />
      </span>
      <div className="min-w-0 px-5 py-4 bg-white rounded-[22px] rounded-tl-lg shadow-float">
        <p className="sr-only">KAI</p>
        {thinking ? (
          <p role="status" className="flex items-center gap-1.5 h-[26px] px-0.5">
            <span className="sr-only">KAI is thinking…</span>
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                aria-hidden="true"
                className="size-2 bg-kpmg-blue rounded-full animate-dot"
                style={{ animationDelay: `${i * 0.15}s` }}
              />
            ))}
          </p>
        ) : (
          <Markdown>{content}</Markdown>
        )}
        {reportUpdates?.length > 0 && <ReportUpdate parts={reportUpdates} to={reportLink} />}
        {retrievals?.length > 0 && <RetrievalTrace retrievals={retrievals} />}
      </div>
    </div>
  );
}

// KAI wrote to the chat's report in this reply: which parts, with a link to review them.
function ReportUpdate({ parts, to }) {
  return (
    <p className="mt-3.5 pt-3.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[12.5px] border-t border-line/60">
      <span className="inline-flex items-center gap-1.5 h-7 px-3 font-bold text-kpmg-purple bg-kpmg-purple/[.08] rounded-full">
        <svg viewBox="0 0 20 20" aria-hidden="true" className="w-3.5 h-3.5 fill-none stroke-current stroke-[1.8]">
          <path d="M5.5 2.5h6l3.5 3.5v10a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 4 16V4a1.5 1.5 0 0 1 1.5-1.5zM11 2.5V6.5h4M7 10.5h6M7 13.5h4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Added to report
      </span>
      <span className="text-muted">{parts.join(" · ")}</span>
      <Link to={to} className="font-bold text-kpmg-blue underline underline-offset-4 decoration-2 hover:text-kpmg-navy">
        Review it
      </Link>
    </p>
  );
}
