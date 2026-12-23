// The card's presence and heating / cooling indicators: a dot with text, or icons alone.
// Run: node --test "tests/frontend/*.test.mjs"   (needs Playwright with Chromium)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const CARD = readFileSync(new URL("../../custom_components/magnolia_thermostat/frontend/magnolia-thermostat-card.js", import.meta.url), "utf8");
// Set SHOTS=<dir> to save screenshots; with @mdi/js in NODE_PATH they have the real icons.
const SHOTS = process.env.SHOTS;
let mdi = {};
if (SHOTS) try { mdi = require("@mdi/js"); } catch (_) { /* blank icons */ }
const ICONS = Object.fromEntries([...new Set(CARD.match(/mdi:[a-z0-9-]+/g))]
  .map(n => [n, mdi["mdi" + n.slice(4).replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase())]]).filter(([, d]) => d));
const GREY = "rgb(158, 158, 158)", RED = "rgb(255, 23, 68)";

async function withPage(run) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport:{ width:420, height:320 }, deviceScaleFactor: SHOTS ? 2 : 1 });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.setContent("<!DOCTYPE html><html><body style='margin:0;background:#111;font-family:Roboto,sans-serif;--primary-text-color:#e1e1e1;--secondary-text-color:#9b9b9b'></body></html>");
    await page.evaluate((icons) => {
      customElements.define("ha-icon", class extends HTMLElement {
        static observedAttributes = ["icon"];
        constructor(){ super(); this.attachShadow({ mode:"open" }); }
        attributeChangedCallback(){ this.shadowRoot.innerHTML = `<style>:host{display:inline-block;width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px)}svg{display:block}</style><svg viewBox="0 0 24 24" fill="currentColor"><path d="${icons[this.getAttribute("icon")] || ""}"/></svg>`; }
      });
      customElements.define("ha-card", class extends HTMLElement {
        constructor(){ super(); this.attachShadow({ mode:"open" }).innerHTML = "<style>:host{display:block;background:#1c1c1c}</style><slot></slot>"; }
      });
    }, ICONS);
    await page.addScriptTag({ content: CARD });
    const show = (presence, config = {}, attrs = {}, mode = "heat") => page.evaluate(({ presence, config, attrs, mode }) => {
      document.querySelector("magnolia-thermostat-card")?.remove();
      const el = document.createElement("magnolia-thermostat-card");
      el.setConfig({ entity:"climate.room", view:"icons", name:"Bedroom", entities:{ presence:"binary_sensor.presence" }, ...config });
      document.body.appendChild(el);
      const s = (entity_id, state, attributes) => ({ entity_id, state, attributes, last_updated:"1" });
      el.hass = { themes:{}, formatEntityState: x => x.state, locale:{}, callService: async () => {}, states:{
        "climate.room": s("climate.room", mode, { temperature:25, current_temperature:23.6, hvac_modes:["heat", "off"], hvac_action:"heating", min_temp:5, max_temp:35, ...attrs }),
        "binary_sensor.presence": s("binary_sensor.presence", presence, {}),
      } };
    }, { presence, config, attrs, mode });
    const pres = page.locator("magnolia-thermostat-card").locator(".pres");
    const icon = () => pres.locator("ha-icon").evaluate(e => { const c = getComputedStyle(e); return { color:c.color, animation:c.animationName }; });
    const main = page.locator("magnolia-thermostat-card").locator(".main");
    const state = (cls) => main.locator(cls).evaluate(e => { const c = getComputedStyle(e); return c.display === "none" ? "hidden" : `${c.color} ${c.animationName}`; });
    const shot = async (name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive:true }); await page.waitForTimeout(900); await page.screenshot({ path:`${SHOTS}/${name}.png` }); } };
    await run({ page, show, pres, icon, main, state, shot });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}

test("text by default, also for an unknown style", () => withPage(async ({ show, pres, shot }) => {
  for (const config of [{}, { presence_style:"other" }]) {
    await show("on", config);
    assert.equal(await pres.textContent(), "Presence");
    assert.equal(await pres.locator("ha-icon").count(), 0);
    assert.equal(await pres.locator(".dot").evaluate(e => getComputedStyle(e).animationName), "ct-pres-flash");
  }
  await shot("presence-text");
}));

