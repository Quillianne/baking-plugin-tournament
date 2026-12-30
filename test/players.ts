import type { Figures, Pair, Setup, Two } from "../src/contract.ts";
import type { Ended, Player } from "../src/follower.ts";

export const CROISSANTS = ["Comet", "Quasar", "Nimbus"];
export const BRETZELS = ["Falcon", "Ember", "Rocketeer"];

export const setup = (players: Pair<string[]> = [CROISSANTS, BRETZELS]): Setup => ({
  event: "Bakery Cup",
  stage: "",
  firstTo: 3,
  next: "",
  betweenMatches: "numbers",
  teams: [
    { name: "Croissants", logo: null, players: players[0] },
    { name: "Bretzels", logo: null, players: players[1] },
  ],
});

export function player(name: string, side: Two, shortcut = 0, id: string | null = `Steam|${name}|0`): Player {
  return { shortcut, id, name, side, stats: { score: 100, goals: 1, assists: 0, saves: 2, shots: 3, demos: 0 } };
}

export function match(key: string, blue: string[], orange: string[], winner: Two, score: Pair<number> = [2, 1]): Ended {
  const players = [
    ...blue.map((name, index) => player(name, 0, index)),
    ...orange.map((name, index) => player(name, 1, index + 10)),
  ];
  return { key, score, winner, players };
}

export const figures = (key: string, seconds: number, speed: number, possession: number): Figures => ({
  key,
  seconds,
  players: [{ shortcut: 0, boost: 500, speed }],
  teams: [
    { boost: 900, possession },
    { boost: null, possession: 1 - possession },
  ],
});
