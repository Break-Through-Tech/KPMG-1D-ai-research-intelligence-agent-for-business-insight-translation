import { useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import logo from "../assets/kpmg-logo.png";

const navLink =
  "inline-flex items-center h-9 px-3.5 text-[14.5px] font-bold text-white/75 rounded-full " +
  "transition-colors duration-200 hover:text-white hover:bg-white/10 max-phone:hidden";
// The filled pill marks the page you are on.
const navLinkActive = "text-white! bg-white/10";
const pill =
  "inline-flex items-center justify-center gap-2 h-10 px-5 text-[14.5px] font-bold rounded-full cursor-pointer " +
  "transition duration-200 ease-spring active:scale-95";
const headerButton = `${pill} text-white bg-kpmg-blue hover:bg-white hover:text-kpmg-navy hover:-translate-y-px`;

export default function Header() {
  const { pathname, hash } = useLocation();
  const onHome = pathname === "/";

  return (
    <header className="bg-kpmg-navy">
      <div className="max-w-[1600px] mx-auto h-(--header-h) px-16 flex items-center justify-between max-tab:px-8 max-phone:px-5">
        <Link to="/" className="flex items-center gap-4 rounded-lg">
          {/* Blue-on-white logo turned white on the navy bar; the white background drops out via screen blending */}
          <img
            src={logo}
            alt="KPMG"
            className="h-9 block [filter:grayscale(1)_contrast(12)_invert(1)] mix-blend-screen"
          />
          <span className="w-px h-5 bg-white/20 max-phone:hidden" aria-hidden="true" />
          <span className="text-[15px] font-bold text-white max-phone:hidden">AI Research Intelligence</span>
        </Link>

        <nav className="flex items-center gap-1.5">
          <Link to="/#how" className={`${navLink} ${onHome && hash === "#how" ? navLinkActive : ""}`}>
            How it works
          </Link>
          <NavLink to="/reports" className={({ isActive }) => `${navLink} ${isActive ? navLinkActive : ""}`}>
            Reports
          </NavLink>
          <NavLink to="/database"className={({ isActive }) => `${navLink} ${isActive ? navLinkActive : ""}`}>
            Database Monitor
          </NavLink>
          <RetrieveButton />
          {onHome ? (
            <label htmlFor="q" className={`${headerButton} ml-1.5`}>Try a question</label>
          ) : (
            <Link to="/" className={`${headerButton} ml-1.5`}>Ask KAI</Link>
          )}
        </nav>
      </div>
    </header>
  );
}

// Number of newest arXiv papers to check on each press.
const RETRIEVE_COUNT = 10;

class BackendDown extends Error {}

async function post(url) {
  const res = await fetch(url, { method: "POST" }).catch(() => null);
  const body = res ? await res.json().catch(() => null) : null;
  // No response, or the Vite proxy answering with no JSON (502/500): FastAPI isn't running.
  if (!res || (!res.ok && body === null)) {
    throw new BackendDown("Start it with: cd backend && uvicorn main:app --reload");
  }
  if (!res.ok) throw new Error(body.detail || `Request failed (${res.status})`);
  return body;
}

// Downloads the newest papers from arXiv, then stores them in Chroma (papers + chunks tables).
function RetrieveButton() {
  const [status, setStatus] = useState({ step: "idle" });
  const busy = status.step === "retrieving" || status.step === "storing";

  const run = async () => {
    try {
      setStatus({ step: "retrieving" });
      const { new_papers } = await post(`/api/papers/retrieve?n=${RETRIEVE_COUNT}`);
      setStatus({ step: "storing" });
      await post("/api/papers/store");
      setStatus({ step: "done", added: new_papers.length });
      window.dispatchEvent(new Event("papers-updated")); // lets the Database Monitor refresh
    } catch (error) {
      setStatus({ step: "error", message: error.message, down: error instanceof BackendDown });
    }
    setTimeout(() => setStatus((s) => (s.step === "done" || s.step === "error" ? { step: "idle" } : s)), 6000);
  };

  const label = {
    idle: "Retrieve New Papers",
    retrieving: "Downloading from arXiv…",
    storing: "Storing in database…",
    done: status.added ? `Added ${status.added} new paper${status.added === 1 ? "" : "s"}` : "Already up to date",
    error: status.down ? "Backend not running" : "Retrieve failed",
  }[status.step];

  return (
    <button
      type="button"
      onClick={run}
      disabled={busy}
      aria-live="polite"
      title={status.step === "error" ? status.message : undefined}
      className={
        // Outlined, so it reads as a button next to the filled "you are here" pill of the active link.
        `${pill} ml-1.5 text-white/90 border border-white/20 hover:text-white hover:bg-white/10 hover:border-white/35 max-phone:hidden ` +
        "disabled:cursor-wait disabled:hover:bg-transparent disabled:hover:border-white/20 disabled:active:scale-100"
      }
    >
      <svg
        viewBox="0 0 20 20"
        aria-hidden="true"
        className={`w-4 h-4 fill-none stroke-current stroke-2 ${busy ? "animate-spin" : ""} ${status.step === "done" ? "text-kpmg-cyan" : ""}`}
      >
        {status.step === "done" ? (
          <path d="M4.5 10.5l3.5 3.5 7.5-8" strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <path d="M16.5 10a6.5 6.5 0 1 1-1.9-4.6M16.5 3.5v3.5H13" strokeLinecap="round" strokeLinejoin="round" />
        )}
      </svg>
      {label}
    </button>
  );
}
