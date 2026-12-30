import { useMe } from "@/api/queries";
import { HomeScreen } from "@/HomeScreen";
import { hasTrain } from "@/navigation";
import { TrainCover } from "@/TrainCover";
import { KidTrain } from "@/KidScreens";

// Train: in EVERY bar of the one app (lib/elite/one-app.ts). Strive Elite
// opens it: today's session and Start, the week, extra work, the Inbox and
// the Courses shelf, the member's Home on one screen (src/HomeScreen.tsx).
// A free player sees it covered by Strive Elite (Coach Yinka, Dec 1 2026:
// "the training tab should be covered with strive pro"): src/TrainCover.tsx,
// the free app's one upgrade prompt. Friends, Week, Clubs and You are the
// same either way.
// KID MODE (116): a kid account's Train is the clock, the whole drill bank
// and every course, free (src/KidScreens.tsx). With Strive Elite on, its week
// like everyone's.
export default function Train() {
  const me = useMe();
  if (hasTrain(me.data?.state)) return <HomeScreen train />;
  return me.data?.kid === true ? <KidTrain /> : <TrainCover />;
}
