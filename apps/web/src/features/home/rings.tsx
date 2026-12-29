/** The home page's picture: calm rings around the brand mark's colours. Decorative. */
export function Rings({ className }: { readonly className?: string }) {
  return (
    <svg viewBox="0 0 400 400" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="rings-gradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--color-brand-from)" />
          <stop offset="1" stopColor="var(--color-brand-to)" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="url(#rings-gradient)">
        <circle cx="200" cy="200" r="190" strokeOpacity="0.12" strokeWidth="2" />
        <circle cx="200" cy="200" r="150" strokeOpacity="0.2" strokeWidth="2" />
        <circle cx="200" cy="200" r="112" strokeOpacity="0.32" strokeWidth="2" />
        {PETAL_ANGLES.map((angle) => (
          <ellipse
            key={angle}
            cx="200"
            cy="140"
            rx="30"
            ry="60"
            strokeOpacity="0.55"
            strokeWidth="2"
            transform={`rotate(${String(angle)} 200 200)`}
          />
        ))}
      </g>
      <circle cx="200" cy="200" r="26" fill="url(#rings-gradient)" />
    </svg>
  );
}

const PETAL_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;
