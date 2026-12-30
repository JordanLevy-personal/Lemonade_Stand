# Market Week · Build 7

The main test was whether a player could see a good reason to change the order from one morning to the next. Market 2 opens hot, with a berry festival. Try seven days against Bea, then play the same market over fourteen days. Buying equipment ties up the same cash in both games, but the longer game gives it more mornings to earn that money back.

## What changes the morning order

### 1. Stock, weather and the refrigerator

The forecast shows tomorrow's four chances, the likely crowd size and how much fruit each outcome would cost. The actual weather comes from the existing calendar. A separate seeded draw produces a forecast with 55%, 70% or 85% confidence. On a miss, each of the three other conditions is equally likely. Changing an order cannot reroll tomorrow. Across 290,000 forecasts in markets 40001–50000, those bands were correct 54.90%, 70.18% and 85.09% of the time.

| Tomorrow | Rain | Clouds | Sun | Heat |
| --- | ---: | ---: | ---: | ---: |
| Exposed lemons lost | 10% | 15% | 20% | 25% |

Loss rounds to a tenth of a lemon with a minimum of one tenth on a positive exposed balance. Sugar keeps. Exposed ice melts. That makes sugar a straightforward bulk buy when there is cash to spare. The forecast matters most when extra lemons are cheap but tomorrow may be hot. The same storage rules apply to every stand and to days off.

The counter shows the largest batch you can stock for the selected flavor. It counts pantry, cash and flavoring. Fit budget uses the same limit but also stops at the number of visitors. If flavoring is the limit, a second line gives its cost. Discounts from upgrades apply to supplies for the current batch. Extras cost full price.

The refrigerator costs **$6 for the run**. Each morning, decide whether to spend **75¢ that night**. Power protects up to 40 lemons and 12 ice cubes. The limits let an ordinary batch fit while leaving a cost to overbuying. The counter estimates the value protected at today's prices if you sell out and the forecast holds. The receipt uses actual unsold supplies and the weather that arrived. There is no final-night power bill or refrigerator purchase. The final report writes off leftover inventory.

The earlier $8 purchase and $1 nightly bill made the appliance a poor bet through most two-week trials. The lower price still asks the player to give up opening stock, especially in a short run. Power is an explicit daily choice to avoid a surprise deduction from a tight budget.

### 2. Information and learning

Past mixes, customer comments, ratings and what sold remain free. The **$4 tasting kit** measures the local crowd at closing. Starting the next morning it offers a sample of eight tastes before opening. Eight tastes give a useful estimate with room for surprises. The observed average for this weather includes only measured days. Reserving and returning a kit cannot reveal a sample. This gives an inexperienced player a way to learn while preserving the value of remembering a good recipe.

A **50¢ scout** commits after confirmation and gives the rival's actual quantities by flavor, price and previous mix when available. The order and the report share one source. Changing your own plan or reopening the save cannot alter the answer or charge a second fee. It is most useful when you can act on a rival's shortage. The cost adds up if you pay without changing anything.

### 3. Specialize or rotate

On the third consecutive day offering a flavor, buyers will pay 15¢ less for it. The next two repeats raise the penalty to 30¢ and 45¢. A day off the menu clears that flavor's streak. Both pitchers count, so swapping their positions cannot erase repetition. **House special** protects yesterday's lead flavor and can add another 18¢. A player can still build a business around Classic by choosing the right draft.

The first two days are free of fatigue so the player can repeat a promising recipe. A cap keeps a familiar drink viable. The draft still offers three choices or a pass on the same two, four or six mornings. Discount perks, including Citrus press and Ice house, remain in the draft.

### 4. Equipment and the second pitcher

You can reserve one piece of equipment per morning in either draft mode and remove it until opening. Ownership lasts until the end of that market. The no-upgrades comparison leaves equipment out. The refrigerator changes what can be kept. The tasting kit changes what can be learned.

