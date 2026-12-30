# Tournament

A plugin for [BakingCore](https://github.com/Quillianne/BakingCore) that keeps the
score of a series between two teams of Rocket League. It counts each match when it
ends, and shares the score with the overlays.

![The page of the plugin, with invented teams](docs/page.png)

## Use it

1. *Prepare a series*: the two teams, their logos, and how many wins they need.
2. *Begin the series*. From there, the waiting screen of the overlays can show. The
   first match between the two teams also begins it.
3. Play, or watch. Each match counts two seconds after its end.

- **Teams are recognised by their players**, so they can change sides. The names can
  be left empty: the plugin asks who is who during the first match, then remembers the
  accounts, even if a name changes.
- **It asks when it is not sure**, such as for a substitute. The match counts once you
  answer, and you can answer during the match.
- **+1 and -1 correct the score**, for a forfeit or a match to play again. A match taken
  back stays in the list, and can count again.
- **A cancelled match does not count**, nor does a match that BakingCore did not see
  end. Add it with +1.
- With several PCs, it follows the main match of BakingCore.
- A team that already played is filled in when you type its name.

## With the other plugins

All are optional.

| Plugin | What it adds |
| --- | --- |
| Overlay editor | Shows the series, and the waiting screen between matches. Its screen and its countdown can be changed from this page |
| [Replays](https://github.com/Quillianne/baking-plugin-replays) | Boost used, average speed and possession, for each match and for the series |
| [Stream Deck](https://github.com/Quillianne/baking-plugin-stream-deck) | Keys for +1 and -1 of each team, and for the score |

The screen chosen by hand always wins. In automatic, the waiting screen is only asked
for while a series is under way.

## Read the series from your plugin

Add `"uses": { "baking.tournament": { "version": "1.0", "optional": true } }` to
`baking.json`, then:

```js
baking.watch("baking.tournament@1/series", (series) => {
  if (!series) return;
  const [first, second] = series.teams;
  console.log(`${first.name} ${first.wins} - ${second.wins} ${second.name}`);
});
```

- The teams keep their order for the whole series. `side` tells which one is blue (0)
  or orange (1) in the match under way.
- `matches` has the score and the numbers of each match, and `totals` their sum. What is
  not known is `null`, not zero.

[`contracts/tournament.json`](contracts/tournament.json) has the details.

## Work on it

You need Node.js 22.18 or later, and the `baking` tool of BakingCore.

```sh
npm ci
npm run build
baking dev . --scenario spectator
npm run check
BAKING=/path/to/baking npm test
```

| | |
| --- | --- |
| `src/follower.ts` | Follows the main match until its end |
| `src/teams.ts` | Finds which team is which side |
| `src/series.ts` | Counts the matches, and what the user corrects |
| `src/numbers.ts` | Adds up the numbers |
| `src/waiting.ts` | Asks for the waiting screen |
| `src/panel`, `web` | The page in the app |

Without `BAKING`, the tests with the app are skipped. `test/editor` stands in for the
overlay editor and Replays. **Nothing was tried yet with the real game.**

## Licence

GPL-3.0-or-later, see [LICENSE](LICENSE). The Barlow font has
[its own](web/licenses/barlow.txt).
