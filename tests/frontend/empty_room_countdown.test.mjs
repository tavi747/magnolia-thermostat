// The card's empty room chip: a countdown until the target is lowered, then the
// lowered target, flashing.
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

async function withCard(run, { config = {}, width = 380 } = {}) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport:{ width, height:420 }, deviceScaleFactor: SHOTS ? 2 : 1 });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    // Started earlier: the clock runs until it is paused, and it cannot be paused in its past.
    await page.clock.install({ time: new Date(NOW.getTime() - 60000) });
    await page.clock.pauseAt(NOW);
    await page.setContent("<!DOCTYPE html><html><body style='margin:0;background:#111;font-family:Roboto,sans-serif;--primary-text-color:#e1e1e1;--secondary-text-color:#9b9b9b'></body></html>");
    // Laid out like Home Assistant's own card and icons.
    await page.evaluate(() => customElements.define("ha-icon", class extends HTMLElement {
      constructor(){ super(); this.attachShadow({ mode:"open" }).innerHTML = "<style>:host{display:inline-block;width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px)}</style>"; }
    }));
    await page.evaluate(() => customElements.define("ha-card", class extends HTMLElement {
      constructor(){ super(); this.attachShadow({ mode:"open" }).innerHTML = "<style>:host{display:block;background:#1c1c1c}</style><slot></slot>"; }
    }));
    await page.addScriptTag({ content: CARD });
    let updates = 0;
    const show = (attrs, state = "heat") => page.evaluate(({ attrs, state, config, n }) => {
      let el = document.querySelector("magnolia-thermostat-card");
      if (!el) {
        el = document.createElement("magnolia-thermostat-card");
        el.setConfig({ entity:"climate.room", view:"icons", name:"Robin", entities:{ presence:"binary_sensor.presence" }, ...config });
        document.body.appendChild(el);
      }
      const s = (entity_id, state, attributes) => ({ entity_id, state, attributes, last_updated:String(n) });
      el.hass = { themes:{}, formatEntityState: x => x.state, locale:{}, callService: async () => {}, states:{
        "climate.room": s("climate.room", state, { temperature:25, current_temperature:23.6, hvac_modes:["auto", "heat", "cool", "off"], hvac_action:"heating", min_temp:5, max_temp:35,
          room_owners:["person.robin"], owners_home:["person.robin"], presence_setback:0, presence_setback_at:null, ...attrs }),
        "binary_sensor.presence": s("binary_sensor.presence", "off", {}),
        "person.robin": s("person.robin", "home", { friendly_name:"Robin" }),
      } };
    }, { attrs, state, config, n: ++updates });
    const chip = page.locator("magnolia-thermostat-card").locator(".empty");
    const text = () => chip.locator("span").textContent();
    const animation = () => chip.evaluate(e => getComputedStyle(e).animationName);
    const shot = async (name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive:true }); await page.screenshot({ path:`${SHOTS}/${name}.png` }); } };
    await run({ page, show, chip, text, animation, shot });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}

test("counts down each second, then shows the lowered target flashing until someone is back", () => withCard(async ({ page, show, chip, text, animation, shot }) => {
  await show({});
  assert.equal(await chip.isHidden(), true);
  await show({ presence_setback_at: inMs(600000) });
  assert.equal(await text(), "10:00");
  assert.equal(await animation(), "none");
  await page.clock.runFor(1100);
  assert.equal(await text(), "9:59");
  await shot("empty-countdown");
  await page.clock.runFor(590000);
  assert.equal(await text(), "0:09");
  // At 0 it stays there until the thermostat reports.
  await page.clock.runFor(15000);
  assert.equal(await text(), "0:00");
  await show({ presence_setback:2 });
  assert.equal(await text(), "23.0°");
  assert.equal(await animation(), "ct-empty-flash");
  assert.match(await chip.getAttribute("title"), /the target is 23\.0° until someone is back/);
  await shot("empty-lowered");
  // Left of the room owner.
  const [a, b] = await Promise.all([chip.boundingBox(), page.locator("magnolia-thermostat-card").locator(".own").boundingBox()]);
  assert.ok(a.x + a.width <= b.x);
  await show({});
  assert.equal(await chip.isHidden(), true);
}));

test("someone back: counts down to the normal target, then the chip goes away", () => withCard(async ({ page, show, chip, text, animation, shot }) => {
  await show({ presence_setback:2 });
  assert.equal(await text(), "23.0°");
  await show({ presence_setback:2, presence_resume_at: inMs(300000) });
  assert.equal(await text(), "5:00");
  assert.equal(await animation(), "none");
  assert.match(await chip.getAttribute("title"), /Someone is back: the target goes back to normal at/);
  assert.equal(await chip.locator("ha-icon").getAttribute("icon"), "mdi:account-clock");
  await page.clock.runFor(1100);
  assert.equal(await text(), "4:59");
  await shot("empty-back");
  // Nobody again before it ends: the lowered target, flashing.
  await show({ presence_setback:2 });
  assert.equal(await text(), "23.0°");
  assert.equal(await animation(), "ct-empty-flash");
  // Back to normal.
  await show({ presence_setback:2, presence_resume_at: inMs(300000) });
  await show({});
  assert.equal(await chip.isHidden(), true);
}));

test("shows the raised target while cooling, and hours for a long delay", () => withCard(async ({ show, text }) => {
  await show({ presence_setback:2, hvac_action:"cooling", cool_target:29 }, "auto");
  assert.equal(await text(), "29.0°");
  await show({ presence_setback:2 }, "cool");
  assert.equal(await text(), "27.0°");
  await show({ presence_setback_at: inMs(3725000) });
  assert.equal(await text(), "1:02:05");
}));

test("no flashing without animations, and no chip while off or without the presence indicator", async () => {
  await withCard(async ({ show, chip, animation }) => {
    await show({ presence_setback:2 });
    assert.equal(await chip.isVisible(), true);
    assert.equal(await animation(), "none");
    await show({ presence_setback_at: inMs(600000) }, "off");
    assert.equal(await chip.isHidden(), true);
  }, { config:{ animations:false } });
  await withCard(async ({ show, chip }) => {
    await show({ presence_setback:2 });
    assert.equal(await chip.isHidden(), true);
  }, { config:{ show_presence:false } });
});

test("the room name stays readable on a phone", () => withCard(async ({ page, show, shot }) => {
  await show({ presence_setback_at: inMs(600000) });
  const name = page.locator("magnolia-thermostat-card").locator(".name");
  assert.equal(await name.evaluate(e => e.scrollWidth <= e.clientWidth), true);
  const card = page.locator("magnolia-thermostat-card").locator(".chips");
  const box = await card.boundingBox();
  assert.ok(box.x + box.width <= 340);
  await shot("empty-phone");
}, { width:340 }));
