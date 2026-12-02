import { appRoute } from "@/lib/elite/app-api";
import { loadDrillBank } from "@/lib/elite/app-data";

// The drill bank (lib/elite/drill-bank.ts): every filmed drill, grouped by
// area, for a member to watch, read and train. Read only. Training one on
// its own is the Extra Work picker's own action (POST /api/app/extra with
// { drillIds: [id] }), so every rule there holds here too.
export const dynamic = "force-dynamic";

export const GET = appRoute({ name: "drills", access: "member" }, async ({ player }) => loadDrillBank(player!));
