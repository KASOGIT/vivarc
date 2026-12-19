// The README screenshots: sets each scene through CDP (real input only where Vivaldi needs it: typing, the drag), then
// captures the demo window at Retina size into $DEMO_DIR/stills. Run by `demo.sh stills` after a reset.
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { connect } from "./cdp.mjs";

const { evaluate, close } = await connect();
const out = `${process.env.DEMO_DIR}/stills`;
mkdirSync(out, { recursive: true });
const input = (cmds) => execFileSync(process.env.DEMO_INPUT, [cmds]);
const [X, Y, W, H] = process.env.DEMO_RECT.split(",");
const shot = (name) => {
  execFileSync("screencapture", ["-x", `-R${X},${Y},${W},${H}`, `${out}/${name}.png`]);
  execFileSync("sips", ["-Z", "1600", `${out}/${name}.png`], { stdio: "ignore" });
  console.log(name);
};
const run = (body) => evaluate(`(async()=>{const vm=window.__vm;const wait=(ms)=>new Promise((r)=>setTimeout(r,ms));
  const tab=async(part)=>(await chrome.tabs.query({})).find((t)=>(t.pendingUrl||t.url).includes(part));
  const dismiss=()=>document.body.dispatchEvent(new MouseEvent("mousedown",{bubbles:true}));${body};return "ok"})()`);

// Home in Ocean with Liquid glass, over the Vivaldi blog's artwork.
await run(`window.dispatchEvent(new CustomEvent("vm-open-theme"));await wait(500);
  [...document.querySelectorAll(".vm-theme-swatch")].find((e)=>e.title==="Ocean").click();await wait(300);dismiss();
  vm.settings.set("glass",true);vm.settings.set("glassOpacity",45);
  await chrome.tabs.update((await tab("vivaldi.com/blog")).id,{active:true});await wait(2500)`);
shot("sidebar");

await run(`window.dispatchEvent(new CustomEvent("vm-open-command-bar"));await wait(600)`);
input("type sp; wait 900");
shot("command-bar");
input("key 53; wait 600");

await run(`window.dispatchEvent(new CustomEvent("vm-open-settings"));await wait(900)`);
shot("settings");
await run(`document.querySelector(".vm-set-close")?.click();await wait(500)`);

await run(`window.dispatchEvent(new CustomEvent("vm-open-theme"));await wait(900)`);
shot("theme");
await run(`dismiss();await wait(500)`);

// A tab dragged onto the right half of the page.
const [dx, dy] = await evaluate(`(()=>{const e=[...document.querySelectorAll(".vm-row.vm-tab")].find((e)=>e.title.includes("wikipedia.org"));
  const b=e.getBoundingClientRect();return [Math.round(screenX+b.x+b.width/2),Math.round(screenY+b.y+b.height/2)]})()`);
input(`drag ${dx} ${dy} ${Number(X) + 1080} ${Number(Y) + 390} 700; wait 2500; move ${Number(X) + 160} ${Number(Y) + 640} 300; wait 600`);
shot("split");

// The Design space, with its own tint, compact rows and round corners.
await run(`vm.settings.set("density","compact");vm.settings.set("corners","round");
  [...document.querySelectorAll(".vm-space-pill")].find((e)=>e.title==="Design").click();await wait(1500);
  await chrome.tabs.update((await tab("dribbble.com")).id,{active:true});await wait(4000)`);
shot("spaces");
close();
