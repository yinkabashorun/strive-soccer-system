import { describe, expect, it } from "vitest";
import { QUOTES, QUOTES_AT_ONCE, dealQuotes, newQuoteDeck, quoteById } from "@/lib/elite/quotes";

// The quotes a player can put on the training card (lib/elite/quotes.ts).
// A quote is someone else's words: the wording, who said it and the order
// are Coach Yinka's brief of Nov 28 2026, held here word for word so
// nobody "improves" one.
const BRIEF: [string, string][] = [
  ["If you can see it, and you have the courage to speak it, it will happen.", "Conor McGregor"],
  ["Doubt is only removed by action.", "Conor McGregor"],
  ["Don't quit. Suffer now and live the rest of your life as a champion.", "Muhammad Ali"],
  ["Some people want it to happen, some wish it would happen, others make it happen.", "Michael Jordan"],
  ["Success is no accident. It is hard work, perseverance, learning, studying, sacrifice and most of all, love of what you are doing.", "Pelé"],
  ["You have to fight to reach your dream. You have to sacrifice and work hard for it.", "Lionel Messi"],
  ["When you want to succeed as bad as you want to breathe, then you'll be successful.", "Eric Thomas"],
  ["Discipline is doing what you hate to do, but doing it like you love it.", "Mike Tyson"],
  ["How long are you going to wait before you demand the best for yourself?", "Epictetus"],
  ["No man is free who is not master of himself.", "Epictetus"],
  ["We suffer more often in imagination than in reality.", "Seneca"],
  ["Begin at once to live.", "Seneca"],
  ["Associate with those who will make a better man of you.", "Seneca"],
  ["He who is not courageous enough to take risks will accomplish nothing in life.", "Muhammad Ali"],
  ["Don't count the days. Make the days count.", "Muhammad Ali"],
  ["Champions aren't made in gyms. Champions are made from something they have deep inside them.", "Muhammad Ali"],
  ["We're not here to take part. We're here to take over.", "Conor McGregor"],
  ["Excellence is not a skill. Excellence is an attitude.", "Conor McGregor"],
  ["There's no talent here, this is hard work. This is an obsession.", "Conor McGregor"],
  ["I am cocky in prediction. I am confident in preparation.", "Conor McGregor"],
  ["Precision beats power, and timing beats speed.", "Conor McGregor"],
  ["Whatever the mind can conceive and believe, it can achieve.", "Napoleon Hill"],
  ["Whether you think you can, or you think you can't, you're right.", "Henry Ford"],
  ["Believe you can and you're halfway there.", "Unknown"],
  ["It always seems impossible until it's done.", "Unknown"],
  ["You must expect great things of yourself before you can do them.", "Michael Jordan"],
  ["Never say never, because limits, like fears, are often just an illusion.", "Michael Jordan"],
  ["Lions don't compare themselves to humans.", "Zlatan Ibrahimović"],
  ["I don't need a trophy to tell me I'm the best.", "Zlatan Ibrahimović"],
  ["Your love makes me strong, your hate makes me unstoppable.", "Cristiano Ronaldo"],
  ["Anything is possible.", "Kevin Garnett"],
  ["Success is not an accident, success is actually a choice.", "Stephen Curry"],
  ["Shoot for the moon. Even if you miss, you'll land among the stars.", "Les Brown"],
  ["Dreams without goals are just dreams.", "Denzel Washington"],
  ["It's not over until I win.", "Les Brown"],
  ["Hard work beats talent when talent doesn't work hard.", "Tim Notke"],
  ["I will not be outworked.", "Will Smith"],
  ["Hard work outweighs talent, every time.", "Kobe Bryant"],
  ["Rest at the end, not in the middle.", "Kobe Bryant"],
  ["Great things come from hard work and perseverance. No excuses.", "Kobe Bryant"],
  ["Dedication sees dreams come true.", "Kobe Bryant"],
  ["Talent without work is nothing.", "Cristiano Ronaldo"],
  ["Discipline is the bridge between goals and accomplishment.", "Jim Rohn"],
  ["Discipline is freedom.", "Jocko Willink"],
  ["Don't count on motivation. Count on discipline.", "Jocko Willink"],
  ["Who's gonna carry the boats?", "David Goggins"],
  ["You've got to be willing to sacrifice what you are for what you will become.", "Eric Thomas"],
  ["I trained four years to run nine seconds.", "Usain Bolt"],
  ["To give anything less than your best is to sacrifice the gift.", "Steve Prefontaine"],
  ["Perfection is not attainable, but if we chase perfection we can catch excellence.", "Vince Lombardi"],
  ["I fear not the man who has practiced 10,000 kicks once, but I fear the man who has practiced one kick 10,000 times.", "Bruce Lee"],
  ["You don't have to be great to start, but you have to start to be great.", "Zig Ziglar"],
  ["The worst thing I can be is the same as everybody else. I hate that.", "Arnold Schwarzenegger"],
  ["Mediocre people don't like high achievers, and high achievers don't like mediocre people.", "Nick Saban"],
  ["Comfort is a greater threat to progress than hardship.", "Denzel Washington"],
  ["Stay hungry, stay foolish.", "Steve Jobs"],
  ["It ain't about how hard you hit. It's about how hard you can get hit and keep moving forward.", "Rocky Balboa"],
  ["You are in danger of living a life so comfortable and soft that you will die without ever realizing your true potential.", "David Goggins"],
  ["Somebody may beat me, but they are going to have to bleed to do it.", "Steve Prefontaine"],
  ["Do not pray for an easy life, pray for the strength to endure a difficult one.", "Bruce Lee"],
  ["The moment you give up is the moment you let someone else win.", "Kobe Bryant"],
  ["The more difficult the victory, the greater the happiness in winning.", "Pelé"],
  ["You have to be able to accept failure to get better.", "LeBron James"],
  ["Strength and growth come only through continuous effort and struggle.", "Napoleon Hill"],
  ["The marathon continues.", "Nipsey Hussle"],
  ["Playing football is very simple, but playing simple football is the hardest thing there is.", "Johan Cruyff"],
  ["I learned all about life with a ball at my feet.", "Ronaldinho"],
  ["You miss 100% of the shots you don't take.", "Wayne Gretzky"],
  ["Things turn out best for the people who make the best of the way things turn out.", "John Wooden"],
  ["Be the best version of you.", "Stephen Curry"],
  ["The more I practice, the luckier I get.", "Gary Player"],
  ["I can do all things through Christ who strengthens me.", "Philippians 4:13"],
  ["Here's how I'm going to beat you. I'm going to outwork you.", "Pat Summitt"],
  ["Effortless is a myth.", "Roger Federer"],
  ["I don't believe in talent.", "Carli Lloyd"],
  ["Pressure is a privilege.", "Billie Jean King"],
  ["Nothing is given. Everything is earned.", "LeBron James"],
  ["No human is limited.", "Eliud Kipchoge"],
  ["Make hard work your passion.", "Pat Summitt"],
  ["The score takes care of itself.", "Bill Walsh"],
  ["Every action you take is a vote for the type of person you wish to become.", "James Clear"],
  ["Champions are made when nobody is watching.", "Unknown"],
  ["The man who loves walking goes further than the man who only loves the destination.", "Unknown"],
  ["Effort counts twice.", "Angela Duckworth"],
  ["Enthusiasm is common. Endurance is rare.", "Angela Duckworth"],
  ["My advice: keep showing up.", "Des Linden"],
  ["The real race is always the same: it's me against my goals.", "Katie Ledecky"],
  ["The truth is, I had to work very hard to make it look easy.", "Roger Federer"],
  ["Be quick, but don't hurry.", "John Wooden"],
  ["Make each day your masterpiece.", "John Wooden"],
  ["Only the disciplined ones in life are free.", "Eliud Kipchoge"],
  ["You do not rise to the level of your goals. You fall to the level of your systems.", "James Clear"],
  ["Discipline yourself so no one else has to.", "Pat Summitt"],
  ["We have to change from doubter to believer.", "Jurgen Klopp"],
  ["Talent aside, you have to be willing to work hard.", "Zinedine Zidane"],
  ["Champions adjust.", "Billie Jean King"],
  ["I've failed over and over and over again in my life. And that is why I succeed.", "Michael Jordan"],
  ["Every disadvantage has its advantage.", "Johan Cruyff"],
];

