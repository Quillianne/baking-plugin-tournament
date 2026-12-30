import { connect } from "@bakingcore/sdk";
import { CONTRACT, REPLAYS, SCENES, type Desk, type Figures, type Screen, type Setup, type TeamSetup, type Two } from "./contract.ts";
import { Follower } from "./follower.ts";
import { actionOf, keysOf } from "./keys.ts";
import { Tally, prepare, type Saved } from "./series.ts";
import { Waiting } from "./waiting.ts";

const TICK = 500;
/** Teams that can be found again by their name. */
const MOST_TEAMS = 100;

const baking = await connect();
const report = (error: Error) => baking.log.error(error.message);

const saved = await baking.storage.get<Saved>("series");
let tally = saved && new Tally(saved);
/** The most recent last. */
let teams = (await baking.storage.get<TeamSetup[]>("teams")) ?? [];
let figures: Figures | null = null;

const follower = new Follower(
  (match) => {
    void baking.storage.set("lastMatch", match.key).catch(report);
    if (!tally) return;
    tally.finish(match, figures?.key === match.key ? figures : null);
    keep();
  },
  await baking.storage.get<string>("lastMatch"),
);
const waiting = new Waiting((screen) => baking.call(`${SCENES}/showScreen`, { screen }));

/** Shares what changed, and only that. */
const shared = new Map<string, string>();
function share(item: string, value: unknown): void {
  const text = JSON.stringify(value);
  if (shared.get(item) === text) return;
  shared.set(item, text);
  baking.publish(`${CONTRACT}/${item}`, value).catch(report);
}

function show(): void {
  const { playing } = follower;
  const series = tally?.series(playing) ?? null;
  const names = (side: Two) =>
    playing?.players.filter((player) => player.side === side).map(({ name }) => name) ?? [];
  const desk: Desk = {
    rows: tally?.rows() ?? [],
    questions: tally?.questions(playing) ?? [],
    present: playing && [names(0), names(1)],
    knownTeams: teams.map(({ name }) => name).reverse(),
  };
  share("series", series);
  share("desk", desk);
  share("keys", keysOf(series));
  waiting.want(tally?.isUnderWay ?? false);
}

function keep(): void {
  if (tally) {
    const { teams: current } = tally.saved;
    for (const { name, logo, players } of current) {
      teams = teams.filter((team) => team.name !== name);
      teams.push({ name, logo, players: players.map(({ name }) => name) });
    }
    teams = teams.slice(-MOST_TEAMS);
    void baking.storage.set("series", tally.saved).catch(report);
    void baking.storage.set("teams", teams).catch(report);
  }
  show();
}

function theSeries(): Tally {
  if (!tally) throw new Error("no series is prepared");
  return tally;
}

function handle<Input>(name: string, action: (input: Input) => void): void {
  baking.handle<Input>(`${CONTRACT}/${name}`, (input) => {
    action(input);
    keep();
  });
}

handle<Setup>("prepare", (setup) => {
  tally = new Tally(prepare(setup, crypto.randomUUID()));
});
handle<Partial<Setup>>("change", (setup) => theSeries().change(setup));
handle("begin", () => theSeries().begin());
handle("stop", () => theSeries().stop());
handle<{ team: Two }>("addWin", ({ team }) => theSeries().addWin(team));
handle<{ team: Two }>("removeWin", ({ team }) => theSeries().removeWin(team));
handle<{ key: string; blue: Two | null }>("answer", ({ key, blue }) =>
  theSeries().answer(key, blue, follower.playing),
);
handle<{ key: string }>("countAgain", ({ key }) => theSeries().countAgain(key));
handle<{ key: string }>("pressKey", ({ key }) => {
  const { team, step } = actionOf(key);
  if (step > 0) theSeries().addWin(team);
  else theSeries().removeWin(team);
});
baking.handle<{ name: string }>(`${CONTRACT}/team`, ({ name }) => teams.find((team) => team.name === name) ?? null);

function look(): void {
  if (tally?.see(follower.playing)) keep();
  else show();
}

show();
baking.watch<Screen>(`${SCENES}/screen`, (screen) => waiting.onScreen(screen));
baking.watch<Figures | null>(`${REPLAYS}/figures`, (next) => {
  figures = next;
  if (next && tally?.measure(next)) keep();
});
baking.game.onState((state) => {
  follower.onState(state, Date.now());
  look();
}, { maxRate: 4 });
baking.game.onEvent((event) => follower.onEvent(event, Date.now()));
setInterval(() => follower.tick(Date.now()), TICK);
baking.onStop(() => waiting.release());
await baking.ready();
