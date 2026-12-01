/**
 * EVision mark: a charging ring (progress arc) wrapping an electric bolt,
 * with a travelling node at the arc's end representing mobility.
 */
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="40" height="40" rx="10" fill="#263C35" />
      <circle cx="20" cy="20" r="12.5" stroke="#3A5850" strokeWidth="2.4" />
      <circle
        cx="20"
        cy="20"
        r="12.5"
        stroke="#DDE9DF"
        strokeWidth="2.4"
        strokeLinecap="round"
        pathLength={100}
        strokeDasharray="100"
        className="animate-ring-draw"
        transform="rotate(-90 20 20)"
      />
      <g style={{ transformOrigin: "20px 20px", transform: "rotate(201.6deg)" }}>
        <circle
          cx="20"
          cy="7.5"
          r="2.1"
          fill="#F3EBCF"
          className="animate-node-orbit"
          style={{ transformOrigin: "20px 7.5px" }}
        />
      </g>
      <path
        d="M21.6 12.5 15.4 21.2h4.3l-1.3 6.3 6.2-8.7h-4.3l1.3-6.3Z"
        fill="#FAFAF7"
        className="animate-bolt-glow"
      />
    </svg>
  );
}

export function Wordmark({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <LogoMark size={collapsed ? 34 : 38} />
      {!collapsed && (
        <div className="leading-none">
          <span className="block text-[22px] font-semibold tracking-[-0.03em] text-ink">
            EVision
          </span>
          <span className="mt-1 block text-[10.5px] font-medium uppercase tracking-[0.16em] text-ink-muted">
            Charging intelligence
          </span>
        </div>
      )}
    </div>
  );
}
