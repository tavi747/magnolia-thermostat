// The card's A/C chip: a countdown until the A/C starts, while its restart delay holds it back.
// Run: node --test "tests/frontend/*.test.mjs"   (needs Playwright with Chromium)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const CARD = readFileSync(new URL("../../custom_components/magnolia_thermostat/frontend/magnolia-thermostat-card.js", import.meta.url), "utf8");
// Set SHOTS=<dir> to save screenshots.
const SHOTS = process.env.SHOTS;
const NOW = new Date("2026-12-19T12:00:00Z");
const inMs = (ms) => new Date(NOW.getTime() + ms).toISOString();

async function withCard(run, { config = {}, width = 520 } = {}) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport:{ width, height:460 }, deviceScaleFactor: SHOTS ? 2 : 1 });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.clock.install({ time: new Date(NOW.getTime() - 60000) });
    await page.clock.pauseAt(NOW);
    await page.setContent("<!DOCTYPE html><html><body style='margin:0;background:#111;font-family:Roboto,sans-serif;--primary-text-color:#e1e1e1;--secondary-text-color:#9b9b9b'></body></html>");
    await page.evaluate(() => {
      customElements.define("ha-icon", class extends HTMLElement {
        constructor(){ super(); this.attachShadow({ mode:"open" }).innerHTML = "<style>:host{display:inline-block;width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px)}</style>"; }
      });
      customElements.define("ha-card", class extends HTMLElement {
        constructor(){ super(); this.attachShadow({ mode:"open" }).innerHTML = "<style>:host{display:block;background:#1c1c1c}</style><slot></slot>"; }
      });
    });
    await page.addScriptTag({ content: CARD });
    let updates = 0;
    const show = (attrs, { state = "auto", window = "off" } = {}) => page.evaluate(({ attrs, state, window: win, config, n }) => {
      let el = document.querySelector("magnolia-thermostat-card");
      if (!el) {
        el = document.createElement("magnolia-thermostat-card");
        el.setConfig({ entity:"climate.room", name:"Living room", entities:{ presence:"binary_sensor.presence", window:"binary_sensor.window" }, ...config });
        el.addEventListener("hass-more-info", e => { globalThis.opened = e.detail.entityId; });
        document.body.appendChild(el);
      }
      const s = (entity_id, state, attributes) => ({ entity_id, state, attributes, last_updated:String(n) });
      el.hass = { themes:{}, formatEntityState: x => x.state, locale:{}, callService: async () => {}, states:{
        "climate.room": s("climate.room", state, { temperature:22, current_temperature:20.6, hvac_modes:["auto", "heat", "cool", "off"], hvac_action:"idle", min_temp:5, max_temp:35,
          ac_entity:"climate.ac", ac_mode:"heat", ac_resume_at:null, presence_setback:0, presence_setback_at:null, ...attrs }),
        "climate.ac": s("climate.ac", "off", { friendly_name:"A/C" }),
        "binary_sensor.presence": s("binary_sensor.presence", "off", {}),
        "binary_sensor.window": s("binary_sensor.window", win, { device_class:"window" }),
      } };
    }, { attrs, state, window, config, n: ++updates });
    const card = page.locator("magnolia-thermostat-card");
    const chip = card.locator(".acwait");
    const text = () => chip.locator("span").textContent();
    const shot = async (name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive:true }); await page.screenshot({ path:`${SHOTS}/${name}.png` }); } };
    await run({ page, show, card, chip, text, shot });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}

test("counts down to the A/C's start, then goes away", () => withCard(async ({ page, show, card, chip, text, shot }) => {
  await show({});
  assert.equal(await chip.isHidden(), true);
  await show({ ac_resume_at: inMs(222000), presence_setback_at: inMs(500000) });
  assert.equal(await text(), "3:42");
  assert.match(await chip.getAttribute("title"), /The A\/C starts heating at .*restart delay/);
  assert.equal(await card.locator(".empty span").textContent(), "8:20");
  // Right after the empty room countdown.
  const [a, b] = await Promise.all([card.locator(".empty").boundingBox(), chip.boundingBox()]);
  assert.ok(a.x + a.width <= b.x && b.x - (a.x + a.width) < 15);
  await shot("ac-countdown");
  await page.clock.runFor(1100);
  assert.equal(await text(), "3:41");
  assert.equal(await card.locator(".empty span").textContent(), "8:19");
  // At 0 it stays there until the thermostat reports.
  await page.clock.runFor(225000);
  assert.equal(await text(), "0:00");
  await show({ hvac_action:"heating" });
  assert.equal(await chip.isHidden(), true);
}));

test("orange before heating, blue before cooling; selecting it opens the A/C", () => withCard(async ({ page, show, chip }) => {
  const color = () => chip.locator("ha-icon").evaluate(e => getComputedStyle(e).color);
  await show({ ac_resume_at: inMs(60000) });
  assert.equal(await color(), "rgb(255, 138, 61)");
  await show({ ac_resume_at: inMs(60000), ac_mode:"cool" });
  assert.equal(await color(), "rgb(43, 154, 249)");
  assert.match(await chip.getAttribute("title"), /starts cooling/);
  await chip.click();
  assert.equal(await page.evaluate(() => globalThis.opened), "climate.ac");
}));

test("shows hours for a long delay, and nothing while the room is off", () => withCard(async ({ show, chip, text }) => {
  await show({ ac_resume_at: inMs(3600000) });
  assert.equal(await text(), "1:00:00");
  await show({ ac_resume_at: inMs(60000) }, { state:"off" });
  assert.equal(await chip.isHidden(), true);
}));

for (const style of ["text", "icon"]) for (const width of [360, 420, 520])
  test(`the room name stays readable with both countdowns, ${width} px, ${style}`, () => withCard(async ({ show, card, shot }) => {
    await show({ ac_resume_at: inMs(222000), presence_setback_at: inMs(500000) });
    assert.equal(await card.locator(".name").evaluate(e => e.scrollWidth <= e.clientWidth), true);
    const box = await card.locator(".chips").boundingBox();
    assert.ok(box.x + box.width <= width);
    await shot(`both-${width}-${style}`);
  }, { width, config:{ status_style:style, presence_style:style } }));

test("on a narrow card an open window keeps its text, a closed one makes room", () => withCard(async ({ show, card }) => {
  const label = card.locator(".win span");
  await show({});
  assert.equal(await label.isVisible(), true);
  await show({ ac_resume_at: inMs(60000) });
  assert.equal(await label.isVisible(), false);
  assert.equal(await card.locator(".win").isVisible(), true);
  await show({ ac_resume_at: inMs(60000), presence_setback_at: inMs(500000) });
  assert.equal(await card.locator(".win").isVisible(), false);
  await show({ ac_resume_at: inMs(60000), presence_setback_at: inMs(500000) }, { window:"on" });
  assert.equal(await label.isVisible(), true);
}, { width:360 }));
