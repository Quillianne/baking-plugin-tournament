/** The series: what the user prepared, and the matches that were played. */

import { other, type Figures, type Pair, type Question, type Row, type Series, type Setup, type TeamSetup, type Two } from "./contract.ts";
import type { Ended, Played } from "./follower.ts";
import { numbersOf, totalOf, type Measured, type Placed } from "./numbers.ts";
import { learn, recognise, type Member, type Rosters, type Verdict } from "./teams.ts";

interface Entry {
  key: string;
  /** Null for a win added by hand. */
  match: Measured | null;
  /** The team that won, for a win added by hand. */
  winner: Two | null;
  /** The team that played in blue, once known. */
  blue: Two | null;
  /** The user does not want it to count. */
  ignored: boolean;
}

/** What is kept between two launches. */
export interface Saved extends Omit<Setup, "teams"> {
  id: string;
  teams: Pair<{ name: string; logo: string | null; players: Member[] }>;
  progress: "ready" | "begun" | "stopped";
  entries: Entry[];
  /** What the user said of the match being played: the blue team, or null to leave it out. */
  said: { key: string; blue: Two | null } | null;
}

export function prepare(setup: Setup, id: string): Saved {
  const [first, second] = setup.teams;
  return {
    ...setup,
    id,
    teams: [withMembers(first, []), withMembers(second, [])],
    progress: "ready",
    entries: [],
    said: null,
  };
}

/** Keeps the accounts of the players that stay. */
function withMembers({ name, logo, players }: TeamSetup, before: Member[]) {
  const members = players.map(
    (player) => before.find((member) => member.name === player) ?? { name: player, id: null },
  );
  return { name, logo, players: members };
}

const winnerOf = ({ match, winner, blue }: Entry): Two | null =>
  match === null ? winner : blue === null ? null : match.winner === 0 ? blue : other(blue);

const counts = (entry: Entry) => !entry.ignored && winnerOf(entry) !== null;

export class Tally {
  readonly saved: Saved;

  constructor(saved: Saved) {
    this.saved = saved;
  }

