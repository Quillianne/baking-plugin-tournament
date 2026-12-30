/** The window where a series is prepared, or changed. */

import type { Pair, Series, Setup, TeamSetup, Two } from "../contract.ts";
import { drawLogo, fillFormats, find, showProblem } from "./page.ts";
import { text, translate } from "./text.ts";

/** Enough for an overlay, and small enough to be shared at each change. */
const LOGO_SIZE = 256;

interface Outside {
  /** A team of an earlier series. */
  team(name: string): Promise<TeamSetup | null>;
  save(setup: Partial<Setup>, isNew: boolean): Promise<void>;
}

export class SetupWindow {
  readonly #outside: Outside;
  readonly #dialog = find<HTMLDialogElement>("#setup");
  readonly #form = find<HTMLFormElement>("#form");
  readonly #teams: Pair<TeamFields>;
  #isNew = true;

  constructor(outside: Outside) {
    this.#outside = outside;
    this.#teams = [new TeamFields(0, outside), new TeamFields(1, outside)];
    fillFormats(find("[name=firstTo]"));
    find("#cancel").onclick = () => this.#dialog.close();
    this.#form.onsubmit = (event) => {
      event.preventDefault();
      void this.#save();
    };
  }

  /** A new series begins with the teams of the one before. */
  open(series: Series | null, isNew: boolean): void {
    this.#isNew = isNew;
    find("#setup-title").textContent = isNew ? text.setupNew : text.setupEdit;
    find("#save").textContent = text.save;
    this.#field("event").value = series?.event ?? "";
    this.#field("stage").value = series?.stage ?? "";
    this.#field("firstTo").value = String(series?.firstTo ?? 3);
    for (const place of [0, 1] as const) {
      this.#teams[place].value = series?.teams[place] ?? { name: "", logo: null, players: [] };
    }
    this.#dialog.showModal();
  }

  update(knownTeams: string[], present: Pair<string[]> | null): void {
    find("#known").replaceChildren(...knownTeams.map((name) => new Option(name)));
    for (const team of this.#teams) team.present = present;
  }

  #field(name: "event" | "stage" | "firstTo"): HTMLInputElement {
    return this.#form.elements.namedItem(name) as HTMLInputElement;
  }

  async #save(): Promise<void> {
    const [first, second] = this.#teams;
    const teams: Pair<TeamSetup> = [first.value, second.value];
    if (teams[0].name.toLowerCase() === teams[1].name.toLowerCase()) return showProblem(text.sameNames);
    const setup: Partial<Setup> = {
      event: this.#field("event").value.trim(),
      stage: this.#field("stage").value.trim(),
      firstTo: Number(this.#field("firstTo").value),
      teams,
    };
    try {
      await this.#outside.save(setup, this.#isNew);
      this.#dialog.close();
    } catch {
      showProblem(text.failed);
    }
  }
}

class TeamFields {
  readonly #root: HTMLElement;
  #logo: string | null = null;
  #present: Pair<string[]> | null = null;

  constructor(place: Two, outside: Outside) {
    this.#root = find(`fieldset[data-team="${place}"]`);
    this.#root.append(find<HTMLTemplateElement>("#team-fields").content.cloneNode(true));
    translate(this.#root);
    find("legend", this.#root).textContent = place === 0 ? text.first : text.second;
    this.#name.oninput = () => this.#draw();
    this.#name.onchange = async () => {
      const known = await outside.team(this.#name.value.trim()).catch(() => null);
      if (known) this.value = known;
    };
    const file = find<HTMLInputElement>(".file", this.#root);
    file.onchange = async () => {
      const [picture] = file.files ?? [];
      file.value = "";
      if (!picture) return;
      try {
        this.#logo = await shrink(picture);
        this.#draw();
      } catch {
        showProblem(text.badLogo);
      }
    };
    find(".no-logo", this.#root).onclick = () => {
      this.#logo = null;
      this.#draw();
    };
    for (const side of [0, 1] as const) {
      find(`[data-side="${side}"]`, this.#root).onclick = () => {
        this.#players.value = this.#present?.[side].join("\n") ?? "";
      };
    }
  }

  get value(): TeamSetup {
    const players = this.#players.value.split("\n").map((name) => name.trim().slice(0, 60));
    return {
      name: this.#name.value.trim(),
      logo: this.#logo,
      players: [...new Set(players)].filter((name) => name !== "").slice(0, 20),
    };
  }

  set value({ name, logo, players }: TeamSetup) {
    this.#name.value = name;
    this.#logo = logo;
    this.#players.value = players.join("\n");
    this.#draw();
  }

  set present(present: Pair<string[]> | null) {
    this.#present = present;
    find(".present", this.#root).hidden = present === null;
  }

  get #name(): HTMLInputElement {
    return find(".name", this.#root);
  }

  get #players(): HTMLTextAreaElement {
    return find(".players", this.#root);
  }

  #draw(): void {
    drawLogo(find(".logo", this.#root), this.#name.value, this.#logo);
    find(".no-logo", this.#root).hidden = this.#logo === null;
  }
}

async function shrink(file: File): Promise<string> {
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
    // Some SVG files have no size of their own.
    const width = image.naturalWidth || LOGO_SIZE;
    const height = image.naturalHeight || LOGO_SIZE;
    const scale = LOGO_SIZE / Math.max(width, height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(Math.round(width * scale), 1);
    canvas.height = Math.max(Math.round(height * scale), 1);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no canvas");
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(image.src);
  }
}
