import { appRoute } from "@/lib/elite/app-api";
import { loadDrillBank, loadKidDrillBank } from "@/lib/elite/app-data";

// The drill bank (lib/elite/drill-bank.ts): every filmed drill, grouped by
// area, for a member to watch, read and train. Read only. Training one on
// its own is the Extra Work picker's own action (POST /api/app/extra with
// { drillIds: [id] }), so every rule there holds here too.
export const dynamic = "force-dynamic";

// KID MODE (116): every drill is free for a kid account in the app, with no
// member record behind it (lib/elite/kid-mode.ts).
export const GET = appRoute({ name: "drills", access: "training" }, async ({ player }) => (player ? loadDrillBank(player) : loadKidDrillBank()));
