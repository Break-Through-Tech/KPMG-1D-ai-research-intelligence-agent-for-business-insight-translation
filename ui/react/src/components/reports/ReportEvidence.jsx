import { useState } from "react";
import { SearchResults } from "../home/RetrievalTrace.jsx";

// The evidence behind a report: every vector-database search KAI ran for it (in the chat and when drafting here),
// the papers those searches drew on, and each query and passage embedding with its similarity score.
// Reviewers use it to check that cited papers exist and say what the report claims.
export default function ReportEvidence({ evidence }) {
  if (evidence === null) return null; // still loading
  const searches = evidence.flatMap((g) => g.retrievals);
  const passages = new Map(searches.flatMap((r) => r.passages).map((p) => [p.chunk_id, p]));
  const papers = paperSummary(searches);
  const { embedding_model, dimensions } = searches[0] ?? {};

  return (
    <section aria-labelledby="evidence-title" className="mt-3 bg-white rounded-3xl shadow-soft p-7 max-phone:p-5">
      <p className="text-[11.5px] font-extrabold tracking-[.12em] uppercase text-kpmg-blue">Evidence</p>
      <h3 id="evidence-title" className="mt-1.5 text-[20px] font-extrabold leading-[1.25] text-kpmg-navy">
        Embeddings retrieved
      </h3>
      <p className="mt-1.5 max-w-[70ch] text-[13.5px] leading-[1.55] text-muted">
        Every search KAI ran against the paper database for this report: the query it embedded, the passages that came back
        by cosine similarity, and their stored vectors. Use it to check the sources before signing off.
      </p>

      {searches.length === 0 ? (
        <p className="mt-5 px-5 py-4 text-[14px] text-muted bg-mist rounded-2xl border border-dashed border-line">
          No searches yet. KAI searches the papers when you ask it a research question in the chat, or when it drafts a section here.
        </p>
      ) : (
        <>
          <dl className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-2">
            <Stat label="Searches" value={searches.length} />
            <Stat label="Unique passages" value={passages.size} />
            <Stat label="Papers" value={papers.length} />
            <Stat label="Embedding model" value={`${dimensions} dims`} detail={embedding_model} />
          </dl>

          <h4 className="mt-6 text-[11px] font-extrabold tracking-[.1em] uppercase text-faint">Papers drawn on, by best match</h4>
          <PaperList papers={papers} />

          <h4 className="mt-6 text-[11px] font-extrabold tracking-[.1em] uppercase text-faint">Searches, in order</h4>
          <ul className="mt-2 flex flex-col gap-2">
            {evidence.map((group, i) => (
              <li key={i}>
                <SearchGroup group={group} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

// One paper per row: how many retrieved passages came from it, which pages, and its best similarity.
function paperSummary(searches) {
  const byPaper = new Map();
  for (const p of searches.flatMap((r) => r.passages)) {
    const paper = byPaper.get(p.paper_id) ?? { id: p.paper_id, title: p.title, url: p.pdf_url, best: 0, chunks: new Set(), pages: new Set() };
    paper.best = Math.max(paper.best, p.score);
    paper.chunks.add(p.chunk_id);
    paper.pages.add(p.page_number);
    byPaper.set(p.paper_id, paper);
  }
  return [...byPaper.values()].sort((a, b) => b.best - a.best);
}

function PaperList({ papers }) {
  const [all, setAll] = useState(false);
  const shown = all ? papers : papers.slice(0, 8);
  return (
    <>
      <ol className="mt-2 flex flex-col divide-y divide-line/60 border-y border-line/60">
        {shown.map((p) => (
          <li key={p.id} className="flex items-center gap-4 py-2.5 text-[13.5px]">
            <span className="min-w-0 flex-1">
              <a
                href={p.url || `https://arxiv.org/abs/${p.id}`}
                target="_blank"
                rel="noreferrer"
                className="font-bold text-kpmg-navy hover:text-kpmg-blue underline-offset-4 decoration-2 hover:underline"
              >
                {p.title}
              </a>
              <span className="block text-[12px] text-faint">
                arXiv {p.id} · {p.chunks.size} passage{p.chunks.size === 1 ? "" : "s"} · p. {[...p.pages].sort((a, b) => a - b).join(", ")}
              </span>
            </span>
            <span className="shrink-0 flex items-center gap-2" title="Best cosine similarity to any query">
              <span aria-hidden="true" className="w-16 h-1.5 bg-mist rounded-full overflow-hidden max-phone:hidden">
                <span className="block h-full bg-kpmg-blue rounded-full" style={{ width: `${Math.max(0, Math.min(1, p.best)) * 100}%` }} />
              </span>
              <span className="w-11 text-right text-[12.5px] font-bold tabular-nums text-kpmg-navy">{p.best.toFixed(3)}</span>
            </span>
          </li>
        ))}
      </ol>
      {papers.length > 8 && (
        <button
          type="button"
          onClick={() => setAll((a) => !a)}
          className="mt-2 text-[12.5px] font-bold text-kpmg-blue cursor-pointer underline-offset-4 decoration-2 hover:underline"
        >
          {all ? "Show fewer" : `Show all ${papers.length} papers`}
        </button>
      )}
    </>
  );
}

// A chat reply's searches, or a Reports-page draft's. The embeddings render only when opened (they're large).
function SearchGroup({ group }) {
  const [open, setOpen] = useState(false);
  const passages = group.retrievals.reduce((n, r) => n + r.passages.length, 0);
  const title =
    group.source === "chat"
      ? `Chat, turn ${group.turn}`
      : `Drafted on this page${group.sections?.length ? `: ${group.sections.join(", ")}` : ""}`;

  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)} className="group bg-mist rounded-2xl">
      <summary className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 rounded-2xl cursor-pointer list-none select-none hover:bg-kpmg-lavender transition-colors duration-200">
        <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3.5 shrink-0 fill-none stroke-kpmg-blue stroke-2 transition-transform duration-200 group-open:rotate-90">
          <path d="M6 3.5l4.5 4.5L6 12.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="text-[13.5px] font-extrabold text-kpmg-navy">{title}</span>
        <span className="text-[12.5px] text-faint">
          {group.retrievals.length} search{group.retrievals.length === 1 ? "" : "es"} · {passages} passages
        </span>
        {group.asked && <span className="basis-full pl-[26px] text-[12.5px] text-muted line-clamp-1">“{group.asked}”</span>}
      </summary>
      {open && (
        <div className="px-3 pb-3 max-h-[640px] overflow-y-auto [scrollbar-width:thin] [scrollbar-color:var(--color-line)_transparent]">
          <SearchResults retrievals={group.retrievals} />
        </div>
      )}
    </details>
  );
}

function Stat({ label, value, detail }) {
  return (
    <div className="px-4 py-3 bg-mist rounded-2xl">
      <dt className="text-[11px] font-extrabold tracking-[.1em] uppercase text-faint">{label}</dt>
      <dd className="m-0 mt-0.5 text-[20px] font-extrabold tabular-nums text-kpmg-navy">{value}</dd>
      {detail && <dd className="m-0 text-[11.5px] text-faint truncate" title={detail}>{detail}</dd>}
    </div>
  );
}
