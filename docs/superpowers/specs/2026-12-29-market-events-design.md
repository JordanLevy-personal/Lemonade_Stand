# Events for Market Week

Status: built. Approved by Jordan on December 29, 2026: "yeah build those six events, one day in three, words only". "Call" marks a choice made for them.

## Why

Two parts of the game run out of things to say. Once you know the weather's recipe, a better mix earns about 35¢ a day. If the opening price was right, no later price beats it (−$0.01 ± 0.05). Both matter again when a different crowd turns up.

## The six

| Event | What you read | What changes |
| --- | --- | --- |
| School carnival | Lots of kids are coming. | 40% more people, 1 more sugar, ½ lemon less, 30¢ less to spend |
| Park fun run | Runners will be coming through all day. | 20% more people, 1 more ice, ½ lemon more, 0.8 less sugar, 15¢ more to spend |
| Old town fair | The whole town is coming. There are stalls and rides all down the street. | 60% more people, 15¢ less to spend |
| Road works | The road past the park is closed all day. | 40% fewer people |
| Tour bus | At noon: a tour bus is due around two. | A busload arrives together with 40¢ more to spend. 12 people with four stands, down to 6 in solo practice (call) |
| Sudden shower | Nothing until it pours. | Half the people still to come go home. The rest will pay 50¢ less |

**Words only.** The news says who is coming. It never says what they want, how many will come or what they can spend. The receipt says that afterwards, in words, with the number of people who came by.

## When

- Never on day 1. Events are one to five days apart and never three days running.
- A week has two, a 14-day market four or five and a month nine to eleven. The last day can have one.
- The market number decides the calendar, whatever length you play, from its own random draws. The kinds come from a shuffled deck of all six. A shower never lands on a rainy day, and the same event never comes twice in a row.
- Ordinary days lose their names. "Old town fair" used to be a label for the favorite drink, so nobody could tell a real one from a dull one.

## How a news day plays

1. **The evening before.** The receipt's "Tomorrow" says "School carnival. Lots of kids are coming."
2. **The counter.** The same words, where the day's name was. Crowd sizes say "usually 40 visitors". There is no warning about making more cups than visitors, because you were told the crowd would be different.
3. **Your order starts from your last ordinary day** (call). Yesterday's carnival mix would be a poor start.
4. **Past mixes** list this event first, then ordinary days in this weather. On an ordinary day, event days stay out of the list and out of the average.
5. **The tasting kit** samples today's crowd.
6. **Rivals hear the same news.** Pip changes the batch, Bea the mix and Sol the price. None of them reacts to a surprise.
7. **The receipt** says what the event did: "56 people came by, against 40 on an ordinary sunny day. They liked it sweeter, with less lemon, and had less to spend." The recipe card compares your mix with an ordinary sunny day's mix.

## How a surprise plays

- The bus is news at noon, when you can still make more cups. The limit is the people you expect plus 20, which gives nothing away. It arrives at about 2 PM.
- The shower starts somewhere between half past twelve and two. It was going to be one to three and take 40¢, but by then too few people were left for any price to matter.
- The street stops just after either one starts, if you have cups left, and offers the price: "Keep $2.25" or "Charge $1.85" (call). "See receipt" stops there first. A surprise you can't answer would only be bad luck.
- A price posted after it starts is your answer, so the street stops only once. Closing the game while it waits brings the question back.
- The sky, the weather label and the song change when the shower starts, and not before.
- Until it starts, nothing on screen gives it away: not the count of people still to come, not the pace of the clock, not the page's debug text. One hint remains. Everybody ahead of it is served first, so the street is quiet for the last few seconds.
- When a rival sells out, a short callout says so. The street does not stop for it.

## What the street looks like

All of this is a call. Each event has a place behind the carts: a carnival tent, a finish arch, a big wheel, a digger with barriers, or the bus itself. Festive days hang flags on the light cord. Three walkers in five dress for the day, as small children at the carnival or with race numbers at the fun run, so you can see who came. Each announced event always brings the same song, unless you picked one yourself.

## How it works

- The new rules are edition 6. Editions 2 to 5 replay exactly. Rooms, Mac and Android stay on edition 3.
- `market.visitors` stays the ordinary count everywhere. Only the crowd itself knows about the event, so a screen cannot leak it by accident.
- News shapes the usual crowd before flyers add guests. A surprise changes the line from one place on, so the morning is identical with and without it.
- `events.ts` holds the names, words and effects. Web and iPhone take their text from the engine.
- The save still holds only decisions.

## Done when

- Pinned replays of editions 3, 4 and 5 match.
- A test shows that a surprise leaves the morning, the counts and the clock as they were until it starts.
- The same orders give the same ledger on web and iPhone. Closing the app during a surprise brings you back to it.
- Matched whole markets, at 7, 14 and 30 days: reading the news beats ignoring it, reading half of it earns part of the gain, no fixed habit wins more than about 70% of 14-day markets, and a player who ignores every event can still come second. An event that fails is changed or dropped. Final numbers go in `docs/market-week-decisions.md`.
- Web is checked in a browser. iPhone is checked in portrait and landscape.
- The telemetry catalog covers events. The ledger keeps the event and, for a surprise, how many people had come by when it started, so an answer can be told from a coincidence.
- Build 13 is on Jordan's iPhone with a backup taken first and the saves compared afterwards.

The human check, after a few games: did the news change your mix, and did you hesitate?

## Not in this step

Shortages, a garden party, a food critic, streets, stands and helpers.
