// Room owners picker: a saved owner who loses their last tracker stays visible,
// checked and removable; people without a tracker are not offered otherwise.
// Run: node --test "tests/frontend/*.test.mjs"   (needs Playwright with Chromium)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const PANEL = readFileSync(new URL("../../custom_components/magnolia_thermostat/frontend/magnolia-thermostat-panel.js", import.meta.url), "utf8");

const person = (eid, name, state, trackers) => ({ entity_id:eid, state, attributes:{ friendly_name:name, device_trackers:trackers } });

// Ana and Bob are saved owners; Bob has just lost his last tracker. Cleo has no tracker and is no owner.
const STATES = {
  "person.ana": person("person.ana", "Ana", "home", ["device_tracker.ana_phone"]),
  "person.bob": person("person.bob", "Bob", "unknown", []),
  "person.cleo": person("person.cleo", "Cleo", "unknown", []),
  "binary_sensor.window": { entity_id:"binary_sensor.window", state:"off", attributes:{ friendly_name:"Window" } },
  "sensor.temp": { entity_id:"sensor.temp", state:"21.5", attributes:{ friendly_name:"Temperature", unit_of_measurement:"°C" } },
  "switch.floor": { entity_id:"switch.floor", state:"on", attributes:{ friendly_name:"Floor" } },
};
const STATE = {
  thermostats: [{ entry_id:"t1", title:"Bedroom", loaded:true, area_id:null, device_id:null, entities:{},
    options:{ window_entity:"binary_sensor.window", temperature_entity:"sensor.temp", heater_entity:"switch.floor",
      room_owners:["person.ana", "person.bob"], away_on_leave:true, home_on_return:true, away_delay:0 } }],
  candidates: {
    window_entity:[{ entity_id:"binary_sensor.window", name:"Window" }],
    temperature_entity:[{ entity_id:"sensor.temp", name:"Temperature" }],
    heater_entity:[{ entity_id:"switch.floor", name:"Floor" }],
    // As the API builds them: only people with a tracker.
    room_owners:[{ entity_id:"person.ana", name:"Ana" }],
  },
  areas: [],
  settings: { schedule:{ modes:{ away:{ name:"Away", temp:16 } }, profiles:[] } },
};

test("a saved owner without a tracker stays visible and removable", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport:{ width:1200, height:900 } });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.setContent("<!DOCTYPE html><html><body></body></html>");
    await page.addScriptTag({ content: PANEL });
    await page.evaluate(({ states, state }) => {
      window.__patches = [];
      const el = document.createElement("magnolia-thermostat-panel");
      document.body.appendChild(el);
      el.hass = {
        states, themes:{},
        callApi: async (method, path, body) => {
          if (method === "GET") return JSON.parse(JSON.stringify(state));
          window.__patches.push({ method, path, body });
          return {};
        },
        callService: async () => {},
      };
    }, { states:STATES, state:STATE });

    const root = page.locator("magnolia-thermostat-panel");
    await root.locator("#tab-general").click();
    const bob = root.locator('input[data-bind="owner"][data-eid="person.bob"]');
    const ana = root.locator('input[data-bind="owner"][data-eid="person.ana"]');

    // Bob is still listed, checked, labelled, and the checkbox works.
    await bob.waitFor();
    assert.equal(await bob.isChecked(), true);
    assert.equal(await bob.isEnabled(), true);
    const row = root.locator('label.cbrow:has(input[data-eid="person.bob"])');
    assert.match(await row.innerText(), /Bob/);
    assert.match(await row.innerText(), /No tracker · Away paused/);
    // Cleo has no tracker and is no owner: not offered.
    assert.equal(await root.locator('input[data-eid="person.cleo"]').count(), 0);
    assert.equal(await ana.isChecked(), true);

    // Remove Bob and save: only Ana is sent.
    await bob.uncheck();
    await root.locator('button[data-act="save"]').click();
    await page.waitForFunction(() => window.__patches.length > 0);
    const patches = await page.evaluate(() => window.__patches);
    assert.deepEqual(patches[0].body.options.room_owners, ["person.ana"]);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test("once removed and saved, an owner without a tracker is no longer offered", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport:{ width:1200, height:900 } });
    await page.setContent("<!DOCTYPE html><html><body></body></html>");
    await page.addScriptTag({ content: PANEL });
    const saved = JSON.parse(JSON.stringify(STATE));
    saved.thermostats[0].options.room_owners = ["person.ana"];
    await page.evaluate(({ states, state }) => {
      const el = document.createElement("magnolia-thermostat-panel");
      document.body.appendChild(el);
      el.hass = { states, themes:{}, callApi: async () => JSON.parse(JSON.stringify(state)), callService: async () => {} };
    }, { states:STATES, state:saved });
    const root = page.locator("magnolia-thermostat-panel");
    await root.locator("#tab-general").click();
    await root.locator('input[data-eid="person.ana"]').waitFor();
    assert.equal(await root.locator('input[data-eid="person.bob"]').count(), 0);
  } finally {
    await browser.close();
  }
});

test("the person-only label stays off the Inputs rows", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport:{ width:1200, height:900 } });
    await page.setContent("<!DOCTYPE html><html><body></body></html>");
    await page.addScriptTag({ content: PANEL });
    await page.evaluate(({ states, state }) => {
      const el = document.createElement("magnolia-thermostat-panel");
      document.body.appendChild(el);
      el.hass = { states, themes:{}, callApi: async () => JSON.parse(JSON.stringify(state)), callService: async () => {} };
    }, { states:STATES, state:STATE });
    const root = page.locator("magnolia-thermostat-panel");
    await root.locator("#tab-inputs").click();
    const chip = key => root.locator(`[data-live="${key}"]`);
    await chip("window_entity").waitFor();
    assert.equal(await chip("window_entity").innerText(), "off");
    assert.equal(await chip("temperature_entity").innerText(), "21.5 °C");
    assert.equal(await chip("heater_entity").innerText(), "on");
    assert.doesNotMatch(await root.locator("#tp-inputs").innerText(), /No tracker/);
  } finally {
    await browser.close();
  }
});