The **$7 second pitcher** splits your existing batch. For example, six cups can be four Strawberry and two Mint. Both have the same base recipe and price, so the choice is how much of each to make. Each carries its own flavor cost, margin, eligible perks, fatigue and stock. Each visitor evaluates the available drinks and makes one ranking draw per stand. Owning two pitchers gives more variety without doubling the chance to win a tie. A flavor can sell out while the other stays available.

The recovery target divides all cash committed today by the sale price, rounded up. The separate margins use the current recipe and flavor costs. A profitable cup can still leave you short of recovering an equipment purchase today. The profit graph uses weighted inventory cost so an ingredient bought yesterday is counted once.

### 5. Rivals make commitments

After a result, one rival can announce the next move. Losing customers to a sellout can prompt a larger rival batch. Beating a rival on sales can lead them to copy your flavor. A sale is measured against their normal price for tomorrow's weather. The forecast, announcement and scout are different levels of information. No rival can read your uncommitted order. Their choices can vary, especially on the last day when leftovers lose their value.

Pip can buy refrigeration, Bea a tasting kit and Sol a second pitcher. Bea and Sol can add another tool in a long run. They pay from the same budgets and need enough time and money to use the purchase. Giving only the player equipment made a three-tool strategy win every month in an early trial. Competing shops restored some pressure without adding free rival bonuses.

## Reputation with a visible payoff

The counter shows how reputation changes a typical $2.50 customer budget. The live star projects the closing rating using only buyers who have actually tasted the drink. An open stand with zero sales loses one point. Closing deliberately leaves reputation alone. Otherwise, with satisfaction expressed as a fraction and the normal score bounds applied, the daily change is

```text
round(30 × (satisfaction − 0.75) × sold / (sold + 5) − 0.05 × (opening reputation − 50))
```

At 50 reputation, 20 sales with 85% satisfaction earn two points. At 90, the same performance rounds to zero. The first few customers establish evidence, later ratings count progressively less and sustaining a high score takes more care. This separates earning trust from simply moving lots of cheap cups.

## The street and music

The original business clock runs from 8 AM through 6 PM. The sun moves, light changes, and lamps and stars come out. Sun, clouds, heat and falling rain use the same weather as demand and the text label. The clock follows playback, including pause and speed changes. The live stand and departing buyer show the actual drink, with different colors and fruit or mint details. Rotation keeps the same customer, time and sales. The landscape scene extends under the camera margins while critical content stays clear.

Automatic music prioritizes **Rain Check** in rain and **High Tide** in heat. Strawberry events favor **Berry Parade**, mint events **Freewheel**. A Classic gathering or clear sky can bring back **Penny Pier**, and overcast days can bring in **Loose Change**. If yesterday already played the first choice, the other condition or a fallback gets a turn. Reopening the same market reconstructs the same choice. Pinning a favorite overrides the calendar until Automatic is selected. An explicit choice from an older installation carries over.

The four new Sound instrumentals keep the acoustic, lightly syncopated feel of Penny Pier. The masters have similar integrated loudness, short edge fades and a roughly 0.85-second transition between songs. Browser playback starts on interaction. Native playback respects mute and interruption settings. Music and display settings stay on the device and cannot affect sales or randomness.

### Build 8 mix adjustment

Compare each recording against Penny Pier at a fixed slider setting, especially after a quiet track and during its strongest lead passage. The build 7 masters measured within 0.4 LUFS of each other, yet Berry Parade’s reed and strumming stood out above the gentler tracks. Listening across transitions led to playback trims of −6 dB for Berry Parade, −2.5 dB for Loose Change and −1 dB for High Tide. Penny Pier, Rain Check and Freewheel remain at unity.

Web, iPhone and Mac share `src/season/music/mix.json`. Its values are decibels relative to each master. Apply the trim once to each song’s fade target. Keep the music slider, effects, automatic selection and favorites independent. Recheck the native mixer and both browsers if the masters change.

## How the decisions held up

The original scripts ran against build 6 before tuning. All 1,200 original strategy, seed and length combinations matched the compatibility path on closing cash, reputation at day ten or earlier close, and wins. The final comparison used Free picks, Pip, Bea and Sol unless the row specifies a duel. Wins require strictly more cash than every rival. The game itself also breaks ties by reputation.

