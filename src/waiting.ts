/** Asks the overlay editor for its waiting screen, for as long as the series lasts. */

import type { Screen } from "./contract.ts";

export class Waiting {
  readonly #ask: (screen: "waiting" | null) => Promise<unknown>;
  #wanted = false;
  /** The waiting screen was asked by this plugin, which has to take it back. */
  #asked = false;
  #screen: Screen | null = null;
  #busy = false;

  constructor(ask: (screen: "waiting" | null) => Promise<unknown>) {
    this.#ask = ask;
  }

  want(wanted: boolean): void {
    this.#wanted = wanted;
    void this.#sync();
  }

  /** What the editor shows, at each change. It forgets what was asked when it starts again. */
  onScreen(screen: Screen): void {
    this.#screen = screen;
    void this.#sync();
  }

  async release(): Promise<void> {
    this.#wanted = false;
    await this.#sync();
  }

  async #sync(): Promise<void> {
    if (this.#busy || !this.#screen) return;
    const { asked } = this.#screen;
    if (this.#wanted && asked === "waiting") this.#asked = true;
    // Another plugin may ask for something else, which is left alone.
    const next = this.#wanted && asked === null ? "waiting" : !this.#wanted && this.#asked ? null : undefined;
    if (next === undefined) return;
    this.#busy = true;
    try {
      if (next === "waiting" || asked === "waiting") {
        await this.#ask(next);
        // Until the editor says so itself.
        this.#screen = { ...this.#screen, asked: next };
      }
      this.#asked = next === "waiting";
    } catch {
      // Without the editor, or while it starts again, there is no screen to change.
      this.#screen = null;
    } finally {
      this.#busy = false;
    }
    if (this.#screen) await this.#sync();
  }
}
