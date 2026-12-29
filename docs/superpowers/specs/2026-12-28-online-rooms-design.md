# Online Market Week rooms

Status: approved by Jordan on December 28, 2026. "Call" marks a choice made for them. The build plan is in `docs/superpowers/plans/2026-12-28-online-rooms.md`.

## Why

Jordan wants to play the current game, Market Week, with a friend. Jordan is on iPhone and the friend is on Android. They play live and usually finish a week in one sitting, but can stop and pick the same game up later. This is a small test among friends.

The work comes in three parts:

1. Solo Market Week on the public site. Done December 28, 2026.
2. **Online rooms on web and iPhone (this document).** An Android friend can play in the browser.
3. A native Kotlin Android app matching the iPhone app, with solo and online play, shared as an APK. It gets its own design and uses the room service described here.

## Goals

- Two people on different kinds of device play a full 7, 14 or 30 day market live.
- An order stays hidden until every order is locked.
- A locked phone, lost signal, closed app or server deploy never loses a completed day or a locked order.
- Solo runs, their saves and Classic rooms behave exactly as they do now.

## Not in this part

Matchmaking, accounts, chat, notifications, turns taken over days, spectators, computer rivals inside online rooms (call), the Mac app, app stores.

It would be a failure if online play needed its own copy of the rules, if a friend could see your order early, or if one player's bad connection ended the game.

## Playing a game

    Market Week
      [ Start run ]   [ Play with a friend ]
                          |
             Create a room / Enter a code
                          |
      Room K7M4QP   Jordan (Bea)   Sam (Pip)   [ Start ]
                          |
      Morning: plan as usual. [ Lock in order ]
               "Sam is still planning" / "Sam is ready"
                          |
      Service: both watch the same day
                          |
      Receipt: [ Ready for tomorrow ]  "Waiting for Sam"

- **Create:** name, seller, length and upgrade rule. Defaults are 7 days and Free picks. Rooms hold two to four people (call: the engine already takes four stands). The host starts once at least two are in.
- **Join:** six-character code, or a web link containing it. No accounts.
- **Sellers:** each person picks one of the four existing characters. No duplicates in a room. Your own stand is still labelled "You"; others show their names.
- **Planning:** the same counter, drafts, equipment and forecast as solo. You can take a locked order back until the last person locks.
- **Service:** starts together at normal speed. No pause or fast-forward online. Each person can skip to their own receipt (call). Someone who reconnects mid-service joins at the current moment.
- **Next day:** begins when everyone is ready.
- **Finish:** the existing report and standings, using real names. Most cash wins and reputation breaks a tie. Online results stay out of the solo scorebook.

### Scouting a person

Solo scouting reveals a rival's order for today. A person may not have ordered yet, so scouting them reveals **yesterday's full order**: recipe, flavors, cups and price. It costs the same 50 cents and is limited to one report a day. It is unavailable on day one. Before the final report, a rival's recipe appears nowhere else.

### Dropping out and coming back

- The others see "Sam is away" and can keep planning and lock in.
- A day opens only when every order is locked and everyone is connected. The next morning waits in the same way.
- The device remembers its rooms and lists them on the start screen, such as "Resume with Sam, day 3 of 7". Reopening the app reconnects without asking for the code.
- From another device, enter the code and take over a seat that is away. This lets a friend move from the browser to the Android app mid-game. The old device loses that seat. Anyone holding the code could do this, which is acceptable among friends (call).
- Rooms are deleted after 30 days without activity (call).

## Approaches

**Online play**

1. **Server decides, phones preview (chosen).** The server holds the room, resolves each day and saves it. Phones use the shared engine for instant prices while editing.
2. Phones each run the full game and swap orders. This needs less server work, but orders are exposed early, and two app versions could disagree about who won.
3. Extend the Classic room manager. Its rooms live only in memory, pause for everyone when one person drops, and use Classic's plans and upgrades. Changing it would put Classic at risk.