There were **56,400 completed markets** in the final decision suite. Each of 41 policies ran 200 markets of each length on the original seeds 5001–5200, then on the independent seeds 31001–31200. Three scouting policies ran 2,400 further markets each on seeds 21001–23400. The checks reconcile purchases, nightly losses, inventory, revenue, visitor outcomes and flavor totals. Early tuning runs, the separate adaptive comparison, UI tests and phone histories are excluded from that count.

### Fixed strategy check

| Wins out of 200 | 7 days | 14 days | 30 days |
| --- | ---: | ---: | ---: |
| Original seeds · fixed Classic, build 6 | 140 | 193 | 200 |
| Original seeds · fixed Classic, build 7 | 72 | 89 | 98 |
| Fresh seeds · fixed Classic, build 6 | 139 | 192 | 200 |
| Fresh seeds · fixed Classic, build 7 | 62 | 91 | 101 |
| Fresh seeds · crowd favorite, build 6 | 78 | 104 | 133 |
| Fresh seeds · crowd favorite, build 7 | 95 | 107 | 131 |

The Classic plan prices 60¢ above the weather baseline, targets 1.5 times its share of the crowd, stocks up at Low and prioritizes complementary picks. The basic player follows the favorite and buys daily. Both review controls retain the earlier study's knowledge of previous visitor preferences so the mechanical comparison stays consistent. They also allow the old stress test of overbuying ice that will melt. The normal counter steers the player away from this. A Classic policy using just the weather recipe won 53 of 200 fresh two-week markets.

The basic player's day-ten reputation in fresh two-week markets went from **96.74 to 55.74**. Previously 194 of 200 reached 85 by then. Now zero did. In the same comparison, the high-price Classic rule dropped from 91.51 to 49.31. Reputation is harder to build. Whether the upper rewards feel attainable is the most useful question for a human playtest.

### What each decision earned

The table compares **mean final cash differences** within identical fresh seeds. The ± figures are 1.96 times the standard error of the paired differences. They describe uncertainty across these seeds for this particular script. They do not predict an individual player's result.

| Policy and control | 7 days | 14 days | 30 days |
| --- | ---: | ---: | ---: |
| Stock all Low supplies vs buy daily | −$0.75 ± 0.61 | −$0.59 ± 1.06 | −$4.23 ± 1.64 |
| Stock cheap sugar vs buy daily | +$2.01 ± 0.35 | +$6.54 ± 0.56 | +$16.20 ± 0.84 |
| Size lemon orders by forecast vs buy cheap lemons and sugar | +$0.34 ± 0.21 | +$0.40 ± 0.33 | +$1.35 ± 0.58 |
| Fridge and selective power vs forecast alone | −$3.42 ± 0.71 | +$2.13 ± 0.77 | +$16.74 ± 1.39 |
| Second pitcher vs one flavor | +$3.30 ± 1.50 | +$14.12 ± 2.25 | +$44.48 ± 3.60 |
| Kit vs weather recipe | +$0.34 ± 1.33 | +$4.19 ± 2.78 | +$10.74 ± 6.18 |
| Prioritize complementary perks vs first offer | +$6.47 ± 1.63 | +$26.56 ± 3.36 | +$72.01 ± 6.35 |

For these comparisons the shared player follows the favorite, knows the standard weather recipe, adds 60¢ over the weather baseline and flavor cost, and targets 1.25 times crowd share, falling to one share at closing. It attempts a single equipment purchase on day three if it can retain $8. The pitcher allocates about 30% to another flavor. The fridge player estimates protected value, can also buy ice for storage and runs the appliance when estimated savings exceed power. These are comparisons of complete strategies, including occasions when cash prevents a purchase.

