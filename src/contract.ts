/** What this plugin shares, and what it reads from others. See `contracts/tournament.json`. */

export const CONTRACT = "baking.tournament@1";
export const SCENES = "baking.scenes@1";
export const REPLAYS = "baking.replays@1";

/** Place of a team in the series, or 0 for blue and 1 for orange in a match. */
export type Two = 0 | 1;
export type Pair<T> = [T, T];

export const other = (one: Two): Two => (one === 0 ? 1 : 0);

export interface TeamSetup {
  name: string;
  logo: string | null;
  players: string[];
}

export interface Setup {
  event: string;
  stage: string;
  firstTo: number;
  next: string;
  betweenMatches: "numbers" | "countdown";
  teams: Pair<TeamSetup>;
}

export interface TeamNumbers {
  goals: number;
  shots: number;
  saves: number;
  assists: number;
  demos: number;
  boostUsed: number | null;
  possession: number | null;
}

export interface PlayerNumbers {
  name: string;
  team: Two;
  matches: number;
  score: number;
  goals: number;
  assists: number;
  saves: number;
  shots: number;
  demos: number;
  boostUsed: number | null;
  averageSpeed: number | null;
}

export interface Numbers {
  teams: Pair<TeamNumbers>;
  players: PlayerNumbers[];
}

export interface Series extends Omit<Setup, "teams"> {
  id: string;
  status: "ready" | "waiting" | "playing" | "over";
  winner: Two | null;
  matchPoint: Two[];
  teams: Pair<TeamSetup & { wins: number; side: Two | null }>;
  matches: {
    key: string | null;
    number: number;
    winner: Two;
    score: Pair<number> | null;
    numbers: Numbers | null;
  }[];
  totals: Numbers;
}

/** Only the user can tell which team is which in this match. */
export interface Question {
  key: string;
  /** It is still being played. */
  live: boolean;
  /** Its place in the series, if it counts. */
  number: number;
  /** The side that the question is about. */
  side: Two;
  /** Those of this side who are in neither team, or all of them if `mixed`. */
  players: string[];
  /** Players of both teams are together. */
  mixed: boolean;
}

export interface Row {
  key: string;
  /** Null when it does not count. */
  number: number | null;
  state: "counted" | "asked" | "ignored";
  byHand: boolean;
  winner: Two | null;
  /** In the order of the teams, or blue then orange while it is asked. */
  score: Pair<number> | null;
}

/** For the page. */
export interface Desk {
  rows: Row[];
  questions: Question[];
  /** Who plays now, by side. */
  present: Pair<string[]> | null;
  knownTeams: string[];
}

/** `baking.scenes@1/screen`: what the overlays show. */
export interface Screen {
  mode: "auto" | "waiting" | "paused" | "match";
  asked: "waiting" | "paused" | null;
  /** When the countdown ends. */
  until: number | null;
}

/** `baking.replays@1/figures`: what is measured during the main match. */
export interface Figures {
  key: string;
  seconds: number;
  players: { shortcut: number; boost: number | null; speed: number | null }[];
  /** Blue, then orange. */
  teams: { boost: number | null; possession: number | null }[];
}
