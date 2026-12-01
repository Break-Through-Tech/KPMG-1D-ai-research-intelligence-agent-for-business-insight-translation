import { useEffect, useState } from "react";
import EmbeddingCard from "../components/EmbeddingCard.jsx";
import KaiFace from "../components/KaiFace.jsx";

// Read-only view of the papers currently stored in Chroma (GET /papers on the backend).
export default function DatabaseMonitor() {
  const [state, setState] = useState({ status: "loading" });
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    const load = () =>
      fetch("/api/papers?limit=500")
        .then((res) => {
          if (!res.ok) throw new Error(`Backend returned ${res.status}`);
          return res.json();
        })
        .then((data) => setState({ status: "ready", ...data }))
        .catch((error) => setState({ status: "error", message: error.message }));

    load();
    // Reload after "Retrieve New Papers" finishes (dispatched from the header button).
    window.addEventListener("papers-updated", load);
    return () => window.removeEventListener("papers-updated", load);
  }, []);

  const papers = state.items ?? [];
  const latest = papers[0]?.published;

  return (
    <main className="min-h-[calc(100vh-var(--header-h))] bg-mist">
      <title>Database Monitor · KPMG AI Research Intelligence</title>

      <section className="bg-banner text-white">
        <div className="max-w-[1600px] mx-auto px-16 pt-12 pb-11 flex items-end justify-between gap-12 max-tab:flex-col max-tab:items-start max-tab:gap-8 max-tab:px-8 max-phone:px-5">
          <div>
            <p className="text-[12.5px] font-extrabold tracking-[.12em] uppercase text-white/75">Database Monitor</p>
            <h1 className="mt-3 font-display text-[clamp(32px,3.2vw,48px)] font-extrabold leading-[1.1] tracking-[-0.01em]">
              Papers in the database
            </h1>
            <p className="mt-3 text-[17px] text-white/85">Everything KAI can currently search, straight from the vector database.</p>
          </div>
          <dl className="flex items-stretch gap-3 m-0">
            <Stat label="Papers" value={state.status === "ready" ? state.total : "–"} />
            <Stat label="Latest" value={latest ?? "–"} small />
          </dl>
        </div>
      </section>

      <div className="max-w-[1600px] mx-auto px-16 py-8 max-tab:px-8 max-phone:px-5">
        <div className="bg-white rounded-3xl overflow-hidden shadow-soft">
          {state.status === "loading" && <Message title="Loading papers…" />}

          {state.status === "error" && (
            <Message title="Can't reach the backend" mood="sleepy">
              Start it with{" "}
              <code className="px-2 py-0.5 font-mono text-[13px] text-kpmg-navy bg-mist rounded-lg">
                cd backend &amp;&amp; uvicorn main:app --reload
              </code>{" "}
              and refresh. ({state.message})
            </Message>
          )}

          {state.status === "ready" && papers.length === 0 && (
            <Message title="No papers stored yet">Retrieve and store papers to see them here.</Message>
          )}

          {state.status === "ready" && papers.length > 0 && (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-[11px] tracking-[.1em] uppercase text-faint border-b border-line/40">
                  <th className="py-4 pl-6 pr-3 font-extrabold">Title</th>
                  <th className="py-4 px-3 font-extrabold w-[150px] max-phone:hidden">arXiv ID</th>
                  <th className="py-4 pl-3 pr-6 font-extrabold w-[130px] text-right">Published</th>
                </tr>
              </thead>
              <tbody>
                {papers.map((paper) => (
                  <PaperRow
                    key={paper.id}
                    paper={paper}
                    open={paper.id === openId}
                    onToggle={() => setOpenId(paper.id === openId ? null : paper.id)}
                  />
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </main>
  );
}

function PaperRow({ paper, open, onToggle }) {
  // The stored document is "<title>. <abstract>"; show just the abstract.
  const abstract = paper.document.startsWith(`${paper.title}. `)
    ? paper.document.slice(paper.title.length + 2)
    : paper.document;

  return (
    <>
      <tr
        onClick={onToggle}
        aria-expanded={open}
        className={`group border-line/40 cursor-pointer transition-colors duration-200 ${open ? "bg-mist/70" : "border-b hover:bg-mist/70"}`}
      >
        <td className="py-3.5 pl-6 pr-3">
          <span className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className={
                "mt-px shrink-0 grid place-items-center size-6 rounded-full transition duration-200 ease-spring " +
                (open ? "rotate-90 text-white bg-kpmg-blue" : "text-kpmg-blue bg-kpmg-lavender group-hover:bg-line/70")
              }
            >
              <svg viewBox="0 0 16 16" className="size-3 fill-none stroke-current stroke-[2.2]">
                <path d="M6 3.5l4.5 4.5L6 12.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="text-[15px] font-bold leading-[1.45] text-kpmg-navy">{paper.title}</span>
          </span>
        </td>
        <td className="py-3.5 px-3 max-phone:hidden">
          <span className="font-mono text-[13px] text-muted">{paper.paper_id}</span>
        </td>
        <td className="py-3.5 pl-3 pr-6 text-[14px] text-muted text-right tabular-nums whitespace-nowrap">{paper.published}</td>
      </tr>
      {open && (
        <tr className="bg-mist/70 border-b border-line/40">
          <td colSpan={3} className="pt-1 pb-6 pl-[60px] pr-6 max-phone:pl-6">
            <p className="max-w-[90ch] text-[14.5px] leading-[1.7] text-muted">{abstract}</p>
            <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[12.5px] text-faint">
              <a
                href={paper.url}
                target="_blank"
                rel="noreferrer"
                className="font-bold text-kpmg-blue rounded-full underline-offset-4 decoration-2 hover:underline"
              >
                Open on arXiv ↗
              </a>
              <span>Embedding: {paper.embedding_model}</span>
              <span className="font-mono">Generation {paper.generation.slice(0, 12)}…</span>
            </p>
            <PaperEmbeddings paperId={paper.id} />
          </td>
        </tr>
      )}
    </>
  );
}

// All vectors stored for one paper (GET /papers/{id}/embeddings): the paper embedding + one per passage.
function PaperEmbeddings({ paperId }) {
  const [state, setState] = useState({ status: "loading" });

  useEffect(() => {
    fetch(`/api/papers/${encodeURIComponent(paperId)}/embeddings`)
      .then((res) => {
        if (!res.ok) throw new Error(`Backend returned ${res.status}`);
        return res.json();
      })
      .then((data) => setState({ status: "ready", data }))
      .catch((error) => setState({ status: "error", message: error.message }));
  }, [paperId]);

  if (state.status === "loading") return <p className="mt-5 text-[13.5px] text-faint animate-pulse">Loading embeddings…</p>;
  if (state.status === "error") {
    return <p className="mt-5 text-[13.5px] font-semibold text-danger">Couldn't load embeddings ({state.message}).</p>;
  }

  const { data } = state;
  return (
    <section className="mt-6" aria-label="Embeddings">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[11px] font-extrabold tracking-[.1em] uppercase text-kpmg-blue">Embeddings</h3>
        <p className="text-[12.5px] text-faint">
          {data.passages.length + 1} vectors · {data.dimensions} dimensions · {data.embedding_model}
        </p>
      </div>

      <div className="mt-2.5 flex flex-col gap-2 max-h-[560px] overflow-y-auto pr-1 [scrollbar-width:thin] [scrollbar-color:var(--color-line)_transparent]">
        <EmbeddingCard label="Paper" meta="title + abstract" text={data.paper.text} vector={data.paper.embedding} />
        {data.passages.map((p, i) => (
          <EmbeddingCard
            key={p.id}
            label={`Passage ${i + 1}`}
            meta={`page ${p.page_number} · chars ${p.start_character.toLocaleString()}–${p.end_character.toLocaleString()}`}
            text={p.text}
            vector={p.embedding}
          />
        ))}
      </div>
    </section>
  );
}

function Stat({ label, value, small = false }) {
  return (
    <div className="flex flex-col justify-between gap-2 min-w-[112px] px-5 py-4 bg-white/10 rounded-3xl">
      <dt className="text-[11px] font-extrabold tracking-[.1em] uppercase text-white/65">{label}</dt>
      <dd className={`m-0 font-display font-extrabold leading-none tabular-nums ${small ? "text-[22px]" : "text-[34px]"}`}>
        {value}
      </dd>
    </div>
  );
}

// Empty, loading and error states, with KAI keeping you company (asleep when the backend is down).
function Message({ title, mood = "awake", children }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 min-h-[300px] p-8 text-center text-[14px] text-muted">
      <span className="grid place-items-center size-16 mb-2 bg-kpmg-lavender rounded-full">
        <KaiFace mood={mood} className="size-11" />
      </span>
      <p className="text-[17px] font-extrabold text-kpmg-navy">{title}</p>
      {children && <p className="max-w-[60ch]">{children}</p>}
    </div>
  );
}
