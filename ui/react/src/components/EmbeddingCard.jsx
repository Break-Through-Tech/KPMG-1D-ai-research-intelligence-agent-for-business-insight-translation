import { useState } from "react";

// One stored vector and the text it embeds; shows the first values, expandable to the full vector.
export default function EmbeddingCard({ label, meta, text, vector }) {
  const [showText, setShowText] = useState(false);
  const [showVector, setShowVector] = useState(false);
  const toggle =
    "text-[12.5px] font-bold text-kpmg-blue rounded-full cursor-pointer underline-offset-4 decoration-2 hover:underline";

  return (
    <article className="p-4 bg-white rounded-2xl ring-1 ring-inset ring-line/50">
      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px]">
        <span className="font-extrabold text-kpmg-blue">{label}</span>
        <span className="text-faint">{meta}</span>
      </p>
      <p className={`mt-2 text-[13.5px] leading-[1.6] text-muted ${showText ? "" : "line-clamp-2"}`}>{text}</p>

      <p className="mt-2.5 px-3 py-2 font-mono text-[11.5px] leading-[1.6] text-muted/80 bg-mist rounded-xl break-all">
        [{(showVector ? vector : vector.slice(0, 8)).map((v) => v.toFixed(4)).join(", ")}
        {showVector ? "" : ", …"}]
      </p>

      <p className="mt-2.5 flex gap-4 px-1">
        <button type="button" className={toggle} onClick={() => setShowText((s) => !s)}>
          {showText ? "Hide full text" : "Show full text"}
        </button>
        <button type="button" className={toggle} onClick={() => setShowVector((s) => !s)}>
          {showVector ? "Collapse vector" : `Show all ${vector.length} values`}
        </button>
      </p>
    </article>
  );
}
