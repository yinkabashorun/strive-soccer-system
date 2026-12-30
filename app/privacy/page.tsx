import { SUPPORT_EMAIL } from "@/lib/elite/support";
import { DISCOVERY_ROW, PRIVATE_ROW, PUBLIC_BOARD_TITLE } from "@/lib/elite/discovery";
import { CLUB_COACHES_MAX } from "@/lib/elite/club-coaches";
import Link from "next/link";
import { Wordmark } from "@/components/elite/Wordmark";
import { SHEET_PARAM, shownInSheet } from "@/lib/elite/app-links";

export const metadata = { title: "Privacy Policy · Strive Soccer" };

const UPDATED = "December 30, 2026";
const CONTACT_EMAIL = SUPPORT_EMAIL;

export default function PrivacyPage({
  searchParams,
}: {
  searchParams?: { [SHEET_PARAM]?: string | string[] };
}) {
  // Inside the iPhone app this page opens in a sheet over the screen the
  // person was on (components/elite/AppLink.tsx). There it carries no
  // link that would walk the sheet off to another part of the app.
  const sheet = shownInSheet(searchParams?.[SHEET_PARAM]);
  return (
    <div className="min-h-[100svh] bg-black text-bone">
      <div
        className={
          sheet
            ? "mx-auto w-full max-w-2xl px-5 pb-10 pt-6 sm:px-6"
            : "mx-auto w-full max-w-2xl px-5 pb-10 pt-[calc(2.5rem+env(safe-area-inset-top))] sm:px-6"
        }
      >
        <Wordmark href={sheet ? null : "/"} />
        <h1 className="mt-8 font-display text-3xl font-black uppercase tracking-tight sm:text-4xl">
          Privacy Policy
        </h1>
        <p className="mt-2 text-sm text-white/50">Last updated {UPDATED}</p>

        <div className="mt-8 space-y-6 text-[15px] leading-relaxed text-white/75">
          <p>
            Strive Soccer (&quot;Strive,&quot; &quot;we,&quot; &quot;us&quot;) is a youth soccer
            training program run by Coach Yinka at Strive Soccer FC. This
            page explains what information we collect through the app at
            thestriveapp.com, why we collect it, and how it&apos;s used.
            Strive Soccer accounts are set up by a parent or guardian on
            behalf of a player, so this policy is written for you, the
            parent or guardian.
          </p>

          <Section title="Information we collect">
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <strong className="text-bone">Player information:</strong>{" "}
                name, age, position, playing level, club, dominant foot, and
                gender.
              </li>
              <li>
                <strong className="text-bone">Parent/guardian contact info:</strong>{" "}
                name, email address, and phone number, used to send you
                updates about your player&apos;s training. A player&apos;s
                own phone number is optional and only used for training
                texts if you add it.
              </li>
              <li>
                <strong className="text-bone">Training data:</strong> weekly
                homework completion, self-reported check-ins (energy,
                rating, notes), progress ratings, time trained, and links to
                any game film you or your player submit (e.g. to Hudl or
                YouTube).
              </li>
              <li>
                <strong className="text-bone">Videos your player uploads:</strong>{" "}
                clips of a drill sent to the coach, progress videos, and
                clips added for a Film Room session. These files are stored
                privately. Only your family and the coaches can open them.
                A clip is never posted publicly unless a parent or guardian
                has said yes to that specific clip.
              </li>
              <li>
                <strong className="text-bone">Profile photo and username:</strong>{" "}
                every account has one profile photo and one username, asked
                for once when the account is set up. The photo is stored
                privately, with where and when it was taken removed, and
                shown only through our own server: to the player, to the
                coaches, in the free app to the friends the player
                accepted and, unless the player turns it off, to any player
                in the free app (see Finding players below), and on the
                invite link the player sends, to anyone who opens it. The username is checked against a list of words we
                do not allow and can be changed at any time. A coach can
                remove a photo; deleting the account deletes it.
              </li>
              <li>
                <strong className="text-bone">A free account:</strong>{" "}
                the free app is for players 13 and older. We keep your
                name, email and phone number, the month and year you were
                born (never the day), the answers you give when you set it
                up (your grade, playing level, in season or off season, and
                your goal), the days you plan to train, each entry you log
                (the date, the minutes, and whether it was training or gym
                work), the photos you post with their one line, the props
                you give, and the players you block or report. Photos are
                stored privately and shown only through short-lived links.
                Your friends (added only by a request one of you accepts) see your first name, last
                initial, your training time and the photos you post; our
                coaches can see them too. Every photo you post also shows
                on your profile to any player in the app, unless your
                account is private (see Finding players below). You can
                report a post or block a player at any time, and we can
                remove a post. Deleting a post or your account deletes its
                photos. A comment you write on a post is seen by everyone who
                can see that post and by our coaches; it can be reported, and
                you or the post&apos;s owner can delete it.
              </li>
              <li>
                <strong className="text-bone">Questions for the Sunday live call:</strong>{" "}
                a question you send for the live call is seen by the other
                members who can join that call, with your first name and last
                initial, and by our coaches, who may read it out on the call.
                Members can vote on a question or report it. You can delete
                your own question until it is asked on the call.
              </li>
              <li>
                <strong className="text-bone">The weekly top 5 on Instagram:</strong>{" "}
                if you make the week&apos;s top 5 by timed training, Strive
                may post your profile photo, first name and last initial,
                @username and training time on its public Instagram.
                &ldquo;Feature me on Strive&apos;s Instagram&rdquo; is on for
                every account, and you can turn it off at any time in
                Settings. Under 18? Talk to a parent about it.
              </li>
              <li>
                <strong className="text-bone">Clubs, sessions and games:</strong>{" "}
                a club&apos;s name and its training time per player are
                visible to the club it is matched with in a week&apos;s
                matchup, and to nobody else outside the club. A club
                session or game (its day, time, place and who is in) is seen
                only by the members of the clubs involved. We keep when you
                accepted that games and sessions are organized by players,
                the teammates you tag as having trained with you, and, for a
                Strive event, when you said you were in and the waiver you
                accepted. A club&apos;s captain can add one photo of the
                club. That club&apos;s members, our coaches and anyone who
                opens the club&apos;s invite link see it; a member can report
                it, and a coach can remove it.
              </li>
              {/* NOT LAWYER-READ (Dec 7 2026, "A club's coaches"): written
                  from what the code does (lib/elite/club-coaches.ts, 102),
                  like the rest of this page. A lawyer reads it before it is
                  relied on, above all for players 13 to 17. */}
              <li>
                <strong className="text-bone">A club&apos;s coaches:</strong>{" "}
                when a club asks us, we can add up to {CLUB_COACHES_MAX} of
                its coaches to the club in the app. A club&apos;s coaches see,
                for the players in that club only, each player&apos;s first
                name and last initial, profile photo, timed training time,
                number of sessions and the last day they trained. They never
                see a player&apos;s training photos, posts, captions or
                props. Only we can add or remove a club&apos;s coach, and the
                club&apos;s page tells its players which coaches see its
                training time.
              </li>
              {/* NOT LAWYER-READ (Dec 7 2026, "Teams of a club"): written
                  from what the code does (lib/elite/official-teams.ts, 103). */}
              <li>
                <strong className="text-bone">Teams of a club:</strong> a
                club director can start a club in the app, and a coach can
                make a team in it with the club&apos;s code. The coach who
                makes a team sees its players the way a club&apos;s coach
                does (above), never their photos or posts, and can pin one
                message to the team each week. Every team of a club sees
                each team&apos;s average training time per player, never a
                player&apos;s. When a player joins a team of a club we have
                verified, that player gets 10% off Strive Elite, and partner
                clubs may receive a share of Strive Elite payments made by
                players who joined through them.
              </li>
              <li>
                <strong className="text-bone">The waitlist:</strong> while
                the free app is not open yet, a player 13 or older can join
                its waitlist. We keep their first and last name, phone
                number, the month and year they were born, who they play
                for if they tell us, and which teammate&apos;s link they
                used. We text them their own link once and once more when
                the app opens, and add them to our texting provider with a
                waitlist tag. Nothing is kept for anyone under 13. Ask us
                and we take you off the list.
              </li>
              <li>
                <strong className="text-bone">Messages:</strong> any message
                sent between you, your player, and the coach inside the app
                or by text.
              </li>
              <li>
                <strong className="text-bone">Account and technical data:</strong>{" "}
                your login email, a securely hashed password (we never see
                or store your actual password), and, if you enable push
                notifications, the technical subscription details needed to
                send them. If the app shows an error page, we record which
                page it was and what went wrong so we can fix it. When you
                make an account, we email a 6 digit code to your login email
                to confirm the address is yours; we keep only a scrambled
                copy of the code until it is used or runs out.
              </li>
              {/* NOT LAWYER-READ (Dec 7 2026, "Finding players"): written
                  from what the code does (lib/elite/discovery.ts), like the
                  rest of this page. A lawyer reads it before it is relied
                  on, above all for players 13 to 17. */}
              <li>
                <strong className="text-bone">Finding players:</strong> any
                player in the free app can find you by your name or your
                @username, see your profile photo, your first name and last
                initial, your @username, your playing level, your Playing
                for line, the clubs you
                are in, and your weekly and all-time training time, and
                send you a friend request. Your timed training this week can
                put you on the app&apos;s weekly ranking of players,
                &quot;{PUBLIC_BOARD_TITLE}&quot;. Every photo you post also
                shows on your profile to any player in the app. Turn on &quot;{PRIVATE_ROW}&quot; in Settings and
                every photo you post goes to your friends and clubs only. You can turn
                all of this off in Settings with &quot;{DISCOVERY_ROW}&quot;;
                then only your friends, your clubs and our coaches see your
                profile. A player you block never sees you
                anywhere.
              </li>
              <li>
                <strong className="text-bone">Your contacts:</strong> if you
                allow it, the iPhone app shows your phone&apos;s contacts so
                you can text a friend your invite. Your contacts are read on
                your phone, and the text is sent by you, from your own
                Messages. If you tap &quot;Find friends from my contacts&quot;
                (or already allowed contacts), the app also finds which of your
                contacts already use Strive Soccer: each phone number and email
                is scrambled on your phone (a one-way SHA-256 code) and only
                those codes are sent to us. We compare them with our own
                players&apos; and send back the players who match. We never
                receive a name, never see the numbers or emails as written,
                and keep none of the codes.
              </li>
              <li>
                <strong className="text-bone">Your zip code:</strong> if you
                add one (when you sign up, when the app asks, or in
                Settings), we use it only to suggest players who live near
                you (&quot;Near you&quot;). It is never shown to another
                player, and the app never says where you live or how far
                away anyone is. You can remove it in Settings.
              </li>
            </ul>
          </Section>

          <Section title="How we use it">
            <p>
              We use this information to build and run your player&apos;s
              training program: generating and adjusting their weekly plan,
              tracking progress over time, sending you training updates and
              your weekly parent report, and letting you and the coach
              message each other. Coach Yinka directs and reviews the
              program for every player. Some parts of building a weekly
              plan and writing your weekly update are assisted by automated
              software tools under his direction, the same way a coach
              might use any software tool to help manage a large roster -
              we&apos;re telling you this here because it&apos;s the honest,
              accurate answer to &quot;how does this actually work,&quot;
              even though we&apos;d rather talk to you about your kid&apos;s
              training than about our tech stack.
            </p>
            <p>
              We never sell your or your player&apos;s information to
              anyone, for any reason.
            </p>
          </Section>

          <Section title="Who we share it with">
            <p>
              We use a small number of outside services to run the app,
              and only share what each one needs to do its job:
            </p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <strong className="text-bone">Supabase</strong> stores our
                database and uploaded videos (everything listed above) and
                handles login.
              </li>
              <li>
                <strong className="text-bone">Vercel</strong> hosts the app
                itself.
              </li>
              <li>
                <strong className="text-bone">Zoom</strong> hosts Film Room
                sessions and coaching calls. Joining one is subject to
                Zoom&apos;s own terms.
              </li>
              <li>
                <strong className="text-bone">Apple and Google</strong>{" "}
                deliver push notifications to your phone if you turn them
                on.
              </li>
              <li>
                <strong className="text-bone">GoHighLevel</strong> sends
                text messages on our behalf and, separately, is our CRM for
                sales and scheduling conversations before you join.
              </li>
              <li>
                <strong className="text-bone">Anthropic</strong> (Claude)
                provides the automated tools mentioned above that assist in
                drafting parts of a weekly plan or update, under Coach
                Yinka&apos;s review.
              </li>
              <li>
                <strong className="text-bone">Resend</strong>, if enabled,
                sends transactional emails.
              </li>
              <li>
                <strong className="text-bone">Stripe</strong>, for anyone
                who pays by card, processes that payment - we don&apos;t see
                or store your card number.
              </li>
            </ul>
          </Section>

          <Section title="Your agreement and advertising">
            <p>
              When an account is created, and again if our terms change,
              the adult on the account accepts our Terms and this policy.
              We keep a record of that acceptance: the version, the date
              and time, the device&apos;s browser type, and the name typed
              if one was asked for.
            </p>
            <p className="mt-3">
              Our public pages (thestriveapp.com/demo, /5v5 and /pro) use
              an advertising pixel from Meta to measure visits from our
              ads, and on /pro, that a free trial was started. It is not
              on our sign-up form or anywhere inside the member app. We do
              not send Meta names, emails, phone numbers or ages, and we
              do not use a player&apos;s training information for
              advertising.
            </p>
            <p className="mt-3">
              We also keep our own record of which ad a visitor to /pro
              came from, using a cookie that lasts 30 days. If that visitor
              makes an account, the record shows us whether the ad led to a
              trial and a payment. We do not share it.
            </p>
            <p className="mt-3">
              Clips you add to a weekly Film Room are watched in that
              session by the coaches and the members who join it. Every
              other clip is seen only by the coaches.
            </p>
          </Section>

          <Section title="Children's information">
            <p>
              Strive Soccer is a training program for youth players, most of
              whom are between 12 and 15. Accounts are created and
              controlled by a parent or guardian, and a player under 13
              takes part only through an account their parent or guardian
              set up and agreed to. Communications about the program go to
              the parent/guardian contact info on file. We do not show
              advertising in the app and we do not use your player&apos;s
              information for advertising. If
              you have questions about your child&apos;s information, or
              want it corrected or removed, contact us at{" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className="tap text-accent hover:underline">
                {CONTACT_EMAIL}
              </a>
              .
            </p>
          </Section>

          {/* KID MODE (116, lib/elite/kid-mode.ts), Dec 27 2026. NOT
              lawyer-read, like the rest of this page: a lawyer should read
              it, above all against COPPA, before it is relied on. */}
          <Section title="Kid mode (players under 13)">
            <p>
              A player under 13 can have a free kid account, and only a parent or guardian can make one. The
              parent or guardian gives the parent&apos;s own name and email (which signs in) and a password, and
              agrees for the player. We record that agreement with the parent&apos;s typed name, the time
              and the version of these terms.
            </p>
            <p className="mt-2">
              For a kid account we keep the player&apos;s first name and last initial, the month and year
              the player was born, the training the player logs and the photos the player takes in the app. We do not ask for
              the player&apos;s phone number, zip code, profile photo, username or contacts.
            </p>
            <p className="mt-2">
              A kid account is never shown to other players: it has no friends, no clubs, no feed, no props
              or comments, it is never in search, suggestions or any weekly board, and it is never featured
              on our Instagram. Its training photos are seen by that account and by our coaches only. The
              database itself refuses any of these for a kid account. A parent or guardian can delete the
              account at any time in Settings, or ask us to at{" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className="tap text-accent hover:underline">
                {CONTACT_EMAIL}
              </a>
              , and everything is deleted with it.
            </p>
          </Section>

          <Section title="Your choices">
            <p>
              You can ask us at any time to see what information we have on
              file for your player or to correct anything that&apos;s wrong.
              You can turn push notifications off on the Account page in
              the app, and stop text messages by replying STOP to one or
              by asking us.
            </p>
          </Section>

          <Section title="Deleting your account">
            <p>
              You can delete your account yourself, at any time, inside the
              app: open <strong className="text-bone">Account</strong>, then{" "}
              <strong className="text-bone">Delete my account</strong>. You
              will be asked for your password to confirm. If you can&apos;t
              sign in, email us at{" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className="tap text-accent hover:underline">
                {CONTACT_EMAIL}
              </a>{" "}
              from the address on the account and we will delete it for
              you.
            </p>
            <p>
              Deleting an account is permanent and takes effect right away.
              It removes the login, the player&apos;s profile, training
              plans and history, progress data, messages, and every video
              the player uploaded. What it does not remove: records of
              payments, which are held by our payment processor and which we
              keep as long as tax and accounting rules require, and text
              messages already delivered to your phone. Any backup copy
              held by our hosting provider is gone within 7 days. The phone
              numbers we text also sit with our texting provider; ask us and
              we remove them there too. Deleting an account does not by itself stop a
              monthly payment. We are told when an account is deleted and
              stop the billing; you can also ask us directly.
            </p>
            <p>
              While an account is open we keep its information so the
              program can work. If a membership ends and the account is
              left open, you can delete it the same way or ask us to.
            </p>
          </Section>

          <Section title="Security">
            <p>
              We use industry-standard practices (encrypted connections,
              access controls on our database) to protect your
              information, but no system is perfectly secure. If we ever
              become aware of a breach affecting your data, we&apos;ll let
              you know.
            </p>
          </Section>

          <Section title="Changes to this policy">
            <p>
              If this policy changes in a meaningful way, we&apos;ll update
              the date at the top of this page and, for significant
              changes, let current families know directly.
            </p>
          </Section>

          <Section title="Contact">
            <p>
              Questions about privacy, or a request about your data?
              Email{" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className="tap text-accent hover:underline">
                {CONTACT_EMAIL}
              </a>
              .
            </p>
          </Section>
        </div>

        <div className="mt-10 flex items-center gap-4 border-t border-white/8 pt-6 text-sm text-white/50">
          <Link href={sheet ? `/terms?${SHEET_PARAM}=1` : "/terms"} className="tap hover:text-white">
            Terms of Service
          </Link>
          {!sheet && (
            <Link href="/login" className="tap hover:text-white">
              Back to sign in
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 font-display text-lg font-bold uppercase tracking-tight text-bone">
        {title}
      </h2>
      {children}
    </section>
  );
}
