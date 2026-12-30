import { connect } from "@bakingcore/sdk";
import { CONTRACT, SCENES, other, type Desk, type Question, type Row, type Screen, type Series, type TeamSetup, type Two } from "../contract.ts";
import { button, clockText, create, drawLogo, fillFormats, find, readClock, showProblem } from "./page.ts";
import { SetupWindow } from "./setup.ts";
import { language, text, translate } from "./text.ts";

const MINUTE = 60_000;

document.documentElement.lang = language;
document.title = text.title;
translate(document);
find("#event").textContent = text.title;

const baking = await connect();
let series: Series | null = null;
let desk: Desk = { rows: [], questions: [], present: null, knownTeams: [] };
let screen: Screen | null = null;

const ask = <T>(name: string, input?: unknown) => baking.call<T>(`${CONTRACT}/${name}`, input);
function act(action: Promise<unknown>): void {
  action.catch((error: Error) => {
    baking.log.error(error.message);
    showProblem(text.failed);
  });
}

const setup = new SetupWindow({
  team: (name) => ask<TeamSetup | null>("team", { name }),
  save: async (changes, isNew) => {
    if (!isNew) return void (await ask("change", changes));
    // The match that was next is probably this one.
    await ask("prepare", { next: "", betweenMatches: series?.betweenMatches ?? "numbers", ...changes });
  },
});

/** Leaves alone what the user is writing. */
function setValue(field: HTMLInputElement | HTMLSelectElement, value: string): void {
  if (document.activeElement !== field) field.value = value;
}

function draw(): void {
  find("#empty").hidden = series !== null;
  find("#content").hidden = series === null;
  find("#board").hidden = series === null;
  find("#event").textContent = series?.event || text.title;
  find("#stage").textContent = series?.stage ?? "";
  setup.update(desk.knownTeams, desk.present);
  drawScreen();
  if (!series) return;

  const { teams, firstTo, status } = series;
  for (const place of [0, 1] as const) {
    const { name, logo, players, wins } = teams[place];
    const team = find(`#team-${place}`);
    drawLogo(find(".logo", team), name, logo);
    find("h2", team).textContent = name;
    find("p", team).textContent = players.join(", ") || text.noPlayers;
    find(`#wins-${place} strong`).textContent = String(wins);
    const [less, more] = [-1, 1].map((step) =>
      find<HTMLButtonElement>(`[data-team="${place}"][data-step="${step}"]`),
    );
    if (less) {
      less.disabled = wins === 0;
      less.ariaLabel = text.removeWin(name);
    }
    if (more) {
      more.disabled = status === "over";
      more.ariaLabel = text.addWin(name);
    }
  }
  setValue(find<HTMLSelectElement>("#first-to"), String(firstTo));
  const pips = Array.from({ length: firstTo * 2 - 1 }, (_, index) => {
    if (index < teams[0].wins) return create("i", "first");
    return create("i", index >= firstTo * 2 - 1 - teams[1].wins ? "second" : "");
  });
  find("#pips").replaceChildren(...pips);
  find("#status").textContent = statusText(series);
  const begin = find("#begin");
  begin.hidden = status !== "ready";
  begin.textContent = desk.rows.length > 0 ? text.goOn : text.begin;
  find("#stop").hidden = status !== "waiting" && status !== "playing";

  find("#questions").replaceChildren(...desk.questions.map((question) => drawQuestion(question, teams)));
  find("#rows").replaceChildren(...desk.rows.map((row) => drawRow(row, teams)));
  find("#no-rows").textContent = desk.rows.length > 0 ? "" : text.noMatches;
  find("#no-rows").hidden = desk.rows.length > 0;
  setValue(find<HTMLInputElement>("#next"), series.next);
  setValue(find<HTMLSelectElement>("#between"), series.betweenMatches);
}

function statusText({ status, winner, matchPoint, teams }: Series): string {
  if (winner !== null) return text.won(teams[winner].name);
  if (status === "ready") return desk.rows.length > 0 ? "" : text.ready;
  if (matchPoint.length === 2) return text.lastMatch;
  const [place] = matchPoint;
  if (place !== undefined) return text.matchPoint(teams[place].name);
  return status === "playing" ? text.playing : text.awaited;
}

