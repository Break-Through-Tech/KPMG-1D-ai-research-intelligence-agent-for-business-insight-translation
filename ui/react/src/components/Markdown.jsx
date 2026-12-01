import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

// KAI writes its replies in Markdown (bold, lists, tables, code). This renders them; the look is
// the `.kai-prose` block in index.css. Raw HTML inside a reply is shown as text, never rendered.
export default function Markdown({ children }) {
  return (
    <div className="kai-prose">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ a: ExternalLink, table: ScrollTable }}>
        {children}
      </ReactMarkdown>
    </div>
  );
}

// Links in a reply (papers, sources) open in a new tab so the conversation stays put.
function ExternalLink({ node, children, ...props }) {
  return (
    <a {...props} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

// Wide tables scroll sideways inside the bubble instead of stretching it.
function ScrollTable({ node, ...props }) {
  return (
    <div className="overflow-x-auto">
      <table {...props} />
    </div>
  );
}
