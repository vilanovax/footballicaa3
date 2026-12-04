import { FutureBadge, ShipBadge } from "@/components/prototype/ui";
import { roadmapItems } from "@/lib/prototype-data";

export default function RoadmapPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-black">نقشه راه محصول</h1>
        <p className="text-xs font-bold text-secondary">حس UI از پروتوتایپ Gemini · اسکوپ Ship قفل‌شده</p>
      </div>

      {roadmapItems.map((group) => (
        <div key={group.phase} className="game-card space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-black">{group.phase}</h2>
            {group.status === "now" ? <ShipBadge /> : <FutureBadge />}
          </div>
          <ul className="grid grid-cols-1 gap-2">
            {group.items.map((item) => (
              <li
                key={item}
                className={`rounded-xl px-3 py-2 text-sm font-bold ${
                  group.status === "now" ? "bg-primary/10 text-text" : "bg-bg/60 text-secondary"
                }`}
              >
                {item}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
