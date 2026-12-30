import { connect } from "@bakingcore/sdk";

const baking = await connect();
const screen = { mode: "auto", asked: null, until: null };
const share = () => baking.publish("baking.scenes@1/screen", screen);
const set = (name, change) =>
  baking.handle(`baking.scenes@1/${name}`, async (input) => {
    Object.assign(screen, change(input));
    await share();
  });
set("chooseScreen", (input) => ({ mode: input.screen }));
set("showScreen", (input) => ({ asked: input.screen }));
set("setCountdown", ({ until }) => ({ until }));
await share();

let key;
baking.game.onState(({ match }) => {
  if (!match || match.key === key) return;
  key = match.key;
  void baking.publish("baking.replays@1/figures", {
    key,
    seconds: 60,
    complete: true,
    players: match.players.map(({ shortcut, name, team }) => ({ shortcut, name, team, boost: 400, speed: 55 })),
    teams: [
      { boost: 1368, speed: 55, possession: 0.62, territory: 0.5 },
      { boost: 874, speed: 55, possession: 0.38, territory: 0.5 },
    ],
  });
}, { maxRate: 2 });
await baking.ready();
