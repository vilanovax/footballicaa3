import { NextResponse } from "next/server";
import { getGameConfig } from "@/lib/game-config";
import {
  DEFAULT_XP_PER_LEVEL,
  mergeVaultTiers,
  parseVaultTiersJson,
} from "@/lib/vault";

/** Public read-only economy knobs (xp / vault) for client UIs. */
export async function GET() {
  try {
    const row = await getGameConfig();
    const vaultNumbers = parseVaultTiersJson(row.vaultTiers);
    return NextResponse.json({
      ok: true,
      xpPerLevel: Math.max(1, row.xpPerLevel || DEFAULT_XP_PER_LEVEL),
      vaultTiers: mergeVaultTiers(vaultNumbers),
    });
  } catch {
    return NextResponse.json(
      {
        ok: true,
        xpPerLevel: DEFAULT_XP_PER_LEVEL,
        vaultTiers: mergeVaultTiers(null),
      },
      { status: 200 },
    );
  }
}
