import { useRouter } from "expo-router";
import { CODE_ROW_NOT_NOW } from "@shared/free-door";
import { refreshFree } from "@/api/free";
import { CodeDoor } from "@/CodeDoor";
import { openHome } from "@/go-home";

// "GOT A CODE FROM A FRIEND?" (Coach Yinka Dec 1 2026, "yes do the fix").
//
// An iPhone does not carry a link through an install, so a friend who
// tapped an invite, installed the app and joined there arrives with nobody
// named as who sent them. In a new account's first days (free-door.ts
// referralOpen) Friends shows one quiet row that opens this screen: the
// door's own code screen, the same route and the same refusals. A friend's
// code sends that friend a request and, inside the window, names them as
// who brought this player in, so the friend counts toward the earned month
// once this player posts a timed training (squad-pass.ts).
//
// "Not now" goes back. Nothing is sent until "Use my code" is tapped.
export default function EnterCode() {
  const router = useRouter();
  // the feed is read again, so the row is gone once a code named who sent them
  const back = () => {
    void refreshFree();
    if (router.canGoBack()) router.back();
    else openHome(router);
  };
  return <CodeDoor onNoCode={back} noCodeLabel={CODE_ROW_NOT_NOW} />;
}
