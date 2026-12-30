/** The numbers of a match in the order of the teams, and their sum over a series. */

import { other, type Figures, type Numbers, type Pair, type PlayerNumbers, type TeamNumbers, type Two } from "./contract.ts";
import type { Ended } from "./follower.ts";

/** A match with what the Replays plugin measured, if it is there. */
export interface Measured extends Ended {
  figures: Figures | null;
}

const COUNTS = ["score", "goals", "assists", "saves", "shots", "demos"] as const;

/** A match, and the team that played in blue. */
export interface Placed {
  match: Measured;
  blue: Two;
}

export function numbersOf({ match, blue }: Placed): Numbers {
  const { figures } = match;
  const players = match.players.map(({ shortcut, name, side, stats }): PlayerNumbers => {
    const measured = figures?.players.find((player) => player.shortcut === shortcut);
    return {
      name,
      team: side === 0 ? blue : other(blue),
      matches: 1,
      ...stats,
      boostUsed: measured?.boost ?? null,
      averageSpeed: measured?.speed ?? null,
    };
  });
  const team = (place: Two): TeamNumbers => {
    const side = place === blue ? 0 : 1;
    const sum = (count: (typeof COUNTS)[number]) =>
      players.reduce((total, player) => total + (player.team === place ? player[count] : 0), 0);
    return {
      // Own goals have no scorer, so the players do not have them all.
      goals: match.score[side],
      shots: sum("shots"),
      saves: sum("saves"),
      assists: sum("assists"),
      demos: sum("demos"),
      boostUsed: figures?.teams[side]?.boost ?? null,
      possession: figures?.teams[side]?.possession ?? null,
    };
  };
  return { teams: [team(0), team(1)], players };
}

export function totalOf(matches: Placed[]): Numbers {
  const all = matches.map((placed) => ({
    numbers: numbersOf(placed),
    seconds: placed.match.figures?.seconds ?? 0,
    accounts: placed.match.players.map(({ id, name }) => id ?? name),
  }));
  const team = (place: Two): TeamNumbers => {
    const each = all.map(({ numbers }) => numbers.teams[place]);
    const sum = (count: "goals" | "shots" | "saves" | "assists" | "demos") =>
      each.reduce((total, numbers) => total + numbers[count], 0);
    return {
      goals: sum("goals"),
      shots: sum("shots"),
      saves: sum("saves"),
      assists: sum("assists"),
      demos: sum("demos"),
      boostUsed: sumOf(each.map(({ boostUsed }) => boostUsed)),
      possession: averageOf(
        all.map(({ numbers, seconds }) => [numbers.teams[place].possession, seconds]),
      ),
    };
  };

  /** By team and account, since a name can change between two matches. */
  const players = new Map<string, { sum: PlayerNumbers; boosts: (number | null)[]; speeds: Pair<number | null>[] }>();
  for (const { numbers, seconds, accounts } of all) {
    numbers.players.forEach((player, index) => {
      const key = `${player.team} ${accounts[index]}`;
      const known = players.get(key);
      const { sum, boosts, speeds } = known ?? { sum: { ...player }, boosts: [], speeds: [] };
      if (known) {
        sum.name = player.name;
        sum.matches++;
        for (const count of COUNTS) sum[count] += player[count];
      }
      boosts.push(player.boostUsed);
      speeds.push([player.averageSpeed, seconds]);
      players.set(key, { sum, boosts, speeds });
    });
  }
  return {
    teams: [team(0), team(1)],
    players: [...players.values()].map(({ sum, boosts, speeds }) => ({
      ...sum,
      boostUsed: sumOf(boosts),
      averageSpeed: averageOf(speeds),
    })),
  };
}

/** A sum without one of its matches would look like a small number. */
function sumOf(values: (number | null)[]): number | null {
  return values.length === 0 || values.includes(null)
    ? null
    : values.reduce<number>((total, value) => total + (value ?? 0), 0);
}

/** Of `[value, seconds]`. What is not known does not count. */
function averageOf(values: Pair<number | null>[]): number | null {
  let total = 0;
  let time = 0;
  for (const [value, seconds] of values) {
    if (value === null || !seconds) continue;
    total += value * seconds;
    time += seconds;
  }
  return time > 0 ? total / time : null;
}