- Stocking everything at Low made the player richer in 93 of 200 two-week markets and poorer in 107. Simply skipping extra ice matters more than the forecast. The extra return from sizing lemons to tomorrow's odds is small.
- Leaving an owned fridge on every possible night beat the selective estimate by 29¢ in a two-week market and $1.50 in a month. The manual choice matters more for cash flow and empty shelves than for this particular bulk buyer.
- A player stuck on two of each ingredient gained $80.77 over fourteen days from adopting kit samples when affordable. A player who already knew the weather recipe gained only $4.19. Investment value depends on what the player can learn independently.
- A rotation using a pitcher and kit won 136 of 200 two-week markets and 182 of 200 months. Adding refrigeration gave 130 and 187 wins respectively. Strong gear combinations remain a long-run advantage. Choosing all three in a week won just 42 of 200.
- A slightly lower markup for the opening three days added $3.23 on average over fourteen days. Consistently charging only the weather baseline plus flavor cost won zero of 200. There is room for an introductory price. Low margins still have a cost.

### Scouting needs an action

In 2,400 paired fourteen-day games against Bea, the player could pay 50¢ on the last day and cover part of a rival shortage or trim a batch in response to extra competition. On average, scouting added $1.43 on hot days, $0.36 on sunny days and lost $0.26 in either cloudy or rainy weather. Scouting every finale added $0.33 overall, with 739 better results, 1,658 worse and three ties. Restricting the purchase to hot or sunny finales added $0.46 per market. The average gain comes from occasional useful discoveries. A separate four-stand policy that scouted routinely lost $11.10 against its control over fourteen days.

### Repeat of the adaptive review

A separate 240-game check repeated the prior review's price and flavor search on 40 matching fourteen-day markets, seeds 2001–2040. Three draft policies ran on each of two rulesets. For each flavor it tested prices from $1.55 through $3.15 in 10¢ steps against ten imagined crowds, sized an affordable batch and opened against the actual crowd. It knew the neighborhood taste offset and rival orders, used one flavor, bought no equipment and retained the old estimate of leftover value. This deliberately generous information tests whether the offers change a strong player's decisions. The estimated profits omit the new overnight losses, so these are results for that fixed method.

| Choosing the perk with the best estimated return today | Build 6 | Build 7 |
| --- | ---: | ---: |
| Advantage over first offer | $18.42 ± 8.42 | $13.82 ± 6.38 |
| Advantage over weakest estimate | $26.29 ± 8.45 | $22.18 ± 6.36 |
| Median estimated gap between the best two drinks | $1.94 | $1.95 |

On build 7, choosing for the day beat the first offer in 30 markets, lost in nine and tied in one. The selected flavor was the public favorite on 63% of mornings. The tests still leave room for a human to prefer a perk for tomorrow. They measure cash and decision sensitivity. They cannot establish which choice feels fun.

## Edition 4: noon, flyers, ants and cold storage

Web and iPhone solo games started on builds 10 and 11 use edition 4. Its rules are in `docs/superpowers/specs/2026-12-29-market-levers-design.md`. Games saved earlier, rooms, Android and Mac stay on edition 3, which the rest of this document describes. Edition 5 below replaced the noon price and the storage choice. Flyers cost **$3**, down from $4 in the design. The trial behind $4 had advertised tomorrow's favorite drink, which a player cannot know.

### Is there a right answer at noon?

Jordan's saved games were stopped at noon under the new rules and every possible call was tried. This covers 52 days of orders from five markets. The best call in hindsight was to cut the price on 23 days, raise it on 17, hold on 9 and make more on 3. It beat holding by a median of $1.90 and by more than $2 on 23 days. The largest gains were $19.40 for raising a $2.30 price on a hot day and $17.85 for cutting a $3.00 price that had sold nothing.

### Matched markets

Scripts play the same fresh markets, starting at 30001. They see only what the counter and the noon panel show, and they already know the usual recipe for each weather. Figures are cash compared with the script that answers the noon panel and does nothing else, with a 95% interval. 7 and 14 days use 300 markets and 30 days uses 100. All three rivals trade.

