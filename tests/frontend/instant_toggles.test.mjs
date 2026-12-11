// The card's On/Off and Override buttons answer a tap at once, then follow
// the thermostat: kept when it confirms, put back when it doesn't or the call fails.
// Run: node --test "tests/frontend/*.test.mjs"   (needs Playwright with Chromium)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const dir = new URL("../../custom_components/magnolia_thermostat/frontend/", import.meta.url);
const CARD = readFileSync(new URL("magnolia-thermostat-card.js", dir), "utf8");

const STATES = {
  "climate.living": { entity_id:"climate.living", state:"off", attributes:{ temperature:21, current_temperature:20.6,
    hvac_modes:["auto", "heat", "cool", "off"], hvac_action:"off", override:true, override_entity:"switch.living_override",
    schedule_mode:"Comfort", min_temp:5, max_temp:35 } },
  "switch.living_override": { entity_id:"switch.living_override", state:"on", attributes:{} },
};

// `mode`: "hang" (the call never returns), "ok" (returns, nothing reported) or "fail".
async function open(mode) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport:{ width:500, height:700 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.setContent("<!DOCTYPE html><html><body style='margin:0'></body></html>");
  await page.addScriptTag({ content: CARD });
  await page.evaluate(({ states, mode }) => {
    window.__calls = []; window.__notes = [];
    const el = document.createElement("magnolia-thermostat-card");
    el.setConfig({ entity:"climate.living", fields:["temperature"] });
    el.addEventListener("hass-notification", (e) => window.__notes.push(e.detail.message));
    document.body.appendChild(el);
    const hass = (s) => ({ states:s, themes:{}, formatEntityState: x => x.state, locale:{},
      callService: (domain, service, data) => {
        window.__calls.push({ domain, service, data });
        if (mode === "fail") return Promise.reject(new Error("A/C unreachable"));
        if (mode === "ok") return Promise.resolve();
        return new Promise(() => {});
      } });
    el.hass = hass(states);
    // The thermostat reports a new state.
    window.__report = (id, state, attrs) => {
      const s = JSON.parse(JSON.stringify(el._hass.states));
      s[id] = { ...s[id], state, attributes:{ ...s[id].attributes, ...attrs } };
      el.hass = hass(s);
    };
  }, { states: STATES, mode });
  const card = page.locator("magnolia-thermostat-card");
  return { browser, page, errors, mode: card.locator("button.mode"), ovr: card.locator("button.ovr") };
}
const isOn = (loc) => loc.evaluate(b => b.classList.contains("on"));

test("On/Off flips at once and stays once the thermostat confirms", async () => {
  const { browser, page, errors, mode } = await open("hang");
  try {
    assert.equal(await isOn(mode), false);
    await mode.click();
    // At once, before the thermostat has answered.
    assert.equal(await isOn(mode), true);
    assert.equal(await mode.getAttribute("aria-pressed"), "true");
    assert.deepEqual(await page.evaluate(() => window.__calls),
      [{ domain:"climate", service:"set_hvac_mode", data:{ entity_id:"climate.living", hvac_mode:"auto" } }]);
    await page.evaluate(() => window.__report("climate.living", "auto", {}));
    assert.equal(await isOn(mode), true);
    assert.equal(await mode.evaluate(b => b.classList.contains("pending")), false);
    // Off again, from what is shown.
    await mode.click();
    assert.equal(await isOn(mode), false);
    assert.equal(await page.evaluate(() => window.__calls[1].data.hvac_mode), "off");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("On/Off goes back to the real state when the thermostat doesn't confirm", async () => {
  const { browser, page, errors, mode } = await open("ok");
  try {
    await mode.click();
    assert.equal(await isOn(mode), true);
    // The call returned but the thermostat still reports off: back to off after the grace.
    await page.waitForFunction(() => !document.querySelector("magnolia-thermostat-card").shadowRoot.querySelector("button.mode").classList.contains("on"), null, { timeout: 4000 });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("On/Off goes back at once when the call fails, with a notification", async () => {
  const { browser, page, errors, mode } = await open("fail");
  try {
    await mode.click();
    await page.waitForFunction(() => window.__notes.length > 0);
    assert.equal(await isOn(mode), false);
    assert.match(await page.evaluate(() => window.__notes[0]), /Could not change the thermostat: A\/C unreachable/);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("Override flips at once and locks the controls at once", async () => {
  const { browser, page, errors, mode, ovr } = await open("hang");
  try {
    assert.equal(await isOn(ovr), true);
    assert.equal(await mode.isDisabled(), false);
    await ovr.click();
    assert.equal(await isOn(ovr), false);
    assert.equal(await mode.isDisabled(), true);
    assert.equal(await page.evaluate(() => window.__calls[0].service), "turn_off");
    await page.evaluate(() => window.__report("climate.living", "off", { override:false }));
    assert.equal(await isOn(ovr), false);
    // And back on: the controls unlock at once.
    await ovr.click();
    assert.equal(await isOn(ovr), true);
    assert.equal(await mode.isDisabled(), false);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
