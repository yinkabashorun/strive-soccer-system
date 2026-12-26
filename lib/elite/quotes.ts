// THE QUOTES A PLAYER CAN PUT ON THEIR TRAINING CARD (Coach Yinka, Nov 28
// 2026: "an option to add a quote to it, then you can push it to your
// story"). Picked from the 70 checked quotes (Nov 28 2026, each traced to a
// source); the wording and the order are his brief's, word
// for word. tests/quotes.test.ts holds every line, so nobody "improves" a
// quote: a quote is someone else's words.
//
// `by` is who said it, shown small under the quote. "Unknown" is said as
// it is: never a famous name put on words nobody can trace to them.
//
// Pure: no imports. Shared with the phone ("@shared/quotes").

export type Quote = { id: string; text: string; by: string };

export const QUOTES: readonly Quote[] = [
  // Coach Yinka, Dec 26 2026 ("i like more ones like conor mcgregor"): his
  // picks, his wording, first on the list.
  { id: "mcgregor-see", text: "If you can see it, and you have the courage to speak it, it will happen.", by: "Conor McGregor" },
  { id: "mcgregor-doubt", text: "Doubt is only removed by action.", by: "Conor McGregor" },
  { id: "ali-champion", text: "Don't quit. Suffer now and live the rest of your life as a champion.", by: "Muhammad Ali" },
  { id: "jordan-happen", text: "Some people want it to happen, some wish it would happen, others make it happen.", by: "Michael Jordan" },
  { id: "pele-accident", text: "Success is no accident. It is hard work, perseverance, learning, studying, sacrifice and most of all, love of what you are doing.", by: "Pelé" },
  { id: "messi-dream", text: "You have to fight to reach your dream. You have to sacrifice and work hard for it.", by: "Lionel Messi" },
  { id: "thomas-breathe", text: "When you want to succeed as bad as you want to breathe, then you'll be successful.", by: "Eric Thomas" },
  { id: "tyson-discipline", text: "Discipline is doing what you hate to do, but doing it like you love it.", by: "Mike Tyson" },
  // his Stoic picks, the same day
  { id: "epictetus-demand", text: "How long are you going to wait before you demand the best for yourself?", by: "Epictetus" },
  { id: "epictetus-master", text: "No man is free who is not master of himself.", by: "Epictetus" },
  { id: "seneca-imagination", text: "We suffer more often in imagination than in reality.", by: "Seneca" },
  { id: "seneca-begin", text: "Begin at once to live.", by: "Seneca" },
  { id: "seneca-associate", text: "Associate with those who will make a better man of you.", by: "Seneca" },
  // his belief picks (Dec 26 2026). Two famous lines nobody can trace to the
  // name usually put on them (Roosevelt, Mandela: no record of either saying
  // it) are credited "Unknown", the rule at the top of this file.
  { id: "ali-risks", text: "He who is not courageous enough to take risks will accomplish nothing in life.", by: "Muhammad Ali" },
  { id: "ali-days", text: "Don't count the days. Make the days count.", by: "Muhammad Ali" },
  { id: "ali-gyms", text: "Champions aren't made in gyms. Champions are made from something they have deep inside them.", by: "Muhammad Ali" },
  { id: "mcgregor-over", text: "We're not here to take part. We're here to take over.", by: "Conor McGregor" },
  { id: "mcgregor-attitude", text: "Excellence is not a skill. Excellence is an attitude.", by: "Conor McGregor" },
  { id: "mcgregor-obsession", text: "There's no talent here, this is hard work. This is an obsession.", by: "Conor McGregor" },
  { id: "mcgregor-cocky", text: "I am cocky in prediction. I am confident in preparation.", by: "Conor McGregor" },
  { id: "mcgregor-precision", text: "Precision beats power, and timing beats speed.", by: "Conor McGregor" },
  { id: "hill-conceive", text: "Whatever the mind can conceive and believe, it can achieve.", by: "Napoleon Hill" },
  { id: "ford-think", text: "Whether you think you can, or you think you can't, you're right.", by: "Henry Ford" },
  { id: "unknown-halfway", text: "Believe you can and you're halfway there.", by: "Unknown" },
  { id: "unknown-impossible", text: "It always seems impossible until it's done.", by: "Unknown" },
  { id: "jordan-expect", text: "You must expect great things of yourself before you can do them.", by: "Michael Jordan" },
  { id: "jordan-never", text: "Never say never, because limits, like fears, are often just an illusion.", by: "Michael Jordan" },
  { id: "zlatan-lions", text: "Lions don't compare themselves to humans.", by: "Zlatan Ibrahimović" },
  { id: "zlatan-trophy", text: "I don't need a trophy to tell me I'm the best.", by: "Zlatan Ibrahimović" },
  { id: "ronaldo-unstoppable", text: "Your love makes me strong, your hate makes me unstoppable.", by: "Cristiano Ronaldo" },
  { id: "garnett-possible", text: "Anything is possible.", by: "Kevin Garnett" },
  { id: "curry-choice", text: "Success is not an accident, success is actually a choice.", by: "Stephen Curry" },
  { id: "brown-moon", text: "Shoot for the moon. Even if you miss, you'll land among the stars.", by: "Les Brown" },
  { id: "denzel-goals", text: "Dreams without goals are just dreams.", by: "Denzel Washington" },
  { id: "brown-win", text: "It's not over until I win.", by: "Les Brown" },
  // his outwork picks (Dec 26 2026)
  { id: "notke-talent", text: "Hard work beats talent when talent doesn't work hard.", by: "Tim Notke" },
  { id: "smith-outworked", text: "I will not be outworked.", by: "Will Smith" },
  { id: "kobe-outweighs", text: "Hard work outweighs talent, every time.", by: "Kobe Bryant" },
  { id: "kobe-rest", text: "Rest at the end, not in the middle.", by: "Kobe Bryant" },
  { id: "kobe-perseverance", text: "Great things come from hard work and perseverance. No excuses.", by: "Kobe Bryant" },
  { id: "kobe-dedication", text: "Dedication sees dreams come true.", by: "Kobe Bryant" },
  { id: "ronaldo-talent", text: "Talent without work is nothing.", by: "Cristiano Ronaldo" },
  { id: "rohn-bridge", text: "Discipline is the bridge between goals and accomplishment.", by: "Jim Rohn" },
  { id: "jocko-freedom", text: "Discipline is freedom.", by: "Jocko Willink" },
  { id: "jocko-motivation", text: "Don't count on motivation. Count on discipline.", by: "Jocko Willink" },
  { id: "goggins-boats", text: "Who's gonna carry the boats?", by: "David Goggins" },
  { id: "thomas-sacrifice", text: "You've got to be willing to sacrifice what you are for what you will become.", by: "Eric Thomas" },
  { id: "bolt-nine", text: "I trained four years to run nine seconds.", by: "Usain Bolt" },
  { id: "pre-gift", text: "To give anything less than your best is to sacrifice the gift.", by: "Steve Prefontaine" },
  { id: "lombardi-excellence", text: "Perfection is not attainable, but if we chase perfection we can catch excellence.", by: "Vince Lombardi" },
  { id: "lee-kicks", text: "I fear not the man who has practiced 10,000 kicks once, but I fear the man who has practiced one kick 10,000 times.", by: "Bruce Lee" },
  { id: "ziglar-start", text: "You don't have to be great to start, but you have to start to be great.", by: "Zig Ziglar" },
  { id: "arnold-same", text: "The worst thing I can be is the same as everybody else. I hate that.", by: "Arnold Schwarzenegger" },
  { id: "saban-mediocre", text: "Mediocre people don't like high achievers, and high achievers don't like mediocre people.", by: "Nick Saban" },
  { id: "denzel-comfort", text: "Comfort is a greater threat to progress than hardship.", by: "Denzel Washington" },
  { id: "jobs-hungry", text: "Stay hungry, stay foolish.", by: "Steve Jobs" },
  { id: "rocky-forward", text: "It ain't about how hard you hit. It's about how hard you can get hit and keep moving forward.", by: "Rocky Balboa" },
  { id: "goggins-soft", text: "You are in danger of living a life so comfortable and soft that you will die without ever realizing your true potential.", by: "David Goggins" },
  { id: "pre-bleed", text: "Somebody may beat me, but they are going to have to bleed to do it.", by: "Steve Prefontaine" },
  { id: "lee-endure", text: "Do not pray for an easy life, pray for the strength to endure a difficult one.", by: "Bruce Lee" },
  { id: "kobe-quit", text: "The moment you give up is the moment you let someone else win.", by: "Kobe Bryant" },
  { id: "pele-difficult", text: "The more difficult the victory, the greater the happiness in winning.", by: "Pelé" },
  { id: "lebron-failure", text: "You have to be able to accept failure to get better.", by: "LeBron James" },
  { id: "hill-struggle", text: "Strength and growth come only through continuous effort and struggle.", by: "Napoleon Hill" },
  { id: "nipsey-marathon", text: "The marathon continues.", by: "Nipsey Hussle" },
  { id: "cruyff-simple", text: "Playing football is very simple, but playing simple football is the hardest thing there is.", by: "Johan Cruyff" },
  { id: "ronaldinho-ball", text: "I learned all about life with a ball at my feet.", by: "Ronaldinho" },
  { id: "gretzky-shots", text: "You miss 100% of the shots you don't take.", by: "Wayne Gretzky" },
  { id: "wooden-best", text: "Things turn out best for the people who make the best of the way things turn out.", by: "John Wooden" },
  { id: "curry-version", text: "Be the best version of you.", by: "Stephen Curry" },
  { id: "player-luckier", text: "The more I practice, the luckier I get.", by: "Gary Player" },
  { id: "philippians-strength", text: "I can do all things through Christ who strengthens me.", by: "Philippians 4:13" },
  { id: "summitt-outwork", text: "Here's how I'm going to beat you. I'm going to outwork you.", by: "Pat Summitt" },
  { id: "federer-effortless", text: "Effortless is a myth.", by: "Roger Federer" },
  { id: "lloyd-talent", text: "I don't believe in talent.", by: "Carli Lloyd" },
  { id: "king-pressure", text: "Pressure is a privilege.", by: "Billie Jean King" },
  { id: "james-earned", text: "Nothing is given. Everything is earned.", by: "LeBron James" },
  { id: "kipchoge-limited", text: "No human is limited.", by: "Eliud Kipchoge" },
  { id: "summitt-passion", text: "Make hard work your passion.", by: "Pat Summitt" },
  { id: "walsh-score", text: "The score takes care of itself.", by: "Bill Walsh" },
  { id: "clear-vote", text: "Every action you take is a vote for the type of person you wish to become.", by: "James Clear" },
  { id: "unknown-watching", text: "Champions are made when nobody is watching.", by: "Unknown" },
  { id: "unknown-walking", text: "The man who loves walking goes further than the man who only loves the destination.", by: "Unknown" },
  { id: "duckworth-twice", text: "Effort counts twice.", by: "Angela Duckworth" },
  { id: "duckworth-endurance", text: "Enthusiasm is common. Endurance is rare.", by: "Angela Duckworth" },
  { id: "linden-showing-up", text: "My advice: keep showing up.", by: "Des Linden" },
  { id: "ledecky-race", text: "The real race is always the same: it's me against my goals.", by: "Katie Ledecky" },
  { id: "federer-easy", text: "The truth is, I had to work very hard to make it look easy.", by: "Roger Federer" },
  { id: "wooden-quick", text: "Be quick, but don't hurry.", by: "John Wooden" },
  { id: "wooden-masterpiece", text: "Make each day your masterpiece.", by: "John Wooden" },
  { id: "kipchoge-free", text: "Only the disciplined ones in life are free.", by: "Eliud Kipchoge" },
  { id: "clear-systems", text: "You do not rise to the level of your goals. You fall to the level of your systems.", by: "James Clear" },
  { id: "summitt-discipline", text: "Discipline yourself so no one else has to.", by: "Pat Summitt" },
  { id: "klopp-believer", text: "We have to change from doubter to believer.", by: "Jurgen Klopp" },
  { id: "zidane-work", text: "Talent aside, you have to be willing to work hard.", by: "Zinedine Zidane" },
  { id: "king-adjust", text: "Champions adjust.", by: "Billie Jean King" },
  { id: "jordan-failed", text: "I've failed over and over and over again in my life. And that is why I succeed.", by: "Michael Jordan" },
  { id: "cruyff-advantage", text: "Every disadvantage has its advantage.", by: "Johan Cruyff" },
];

