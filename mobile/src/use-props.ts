import { useCallback, useEffect, useRef, useState } from "react";
import { toggleProps } from "./api/free";
import { nextProps, type PropsState } from "./social-view";

// PROPS THAT ARE ALWAYS RIGHT (Coach Yinka, Nov 29 2026: "Make sure the
// props is on point"). One piece for every props button in the app (the
// feed, a friend's profile), so they all behave the same:
//
//   - a tap shows at once (the count and the button), before the server
//     answers;
//   - the server is told the STATE the player asked for, never "flip it"
//     (api/free.ts toggleProps(id, on)), so quick taps, a retry or two
//     requests crossing in the air always end where the player left them;
//   - only one request is in the air for a post; taps made meanwhile are
//     folded into the next one, the last tap winning;
//   - when the last request is answered the screen takes the server's word,
//     so a refusal or a lost signal quietly puts the button back;
//   - a fresh read of the feed is the truth again once nothing is on its way.

export function usePropsTap(postId: string, server: PropsState): { props: PropsState; set: (on: boolean) => void } {
  const [props, setProps] = useState<PropsState>(server);
  const confirmed = useRef<PropsState>(server);
  const sending = useRef(false);
  const wanted = useRef<boolean | null>(null);

  useEffect(() => {
    if (sending.current || wanted.current !== null) return;
    confirmed.current = { count: server.count, on: server.on };
    setProps({ count: server.count, on: server.on });
  }, [server.count, server.on]);

  const flush = useCallback(() => {
    if (sending.current || wanted.current === null) return;
    const want = wanted.current;
    wanted.current = null;
    sending.current = true;
    toggleProps(postId, want)
      .then((r) => {
        if (!r.ok) return;
        confirmed.current = nextProps(confirmed.current, r.propped ?? want);
      })
      .catch(() => undefined)
      .finally(() => {
        sending.current = false;
        if (wanted.current !== null) return flush();
        setProps(confirmed.current);
      });
  }, [postId]);

  const set = useCallback(
    (on: boolean) => {
      setProps((s) => nextProps(s, on));
      wanted.current = on;
      flush();
    },
    [flush]
  );

  return { props, set };
}
