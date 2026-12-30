# More levers for Market Week

Status: approved by Jordan on December 29, 2026. "Call" marks a choice made for them. This is the plan for builds 10 and 11. Builds 12 and 14 changed how prices, noon and cold storage work, as described in `docs/market-week-decisions.md`.

## Why

Jordan lost a 14-day game to all three rivals and found it tight. Price and cups were the only decisions left once the recipe was learned. Jordan wants more business decisions in the spirit of Sid Meier, without giving away what customers will pay. Working that out is the game.

The saved game agrees. From day 3 every visitor bought from somebody, so nothing could bring in more customers. The refrigerator cost $11.25 and protected about $11.47 of stock. On day 2 the price was $3.00, and by noon 0 of 21 cups had sold with no way to respond.

The work has three steps, in the order Jordan approved:

1. **First levers in the main game (this document).** Flyers, a noon call, ants and jars, and a separate fridge and freezer. Clearer end-of-day text and combined charts come with them.
2. The 30-day business sim. Outlined at the end.
3. More levers: signs, samples, loans and rival moves.

## Goals

- Each lever changes a different part of the business: who comes, what you do mid-day, and what you can keep.
- Each has days when it is the wrong choice.
- A steady player wins more often than today. A single repeated habit does not win for them.
- Jordan can play it on web and iPhone at the same time. Most testing will be on iPhone.
- Games in progress finish under the rules they started with.

## Not in this step

Streets, extra carts, helpers, signs, samples, loans, rival noon calls, rival flyers, sabotage. Android, the Mac app and online rooms keep today's rules until Jordan likes these (call). They get their own pass.

It would be a failure if the noon pause became a chore, if flyers were an automatic daily purchase, or if a saved game changed.

## A day with the new levers

    Morning   plan the order, buy gear, print flyers for tomorrow
       |
    8 AM - noon   service plays
       |
    Noon      one call: hold, change the price, or make more
       |
    noon - 6 PM   service plays
       |
    Night     fridge or freezer, ants, spoilage
       |
    Receipt   what your noon call and flyers did

### Noon call

Service stops once, at 12:00. An example:

    NOON · HOT                     60 people still to come
    You    Mint $3.00      0 sold · 21 left
    Pip    Classic $2.00   9 sold · 12 left
    Sol    Classic $2.25   8 sold · 12 left
    11 people found your price too high

    [ Hold ]   [ Change price ]   [ Make more ]

- The first 40% of the crowd comes before noon.
- You make **one** call. Changing the price and making more are alternatives.
- **Change price:** any price in 5¢ steps. If Happy hour already discounted your sugar, you cannot go above $1.85.
- **Make more:** uses the pantry first, then buys the shortfall at **25% above** this morning's prices. Morning sales count as cash. Upgrade discounts do not apply. With two pitchers, choose which one to fill.
- You see sales, prices and cups left at every stand, and why people passed you by. You do not see anybody's budget or taste.
- Rivals do not change anything at noon.
- If your stand is closed, there is no pause.
- The receipt compares your call with holding: "Cut to $2.50 · 12 sold after noon, $30.00. Holding would have sold 4, $12.00." The comparison is exact because the same people arrive in the same order.

There is no "pack up early". Unsold lemonade already goes back to the pantry as ingredients, so closing at noon would never help.

### Flyers

- **$3**, bought in the morning with the rest of the order. They bring people **tomorrow**.
- You choose the drink on the flyer. Everybody who brings one prefers that drink.
- They bring 15% to 45% of one stand's usual crowd for the weather that arrives.

  | Tomorrow | Extra people |
  |---|---:|
  | Hot | 4 to 11 |
  | Sunny | 2 to 7 |
  | Cloudy | 2 to 5 |
  | Rain | 1 to 3 |

- They come to your stand first. If your price is too high or you have run out, they try the others.
- Anyone with a flyer who finds you sold out counts as an unhappy rating. Inviting people is a promise to stock up.
- The counter shows the range for each forecast before you buy, and the range for the actual weather the next morning. It never shows the exact number.
- People carrying a flyer hold a yellow sheet as they walk up.
- Not sold on the last day. One batch a day.

### Ants and sealed jars

- Up to **20** loose sugar is safe overnight. Above that, ants may come and take **half of the excess**.
- The chance depends on today's weather, which you already know: rain 5%, cloudy 15%, sunny 25%, hot 40%.
- Beside extra sugar, the shopping list shows the number at risk and tonight's chance.
- **Sealed jars, $3** for the run, protect 100 sugar.
- The receipt says what the ants took. A short trail of ants crosses it.
- Rivals live with the same rule and stop buying ahead at 20 loose sugar.

### Fridge and freezer

They replace the $6 refrigerator, which held 40 lemons and 12 ice for 75¢ a night.

| | Buy | Each night | Keeps |
|---|---:|---:|---|
| Fridge | $4 | 40¢ | 40 lemons |
| Freezer | $8 | 75¢ | 100 lemons and 100 ice |

At night choose Off, Fridge or Freezer, whichever you own. Pip buys the fridge. The shop still sells one piece of gear per morning.

### Clearer results

- The perk line stops counting cups alone. It becomes "Your perks added $6.40 today" or "You would have sold out without your perks. There may be room to charge more."
- The end-of-run report stacks cash, price against cost, profit and reputation on one day axis. Dragging reads every panel at once. Each panel can be switched off, and the choice is remembered. No panel has two scales.
- Customer budgets stay hidden.

## What the trials showed