| Script | 7 days | 14 days | 30 days | Wins at 14 |
| --- | ---: | ---: | ---: | ---: |
| Answer the panel | 0 | 0 | 0 | 43% |
| Always hold | −$5.41 ± 1.19 | −$9.75 ± 1.75 | −$16.20 ± 3.96 | 25% |
| Always cut 20¢ | −$2.32 ± 0.73 | −$3.52 ± 1.25 | −$6.57 ± 3.24 | 39% |
| Always raise 20¢ | | −$27.66 ± 2.37 | | 11% |
| Always make half as much again | | −$91.06 ± 2.89 | | 1% |
| Order 25% under share, restock at noon | | −$12.01 ± 1.84 | | 8% |
| Flyers when tomorrow looks hot or sunny | +$2.53 ± 1.17 | +$9.35 ± 1.70 | +$30.89 ± 5.11 | 50% |
| Flyers every day | −$2.03 ± 1.51 | +$2.94 ± 2.23 | +$24.20 ± 6.24 | 42% |
| Flyers when it looks cloudy or rainy | −$4.14 ± 1.01 | −$5.98 ± 1.55 | −$7.79 ± 4.22 | 34% |
| Hold up to 20 cheap sugar | | +$3.20 ± 0.23 | +$7.66 ± 0.56 | 46% |
| Hoard 100 sugar, no jars | −$0.25 ± 0.57 | +$2.17 ± 1.08 | +$8.49 ± 3.12 | 46% |
| Hoard 100 sugar in jars | −$2.28 ± 0.61 | +$4.96 ± 0.90 | +$24.34 ± 2.30 | 47% |
| Buy ahead by forecast, no appliance | +$2.40 ± 0.32 | +$7.29 ± 0.54 | +$16.31 ± 1.25 | 51% |
| The same with a fridge | +$0.39 ± 0.47 | +$10.40 ± 0.75 | +$31.26 ± 1.99 | 51% |
| The same with a freezer | −$2.64 ± 0.69 | +$12.44 ± 1.13 | +$41.81 ± 3.16 | 55% |
| Cut daily, flyers daily, jars, buy anything cheap | | −$11.08 ± 3.08 | | 27% |

- No fixed habit reached 70% of 14-day markets. Against one rival over 300 markets, cutting every noon came closest at 66%. It still ended with $5.14 less cash than holding.
- Reading the panel mostly pays in crowded markets. With one rival it was worth $0.66 ± 1.43 over holding, and alone $1.16 ± 0.62.
- A script that buys all the gear and plays every lever by forecast won 74% at 14 days. It is an expert rather than a habit. Over 30 days its equivalent won 99%, against 94% under edition 3. The 30-day business sim is meant to replace that length.

These scripts compare rules. They cannot say whether a decision was enjoyable.

## Edition 5: price any time, two kinds of cold storage

Web and iPhone solo games started from build 12 use edition 5. Markets begun under edition 4 finish under its rules.

- **The price can change whenever the stand is open.** The sign changes at once and the street carries on. Everybody pays what the sign says when they reach the stand. The same people walk by whatever you do.
- **Noon is only for making more cups.** The price works there as it does all day.
- **The fridge keeps 40 lemons and the freezer keeps 60 ice.** Each costs $7 and 50¢ a night. You can own both and run either or both. Lemons no longer go in the freezer.

### What build 14 changed

Jordan played build 13 on December 30 and found four things wrong with these rules in practice. The fixes apply to markets already under way.

- **The iPhone let you run only one appliance.** The rules have allowed both since build 12. The phone's screen checked for edition 5 exactly, so edition 6 markets got the old one-or-the-other picker. Both appliances now have a switch in every market. A new one comes switched on if you can pay for the night, and a switch stays how you left it.
- **The street paused for a price, a bus and a shower.** Nothing pauses it now except the player, the menu, leaving the app, and noon.
- **People already in view paid the old price.** The sign said one thing and the till another. Now everybody judges and pays the sign they read at the stand. After a raise, somebody already on their way buys only if the stand would still have been their pick, so a low sign cannot bait them. After a cut, somebody walking past because of the price may stop. Prices posted before build 14 replay as they were played.
- **Each morning went back to yesterday's opening price.** It now starts from the last price on the sign.

