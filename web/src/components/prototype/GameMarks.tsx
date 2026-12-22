type MarkProps = {
  className?: string;
};

/** Drawn flame for streak chrome. Replaces the raw fire emoji. */
export function FlameIcon({ className = "" }: MarkProps) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={`game-mark is-flame ${className}`.trim()}
    >
      <path
        fill="#ffb15a"
        d="M12.2 2.2c.4 2.6-.3 4.3-1.7 5.8-1.2 1.3-2 2.5-2 4.1 0 .5.1 1 .2 1.4C7.4 12.6 6.6 11 6.7 9c-2 1.8-3.2 4.2-3.2 6.7C3.5 19.6 6.8 22 12 22s8.5-2.5 8.5-6.4c0-3.5-2.1-6.1-4.4-8.3-.3 1.7-1.1 3-2.4 3.9.6-2.6.4-5.3-1.5-9z"
      />
      <path
        fill="#ffe1a3"
        d="M12.1 13.1c.2 1.3-.2 2.2-1 3-.6.6-1 1.2-1 2 0 1.3 1 2.2 2.3 2.2 1.4 0 2.5-1 2.5-2.5 0-1.5-.9-2.6-2-3.5-.1.6-.4 1.1-.8 1.4.2-.9.2-1.7 0-2.6z"
      />
    </svg>
  );
}

/** Drawn star for daily challenge and reward chrome. */
export function StarIcon({ className = "" }: MarkProps) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={`game-mark is-star ${className}`.trim()}
    >
      <path
        fill="currentColor"
        d="M12 2.4 14.7 8l6.2.9-4.5 4.3 1.1 6.1L12 16.4 6.5 19.3l1.1-6.1L3.1 8.9 9.3 8 12 2.4z"
      />
    </svg>
  );
}

/** Small report flag for the question card corner. */
export function FlagIcon({ className = "" }: MarkProps) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={`game-mark is-flag ${className}`.trim()}
      fill="none"
    >
      <path
        d="M6 21V4.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M7.2 5.2h9.4l-1.7 3.3 1.7 3.3H7.2V5.2z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Friend-invite mark for the play hub. */
export function InviteIcon({ className = "" }: MarkProps) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={`game-mark is-invite ${className}`.trim()}
      fill="none"
    >
      <circle cx="9" cy="8.2" r="3.1" fill="currentColor" />
      <path
        d="M3.6 18.4c.4-3 2.5-4.7 5.4-4.7s5 1.7 5.4 4.7"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M16.2 8.2h4.2M18.3 6.1v4.2"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