function drawQuestion({ key, live, number, side, players, mixed }: Question, teams: Series["teams"]): HTMLElement {
  const card = create("section", "card question");
  const words = create("div");
  words.append(
    create("p", "", mixed ? text.mixed(number) : text.strangers(players, live, number)),
    create("p", "soft", text.whichTeam(players, live)),
  );
  const answers = create("div", "buttons");
  for (const place of [0, 1] as const) {
    const blue: Two = side === 0 ? place : other(place);
    answers.append(button(teams[place].name, () => act(ask("answer", { key, blue }))));
  }
  answers.append(button(text.dontCount, () => act(ask("answer", { key, blue: null }))));
  card.append(words, answers);
  return card;
}

function drawRow({ key, number, state, byHand, winner, score }: Row, teams: Series["teams"]): HTMLElement {
  const row = create("li", state);
  const last = create("div", "last");
  last.append(create("span", "tag", byHand ? text.byHand : text[state]));
  if (state === "ignored") last.append(button(text.count, () => act(ask("countAgain", { key }))));
  row.append(
    create("span", "soft", number === null ? text.match : text.matchNumber(number)),
    create("strong", "", score?.join(" \u2013 ") ?? ""),
    create("span", "", winner === null ? "" : teams[winner].name),
    last,
  );
  return row;
}

function drawScreen(): void {
  find("#screen").hidden = screen === null;
  find("#no-editor").hidden = screen !== null;
  find("#resume-label").hidden = screen === null;
  find("#countdown").hidden = screen === null;
  if (!screen) return;
  const { mode, asked, until } = screen;
  for (const choice of document.querySelectorAll<HTMLElement>("[data-mode]")) {
    choice.ariaPressed = String(choice.dataset.mode === mode);
  }
  const shown = mode !== "auto" ? mode : desk.present ? "match" : (asked ?? "match");
  find("#shown").textContent = text.shown[shown];
  const left = until === null ? 0 : until - Date.now();
  const isRunning = left > 0;
  find("#minutes").hidden = isRunning;
  find("#remaining").hidden = !isRunning;
  find("#remaining").textContent = clockText(left / 1000);
  find("#more").hidden = !isRunning;
  find("#launch").textContent = isRunning ? text.cancelCountdown : text.launch;
  find("#launch").classList.toggle("main", !isRunning);
}

const scenes = (name: string, input: unknown) => act(baking.call(`${SCENES}/${name}`, input));

for (const choice of document.querySelectorAll<HTMLElement>("[data-mode]")) {
  choice.onclick = () => scenes("chooseScreen", { screen: choice.dataset.mode });
}
for (const step of document.querySelectorAll<HTMLElement>("[data-step]")) {
  step.onclick = () => act(ask(step.dataset.step === "1" ? "addWin" : "removeWin", { team: Number(step.dataset.team) }));
}
for (const element of document.querySelectorAll<HTMLElement>("[data-new]")) {
  element.onclick = () => setup.open(series, true);
}
find("#edit").onclick = () => setup.open(series, false);
find("#begin").onclick = () => act(ask("begin"));
find("#stop").onclick = () => act(ask("stop"));
find("#launch").onclick = () => {
  if (screen?.until && screen.until > Date.now()) return scenes("setCountdown", { until: null });
  const seconds = readClock(find<HTMLInputElement>("#minutes").value);
  if (seconds === null) return showProblem(text.badTime);
  scenes("setCountdown", { until: Date.now() + seconds * 1000 });
};
find("#more").onclick = () => {
  if (screen?.until) scenes("setCountdown", { until: screen.until + MINUTE });
};
const formats = find<HTMLSelectElement>("#first-to");
fillFormats(formats);
formats.onchange = () => act(ask("change", { firstTo: Number(formats.value) }));
const next = find<HTMLInputElement>("#next");
next.placeholder = text.nextExample;
next.onchange = () => act(ask("change", { next: next.value.trim() }));
const between = find<HTMLSelectElement>("#between");
between.onchange = () => act(ask("change", { betweenMatches: between.value }));

baking.watch<Series | null>(`${CONTRACT}/series`, (value) => {
  series = value;
  draw();
});
baking.watch<Desk>(`${CONTRACT}/desk`, (value) => {
  desk = value;
  draw();
});
baking.watch<Screen>(`${SCENES}/screen`, (value) => {
  screen = value;
  drawScreen();
});
setInterval(drawScreen, 250);