The live screen lost its counts of people to come, cups left and cups sold, the sales total and the progress bar. The clock, the price signs, "Sold out" and each stand's cash are what remains. Noon says why people passed by, how many cups you have left and what more would cost.

### Does the price need a waiting time?

No. These are 200 matched 14-day markets, starting at 5001, against all three rivals. Each script reads the street a set number of times a day and moves the price toward what sales so far suggest. It does so between two customers, so nobody is on their way. The control answers noon with extra cups and never touches its price. It ended with $171.07 on average and won 33%.

| Price checks a day | Changes made | Cash against the control | Wins |
| --- | ---: | ---: | ---: |
| 1 | 0.9 | +$4.76 ± 1.46 | 42.5% |
| 2 | 1.7 | +$6.29 ± 1.71 | 49.5% |
| 3 | 2.4 | +$6.75 ± 1.93 | 50% |
| 5 | 3.9 | +$4.25 ± 1.99 | 52% |
| 10 | 7.0 | −$4.98 ± 2.53 | 45.5% |
| 20 | 12.3 | −$25.59 ± 2.90 | 21.5% |

Two or three changes help. Constant fiddling chases noise and loses money, so a cooldown would only punish the players who don't need one. No blind habit is worth much either:

| Habit, every day | Cash against the control | Wins |
| --- | ---: | ---: |
| Cut 30¢ late in the day | +$1.58 ± 1.86 | 39.5% |
| Cut, raise and cut again by 20¢ | +$1.17 ± 1.86 | 41.5% |
| Open 20¢ low, finish 10¢ high | −$2.89 ± 1.81 | 35% |
| Open 20¢ high, then back to normal | −$7.46 ± 1.73 | 17% |
| Raise 20¢ late in the day | −$12.03 ± 1.79 | 19% |

Three checks a day were worth $4.03 ± 1.20 over 7 days and $11.22 ± 3.26 over 30. Against a single rival they made no clear difference to cash (−$1.67 ± 1.75), but the lead over that rival grew by $6.54 and wins rose from 66.5% to 71.5%.

Changing the price mostly corrects a poor opening price. In a separate one-day test over 50 markets, a player who had already found the best opening price gained nothing from the best change after noon (−$0.01 ± 0.05).

### Is either appliance automatic?

Cash against the same player without it. The careful player orders to the forecast. The heavy player makes 60% more cups than their share.

| Player | Fridge | Freezer | Both |
| --- | ---: | ---: | ---: |
| Careful, 7 days | −$4.78 ± 0.55 | −$5.54 ± 0.58 | |
| Careful, 14 days | −$0.53 ± 0.74 | −$2.64 ± 0.81 | −$3.67 ± 1.11 |
| Careful, 30 days | +$10.41 ± 1.11 | +$3.49 ± 1.20 | |
| Heavy, 7 days | −$2.75 ± 0.51 | −$3.71 ± 0.65 | |
| Heavy, 14 days | +$4.03 ± 0.76 | +$1.45 ± 0.98 | +$5.22 ± 1.40 |
| Heavy, 30 days | +$21.77 ± 1.62 | +$12.29 ± 1.59 | +$38.35 ± 1.96 |

In edition 4 the freezer paid for everybody at 14 days because it also held 100 lemons. Now each unit pays only if you leave that ingredient behind, and only with enough mornings left. A script that plays every lever by forecast won 75.5% of 14-day markets with neither, 66% with a fridge, 63% with a freezer and 60% with both.

### Where a day's profit comes from

The receipt runs from sales to cash to profit. Stock from earlier days that was used up today is a cost on its own line, valued at the price paid for it. In market 378766, day 14 took $36.10 and spent $14.75, so cash rose $21.35. It also used up $25.89 of older stock, which makes the day a $4.54 loss. The 25 cups cost $1.54 each at the prices paid and sold for $1.44 on average.

### What the recipe is worth

