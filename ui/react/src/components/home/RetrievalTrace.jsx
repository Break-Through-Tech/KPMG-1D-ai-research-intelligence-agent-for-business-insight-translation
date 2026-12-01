import EmbeddingCard from "../EmbeddingCard.jsx";

// What the agent pulled from the vector database for one reply: each search it chose to run,
// the query vector it embedded, and the top passages Chroma returned with their stored vectors.
export default function RetrievalTrace({ retrievals }) {
  const passages = retrievals.reduce((n, r) => n + r.passages.length, 0);
  const { embedding_model, dimensions } = retrievals[0];
  const usesE5 = embedding_model.startsWith("intfloat/e5-");

  return (
    <details className="group mt-3.5 pt-3.5 border-t border-line/60">
      <summary className="group/summary flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-full cursor-pointer list-none select-none">
        <span
          className={
            "inline-flex items-center gap-1 h-7 pl-2 pr-3 text-[12.5px] font-bold text-kpmg-blue bg-kpmg-lavender rounded-full " +
            "transition-colors duration-200 group-hover/summary:bg-line/70"
          }
        >
          <svg
            viewBox="0 0 16 16"
            aria-hidden="true"
            className="size-3.5 fill-none stroke-current stroke-2 transition-transform duration-200 group-open:rotate-90"
          >
            <path d="M6 3.5l4.5 4.5L6 12.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Embeddings used
        </span>
        <span className="text-[12px] text-faint">
          {retrievals.length === 1 ? "1 search" : `${retrievals.length} searches`} · {passages} passages ·{" "}
          {embedding_model} · {dimensions} dimensions
        </span>
      </summary>
      {usesE5 && (
        <p className="mt-2 text-[12px] text-faint">
          Search queries use the E5 <code>query:</code> prefix; indexed paper text uses <code>passage:</code>.
        </p>
      )}

      <div className="mt-3 max-h-[520px] overflow-y-auto pr-1 [scrollbar-width:thin] [scrollbar-color:var(--color-line)_transparent]">
        <SearchResults retrievals={retrievals} />
      </div>
    </details>
  );
}

// Each search: the query and its embedding, then the passages it returned with theirs. Also used on the Reports page.
export function SearchResults({ retrievals }) {
  return (
    <div className="flex flex-col gap-4">
      {retrievals.map((r, i) => (
        <section key={i} className="flex flex-col gap-2 p-3 bg-kpmg-lavender/70 rounded-[20px]" aria-label={`Search ${i + 1}`}>
          <h4 className="px-1.5 pt-1 text-[11px] font-extrabold tracking-[.1em] uppercase text-kpmg-blue">
            Search {i + 1}: top {r.passages.length} by cosine similarity
          </h4>
          <EmbeddingCard label="Query" meta="written by the agent" text={r.query} vector={r.query_embedding} />
          {r.passages.map((p) => (
            <EmbeddingCard
              key={p.chunk_id}
              label={`#${p.rank} · similarity ${p.score.toFixed(3)}`}
              meta={`${p.title} · p. ${p.page_number} · arXiv ${p.paper_id}`}
              text={p.text}
              vector={p.embedding}
            />
          ))}
        </section>
      ))}
    </div>
  );
}
