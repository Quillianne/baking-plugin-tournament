import assert from "node:assert/strict";
import { test } from "node:test";
import { Tally, prepare } from "../src/series.ts";
import { BRETZELS, CROISSANTS, figures, match, player, setup } from "./players.ts";

const begun = (...given: Parameters<typeof setup>) => {
  const tally = new Tally(prepare(setup(...given), "s"));
  tally.begin();
  return tally;
};

test("counts for the right team when they change sides", () => {
  const tally = begun();
  tally.finish(match("1", CROISSANTS, BRETZELS, 0, [4, 2]), null);
  tally.finish(match("2", BRETZELS, CROISSANTS, 0, [3, 1]), null);
  tally.finish(match("3", BRETZELS, CROISSANTS, 1, [3, 5]), null);
  assert.deepEqual(tally.wins, [2, 1]);
  const { matches, matchPoint, teams, status } = tally.series(null);
  assert.deepEqual(matches.map(({ score }) => score), [[4, 2], [1, 3], [5, 3]]);
  assert.deepEqual(matchPoint, [0]);
  assert.deepEqual(teams.map(({ side }) => side), [1, 0]);
  assert.equal(status, "waiting");
});

test("counts a match once, and none after the end or while put aside", () => {
  const tally = begun();
  tally.finish(match("1", CROISSANTS, BRETZELS, 0), null);
  tally.finish(match("1", CROISSANTS, BRETZELS, 0), null);
  tally.stop();
  tally.finish(match("2", CROISSANTS, BRETZELS, 0), null);
  assert.deepEqual(tally.wins, [1, 0]);
  tally.begin();
  tally.finish(match("3", CROISSANTS, BRETZELS, 0), null);
  tally.finish(match("4", CROISSANTS, BRETZELS, 0), null);
  tally.finish(match("5", CROISSANTS, BRETZELS, 1), null);
  assert.deepEqual(tally.wins, [3, 0]);
  assert.equal(tally.series(null).status, "over");
  assert.equal(tally.isUnderWay, false);
  assert.throws(() => tally.addWin(1));
});

test("asks about a substitute, then knows them", () => {
  const tally = begun();
  const blue = ["Falcon", "Ember", "Praline"];
  tally.finish(match("1", blue, CROISSANTS, 0, [3, 2]), null);
  assert.deepEqual(tally.wins, [0, 0]);
  assert.deepEqual(tally.questions(null), [
    { key: "1", live: false, number: 1, side: 0, players: ["Praline"], mixed: false },
  ]);
  tally.finish(match("2", CROISSANTS, blue, 0), null);
  assert.equal(tally.questions(null).length, 2);
  tally.answer("1", 1, null);
  // The answer also settles the second match.
  assert.deepEqual(tally.wins, [1, 1]);
  assert.deepEqual(tally.questions(null), []);
  assert.deepEqual(tally.series(null).matches[0]?.score, [2, 3]);
});

test("the answer is final, even against the other players", () => {
  const tally = begun();
  tally.finish(match("1", ["Falcon", "Praline"], ["Comet"], 0), null);
  tally.answer("1", 0, null);
  assert.deepEqual(tally.wins, [1, 0]);
  assert.deepEqual(tally.questions(null), []);
});

test("learns the players when none was given", () => {
  const tally = begun([[], []]);
  const first = match("1", CROISSANTS, BRETZELS, 0);
  assert.deepEqual(tally.questions(first)[0]?.players, CROISSANTS);
  tally.answer("1", 0, first);
  assert.deepEqual(tally.questions(first), []);
  tally.finish(first, null);
  tally.finish(match("2", BRETZELS, CROISSANTS, 0), null);
  assert.deepEqual(tally.wins, [1, 1]);
  assert.deepEqual(tally.series(null).teams[1].players, BRETZELS);
});

test("recognises an account that changed its name, and not a homonym", () => {
  const tally = begun([["Comet"], ["Falcon"]]);
  tally.finish(match("1", ["Comet"], ["Falcon"], 0), null);
  const renamed = match("2", ["x"], ["Falcon"], 0);
  renamed.players = [player("New name", 0, 0, "Steam|Comet|0"), player("Falcon", 1)];
  tally.finish(renamed, null);
  assert.deepEqual(tally.wins, [2, 0]);
  const homonym = match("3", ["x"], ["Falcon"], 0);
  homonym.players = [player("Comet", 0, 0, "Epic|someone|0"), player("Falcon", 1)];
  tally.finish(homonym, null);
  assert.deepEqual(tally.questions(null)[0]?.players, ["Comet"]);
});

