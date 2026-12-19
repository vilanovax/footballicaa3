/** Storefront mark for shop entry points. */
export function ShopIcon({ className = "h-8 w-8" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/icons/shop.png"
      alt=""
      aria-hidden
      className={`currency-icon is-shop ${className}`}
    />
  );
}
