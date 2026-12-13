import { AdminSkeleton } from "@/components/admin/adminUi";

/** Instant transition chrome while the next admin page chunk loads. */
export default function AdminLoading() {
  return (
    <div className="space-y-3">
      <div className="h-7 w-40 animate-pulse rounded-lg bg-elevated/40" />
      <div className="h-3 w-56 animate-pulse rounded bg-elevated/30" />
      <AdminSkeleton rows={4} />
    </div>
  );
}
