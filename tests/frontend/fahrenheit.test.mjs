// A Home Assistant set to °F: climate entities show °F, while the thermostat's own
// attributes stay in °C. The panel shows °C, the card the system's unit.
// Run: node --test "tests/frontend/*.test.mjs"   (needs Playwright with Chromium)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const dir = new URL("../../custom_components/magnolia_thermostat/frontend/", import.meta.url);
const PANEL = readFileSync(new URL("magnolia-thermostat-panel.js", dir), "utf8");
const CARD = readFileSync(new URL("magnolia-thermostat-card.js", dir), "utf8");

let updates = 0;
const s = (entity_id, state, attributes = {}) => ({ entity_id, state, attributes, last_updated:String(++updates) });
// The same room in both unit systems.
const states = (F, attributes = {}) => Object.fromEntries([
  s("climate.living", "heat", { temperature:F ? 71.6 : 22, current_temperature:F ? 69.8 : 21, min_temp:F ? 41 : 5, max_temp:F ? 95 : 35, target_temp_step:0.1,
    hvac_modes:["auto", "heat", "cool", "off"], hvac_action:"heating", override:true, override_entity:"switch.override", schedule_mode:"Comfort",
    ac_entity:"climate.ac", ac_mode:"heat", ac_owned:true, cool_target:24, trv_entities:["climate.valve"], trv_heat:true, trv_setpoint:23,
    outdoor_temperature:5, outdoor_average:10, outdoor_average_days:3, ifeel_temperature:20, ifeel_action:"start", presence_setback:0, ...attributes }),
  s("climate.ac", "heat", { current_temperature:F ? 73.4 : 23, temperature:F ? 72 : 22, hvac_modes:["off", "heat"] }),
  s("climate.valve", "heat", { friendly_name:"Valve", current_temperature:F ? 71.6 : 22, temperature:F ? 73.4 : 23, hvac_action:"heating", hvac_modes:["off", "heat"] }),
  s("sensor.temp", F ? "69.8" : "21", { unit_of_measurement:F ? "°F" : "°C" }),
  s("sensor.ac_room", "75.2", { unit_of_measurement:"°F" }),
  s("sensor.ifeel", F ? "68" : "20", { unit_of_measurement:F ? "°F" : "°C" }),
  s("number.deviation", "0.5", { unit_of_measurement:"°C" }),
  s("binary_sensor.window", "off"), s("binary_sensor.presence", "off"), s("switch.override", "on"),
].map(x => [x.entity_id, x]));

const OPTIONS = { window_entity:"binary_sensor.window", temperature_entity:"sensor.temp", ac_entity:"climate.ac", trv_entities:["climate.valve"], trv_offset:1,
  ifeel_enabled:true, ifeel_remote:"gree", ifeel_emitter:"infrared.ir", ifeel_confirm:"climate.ac" };
const STATE = {
  thermostats:[{ entry_id:"t1", title:"Living room", loaded:true, area_id:null, device_id:null, entities:{ climate:"climate.living", ifeel_temperature:"sensor.ifeel" }, options:OPTIONS }],
  candidates:{ window_entity:[{ entity_id:"binary_sensor.window", name:"Window" }], temperature_entity:[{ entity_id:"sensor.temp", name:"Temperature" }],
    heater_entity:[], ac_entity:[{ entity_id:"climate.ac", name:"A/C" }], trv_entities:[{ entity_id:"climate.valve", name:"Valve" }], room_owners:[],
    ifeel_confirm:[{ entity_id:"climate.ac", name:"A/C" }, { entity_id:"sensor.ac_room", name:"A/C room temperature" }] },
  areas:[], settings:{}, ifeel:{ remotes:[{ id:"gree", name:"Gree iFeel", minimum:1, maximum:50, step:1, reports:true, used_by:[] }], emitters:[{ entity_id:"infrared.ir", name:"IR" }], receivers:[], learning:false },
};

async function open(script, tag, F, { config, attributes } = {}) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport:{ width:900, height:1500 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.setContent("<!DOCTYPE html><html><body style='margin:0'></body></html>");
  await page.addScriptTag({ content:script });
  await page.evaluate(({ tag, states, state, config, unit }) => {
    window.__calls = [];
    const el = document.createElement(tag);
    if (config) el.setConfig(config); else { el.style.display = "block"; el.style.height = "1500px"; }
    document.body.appendChild(el);
    window.__show = (states) => {
      el.hass = { states, themes:{}, locale:{}, config:{ unit_system:{ temperature:unit } }, formatEntityState: x => x.state,
        callApi: async () => JSON.parse(JSON.stringify(state)),
        callService: async (domain, service, data) => { window.__calls.push({ domain, service, data }); } };
    };
    window.__show(states);
  }, { tag, states:states(F, attributes), state:STATE, config, unit:F ? "°F" : "°C" });
  const show = (attributes) => page.evaluate(x => window.__show(x), states(F, attributes));
  const called = async () => { await page.waitForFunction(() => window.__calls.length > 0); return (await page.evaluate(() => window.__calls.splice(0)))[0]; };
  return { browser, page, errors, show, called, root:page.locator(tag) };
}
const panel = (F) => open(PANEL, "magnolia-thermostat-panel", F);
const card = (F, config = {}, attributes = {}) => open(CARD, "magnolia-thermostat-card", F, { config:{ entity:"climate.living", ...config }, attributes });