Each receipt replays the day with a plain 2/2/2 and with the mix closest to the crowd's average taste, at the same prices, and counts who would have paid. Over 66 days of real play the player's mixes sold 1,203 cups. The closest mix would have sold about 1,217 and 2/2/2 about 840. The recipe matters a great deal and is solved almost at once. `ideas/market-week-events.md` in the workspace proposes how to make it a daily choice again.

## Edition 6: events

Web and iPhone solo games started from build 13 use edition 6. Its rules are in `docs/superpowers/specs/2026-12-29-market-events-design.md`. Markets begun under editions 4 and 5 finish under their own rules, and `golden.test.ts` replays both.

About one day in three brings a different crowd. Four events are news from the evening before, and two are surprises. The news says who is coming. What they want, how many there will be and what they can spend is for the player to work out. The receipt explains it afterwards.

### Does reading the news pay?

These scripts play the same 300 fresh 14-day markets, starting at 60001, against all three rivals. Each checks its price three times a day and knows the usual recipe for the weather. Reading an event means following its real effect on the mix, the batch and the price. Half reading goes half as far in the right direction, which is closer to what a person would guess.

| Script | Cash against ignoring events | First | First or second |
| --- | ---: | ---: | ---: |
| Ignore every event | $0 | 36% | 61% |
| Half read them | +$13.52 ± 1.28 | 56% | 77% |
| Read them | +$20.14 ± 1.77 | 64% | 84% |
| Overdo it, twice the change | +$7.92 ± 2.14 | 54% | 70% |
| Go the wrong way | −$14.90 ± 1.17 | 21% | 37% |
| Change only the mix | +$9.60 ± 1.28 | 49% | 72% |
| Change only the batch | +$5.62 ± 0.98 | 47% | 68% |
| Change only the price | −$0.45 ± 0.66 | 36% | 60% |
| Ignore them, own a tasting kit | +$9.99 ± 2.62 | 54% | 79% |

The same player in edition 5, with no events, won 47% of these markets. Over 7 days half reading was worth $5.94 ± 0.76 and over 30 days $28.77 ± 3.35 (80 markets). Alone, with nobody to beat, reading them was worth $5.37 ± 1.23.

### Is there one answer for all of them?

No. Treating every piece of news as the same event does no better than ignoring it.

| Treat all news as | Cash against ignoring events | First |
| --- | ---: | ---: |
| A town fair | +$0.79 ± 1.56 | 39% |
| Road works | −$0.38 ± 1.17 | 34% |
| A carnival | −$9.75 ± 2.39 | 30% |
| A fun run | −$21.49 ± 2.76 | 16% |

### Each event on its own day

Every event day was played again from the same morning, once for each way of reading it. This is dollars a day against ignoring it, over about 215 days each.

| Event | Half read | Read | Twice as far | Wrong way |
| --- | ---: | ---: | ---: | ---: |
| School carnival | +$4.23 | +$5.94 ± 1.01 | −$0.90 | −$7.44 |
| Park fun run | +$6.27 | +$8.41 ± 1.13 | +$1.52 | −$4.35 |
| Old town fair | +$1.90 | +$3.05 ± 0.58 | +$0.57 | −$2.64 |
| Road works | +$1.62 | +$3.11 ± 0.42 | +$2.40 | −$1.80 |
| Tour bus | +$1.64 | +$2.60 ± 0.35 | +$3.16 | −$1.45 |
| Sudden shower | +$0.59 | +$0.60 ± 0.33 | −$1.94 | −$1.59 |

A search over the mix, the batch and the opening price found a different best answer for each: sweeter and 40 to 60% more cups at the same price for the carnival, sharper and colder and 30¢ dearer for the fun run, 80% more cups for the fair and half the cups for road works. At a fair, cutting the price because people have less to spend is a mistake. The crowd is what matters.

**The shower was retuned.** The approved numbers were 40¢ less to spend, starting between one and three. In whole markets the best reaction then earned nothing clear ($0.18 ± 0.29), because few people were left. It now starts between half past twelve and two and takes 50¢. For a player who never otherwise looks up, cutting 50 to 80¢ earns about $1.60, and the best cut in hindsight ranges from none to 80¢.

