import { useMe } from "@/api/queries";
import { HomeScreen } from "@/HomeScreen";
import { hasTrain } from "@/navigation";
import { TrainCover } from "@/TrainCover";

// Train: in EVERY bar of the one app (lib/elite/one-app.ts). Strive Pro
// opens it: today's session and Start, the week, extra work, the Inbox and
// the Courses shelf, the member's Home on one screen (src/HomeScreen.tsx).
// A free player sees it covered by Strive Pro (Coach Yinka, Dec 1 2026:
// "the training tab should be covered with strive pro"): src/TrainCover.tsx,
// the free app's one upgrade prompt. Friends, Week, Clubs and You are the
// same either way.
export default function Train() {
  const me = useMe();
  return hasTrain(me.data?.state) ? <HomeScreen train /> : <TrainCover />;
}
