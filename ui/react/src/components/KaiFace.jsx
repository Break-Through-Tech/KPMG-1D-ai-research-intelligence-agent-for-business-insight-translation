// Small KAI owl face: the chat avatar and the empty-state companion. `mood="sleepy"` closes the eyes.
export default function KaiFace({ mood = "awake", className = "" }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className}>
      {/* Ear tufts and head */}
      <path
        d="M12 21 L8.5 6 L22 14 Z M36 21 L39.5 6 L26 14 Z"
        className="fill-kpmg-blue stroke-kpmg-blue"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="27.5" r="17.5" className="fill-kpmg-blue" />

      {/* Glasses */}
      <g className="fill-white stroke-kpmg-navy" strokeWidth="2">
        <circle cx="16.4" cy="25" r="7.4" />
        <circle cx="31.6" cy="25" r="7.4" />
      </g>

      {mood === "sleepy" ? (
        <g className="fill-none stroke-kpmg-navy" strokeWidth="2" strokeLinecap="round">
          <path d="M12.9 25.4 q3.5 3 7 0" />
          <path d="M28.1 25.4 q3.5 3 7 0" />
        </g>
      ) : (
        <>
          <g className="fill-kpmg-navy">
            <circle cx="17.2" cy="25.8" r="3.5" />
            <circle cx="30.8" cy="25.8" r="3.5" />
          </g>
          <g className="fill-white">
            <circle cx="18.5" cy="24.4" r="1.2" />
            <circle cx="32.1" cy="24.4" r="1.2" />
          </g>
        </>
      )}

      {/* Beak */}
      <path d="M24 31.5 l3 4 -3 4 -3 -4 z" className="fill-kpmg-cyan" />
    </svg>
  );
}
