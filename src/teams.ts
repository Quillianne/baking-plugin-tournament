/** Tells which team of the series is which side of a match, from the players. */

import { other, type Pair, type Two } from "./contract.ts";
import type { Player } from "./follower.ts";

/** Someone of a team. The user gives the name, and the first match the account. */
export interface Member {
  name: string;
  id: string | null;
}

export type Rosters = Pair<Member[]>;

export type Verdict =
  /** The team that plays in blue. */
  | { blue: Two }
  | { blue: null; side: Two; players: string[]; mixed: boolean; related: boolean };

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function isMember({ name, id }: Member, player: Player): boolean {
  return id !== null && player.id !== null ? id === player.id : sameName(name, player.name);
}

/** The only team that has this player, `null` for none, `both` when that tells nothing. */
function teamOf(rosters: Rosters, player: Player): Two | "both" | null {
  const [first, second] = rosters.map((team) => team.some((member) => isMember(member, player)));
  if (first && second) return "both";
  return first ? 0 : second ? 1 : null;
}

export function recognise(rosters: Rosters, players: Player[]): Verdict {
  /** Players who say that blue is the first team, or the second one. */
  const votes: Pair<number> = [0, 0];
  const sides = new Set<Two>();
  const strangers: Player[] = [];
  for (const player of players) {
    const team = teamOf(rosters, player);
    if (team === 0 || team === 1) {
      votes[player.side === 0 ? team : other(team)]++;
      sides.add(player.side);
    } else if (team === null && player.id !== null) {
      // A bot only takes the place of someone who left.
      strangers.push(player);
    }
  }
  const mixed = votes[0] > 0 && votes[1] > 0;
  const known = votes[0] + votes[1] > 0;
  if (known && !mixed && strangers.length === 0) return { blue: votes[0] > 0 ? 0 : 1 };

  const side = mixed ? 0 : (strangers[0]?.side ?? 0);
  const asked = mixed || strangers.length === 0 ? players : strangers;
  return {
    blue: null,
    side,
    players: asked.filter((player) => player.side === side).map(({ name }) => name),
    mixed,
    related: sides.size === 2,
  };
}

/** Once the sides are certain, those who played are part of their team. */
export function learn(rosters: Rosters, players: Player[], blue: Two): Rosters {
  const next = rosters.map((team) => team.map((member) => ({ ...member }))) as Rosters;
  for (const player of players) {
    const team = next[player.side === 0 ? blue : other(blue)];
    const member = team.find((member) => isMember(member, player));
    if (member) member.id ??= player.id;
    else if (teamOf(next, player) === null && belongs(player, players)) {
      team.push({ name: player.name, id: player.id });
    }
  }
  return next;
}

/** Bots only count as members of a team that has nobody else. */
function belongs(player: Player, players: Player[]): boolean {
  return player.id !== null || !players.some(({ side, id }) => side === player.side && id !== null);
}
