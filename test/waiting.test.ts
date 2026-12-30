import assert from "node:assert/strict";
import { test } from "node:test";
import type { Screen } from "../src/contract.ts";
import { Waiting } from "../src/waiting.ts";

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

function editor() {
  const asked: (string | null)[] = [];
  const waiting = new Waiting(async (screen) => void asked.push(screen));
  const says = (screen: Screen["asked"]) => {
    waiting.onScreen({ mode: "auto", asked: screen, until: null });
    return settle();
  };
  return { asked, waiting, says };
}

test("asks for the waiting screen during the series only", async () => {
  const { asked, waiting, says } = editor();
  waiting.want(true);
  await settle();
  assert.deepEqual(asked, []);
  await says(null);
  await says("waiting");
  waiting.want(true);
  await settle();
  assert.deepEqual(asked, ["waiting"]);
  // The editor started again.
  await says(null);
  assert.deepEqual(asked, ["waiting", "waiting"]);
  waiting.want(false);
  await settle();
  assert.deepEqual(asked, ["waiting", "waiting", null]);
});

test("leaves alone what another plugin asked", async () => {
  const { asked, waiting, says } = editor();
  await says("waiting");
  waiting.want(false);
  await says("paused");
  waiting.want(true);
  await settle();
  waiting.want(false);
  await settle();
  assert.deepEqual(asked, []);
});
