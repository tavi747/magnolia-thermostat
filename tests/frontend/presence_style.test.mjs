// The card's presence indicator: a dot with its name, or an icon alone.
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
    const show = (presence, config = {}) => page.evaluate(({ presence, config }) => {
      document.querySelector("magnolia-thermostat-card")?.remove();
      const el = document.createElement("magnolia-thermostat-card");
      el.setConfig({ entity:"climate.room", view:"icons", name:"Bedroom", entities:{ presence:"binary_sensor.presence" }, ...config });
      document.body.appendChild(el);
      const s = (entity_id, state, attributes) => ({ entity_id, state, attributes, last_updated:"1" });
      el.hass = { themes:{}, formatEntityState: x => x.state, locale:{}, callService: async () => {}, states:{
        "climate.room": s("climate.room", "heat", { temperature:25, current_temperature:23.6, hvac_modes:["heat", "off"], hvac_action:"heating", min_temp:5, max_temp:35 }),
        "binary_sensor.presence": s("binary_sensor.presence", presence, {}),
      } };
    }, { presence, config });
    const pres = page.locator("magnolia-thermostat-card").locator(".pres");
    const icon = () => pres.locator("ha-icon").evaluate(e => { const c = getComputedStyle(e); return { color:c.color, animation:c.animationName }; });
    const shot = async (name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive:true }); await page.waitForTimeout(900); await page.screenshot({ path:`${SHOTS}/${name}.png` }); } };
    await run({ page, show, pres, icon, shot });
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
  assert.deepEqual(await icon(), { color:RED, animation:"ct-pres-icon-flash" });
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

test("the editor offers both styles", () => withPage(async ({ page }) => {
  const field = await page.evaluate(() => {
    const ed = document.createElement("magnolia-thermostat-card-editor");
    ed.setConfig({ entity:"climate.room" });
    ed.hass = { states:{} };
    const form = ed.querySelector("ha-form"), f = form.schema.find(x => x.name === "presence_style");
    return { label:form.computeLabel(f), value:form.data.presence_style, options:f.selector.select.options.map(o => o.value) };
  });
  assert.deepEqual(field, { label:"Presence indicator style", value:"text", options:["text", "icon"] });
}));