for (const F of [false, true]) {
  const on = F ? "°F" : "°C";

  test(`${on}: the panel shows °C, and steps the target by 0.1 °C`, async () => {
    const { browser, errors, root, show, called } = await panel(F);
    try {
      const val = root.locator("#statusCard .val");
      await val.waitFor();
      assert.match(await root.locator("#statusCard .big").innerText(), /^21\.0°/);
      assert.equal(await val.innerText(), "22.0°");
      assert.match(await root.locator("#statusCard").innerText(), /Outside: 5\.0 °C[\s\S]*Avg 10\.0 °C[\s\S]*set 23\.0 °C/);
      assert.match(await root.locator('[data-railsub="t1"]').innerText(), /21\.0 °C → 22\.0 °C/);

      const step = async (delta, times) => { for (let i = 0; i < times; i++) await root.locator(`#statusCard [data-act="target"][data-delta="${delta}"]`).click(); };
      await step(1, 2);
      assert.equal(await val.innerText(), "22.2°");
      assert.deepEqual(await called(), { domain:"climate", service:"set_temperature", data:{ entity_id:"climate.living", temperature:F ? 71.96 : 22.2 } });
      // The thermostat confirms, rounded to 0.1 of the system's unit; then something else changes it.
      await show({ temperature:F ? 72 : 22.2 });
      assert.equal(await val.innerText(), "22.2°");
      await show({ temperature:F ? 68 : 20 });
      assert.equal(await val.innerText(), "20.0°");
      await step(-1, 1);
      assert.equal((await called()).data.temperature, F ? 67.82 : 19.9);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });

  test(`${on}: the panel's readings of valves and of the A/C are in °C`, async () => {
    const { browser, errors, root } = await panel(F);
    try {
      await root.locator("#tab-inputs").click();
      assert.match(await root.locator("#h-trv-0").innerText(), /22\.0 °C · set 23\.0 °C/);
      await root.locator("#tab-ifeel").click();
      assert.match(await root.locator("#h-ifeel_confirm").innerText(), /shows 23 °C now/);
      const live = await root.locator("#ifeelLive").innerText();
      assert.match(live, /21\.0 °C[\s\S]*22\.0 °C[\s\S]*20\.0 °C/); // room, target, sent
      // A sensor has a unit of its own, whatever the system's.
      await root.locator("#f-ifeel_confirm_mode").selectOption("custom");
      await root.locator("#in-ifeel_confirm").fill("sensor.ac_room");
      assert.match(await root.locator("#h-ifeel_confirm").innerText(), /shows 24 °C now/);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });

  test(`${on}: the card shows everything in the system's unit`, async () => {
    const { browser, errors, root, called } = await card(F, { fields:["temperature", "target", "outdoor", "outdoor_average", "thresholds"], entities:{ deviation:"number.deviation" }, step:0.5 });
    try {
      const tile = f => root.locator(`.tile[data-f="${f}"]`).innerText();
      assert.match(await tile("temperature"), F ? /69\.8 °F/ : /21\.0 °C/);
      assert.match(await tile("target"), F ? /71\.6 °F/ : /22\.0 °C/);
      assert.match(await tile("outdoor"), F ? /41\.0 °F/ : /5\.0 °C/);
      assert.match(await tile("outdoor_average"), F ? /50\.0 °F \/ 3 days/ : /10\.0 °C \/ 3 days/);
      assert.match(await tile("thresholds"), F ? /70\.7 – 72\.5/ : /21\.5 – 22\.5/);
      await root.locator("button.plus").click();
      assert.deepEqual((await called()).data, { entity_id:"climate.living", temperature:F ? 72 : 22.5 });
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });

  test(`${on}: the card's target of an empty room`, async () => {
    const { browser, errors, root, show } = await card(F, { view:"icons", entities:{ presence:"binary_sensor.presence" } }, { presence_setback:2 });
    try {
      const text = () => root.locator(".empty span").textContent();
      assert.equal(await text(), F ? "68.0°" : "20.0°");
      await show({ presence_setback:2, hvac_action:"cooling", cool_target:26 });
      assert.equal(await text(), F ? "78.8°" : "26.0°");
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
