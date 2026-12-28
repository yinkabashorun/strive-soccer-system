import { router, useLocalSearchParams, type Href } from "expo-router";
import { PassBallScreen } from "@/Ball";

// PASS THE BALL as its own screen, opened from the card on Friends
// (src/Ball.tsx BallCard). `to` is the face tapped there, already picked;
// the pass itself still waits for the big button.
export default function BallRoute() {
  const { to } = useLocalSearchParams<{ to?: string }>();
  const back = () => (router.canGoBack() ? router.back() : router.replace("/(free)/friends" as Href));
  return <PassBallScreen preselect={typeof to === "string" ? to : undefined} onDone={back} />;
}
