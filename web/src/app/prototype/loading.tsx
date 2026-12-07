export default function PrototypeLoading() {
  return (
    <div className="space-y-3 p-1" aria-busy aria-label="در حال بارگذاری">
      <div className="h-40 animate-pulse rounded-[24px] border border-border/40 bg-elevated/40" />
      <div className="h-20 animate-pulse rounded-2xl border border-border/40 bg-elevated/30" />
      <div className="h-16 animate-pulse rounded-xl border border-border/40 bg-elevated/25" />
    </div>
  );
}