test("icon: flashing red while someone is detected, grey and still otherwise", () => withPage(async ({ page, show, pres, icon, shot }) => {
  const config = { presence_style:"icon" };
  await show("on", config);
  assert.equal(await pres.textContent(), "");
  assert.equal(await pres.locator(".dot").count(), 0);
  assert.deepEqual(await icon(), { color:RED, animation:"ct-icon-flash" });
  assert.equal(await pres.getAttribute("title"), "Presence detected");
  await shot("presence-icon-on");
  await show("off", config);
  assert.deepEqual(await icon(), { color:GREY, animation:"none" });
  assert.equal(await pres.getAttribute("title"), "No presence detected");
  await shot("presence-icon-off");
  // No flashing without animations, or when the device asks for reduced motion.
  await show("on", { ...config, animations:false });
  assert.deepEqual(await icon(), { color:RED, animation:"none" });
  await page.emulateMedia({ reducedMotion:"reduce" });
  await show("on", config);
  assert.deepEqual(await icon(), { color:RED, animation:"none" });
  await show("on", { ...config, show_presence:false });
  assert.equal(await pres.isHidden(), true);
}));

const BLUE = "rgb(79, 195, 247)", FLASH = "ct-icon-flash";
const BOTH = ["auto", "heat", "cool", "off"];

test("status: text by default", () => withPage(async ({ show, main }) => {
  await show("off");
  assert.equal(await main.textContent(), "Heating");
  assert.equal(await main.locator("ha-icon").count(), 0);
}));

test("status icon: red flame while heating, light blue snowflake while cooling, else grey by mode", () => withPage(async ({ page, show, main, state, shot }) => {
  const config = { status_style:"icon", presence_style:"icon" };
  const both = async () => [await state(".sheat"), await state(".scool")];
  const FLAME = [`${GREY} none`, "hidden"], SNOW = ["hidden", `${GREY} none`];
  await show("on", config, { hvac_modes:BOTH });
  assert.deepEqual(await both(), [`${RED} ${FLASH}`, "hidden"]);
  assert.equal(await main.getAttribute("aria-label"), "Heating");
  await shot("status-heating");
  await show("on", config, { hvac_modes:BOTH, hvac_action:"cooling" });
  assert.deepEqual(await both(), ["hidden", `${BLUE} ${FLASH}`]);
  assert.equal(await main.getAttribute("title"), "Cooling");
  await shot("status-cooling");
  // Idle: the mode decides.
  const idle = { hvac_modes:BOTH, hvac_action:"idle" };
  await show("off", config, idle, "heat");
  assert.deepEqual(await both(), FLAME);
  assert.equal(await main.getAttribute("title"), "Idle");
  await shot("status-idle-heat");
  await show("off", config, idle, "cool");
  assert.deepEqual(await both(), SNOW);
  await shot("status-idle-cool");
  // Auto or off: what is allowed now.
  for (const mode of ["auto", "off"]) {
    await show("off", config, { ...idle, heat_allowed:false, cool_allowed:true }, mode);
    assert.deepEqual(await both(), SNOW);
    for (const [heat_allowed, cool_allowed] of [[true, false], [true, true], [false, false]]) {
      await show("off", config, { ...idle, heat_allowed, cool_allowed }, mode);
      assert.deepEqual(await both(), FLAME);
    }
  }
  await show("off", config, { hvac_modes:["heat", "off"], heat_allowed:false, cool_allowed:true }, "off");
  assert.deepEqual(await state(".scool"), "hidden");
  // No flashing without animations, or when the device asks for reduced motion.
  await show("on", { ...config, animations:false });
  assert.equal(await state(".sheat"), `${RED} none`);
  await page.emulateMedia({ reducedMotion:"reduce" });
  await show("on", config, { hvac_modes:BOTH, hvac_action:"cooling" });
  assert.equal(await state(".scool"), `${BLUE} none`);
  await show("on", { ...config, show_status:false });
  assert.equal(await main.isHidden(), true);
}));

test("the editor offers both styles", () => withPage(async ({ page }) => {
  const fields = await page.evaluate(() => {
    const ed = document.createElement("magnolia-thermostat-card-editor");
    ed.setConfig({ entity:"climate.room" });
    ed.hass = { states:{} };
    const form = ed.querySelector("ha-form"), all = form.schema.flatMap(x => x.schema || [x]);
    return ["status_style", "presence_style"].map(n => { const f = all.find(x => x.name === n); return { label:form.computeLabel(f), value:form.data[n], options:f.selector.select.options.map(o => o.value) }; });
  });
  assert.deepEqual(fields, ["Heating / cooling status style", "Presence indicator style"].map(label => ({ label, value:"text", options:["text", "icon"] })));
}));
