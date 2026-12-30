/** Small helpers on the page. */

import { text } from "./text.ts";

export function find<T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`the page has no ${selector}`);
  return element;
}

export function create<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  content = "",
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = content;
  return element;
}

export function button(content: string, action: () => void): HTMLButtonElement {
  const element = create("button", "", content);
  element.onclick = action;
  return element;
}

export function clockText(seconds: number): string {
  const whole = Math.max(Math.ceil(seconds), 0);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** Seconds of `5:00`, or of `5` for minutes. */
export function readClock(written: string): number | null {
  const [, minutes, seconds = "0"] = /^\s*(\d{1,3})(?:[:.](\d{1,2}))?\s*$/.exec(written) ?? [];
  if (minutes === undefined) return null;
  const total = Number(minutes) * 60 + Number(seconds);
  return total > 0 ? total : null;
}

/** The picture, or the first letter of the name. */
export function drawLogo(element: HTMLElement, name: string, logo: string | null): void {
  element.classList.toggle("picture", logo !== null);
  element.style.backgroundImage = logo ? `url("${logo}")` : "";
  element.textContent = logo ? "" : ([...name.trim()][0] ?? "").toUpperCase();
}

export function fillFormats(select: HTMLSelectElement): void {
  for (let wins = 1; wins <= 10; wins++) select.append(new Option(text.firstTo(wins), String(wins)));
}

let hiding = 0;
export function showProblem(problem: string): void {
  find("#problem").textContent = problem;
  clearTimeout(hiding);
  hiding = window.setTimeout(() => (find("#problem").textContent = ""), 6_000);
}