The build's own study replaced these numbers and moved flyers from $4 to $3. See `docs/market-week-decisions.md`. The flyer trial below advertised tomorrow's favorite drink, which no player could know.

A disposable copy of the engine played matched markets against Pip, Bea and Sol. The scripted player follows the crowd favorite and knows the standard recipe. Unless noted, each figure is 200 markets of 14 days. They compare scripts and cannot say what is fun.

| Trial | Result |
|---|---|
| Noon call, reading the morning | +$7.53 ± 1.81 |
| Always cut the price 20¢ at noon | +$4.52 ± 1.84 |
| Always raise it 20¢ | −$20.51 ± 2.36 |
| Order too little and restock at noon (10% surcharge) | −$10.51 ± 2.22 |
| The same with a 40% surcharge | −$14.59 ± 2.35 |
| Flyers at $4 when tomorrow looks hot or sunny | +$5.02 ± 2.05 |
| Flyers every day | −$0.93 ± 2.72 |
| Flyers only for cloudy or rainy forecasts | −$4.06 ± 2.29 |
| Buying cheap sugar ahead, no ants | +$6.82 ± 0.51 |
| The same with ants | +$5.00 ± 0.57 |

| Compared with buying ahead and no appliance | 7 days | 14 days | 30 days (100 markets) |
|---|---:|---:|---:|
| Fridge | −$2.14 | about +$2 | about +$14 |
| Freezer | −$6.20 | +$0.87 ± 1.42 | +$20.28 ± 3.09 |

Noon calls and flyers together moved the scripted player from 50 wins to 99 in 200. Adding the fridge and buying supplies ahead reached 125. A player still learning the recipe went from 16 to 34 with noon calls and flyers.

Two first ideas failed and shaped the rules above:

- **Rivals making noon calls.** When they matched the player's rule, the player's average cash fell from $169 to $127. Restocking alone cost the player $34. A rival selling out is your afternoon opening, so rivals hold.
- **A $3 flyer reaching 30% to 70%.** Buying it daily beat every other plan.

The trial did not cover jars, hoards of 100 sugar, two pitchers at noon, or solo and one-rival games. The build's study must.

## How it works

### Approaches to the noon call

1. **One order with a noon step (chosen).** The engine still settles a day in one pass and applies the call after 40% of the crowd. Every visitor already uses a fixed number of random draws, so the morning is identical whatever you decide. Little changes, replay stays exact, and the "if you had held" line comes free.
2. Two half-days. Simple to picture, but overnight storage, ratings and flavor fatigue all assume one close per day.
3. A live simulation with changes at any moment. More freedom, but it replaces the ledger, replay and rooms, and rewards watching the clock over planning.

### Rules version

- The new rules are edition 4. A run records its rules when it starts. Web and iPhone solo games start on edition 4. A run without the setting stays on edition 3, which covers saves in progress, rooms, Android and Mac.
- Editions 2 and 3 must replay exactly as they do now.
- Flyer guests and ants use their own random streams, so buying flyers does not reshuffle the usual crowd or its choices.
- Every length uses the new rules, including 30 days until step 2 replaces it. "No upgrades" games have the noon call, flyers and ants, but no jars or appliances (call).

### Saving

Opening the stand commits the morning order. The save then records that a noon call is due. Closing the app during the morning returns you to noon with the same result, and the morning order can no longer change. The day joins the history once the call is made.

### Clients

- The shared engine decides every number. Web and iPhone draw the same facts.
- Playback is two stretches, 8 AM to noon and noon to 6 PM, on the existing clock. "See receipt" during the morning skips to noon. A **Hold** button is always one tap away.
- On iPhone the noon panel sits below the street in portrait and beside it in landscape, clear of the camera. The scene freezes and does not reload.
- Existing visual style, sounds and music carry over.

PR #47 changes the same counter and shopping code. Merge it first, or rebase onto it.

## Done when

- Editions 2 and 3 match the existing golden results, and Jordan's saved games open unchanged.
- The morning half is identical for every possible noon call, in tests.
- The same orders give the same ledger on web and iPhone.
- Closing and reopening works in each part of the day on both.
- The matched-seed study runs on fresh seeds at 7, 14 and 30 days with zero, one and three rivals. No single fixed habit wins more than 70% of 14-day markets. Flyers every day do not beat flyers used by forecast. Numbers here may move to meet this, and the final ones are recorded in `docs/market-week-decisions.md`.
- Web is checked in Chromium and WebKit, and iPhone in portrait and both landscape directions.
- The telemetry review covers noon calls, flyers, guests served and sugar lost.
- The build is installed on Jordan's iPhone with a backup taken first and the saves compared afterwards.

The human check, after a few games: did you hesitate at noon, and did you ever decide against flyers?

## Step 2, in outline

Choosing 30 days starts the business sim. It gets its own design after Jordan has played step 1.

- Three streets share one town's crowd. Weather, events, flyers and open carts decide how people split. Bringing people to one street takes them from another.
- You begin with one cart, then can buy a second and third. One pantry supplies them all.
- Helpers repeat their last order until you change it.
- Rivals expand too. A street holds up to four carts.
- You can switch between streets while the day plays. All streets share one 8 AM to 6 PM clock.
- The run is stored as a starting situation, rivals, length and goal, so the campaign and later levels can use the same shape.
- Later, rooms use the same rules. Streets are chosen in secret and friends can watch each other's stands.

Nothing in step 1 should assume a player has only one cart forever. Flyers and noon calls belong to a stand.
