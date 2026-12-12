/** Game-style loot chest icon for shop entry points. */
export function ShopIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={className}
      fill="none"
    >
      {/* Chest body */}
      <path
        d="M3.5 10.5h17v8.2c0 1-.8 1.8-1.8 1.8H5.3c-1 0-1.8-.8-1.8-1.8v-8.2Z"
        fill="#C9A227"
        stroke="#8B6914"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      {/* Chest lid */}
      <path
        d="M3.2 10.5c0-2.4 2.1-4.5 5.3-5.2 1.1-.3 2.2-.4 3.5-.4s2.4.1 3.5.4c3.2.7 5.3 2.8 5.3 5.2H3.2Z"
        fill="#E8C45F"
        stroke="#8B6914"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      {/* Lid band */}
      <path
        d="M3.5 10.5h17"
        stroke="#8B6914"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      {/* Lock plate */}
      <rect
        x="10.1"
        y="12.2"
        width="3.8"
        height="4.2"
        rx="0.7"
        fill="#F5E6A3"
        stroke="#8B6914"
        strokeWidth="0.9"
      />
      {/* Lock keyhole */}
      <circle cx="12" cy="13.7" r="0.7" fill="#5C4510" />
      <path
        d="M12 14.2v1.4"
        stroke="#5C4510"
        strokeWidth="0.9"
        strokeLinecap="round"
      />
      {/* Coin sparkle */}
      <circle cx="18.2" cy="5.2" r="2.35" fill="#FFE566" stroke="#C9A227" strokeWidth="0.9" />
      <path
        d="M18.2 3.9v2.6M16.9 5.2h2.6"
        stroke="#8B6914"
        strokeWidth="0.85"
        strokeLinecap="round"
      />
      {/* Side glint */}
      <path
        d="M5.2 13.2h2.2"
        stroke="#F5E6A3"
        strokeWidth="1"
        strokeLinecap="round"
        opacity="0.75"
      />
    </svg>
  );
}