test("a bot that replaces someone raises no question", () => {
  const tally = begun();
  const played = match("1", CROISSANTS, BRETZELS, 0);
  played.players.push(player("Sundown", 1, 20, null));
  tally.finish(played, null);
  assert.deepEqual(tally.wins, [1, 0]);
  assert.deepEqual(tally.series(null).teams[1].players, BRETZELS);
});

test("asks when players of both teams are together", () => {
  const tally = begun();
  tally.finish(match("1", ["Comet", "Falcon"], ["Quasar", "Ember"], 0), null);
  assert.equal(tally.questions(null)[0]?.mixed, true);
});

test("before the series begins, only a match between the two teams counts", () => {
  const tally = new Tally(prepare(setup(), "s"));
  const casual = match("1", ["Comet", "Someone"], ["Anyone", "Else"], 0);
  assert.equal(tally.see(casual), false);
  assert.deepEqual(tally.questions(casual), []);
  tally.finish(casual, null);
  assert.deepEqual(tally.rows(), []);
  assert.equal(tally.series(null).status, "ready");
  assert.equal(tally.see(match("2", BRETZELS, CROISSANTS, 0)), true);
  assert.equal(tally.series(null).status, "waiting");
});

test("corrections by hand can be undone", () => {
  const tally = begun();
  tally.finish(match("1", CROISSANTS, BRETZELS, 0), null);
  tally.addWin(1);
  assert.deepEqual(tally.wins, [1, 1]);
  tally.removeWin(1);
  tally.removeWin(0);
  assert.deepEqual(tally.wins, [0, 0]);
  assert.throws(() => tally.removeWin(0));
  assert.deepEqual(tally.rows().map(({ state }) => state), ["ignored"]);
  tally.countAgain("1");
  assert.deepEqual(tally.wins, [1, 0]);
});

test("a match left out stays out, live or not", () => {
  const tally = begun();
  const other = match("1", ["A"], ["B"], 0);
  tally.answer("1", null, other);
  assert.equal(tally.series(other).status, "waiting");
  tally.finish(other, null);
  assert.deepEqual(tally.rows()[0]?.state, "ignored");
  assert.deepEqual(tally.questions(null), []);
  tally.countAgain("1");
  assert.equal(tally.questions(null).length, 1);
});

test("adds up the numbers, with weights for averages", () => {
  const tally = begun();
  tally.finish(match("1", CROISSANTS, BRETZELS, 0, [4, 2]), figures("1", 300, 60, 0.6));
  tally.finish(match("2", CROISSANTS, BRETZELS, 1, [1, 2]), null);
  assert.equal(tally.series(null).totals.teams[0].boostUsed, null);
  assert.equal(tally.measure(figures("2", 100, 40, 0.2)), true);
  assert.equal(tally.measure(figures("2", 100, 40, 0.2)), false);
  const { totals } = tally.series(null);
  assert.equal(totals.teams[0].goals, 5);
  assert.equal(totals.teams[0].saves, 12);
  assert.equal(totals.teams[0].boostUsed, 1800);
  assert.equal(totals.teams[1].boostUsed, null);
  assert.equal(totals.teams[0].possession, 0.5);
  const comet = totals.players.find(({ name }) => name === "Comet");
  assert.deepEqual([comet?.matches, comet?.goals, comet?.boostUsed, comet?.averageSpeed], [2, 2, 1000, 55]);
});

test("keeps the accounts when the teams are changed", () => {
  const tally = begun();
  tally.finish(match("1", CROISSANTS, BRETZELS, 0), null);
  const { teams } = setup();
  tally.change({ firstTo: 1, teams: [{ ...teams[0], name: "Pains", players: ["Comet"] }, teams[1]] });
  assert.deepEqual(tally.saved.teams[0], { name: "Pains", logo: null, players: [{ name: "Comet", id: "Steam|Comet|0" }] });
  assert.equal(tally.winner, 0);
});
