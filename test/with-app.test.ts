/** The whole plugin, run by the real app against simulated matches. */

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Baking } from "@bakingcore/sdk";
import type { Desk, Screen, Series } from "../src/contract.ts";
import { setup } from "./players.ts";

const program = process.env.BAKING;
const options = { skip: program ? false : "set BAKING to the path of `baking`", timeout: 90_000 };
/** The SDK takes this for a page, which loads again when the app closes. */
Object.assign(globalThis, { location: { reload: () => {} } });
const folder = (path: string) => fileURLToPath(new URL(path, import.meta.url));

for (const withEditor of [true, false]) {
  test(`counts simulated matches ${withEditor ? "with" : "without"} the other plugins`, options, async (context) => {
    assert.ok(program);
    const home = await mkdtemp(join(tmpdir(), "tournament-"));
    const plugins = [folder(".."), ...(withEditor ? [folder("editor")] : [])];
    const app = spawn(
      program,
      ["dev", ...plugins, "--scenario", folder("short-match.json"), "--speed", "6", "--port", "4823"],
      { env: { ...process.env, HOME: home, USERPROFILE: home }, stdio: ["ignore", "pipe", "inherit"] },
    );
    context.after(async () => {
      if (app.exitCode === null) {
        app.kill("SIGINT");
        await once(app, "exit");
      }
      await rm(home, { recursive: true });
    });
    let output = "";
    let url: string | undefined;
    for await (const text of app.stdout.iterator({ destroyOnReturn: false })) {
      output += text;
      url = /Panel "Tournament": (\S+)/.exec(output)?.[1];
      if (url) break;
    }
    assert.ok(url, output);
    app.stdout.resume();
    const { host, hash } = new URL(url);
    const baking = await Baking.open(`ws://${host}/api`, hash.replace("#token=", ""));
    const until = <T>(item: string, suits: (value: T) => boolean) =>
      new Promise<T>((resolve) => {
        const stop = baking.watch<T>(item, (value) => {
          if (!suits(value)) return;
          stop();
          resolve(value);
        });
      });
    const call = (name: string, input?: unknown) => baking.call(`baking.tournament@1/${name}`, input);
    const series = (suits: (series: Series) => boolean) =>
      until<Series | null>("baking.tournament@1/series", (value) => value !== null && suits(value));

    // The simulated players, but one that nobody knows.
    await call("prepare", { ...setup([["Pretzel", "Strudel"], ["Croissant"]]), firstTo: 2 });
    await call("begin");
    if (withEditor) await until<Screen>("baking.scenes@1/screen", ({ asked }) => asked === "waiting");
    const { questions } = await until<Desk>("baking.tournament@1/desk", ({ questions }) => questions.length > 0);
    assert.deepEqual([questions[0]?.side, questions[0]?.players], [0, ["Brioche"]]);
    await call("answer", { key: questions[0]?.key, blue: 1 });

    const first = await series(({ matches }) => matches.length === 1 && (!withEditor || matches[0]?.numbers?.teams[1].boostUsed === 1368));
    assert.deepEqual([first?.matches[0]?.winner, first?.matches[0]?.score], [1, [0, 1]]);
    assert.equal(first?.matches[0]?.numbers?.players.length, 4);
    await call("pressKey", { key: "addFirst" });
    await series(({ teams }) => teams[0].wins === 1);

    const over = await series(({ status }) => status === "over");
    assert.deepEqual([over?.winner, over?.teams.map(({ wins }) => wins)], [1, [1, 2]]);
    if (withEditor) await until<Screen>("baking.scenes@1/screen", ({ asked }) => asked === null);
    await assert.rejects(call("pressKey", { key: "addFirst" }));
  });
}
