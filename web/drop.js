// A place to choose a file or drop one. The browser's own file field is there, out of sight, so it still opens with the keyboard.
import { $, num } from "./lib.js";

const OR = "or drop it here";
export const dropbox = (id, label, accept, hint = "") => `<div class="filebox" data-drop="${id}"><label class="lead" for="${id}">${label}</label><div class="filepick"><input type="file" class="vh" id="${id}" accept="${accept}" aria-describedby="${id}-n${hint ? ` ${id}-h` : ""}"><label for="${id}" class="button small second">Choose file</label><span class="hint" id="${id}-n">${OR}</span></div>${hint ? `<p class="hint" id="${id}-h">${hint}</p>` : ""}</div>`;
/** Show which file was chosen, or none. */
export function chosen(id, name = "", bytes = 0) {
  const line = $(`#${id}-n`);
  line.textContent = name ? `${name}, ${size(bytes)}` : OR;
  line.classList.toggle("hint", !name);
  line.previousElementSibling.textContent = name ? "Choose another" : "Choose file";
}
/** `got(file)` runs when a file has been chosen either way. */
export function drops(id, got) {
  const input = $(`#${id}`), box = $(`[data-drop="${id}"]`);
  let deep = 0;
  const over = (on) => box.classList.toggle("over", on);
  input.onchange = () => {
    const f = input.files[0] || null;
    chosen(id, f?.name, f?.size);
    got(f);
  };
  box.ondragenter = (e) => (e.preventDefault(), deep++, over(true));
  box.ondragover = (e) => e.preventDefault();
  box.ondragleave = () => --deep || over(false);
  box.ondrop = (e) => {
    e.preventDefault();
    deep = 0;
    over(false);
    if (!e.dataTransfer.files.length) return;
    input.files = e.dataTransfer.files;
    input.onchange();
  };
}
export const size = (n) => (n < 1e6 ? `${num(Math.max(1, Math.round(n / 1e3)))} KB` : `${(n / 1e6).toFixed(1)} MB`);
