import { useState } from "react";

const iconButton =
  "grid place-items-center size-9 shrink-0 text-white/70 rounded-full cursor-pointer " +
  "transition duration-200 ease-spring hover:text-white hover:bg-white/10 active:scale-90";
const SIDEBAR_HEIGHT = "h-[calc(100vh-var(--header-h))]";

// ChatGPT-style history sidebar. Conversations come from Home; a title of null means the agent is still naming it.
// `locked` disables switching and deleting while the agent is replying or a conversation is loading.
export default function ConversationSidebar({ conversations, activeId, locked = false, onSelect, onDelete, onNewChat }) {
  const [open, setOpen] = useState(true);

  // Collapsed: a slim rail with expand + new chat.
  if (!open) {
    return (
      <SidebarColumn>
        <aside
          aria-label="Conversations"
          className={`sticky top-0 ${SIDEBAR_HEIGHT} w-16 flex flex-col items-center gap-2 pt-4`}
        >
          <button type="button" aria-label="Open sidebar" onClick={() => setOpen(true)} className={iconButton}>
            <SidebarIcon />
          </button>
          <button type="button" aria-label="New chat" onClick={onNewChat} disabled={locked} className={`${iconButton} disabled:opacity-40 disabled:cursor-not-allowed`}>
            <PencilIcon />
          </button>
        </aside>
      </SidebarColumn>
    );
  }

  return (
    <SidebarColumn>
      <aside aria-label="Conversations" className={`sticky top-0 ${SIDEBAR_HEIGHT} w-[280px] flex flex-col text-white`}>
        <div className="flex items-center justify-between gap-2 px-3 pt-4">
          <button type="button" aria-label="Close sidebar" onClick={() => setOpen(false)} className={iconButton}>
            <SidebarIcon />
          </button>
          <button
            type="button"
            onClick={onNewChat}
            disabled={locked}
            className={
              "flex-1 inline-flex items-center justify-center gap-2 h-9 px-4 text-[14px] font-bold rounded-full cursor-pointer " +
              "text-white bg-white/[.08] transition duration-200 ease-spring hover:bg-white/15 active:scale-[.97] " +
              "disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white/[.08] disabled:active:scale-100"
            }
          >
            <PencilIcon />
            New chat
          </button>
        </div>

        <nav
          className="flex-1 min-h-0 overflow-y-auto mt-5 px-2 pb-4 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,.18)_transparent]"
        >
          {conversations.length > 0 ? (
            <section>
              <h2 className="px-3 pb-2 text-[11px] font-extrabold tracking-[.1em] uppercase text-white/40">Today</h2>
              <ul className="m-0 p-0 flex flex-col gap-0.5">
                {conversations.map((c) => (
                  <li key={c.id}>
                    <ConversationItem
                      conversation={c}
                      active={c.id === activeId}
                      disabled={locked}
                      onSelect={() => onSelect(c.id)}
                      onDelete={() => onDelete(c.id)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <p className="px-3 text-[13px] leading-[1.5] text-white/40">Your chats with KAI will show up here.</p>
          )}
        </nav>
      </aside>
    </SidebarColumn>
  );
}

// One row: click to open it. Hovering shows a trash button; deleting takes a second click on "Delete"
// (Escape or clicking elsewhere cancels).
function ConversationItem({ conversation, active, disabled, onSelect, onDelete }) {
  const naming = conversation.title === null;
  const [confirming, setConfirming] = useState(false);
  const corner = "absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full cursor-pointer transition duration-200 ease-spring";

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={onSelect}
        disabled={disabled && !active}
        aria-current={active ? "true" : undefined}
        aria-busy={naming || undefined}
        title={naming ? undefined : conversation.title}
        className={
          "w-full flex items-center gap-2.5 py-2 pl-3 text-left text-[14px] rounded-[14px] cursor-pointer transition-colors duration-200 " +
          // Room on the right for the trash / Delete button when it shows.
          (confirming ? "pr-20 " : disabled ? "pr-3 " : "pr-3 group-hover:pr-10 group-focus-within:pr-10 ") +
          (active ? "font-bold text-white bg-white/[.12]" : "text-white/75 hover:text-white hover:bg-white/[.07]") +
          " disabled:opacity-50 disabled:cursor-not-allowed"
        }
      >
        {/* Cyan dot on the conversation that is open */}
        {active && <span aria-hidden="true" className="shrink-0 size-1.5 bg-kpmg-cyan rounded-full" />}
        <span className="min-w-0 truncate">
          {naming ? <span className="text-white/50 italic animate-pulse">Naming…</span> : conversation.title}
        </span>
      </button>

      {confirming ? (
        <button
          type="button"
          autoFocus
          onClick={onDelete}
          onBlur={() => setConfirming(false)}
          onKeyDown={(e) => e.key === "Escape" && setConfirming(false)}
          className={`${corner} h-7 px-3 text-[12.5px] font-bold text-white bg-danger hover:brightness-110 active:scale-95 animate-pop`}
        >
          Delete
        </button>
      ) : (
        !disabled && (
          <button
            type="button"
            aria-label={`Delete "${naming ? "new chat" : conversation.title}"`}
            onClick={() => setConfirming(true)}
            className={
              `${corner} grid place-items-center size-7 text-white/55 opacity-0 ` +
              "group-hover:opacity-100 focus-visible:opacity-100 hover:text-white hover:bg-white/10 active:scale-90"
            }
          >
            <TrashIcon />
          </button>
        )
      )}
    </div>
  );
}

// Navy column that always runs the full height of the page; the sidebar inside it stays pinned while scrolling.
function SidebarColumn({ children }) {
  return <div className="shrink-0 self-stretch bg-kpmg-navy max-tab:hidden">{children}</div>;
}

function SidebarIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="w-[18px] h-[18px] fill-none stroke-current stroke-[1.8]">
      <rect x="2.5" y="3.5" width="15" height="13" rx="3.5" />
      <path d="M7.5 3.5v13" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="w-4 h-4 fill-none stroke-current stroke-[1.8]">
      <path d="M3.5 5.5h13M8 5.5V4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5M5.5 5.5l.8 10.1a1.5 1.5 0 0 0 1.5 1.4h4.4a1.5 1.5 0 0 0 1.5-1.4l.8-10.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="w-4 h-4 fill-none stroke-current stroke-[1.8]">
      <path d="M13.5 3.5l3 3L8 15H5v-3z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