// The quote by its id, or null: an id that is not on the list (an old
// pick, a typo) puts no quote on the card rather than a wrong one.
export function quoteById(id: string | null | undefined): Quote | null {
  if (!id) return null;
  return QUOTES.find((q) => q.id === id) ?? null;
}

// THE SHUFFLE (Coach Yinka, Dec 26 2026: "they should be shuffled fully and
// have options to shuffle them and get a new 3 infinitely"). The sheet shows
// QUOTES_AT_ONCE quotes, dealt from a full shuffle of the list: no quote comes
// back until every other one has been shown, then the list is shuffled again,
// with the three just shown kept to the end so they never come straight back.
export const QUOTES_AT_ONCE = 3;

export type QuoteDeck = { order: readonly string[]; at: number };

export function shuffled<T>(items: readonly T[], rand: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function newQuoteDeck(rand: () => number = Math.random): QuoteDeck {
  return { order: shuffled(QUOTES.map((q) => q.id), rand), at: 0 };
}

// The next three, and the deck after them.
export function dealQuotes(deck: QuoteDeck, rand: () => number = Math.random): { hand: Quote[]; deck: QuoteDeck } {
  let { order, at } = deck;
  if (at + QUOTES_AT_ONCE > order.length) {
    const left = order.slice(at);
    const justShown = order.slice(Math.max(0, at - QUOTES_AT_ONCE), at);
    const rest = QUOTES.map((q) => q.id).filter((id) => !left.includes(id) && !justShown.includes(id));
    order = [...left, ...shuffled(rest, rand), ...shuffled(justShown.filter((id) => !left.includes(id)), rand)];
    at = 0;
  }
  const ids = order.slice(at, at + QUOTES_AT_ONCE);
  return { hand: ids.map((id) => quoteById(id)).filter((q): q is Quote => q !== null), deck: { order, at: at + QUOTES_AT_ONCE } };
}
