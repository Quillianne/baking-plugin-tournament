/** The keys for the Stream Deck plugin, whose contract explains what each one can show. */

import type { Pair, Series, Two } from "./contract.ts";

const KEYS = {
  addFirst: { team: 0, step: 1 },
  removeFirst: { team: 0, step: -1 },
  addSecond: { team: 1, step: 1 },
  removeSecond: { team: 1, step: -1 },
} as const;

const COLORS: Pair<string> = ["#1873ff", "#ff7a1a"];

export function keysOf(series: Series | null) {
  const step = (name: keyof typeof KEYS) => {
    if (!series) return null;
    const { team, step } = KEYS[name];
    const { name: title, wins, side } = series.teams[team];
    return {
      title,
      subtitle: step > 0 ? "+1" : "\u22121",
      ...(side !== null && { color: COLORS[side] }),
      disabled: step > 0 ? series.status === "over" : wins === 0,
    };
  };
  const score = series && {
    title: series.teams.map(({ wins }) => wins).join(" - "),
    subtitle: { en: `First to ${series.firstTo}`, fr: `Premier à ${series.firstTo}` },
  };
  return {
    score,
    addFirst: step("addFirst"),
    removeFirst: step("removeFirst"),
    addSecond: step("addSecond"),
    removeSecond: step("removeSecond"),
  };
}

/** What a key does. */
export function actionOf(key: string): { team: Two; step: 1 | -1 } {
  if (!Object.hasOwn(KEYS, key)) throw new Error(`there is no key ${key}`);
  return KEYS[key as keyof typeof KEYS];
}
