// The storyboard: drives the demo Vivaldi with real input while `demo.sh record` films it.
// Every target is looked up in the live UI right before it is clicked, so layout shifts (a new favorites row, the URL
// bar appearing) never send a click to the wrong place. Edit the STORY section to change the demo.
import { execFileSync } from "node:child_process";
import { connect } from "./cdp.mjs";

const bin = process.env.DEMO_INPUT;
const { evaluate, close } = await connect();
const input = (cmds) => execFileSync(bin, [cmds]);
const wait = (ms) => input(`wait ${ms}`);
const center = `const b=e.getBoundingClientRect();return [Math.round(screenX+b.x+b.width/2),Math.round(screenY+b.y+b.height/2)]`;
const at = async (selector, text = "") => {
  const p = await evaluate(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(selector)})]
    .find(e=>e.getBoundingClientRect().width&&(e.title||e.textContent||"").includes(${JSON.stringify(text)}));
    if(!e)return null;${center}})()`);
  if (!p) throw new Error(`not found: ${selector} ${text}`);
  return p;
};
const click = async (selector, text, ms = 600) => { const [x, y] = await at(selector, text); input(`click ${x} ${y} ${ms}`); };
const rclick = async (selector, text) => { const [x, y] = await at(selector, text); input(`rclick ${x} ${y}`); };
// A control in the Settings row whose text includes `label`.
const control = async (label, selector = "input", extra = "") => {
  const p = await evaluate(`(()=>{const row=[...document.querySelectorAll(".vm-set-row")].find(r=>r.textContent.includes(${JSON.stringify(label)}));
    const e=row&&row.querySelector(${JSON.stringify(selector)});if(!e)return null;${extra}${center}})()`);
  if (!p) throw new Error(`no setting ${label}`);
  return p;
};
const toggle = async (label, ms = 450) => { const [x, y] = await control(label); input(`click ${x} ${y} ${ms}`); };
// A choice setting is a native <select>: its menu opens on click, a letter picks the first matching option.
const choose = async (label, letter) => {
  const [x, y] = await control(label, "select");
  input(`click ${x} ${y} 450; wait 600; type ${letter}; wait 400; key 36; wait 900`);
};
// Drags a range setting's thumb from its value to `to`.
const slide = async (label, to, ms = 900) => {
  const thumb = (v) => `const b=e.getBoundingClientRect();const f=(${v}-e.min)/(e.max-e.min);return [Math.round(screenX+b.x+9+f*(b.width-18)),Math.round(screenY+b.y+b.height/2)]`;
  const from = await evaluate(`(()=>{const e=[...document.querySelectorAll(".vm-set-row")].find(r=>r.textContent.includes(${JSON.stringify(label)}))?.querySelector("input[type=range]");if(!e)return null;${thumb("e.value")}})()`);
  const dest = await evaluate(`(()=>{const e=[...document.querySelectorAll(".vm-set-row")].find(r=>r.textContent.includes(${JSON.stringify(label)}))?.querySelector("input[type=range]");if(!e)return null;${thumb(to)}})()`);
  if (!from || !dest) throw new Error(`no slider ${label}`);
  input(`drag ${from[0]} ${from[1]} ${dest[0]} ${dest[1]} ${ms}`);
};
// Key codes: 1 s, 17 t, 8 c, 36 return, 48 tab, 53 escape, 125 down.
const commandBar = (text) => input(`move 760 420 500; wait 200; key 17 cmd; wait 600; type ${text}; wait 700`);

// ---- STORY ----
wait(1000);
await rclick(".vm-row.vm-tab", "excalidraw"); wait(450);
await click(".vm-menu-item", "Add to Favorites", 350); wait(1300);

// A colour for this space: Violet, then Ocean.
await click(".vm-space .vm-act", "", 500); wait(700);
await click(".vm-theme-swatch", "Violet", 400); wait(900);
await click(".vm-theme-swatch", "Ocean", 300); wait(1100);
input("key 53; wait 500");

// Drag a tab onto the right half of the page: split view.
const [dx, dy] = await at(".vm-row.vm-tab", "wikipedia.org");
input(`drag ${dx} ${dy} 1180 470 900; wait 1800`);

commandBar("glass"); input("key 125; wait 300; key 36; wait 1000");
await toggle("Liquid glass", 500); wait(1000);
await slide("Glass opacity", 18, 800); wait(700);
await slide("Glass opacity", 80, 900); wait(700);
await slide("Glass opacity", 45, 500); wait(600);
await choose("Density", "c");
await choose("Corners", "r");
await click(".vm-set-close", "", 500); wait(800);

// Each space keeps its own colour; the tint cross-fades.
await click(".vm-space-pill", "Design", 500); wait(1500);
await click(".vm-space-pill", "Weekend", 400); wait(1500);
await click(".vm-space-pill", "Vivarc", 400); wait(1300);

commandBar("pin to r"); input("key 125; wait 400; key 36; wait 1500");

// Cmd+S hides the sidebar; the left edge brings it back over the page; Cmd+S pins it again. While the sidebar's URL
// field has focus Vivaldi keeps the hidden sidebar on screen, so blur it first (Escape would toggle tile ordering mode
// in a split view).
await evaluate("document.activeElement?.blur()");
input("key 1 cmd; wait 1300; move 104 420 700; wait 1600; move 760 420 600; wait 1100; key 1 cmd; wait 1500");
// ---- END ----
close();
