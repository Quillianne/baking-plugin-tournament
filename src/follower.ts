/** Follows the main match, and tells how it ended. */

import type { GameEvent, GameState, Match, PlayerStats } from "@bakingcore/sdk";
import type { Pair, Two } from "./contract.ts";

/** States and events come separately, so the last numbers can be a little late. */
export const SETTLE = 2_000;

export interface Player {
  shortcut: number;
  /** Null for bots, which all have the same account. */
  id: string | null;
  name: string;
  side: Two;
  stats: Pick<PlayerStats, "score" | "goals" | "assists" | "saves" | "shots" | "demos">;
}

/** A match, whatever the series. */
export interface Played {
  key: string;
  /** Goals of blue, then of orange. */
  score: Pair<number>;
  players: Player[];
}

export interface Ended extends Played {
  winner: Two;
}

interface Current extends Played {
  /** The first kick-off took place, so everyone chose a side. */
  begun: boolean;
  /** The countdown began. Before, players warm up. */
  counting: boolean;
  endedAt: number | null;
  winner: Two | null;
}

export class Follower {
  readonly #ended: (match: Ended) => void;
  #current: Current | null = null;
  /** The last match that ended or was not one, to never tell it twice. */
  #done: string | null;

  /** `done` is the last match told before the plugin was started again. */
  constructor(ended: (match: Ended) => void, done: string | null = null) {
    this.#ended = ended;
    this.#done = done;
  }

  /** The match on screen, from its first countdown until it is left. */
  get playing(): Played | null {
    const current = this.#current;
    if (!current?.counting) return null;
    // Free play and training have no opponents.
    const isMatch = [0, 1].every((side) => current.players.some((player) => player.side === side));
    return isMatch ? current : null;
  }

  onState({ match }: GameState, now: number): void {
    if (!match || match.savedReplay) return this.#leave();
    if (this.#current?.key !== match.key) {
      this.#leave();
      this.#current = {
        key: match.key,
        score: [0, 0],
        players: [],
        begun: false,
        counting: false,
        endedAt: null,
        winner: null,
      };
    }
    const current = this.#current;
    if (current) this.#read(current, match, now);
  }

  onEvent(event: GameEvent, now: number): void {
    const current = this.#current;
    if (event.type !== "matchEnded" || !current || event.matchKey !== current.key) return;
    current.endedAt ??= now;
    current.winner ??= sideOf(event.data.winner);
  }

  /** To call every second or so. */
  tick(now: number): void {
    const endedAt = this.#current?.endedAt ?? null;
    if (endedAt !== null && now - endedAt >= SETTLE) this.#tell();
  }

  #leave(): void {
    this.#tell();
    this.#current = null;
  }

  #tell(): void {
    const match = this.playing && this.#current;
    // Nobody wins a match that was cancelled.
    if (!match || match.endedAt === null || match.winner === null || match.key === this.#done) return;
    this.#done = match.key;
    const { key, score, players, winner } = match;
    this.#ended(structuredClone({ key, score, players, winner }));
  }

  #read(current: Current, match: Match, now: number): void {
    current.counting ||= match.phase !== "waiting";
    current.begun ||= match.phase !== "waiting" && match.phase !== "countdown";
    // Until the kick-off, only those who are there matter.
    if (!current.begun) current.players = [];
    for (const { number, score } of match.teams) {
      const side = sideOf(number);
      if (side !== null) current.score[side] = score;
    }
    for (const { shortcut, id: account, name, team, stats } of match.players) {
      const side = sideOf(team);
      if (side === null) continue;
      const id = accountOf(account);
      const { score, goals, assists, saves, shots, demos } = stats;
      const player = { shortcut, id, name, side, stats: { score, goals, assists, saves, shots, demos } };
      const known = current.players.findIndex((one) => one.id === id && one.name === name);
      if (known < 0) current.players.push(player);
      else current.players[known] = player;
    }
    if (match.phase === "ended" || match.phase === "podium") {
      current.endedAt ??= now;
      current.winner ??= sideOf(match.winner);
    }
  }
}

function sideOf(team: number | null): Two | null {
  return team === 0 || team === 1 ? team : null;
}

function accountOf(id: string): string | null {
  const [platform, uid] = id.split("|");
  return platform && uid && !/^0*$/.test(uid) ? id : null;
}