## Reproduce the main comparisons

Run these from the game directory with the pinned Node version and installed dependencies. Each line of output has the policy, length, seed range and a row per completed market in seed order. Compare the same row indexes between strategies. Use the included edition 2 controls to reproduce the earlier game without changing checkouts.

```sh
mkdir -p output
npm run --silent compare:decisions -- 5001 200 > output/decisions-original.ndjson
npm run --silent compare:decisions -- 31001 200 > output/decisions-fresh.ndjson
npm run --silent compare:decisions -- 21001 2400 14 duel,duelFinal,duelBusy > output/decisions-scout.ndjson
# Edition 4. `read4` answers the noon panel and is the row the others are compared with.
npm run --silent compare:decisions -- 30001 300 14 read4,hold4,price4,more4,flyer4,busy4,quiet4 > output/decisions-levers.ndjson
# Edition 5. `more5` keeps its opening price and `stock5` owns no appliance.
npm run --silent compare:decisions -- 5001 200 14 more5,looks1,looks2,looks3,looks5,looks10,looks20 > output/decisions-prices.ndjson
npm run --silent compare:decisions -- 5001 200 14 stock5,fridge5,freezer5,both5,heavy5,heavyFridge5,heavyFreezer5,heavyBoth5 > output/decisions-cold.ndjson
# Edition 6. `study6` also replays each event day with every reading of it.
npm run --silent compare:decisions -- 60001 300 14 ignore6,half6,read6,over6,against6,mixOnly6,cupsOnly6,priceOnly6,kit6 > output/decisions-events.ndjson
npm run --silent compare:decisions -- 60001 300 14 study6,allFair6,allWorks6,allCarnival6,allRun6 > output/decisions-readings.ndjson
```

For a quick check use `npm run compare:decisions -- 31001 10 14 oldClassic,newClassic,fridge,forecast`. The `rep` field is measured on day ten, or on day seven for the shorter run. The `finalRep` field is the closing score. The `wins` summary is a count. Other numeric summaries are means.

## Rooms

Rooms use the edition 3 rules above with a person at every stand. These choices differ from solo play:

- **The server decides.** Each day resolves once, on the server, and is saved before anyone sees it. Devices use the same engine to price an order while it is edited.
- **Orders stay private.** A device gets its own numbers and the public outcome of each day. Rival recipes, supplies and budgets are left out until the final report.
- **Scouting looks back.** Today's order from a person may not exist yet, so a report shows yesterday's, including the mix.
- **Service cannot pause.** Everyone shares one clock, so pause and speed belong to solo play. **See receipt** skips ahead for one person.
- **The game waits.** Nobody is replaced by a computer rival or timed out.

`src/game/season/golden.test.ts` holds solo results recorded before rooms were added, so a change to shared rules cannot alter solo games unnoticed. Balance between people has not been studied.

## Release checks and data boundaries

- The production site route and standalone browser file were exercised in Chromium and WebKit. The 14-day and 30-day UI runs finished with $109.27 and $269.81 respectively. Both runs use the same strategy with different calendars for draft offers.
- Replaying those browser orders through iOS produced equal exported ledgers across all 44 days and 2,826 visitors. Each walking buyer's drink matched the sale. Reopening during service restores the committed receipt. Pausing and rotating in either direction preserve the live position.
- The simulator checks cover solo and four-stand play, all three lengths, purchasing, storage, receipt recovery, audio selection and history. The shared Mac verification also exercises sound, interruptions and the crowd paths.
- Web and iPhone solo markets use edition 6. Rooms, Mac and Android use edition 3. Earlier saved orders retain their original prices, shop, demand and storage rules. The local ledger records the forecast, any event and when a surprise began, rival announcement, plan, per-flavor orders and sales, overnight stock and actual choices. Raw exports intentionally retain individual tastes for analysis. The normal game only displays exact readings from measured days. Existing saves remain local. Solo play uploads nothing. Rooms are stored on the room server until they expire.