We keep Classic's room codes, live updates and heartbeat, but the Market Week rooms are a separate service beside it.

**Android (part 3)**

1. **Native Kotlin using the same engine file (Jordan's choice, December 28).**
2. Convert the Swift app with Skip. Its supported list has no Canvas, which draws the boardwalk.
3. Rewrite both apps in one toolkit. This discards the finished iPhone app.

Jordan ruled out wrapping the website, because Android should match the iPhone app.

## How it fits together

### Engine: `src/game/season/`

- Seats become people or computer rivals. Today seat 0 is always "You" and every other seat is a computer.
- Add one operation that resolves a day from an order for every human seat. Solo `playDay` uses the same path, so there is one set of rules.
- `insights.ts`, `starterPlan`, the offer rules and the "without your demand perks" comparison read seat 0 directly. They need to work for any seat.
- Add a **player view**: the season from one person's side. Their stand comes first, with every seat number in visits, stockouts and results remapped to match. Rival recipes and anything about an unresolved order are removed. The web and iPhone screens can then keep treating the first stand as "you".
- Results are always computed in the room's own seat order. A view is for display and must never be used to resolve a day. The server adds any note that needs a rerun of the crowd.

### Server: `server/market/`

- New socket path `/ws/market`. `/ws` stays with Classic. The live proxy already forwards both paths.
- States: `lobby`, `planning`, `receipt`, `finished`. Service is the time since the day opened, so it needs no stored state or timer. Connection status is tracked per person and is not a state.
- Keep the market number secret until the last day closes. Entering it in a solo run would reveal the week's weather and prices.
- Store rooms in `data/market-rooms.sqlite`, separate from telemetry. `data/` is ignored by Git, so deploys leave it alone.
- Save before telling anyone. A locked order, scouting report, ready tap or resolved day is on disk before it is broadcast.
- Save resolved days as results. Solo saves replay decisions, but a balance change deployed mid-game must not rewrite an online day already played.
- Check every order with the engine's existing rules. Reject bad messages without disturbing the room.
- On joining, a device gets a long random seat key that is never sent to anyone else. Classic trusts a player ID that everyone in the room can see, so we do not copy that.
- Use codes from a secure random source without lookalike characters. Limit message size and repeated wrong codes.

### Messages

The client sends `look`, `create`, `join`, `resume`, `start`, `lock`, `unlock`, `scout`, `ready` and `leave`. The server replies with the room as that person may see it, or an error in plain language. Every update carries the whole view and a rising number, so a client that missed messages needs only the latest one.

The first message includes a protocol number. The server can turn away an outdated app with "Update Market Week to play online" instead of failing strangely. This matters because phone apps are updated by hand.

### Web and iPhone

- Both keep their counter, service, receipt and report. New parts are the online start screen, lobby, waiting messages and reconnecting banner.
- Unfinished edits stay on the device. Only locked orders are sent.
- Seller art is currently chosen by stand name. It needs to come from the chosen seller.
- Online play never writes to the solo save on either platform.
- Reconnect automatically after a drop or when the app returns to the foreground.
- The iPhone app connects natively, not through a web page. "Classic · Online" stays.
- The iPhone app needs an update installed from this Mac. With free Apple signing, installs expire after seven days and need reinstalling. Installing over the old copy keeps its data.

## Checking it

- Engine: solo results from saved runs are identical before and after. Swapping two players' seats gives no systematic advantage. A view never contains a rival's unlocked or unscouted order.
- Server: full two-player game, dropping out in every state, both locking at once, restart in every state, taking over an away seat, wrong seat key, invalid orders.
- Two browsers play a complete week, including a server restart in the middle.
- The iPhone simulator and a browser play a complete week together. Then Jordan and a friend play on real phones.
- Run the playtest telemetry review before finishing.

## Left to the builder

File layout inside these folders, message field names, database tables, reconnect timing, wording and the exact look of the new screens within the current style.
