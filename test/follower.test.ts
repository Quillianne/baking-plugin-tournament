import assert from "node:assert/strict";
import { test } from "node:test";
import type { GameEvent, GameState, Match } from "@bakingcore/sdk";
import { Follower, SETTLE, type Ended } from "../src/follower.ts";

const stats = { score: 0, goals: 0, shots: 0, assists: 0, saves: 0, touches: 0, carTouches: 0, demos: 0 };

function state(change: Partial<Match>, blue = ["Comet"], orange = ["Falcon"]): GameState {
  const players = [blue, orange].flatMap((names, team) =>
    names.map((name, index) => ({
      shortcut: team * 10 + index,
      id: `Steam|${name.length}${team}${index}|0`,
      name,
      team,
      stats,
      loadout: [],
      car: { missing: "hidden" as const },
    })),
  );
  const teams = [0, 1].map((number) => ({ number, name: "", score: number, primaryColor: "", secondaryColor: "" }));
  const match = { key: "m", phase: "playing", savedReplay: null, winner: null, teams, players, ...change };
  return { connection: "connected", match: match as Match };
}

const ended = (winner: number | null): GameEvent => ({
  at: 0, matchKey: "m", inReplay: false, type: "matchEnded", data: { winner },
});

function follow(done?: string) {
  const told: Ended[] = [];
  return { told, follower: new Follower((match) => told.push(match), done) };
}

test("tells the end once, with the last numbers", () => {
  const { told, follower } = follow();
  follower.onState(state({}), 0);
  follower.onEvent(ended(1), 1000);
  follower.tick(1000 + SETTLE - 1);
  assert.equal(told.length, 0);
  follower.onState(state({ phase: "ended", winner: 1 }), 1500);
  follower.tick(1000 + SETTLE);
  follower.tick(9000);
  follower.onState({ connection: "connected", match: null }, 9000);
  assert.deepEqual(told.map(({ key, winner, score }) => [key, winner, score]), [["m", 1, [0, 1]]]);
  assert.equal(follower.playing, null);
});

test("does not wait when the match is left at once", () => {
  const { told, follower } = follow();
  follower.onState(state({}), 0);
  follower.onEvent(ended(0), 10);
  follower.onState({ connection: "connected", match: null }, 20);
  assert.equal(told.length, 1);
});

test("nothing to tell of replays, training, cancelled or known matches", () => {
  const cases: [Partial<Match>, string[], number | null, string?][] = [
    [{ savedReplay: { fileName: "", date: "" } }, ["Falcon"], 0],
    [{}, [], 0],
    [{}, ["Falcon"], null],
    [{}, ["Falcon"], 0, "m"],
  ];
  for (const [change, orange, winner, done] of cases) {
    const { told, follower } = follow(done);
    follower.onState(state(change, ["Comet"], orange), 0);
    follower.onEvent(ended(winner), 10);
    follower.tick(9000);
    assert.equal(told.length, 0);
  }
});

test("keeps who left during the match, not who left before it", () => {
  const { told, follower } = follow();
  follower.onState(state({ phase: "waiting" }, ["Visitor", "Comet"]), 0);
  assert.equal(follower.playing, null);
  follower.onState(state({ phase: "countdown" }, ["Comet", "Quasar"]), 1);
  assert.ok(follower.playing);
  follower.onState(state({ phase: "playing" }, ["Comet", "Quasar"]), 2);
  follower.onState(state({ phase: "countdown" }, ["Comet"]), 3);
  follower.onState(state({ phase: "ended", winner: 0 }, ["Comet"]), 4);
  follower.tick(9000);
  assert.deepEqual(told[0]?.players.map(({ name }) => name), ["Comet", "Quasar", "Falcon"]);
});