  get #rosters(): Rosters {
    const [first, second] = this.saved.teams;
    return [first.players, second.players];
  }

  get wins(): Pair<number> {
    const won = (team: Two) =>
      this.saved.entries.filter((entry) => counts(entry) && winnerOf(entry) === team).length;
    return [won(0), won(1)];
  }

  get winner(): Two | null {
    const [first, second] = this.wins;
    if (Math.max(first, second) < this.saved.firstTo) return null;
    return first > second ? 0 : 1;
  }

  /** Matches are awaited or played, until a team wins. */
  get isUnderWay(): boolean {
    return this.saved.progress === "begun" && this.winner === null;
  }

  change({ teams, ...rest }: Partial<Setup>): void {
    Object.assign(this.saved, rest);
    if (teams) {
      const [first, second] = this.#rosters;
      this.saved.teams = [withMembers(teams[0], first), withMembers(teams[1], second)];
      this.#settle();
    }
  }

  begin(): void {
    this.saved.progress = "begun";
  }

  stop(): void {
    this.saved.progress = "stopped";
  }

  addWin(team: Two): void {
    if (this.winner !== null) throw new Error("the series is over");
    const key = `by hand ${crypto.randomUUID()}`;
    this.saved.entries.push({ key, match: null, winner: team, blue: null, ignored: false });
  }

  removeWin(team: Two): void {
    const { entries } = this.saved;
    const entry = entries.findLast((entry) => counts(entry) && winnerOf(entry) === team);
    if (!entry) throw new Error("this team has no win");
    if (entry.match) entry.ignored = true;
    else entries.splice(entries.indexOf(entry), 1);
  }

  /** Looks at the match on screen. Says whether something changed. */
  see(match: Played | null): boolean {
    if (!match || this.saved.progress !== "ready") return false;
    if (this.#verdict(match).blue === null) return false;
    this.begin();
    return true;
  }

  finish(match: Ended, figures: Figures | null): void {
    const { entries, progress, said } = this.saved;
    if (progress === "stopped" || this.winner !== null) return;
    if (entries.some(({ key }) => key === match.key)) return;
    const verdict = this.#verdict(match);
    if (progress === "ready" && verdict.blue === null && !verdict.related) return;
    this.begin();
    const entry: Entry = { key: match.key, match: { ...match, figures: null }, winner: null, blue: null, ignored: false };
    entries.push(entry);
    if (said?.key === match.key) {
      entry.blue = said.blue;
      entry.ignored = said.blue === null;
      this.saved.said = null;
    }
    this.#settle();
    if (figures) this.measure(figures);
  }

  /** Says whether something changed. */
  measure(figures: Figures): boolean {
    const match = this.saved.entries.find(({ key }) => key === figures.key)?.match;
    if (!match || JSON.stringify(match.figures) === JSON.stringify(figures)) return false;
    match.figures = figures;
    return true;
  }

  answer(key: string, blue: Two | null, playing: Played | null): void {
    const entry = this.saved.entries.find((entry) => entry.key === key);
    if (entry?.match) {
      entry.ignored = blue === null;
      entry.blue = blue ?? entry.blue;
      if (blue !== null) this.#learn(entry.match, blue);
    } else if (playing?.key === key) {
      this.saved.said = { key, blue };
      if (blue !== null) this.#learn(playing, blue);
    } else {
      throw new Error("this match is no longer there");
    }
    this.#settle();
  }

  /** Asks again if nobody knows who played. */
  countAgain(key: string): void {
    const entry = this.saved.entries.find((entry) => entry.key === key);
    if (!entry) throw new Error("this match is no longer there");
    entry.ignored = false;
    this.#settle();
  }

  questions(playing: Played | null): Question[] {
    const asked = this.saved.entries.filter((entry) => !entry.ignored && winnerOf(entry) === null);
    const before = this.saved.entries.filter((entry) => !entry.ignored);
    const questions = asked.flatMap(({ key, match }) =>
      match ? this.#question(match, false, before.findIndex((entry) => entry.key === key) + 1) : [],
    );
    const isNew = playing && !this.saved.entries.some(({ key }) => key === playing.key);
    if (isNew && this.isUnderWay) questions.push(...this.#question(playing, true, before.length + 1));
    return questions;
  }

  rows(): Row[] {
    let number = 0;
    return this.saved.entries.map((entry) => {
      const { key, match, blue, ignored } = entry;
      return {
        key,
        number: ignored ? null : ++number,
        state: ignored ? "ignored" : counts(entry) ? "counted" : "asked",
        byHand: match === null,
        winner: winnerOf(entry),
        score: match && scoreOf(match, blue ?? 0),
      };
    });
  }

  series(playing: Played | null): Series {
    const { id, event, stage, firstTo, next, betweenMatches, teams, entries, progress, said } = this.saved;
    const { wins, winner } = this;
    const counted = entries.filter(counts);
    const verdict = playing && this.#verdict(playing);
    const leftOut =
      playing !== null &&
      ((said?.key === playing.key && said.blue === null) ||
        entries.some(({ key, ignored }) => key === playing.key && ignored));
    const isPlaying = playing !== null && !leftOut;
    const last = counted.findLast(({ blue }) => blue !== null)?.blue ?? null;
    const blue = isPlaying && verdict && winner === null ? verdict.blue : last;
    const team = (place: Two) => {
      const { name, logo, players } = teams[place];
      const side: Two | null = blue === null ? null : blue === place ? 0 : 1;
      return { name, logo, players: players.map(({ name }) => name), wins: wins[place], side };
    };
    return {
      id,
      event,
      stage,
      firstTo,
      status: winner !== null ? "over" : progress !== "begun" ? "ready" : isPlaying ? "playing" : "waiting",
      winner,
      matchPoint: winner !== null ? [] : ([0, 1] as const).filter((place) => wins[place] === firstTo - 1),
      teams: [team(0), team(1)],
      matches: counted.map((entry, index) => ({
        key: entry.match && entry.key,
        number: index + 1,
        // Those that count have a winner.
        winner: winnerOf(entry) ?? 0,
        score: entry.match && scoreOf(entry.match, entry.blue ?? 0),
        numbers: entry.match && entry.blue !== null ? numbersOf({ match: entry.match, blue: entry.blue }) : null,
      })),
      totals: totalOf(
        counted.flatMap(({ match, blue }): Placed[] => (match && blue !== null ? [{ match, blue }] : [])),
      ),
      next,
      betweenMatches,
    };
  }

  #verdict(match: Played): Verdict {
    const entry = this.saved.entries.find(({ key }) => key === match.key);
    const said = this.saved.said?.key === match.key ? this.saved.said.blue : null;
    const blue = entry?.blue ?? said;
    return blue === null ? recognise(this.#rosters, match.players) : { blue };
  }

  #question(match: Played, live: boolean, number: number): Question[] {
    if (live && this.saved.said?.key === match.key) return [];
    const verdict = this.#verdict(match);
    if (verdict.blue !== null) return [];
    const { side, players, mixed } = verdict;
    return [{ key: match.key, live, number, side, players, mixed }];
  }

  /** What was learnt may answer the matches that were waiting. */
  #settle(): void {
    for (const entry of this.saved.entries) {
      if (!entry.match || entry.ignored || entry.blue !== null) continue;
      const { blue } = recognise(this.#rosters, entry.match.players);
      if (blue === null) continue;
      entry.blue = blue;
      this.#learn(entry.match, blue);
    }
  }

  #learn(match: Played, blue: Two): void {
    const [first, second] = learn(this.#rosters, match.players, blue);
    this.saved.teams[0].players = first;
    this.saved.teams[1].players = second;
  }
}

function scoreOf({ score: [blue, orange] }: Played, blueTeam: Two): Pair<number> {
  return blueTeam === 0 ? [blue, orange] : [orange, blue];
}
