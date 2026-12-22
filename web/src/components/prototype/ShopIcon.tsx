/** Drawn storefront mark for shop entry points. */
export function ShopIcon({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 32 32"
      className={`currency-icon is-shop ${className}`}
    >
      <path
        d="M6 12.2 8.1 6.8A1.8 1.8 0 0 1 9.8 5.6h12.4a1.8 1.8 0 0 1 1.7 1.2L26 12.2H6Z"
        fill="#f0c36a"
        stroke="#1b2838"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path
        d="M5.2 12.2h21.6v2.4c0 1.8-1.4 3.2-3.1 3.2a3.1 3.1 0 0 1-2.9-2 3.1 3.1 0 0 1-5.8 0 3.1 3.1 0 0 1-5.8 0 3.1 3.1 0 0 1-2.9 2c-1.7 0-3.1-1.4-3.1-3.2v-2.4Z"
        fill="#e36b62"
        stroke="#1b2838"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path d="M8.6 12.2h3.1v4.4H8.6v-4.4Zm6.4 0h3.1v4.6H15v-4.6Zm6.3 0h3.1v4.4h-3.1v-4.4Z" fill="#f7f1e6" />
      <path
        d="M8.2 18.1h15.6V26a1.4 1.4 0 0 1-1.4 1.4H9.6A1.4 1.4 0 0 1 8.2 26v-7.9Z"
        fill="#e7eef6"
        stroke="#1b2838"
        strokeWidth="1.3"
      />
      <path d="M13.4 21.2h5.2v6.2h-5.2v-6.2Z" fill="#3f74b0" stroke="#1b2838" strokeWidth="1.1" />
      <path d="M9.8 20.4h2.6v2.8H9.8v-2.8Z" fill="#7eb6e8" stroke="#1b2838" strokeWidth="1" />
    </svg>
  );
}
