import { useState } from "react";
import { Link } from "react-router";
import ReportSection, { SparkIcon } from "./ReportSection.jsx";
import ReportEvidence from "./ReportEvidence.jsx";
import { CONFIDENCE_LEVELS, INTENDED_USES, SECTIONS, checklistFor, reportProgress, reviewState } from "./reportTemplate.js";

const button =
  "inline-flex items-center justify-center gap-2 h-9 px-4 text-[13.5px] font-bold rounded-full cursor-pointer " +
  "transition duration-200 ease-spring active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100";

// The report for one chat: a cover card (who it's for, intended use, progress, actions),
// one dropdown per section, then the stakeholder review that signs it off for use.
export default function ReportView({ conversationId, title, report, drafting, evidence, onPatch, onDraft, onClear }) {
  const [openIds, setOpenIds] = useState(() => new Set([SECTIONS[0].id]));
  const [confirmClear, setConfirmClear] = useState(false);
  const { total, filled, reviewed } = reportProgress(report);
  const review = reviewState(report);
  const use = INTENDED_USES.find((u) => u.id === report.intendedUse) ?? INTENDED_USES[0];
  const emptyIds = SECTIONS.filter((s) => report.sections[s.id].status === "empty" && !drafting.has(s.id)).map((s) => s.id);
  const allOpen = openIds.size === SECTIONS.length;

  const toggle = (id) =>
    setOpenIds((ids) => {
      const next = new Set(ids);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  // Any change to content or to what it's approved for withdraws a sign-off.
  const setSection = (id, changes) =>
    onPatch((r) => ({ ...r, approval: null, sections: { ...r.sections, [id]: { ...r.sections[id], ...changes } } }));

  const draftAll = () => {
    setOpenIds(new Set(SECTIONS.map((s) => s.id)));
    onDraft(emptyIds);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Cover */}
      <header className="bg-white rounded-3xl shadow-soft p-7 max-phone:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2.5 text-[11.5px] font-extrabold tracking-[.12em] uppercase text-kpmg-blue">
              Business insight report
              <ReviewBadge status={review.status} use={use} />
            </p>
            <h2 className="mt-1.5 text-[clamp(22px,2vw,28px)] font-extrabold leading-[1.2] tracking-[-0.01em] text-kpmg-navy">
              {title}
            </h2>
            <p className="mt-1.5 text-[13px] text-faint">
              Drafted by KAI · Reviewed by KPMG stakeholders before use
              {report.updatedAt && <> · Last edited {formatTime(report.updatedAt)}</>}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to={`/?c=${encodeURIComponent(conversationId)}`} className={`${button} text-kpmg-navy bg-mist hover:bg-kpmg-lavender`}>
              Continue in chat
            </Link>
            <button type="button" onClick={draftAll} disabled={emptyIds.length === 0} className={`${button} text-white bg-kpmg-blue hover:bg-kpmg-navy`}>
              <SparkIcon /> {filled === 0 ? "Draft report with KAI" : "Draft remaining"}
            </button>
            <button
              type="button"
              onClick={() => setOpenIds(allOpen ? new Set() : new Set(SECTIONS.map((s) => s.id)))}
              className={`${button} text-kpmg-navy bg-mist hover:bg-kpmg-lavender`}
            >
              {allOpen ? "Collapse all" : "Expand all"}
            </button>
          </div>
        </div>

        <dl className="mt-6 grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3">
          <Field label="Intended use" wide>
            <Segmented
              label="Intended use"
              options={INTENDED_USES.map((u) => ({ value: u.id, label: u.label }))}
              value={report.intendedUse}
              onChange={(intendedUse) => onPatch((r) => ({ ...r, intendedUse, approval: null }))}
            />
          </Field>
          <Field label="Client / audience">
            <input value={report.client} onChange={(e) => onPatch((r) => ({ ...r, client: e.target.value }))} placeholder="e.g. Acme Bank plc" className={inputClass} />
          </Field>
          <Field label="Prepared for">
            <input value={report.preparedFor} onChange={(e) => onPatch((r) => ({ ...r, preparedFor: e.target.value }))} placeholder="e.g. Chief Operating Officer" className={inputClass} />
          </Field>
          <Field label="KPMG reviewer">
            <input
              value={report.reviewer}
              onChange={(e) => onPatch((r) => ({ ...r, reviewer: e.target.value, approval: null }))}
              placeholder="Name of the stakeholder signing off"
              className={inputClass}
            />
          </Field>
          <Field label="Overall confidence">
            <Segmented
              label="Overall confidence"
              options={CONFIDENCE_LEVELS.map((l) => ({ value: l, label: l }))}
              value={report.confidence}
              onChange={(level) => onPatch((r) => ({ ...r, confidence: r.confidence === level ? null : level }))}
            />
          </Field>
        </dl>

        <div className="mt-6">
          <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
            <span className="font-bold text-kpmg-navy">
              {filled} of {total} sections drafted
            </span>
            <span className="text-faint">{reviewed} reviewed</span>
          </div>
          <div className="mt-2 relative h-2 bg-mist rounded-full overflow-hidden" aria-hidden="true">
            <span className="absolute inset-y-0 left-0 bg-kpmg-lavender rounded-full transition-[width] duration-500" style={{ width: `${(filled / total) * 100}%` }} />
            <span className="absolute inset-y-0 left-0 bg-kpmg-blue rounded-full transition-[width] duration-500" style={{ width: `${(reviewed / total) * 100}%` }} />
          </div>
        </div>
      </header>

      {SECTIONS.map((section, i) => (
        <ReportSection
          key={section.id}
          index={i}
          section={section}
          data={report.sections[section.id]}
          open={openIds.has(section.id)}
          drafting={drafting.has(section.id)}
          onToggle={() => toggle(section.id)}
          onDraft={() => onDraft([section.id])}
          onSave={(content) => setSection(section.id, { content, status: content.trim() ? "drafted" : "empty", sample: false })}
          onToggleReviewed={() =>
            setSection(section.id, { status: report.sections[section.id].status === "reviewed" ? "drafted" : "reviewed" })
          }
        />
      ))}

      <ReportEvidence evidence={evidence} />

      <SignOff report={report} review={review} use={use} onPatch={onPatch} />

      <div className="flex justify-end pt-2">
        {confirmClear ? (
          <span className="inline-flex items-center gap-2 text-[13px] text-white/80">
            Clear every section of this report?
            <button type="button" autoFocus onClick={() => { onClear(); setConfirmClear(false); }} className={`${button} h-8 text-white bg-danger hover:brightness-110`}>
              Clear
            </button>
            <button type="button" onClick={() => setConfirmClear(false)} className={`${button} h-8 text-white bg-white/10 hover:bg-white/20`}>
              Cancel
            </button>
          </span>
        ) : (
          <button type="button" onClick={() => setConfirmClear(true)} disabled={filled === 0} className={`${button} h-8 text-white/70 hover:text-white hover:bg-white/10`}>
            Clear report
          </button>
        )}
      </div>
    </div>
  );
}

// Stakeholder review: the checklist for this intended use, what's still missing, and the sign-off itself.
function SignOff({ report, review, use, onPatch }) {
  const checks = checklistFor(report.intendedUse);
  const approval = report.approval;

  return (
    <section aria-labelledby="sign-off-title" className="mt-3 bg-white rounded-3xl shadow-soft p-7 max-phone:p-5">
      <p className="text-[11.5px] font-extrabold tracking-[.12em] uppercase text-kpmg-blue">Stakeholder review</p>
      <h3 id="sign-off-title" className="mt-1.5 text-[20px] font-extrabold leading-[1.25] text-kpmg-navy">
        Sign off for {use.short}
      </h3>
      <p className="mt-1.5 max-w-[70ch] text-[13.5px] leading-[1.55] text-muted">
        KAI's output is a draft. A KPMG stakeholder checks the retrieved sources, summaries and business implications before
        this report is used. Changing any section, the intended use or the reviewer withdraws the sign-off.
      </p>

      <ul className="mt-5 flex flex-col gap-2">
        {checks.map((c) => (
          <li key={c.id}>
            <label className="flex items-start gap-3 px-4 py-3 text-[14px] leading-[1.5] text-ink bg-mist rounded-2xl cursor-pointer hover:bg-kpmg-lavender transition-colors duration-200">
              <input
                type="checkbox"
                checked={Boolean(report.checklist[c.id])}
                onChange={(e) =>
                  onPatch((r) => ({ ...r, approval: e.target.checked ? r.approval : null, checklist: { ...r.checklist, [c.id]: e.target.checked } }))
                }
                className="mt-1 size-4 shrink-0 accent-kpmg-blue cursor-pointer"
              />
              {c.label}
            </label>
          </li>
        ))}
      </ul>

      <div className="mt-5 pt-5 flex flex-wrap items-center justify-between gap-4 border-t border-line/60">
        {approval ? (
          <>
            <p className="flex items-center gap-2.5 text-[14px] text-ink">
              <span aria-hidden="true" className="grid place-items-center size-7 text-white bg-kpmg-blue rounded-full">
                <svg viewBox="0 0 20 20" className="w-3.5 h-3.5 fill-none stroke-current stroke-[2.4]">
                  <path d="M4.5 10.5l3.5 3.5 7.5-8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <span>
                Approved for <strong className="font-extrabold">{use.short}</strong> by <strong className="font-extrabold">{approval.by}</strong> ·{" "}
                {formatTime(approval.at)}
              </span>
            </p>
            <button type="button" onClick={() => onPatch((r) => ({ ...r, approval: null }))} className={`${button} text-kpmg-navy bg-mist hover:bg-kpmg-lavender`}>
              Withdraw approval
            </button>
          </>
        ) : (
          <>
            <p className="text-[13.5px] text-muted">
              {review.missing.length ? <>Still needed: {review.missing.join(" · ")}</> : "Everything is checked. Ready to sign off."}
            </p>
            <button
              type="button"
              disabled={review.status !== "ready"}
              onClick={() => onPatch((r) => ({ ...r, approval: { by: r.reviewer.trim(), at: new Date().toISOString(), use: r.intendedUse } }))}
              className={`${button} text-white bg-kpmg-blue hover:bg-kpmg-navy`}
            >
              Approve for {use.short}
            </button>
          </>
        )}
      </div>
    </section>
  );
}

export function ReviewBadge({ status, use }) {
  const styles = {
    draft: ["Draft · not for use", "text-muted bg-mist"],
    ready: ["Ready for sign-off", "text-kpmg-purple bg-kpmg-purple/10"],
    approved: [`Approved · ${use.short}`, "text-kpmg-navy bg-kpmg-cyan/20"],
  };
  const [label, className] = styles[status];
  return <span className={`inline-flex items-center h-6 px-2.5 text-[11px] font-extrabold tracking-normal normal-case rounded-full ${className}`}>{label}</span>;
}

function Segmented({ label, options, value, onChange }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1 p-1 bg-mist rounded-[18px]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={
            "flex-1 min-h-7 px-3 text-[12.5px] font-bold rounded-full cursor-pointer whitespace-nowrap transition-colors duration-200 " +
            (value === o.value ? "text-white bg-kpmg-navy" : "text-muted hover:text-kpmg-navy")
          }
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const inputClass =
  "w-full h-9 px-3.5 text-[14px] font-semibold text-ink bg-mist rounded-full placeholder:font-medium placeholder:text-faint " +
  "focus:outline-2 focus:outline-kpmg-cyan focus:outline-offset-2";

function Field({ label, wide = false, children }) {
  return (
    <div className={`flex flex-col gap-1.5 ${wide ? "col-span-full" : ""}`}>
      <dt className="text-[11px] font-extrabold tracking-[.1em] uppercase text-faint">{label}</dt>
      <dd className="m-0">{children}</dd>
    </div>
  );
}

function formatTime(iso) {
  return new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
