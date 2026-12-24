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
      higherLowerEnabled: row.higherLowerEnabled,
      mysteryPlayerSoloEnabled: row.mysteryPlayerSoloEnabled,
      mysteryPlayerDuelEnabled: row.mysteryPlayerDuelEnabled,
      clubPathEnabled: row.clubPathEnabled !== false,
      ticTacToeEnabled: Boolean(row.ticTacToeEnabled),
      disabledSoloModes: Array.isArray(row.disabledSoloModes)
        ? row.disabledSoloModes
        : [],
    });
  } catch {
    return NextResponse.json(
      {
        ok: true,
        xpPerLevel: DEFAULT_XP_PER_LEVEL,
        vaultTiers: mergeVaultTiers(null),
        higherLowerEnabled: true,
        mysteryPlayerSoloEnabled: true,
        mysteryPlayerDuelEnabled: false,
        clubPathEnabled: true,
        ticTacToeEnabled: false,
        disabledSoloModes: [],
      },
      { status: 200 },
    );
  }
}