describe("the quotes on the training card", () => {
  it("are the 26 of the brief, word for word, in its order", () => {
    expect(QUOTES).toHaveLength(98);
    expect(QUOTES.map((q) => [q.text, q.by])).toEqual(BRIEF);
  });
  it("each has its own id and who said it", () => {
    expect(new Set(QUOTES.map((q) => q.id)).size).toBe(QUOTES.length);
    for (const q of QUOTES) {
      expect(q.id, q.text).toMatch(/^[a-z]+(-[a-z]+)+$/);
      expect(q.by.trim().length, q.text).toBeGreaterThan(0);
    }
  });
  it("none is over 160 letters, and none has an exclamation mark, an emoji or a long dash", () => {
    for (const q of QUOTES) {
      expect(q.text.length, q.text).toBeLessThanOrEqual(160);
      for (const s of [q.text, q.by]) {
        expect(s, s).not.toMatch(/!/);
        expect(s, s).not.toMatch(/\p{Extended_Pictographic}/u);
        expect(s, s).not.toMatch(/[—–]/);
      }
    }
  });
  it("an id not on the list puts no quote on the card", () => {
    expect(quoteById("king-adjust")?.text).toBe("Champions adjust.");
    expect(quoteById(null)).toBeNull();
    expect(quoteById("")).toBeNull();
    expect(quoteById("made-up")).toBeNull();
  });
});

// THE SHUFFLE (Dec 26 2026: "shuffled fully ... get a new 3 infinitely")
describe("dealing quotes three at a time", () => {
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  it("shows every quote once before any comes back, three at a time", () => {
    let deck = newQuoteDeck(rand);
    const seen: string[] = [];
    while (seen.length + QUOTES_AT_ONCE <= QUOTES.length) {
      const d = dealQuotes(deck, rand);
      expect(d.hand).toHaveLength(QUOTES_AT_ONCE);
      seen.push(...d.hand.map((q) => q.id));
      deck = d.deck;
    }
    expect(new Set(seen).size).toBe(seen.length);
  });
  it("never runs out, and a hand never holds the same quote twice or repeats the one before", () => {
    let deck = newQuoteDeck(rand);
    let last: string[] = [];
    for (let i = 0; i < 500; i++) {
      const d = dealQuotes(deck, rand);
      const ids = d.hand.map((q) => q.id);
      expect(ids).toHaveLength(QUOTES_AT_ONCE);
      expect(new Set(ids).size).toBe(QUOTES_AT_ONCE);
      for (const id of ids) expect(last).not.toContain(id);
      last = ids;
      deck = d.deck;
    }
  });
  it("is a real shuffle, not the list's order", () => {
    expect(newQuoteDeck(rand).order).not.toEqual(QUOTES.map((q) => q.id));
    expect([...newQuoteDeck(rand).order].sort()).toEqual(QUOTES.map((q) => q.id).sort());
  });
});
