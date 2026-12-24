// While all room owners are out but the presence sensor still detects someone,
// Away waits: the card and the panel say so instead of giving a time.
// Run: node --test "tests/frontend/*.test.mjs"   (needs Playwright with Chromium)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const dir = new URL("../../custom_components/magnolia_thermostat/frontend/", import.meta.url);
const CARD = readFileSync(new URL("magnolia-thermostat-card.js", dir), "utf8");
const PANEL = readFileSync(new URL("magnolia-thermostat-panel.js", dir), "utf8");

// The card redraws when an entity was updated, so each set of states is newer than the last.
let updates = 0;
const states = (attrs) => ({
  "climate.office": { entity_id:"climate.office", state:"heat", last_updated:String(++updates), attributes:{ temperature:22, current_temperature:21.1, hvac_modes:["heat", "off"], hvac_action:"idle",
    override:false, override_entity:"switch.office_override", schedule_mode:"Active", schedule_source:"global", min_temp:5, max_temp:35,
    away:false, room_owners:["person.ana"], owners_home:[], away_at:null, away_waits_for_room:false, ...attrs } },
  "switch.office_override": { entity_id:"switch.office_override", state:"off", attributes:{} },
  "switch.office_away": { entity_id:"switch.office_away", state:"off", attributes:{} },
  "person.ana": { entity_id:"person.ana", state:"not_home", attributes:{ friendly_name:"Ana" } },
  "binary_sensor.presence": { entity_id:"binary_sensor.presence", state:"on", attributes:{} },
  "binary_sensor.window": { entity_id:"binary_sensor.window", state:"off", attributes:{} },
  "sensor.temp": { entity_id:"sensor.temp", state:"21.1", attributes:{} },
});

async function withPage(script, run) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport:{ width:900, height:1100 } });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.setContent("<!DOCTYPE html><html><body style='margin:0'></body></html>");
    await page.addScriptTag({ content: script });
    await run(page);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}

test("the card's Away button says that it waits for the room to be empty", () => withPage(CARD, async (page) => {
  const show = (s) => page.evaluate((s) => {
    let el = document.querySelector("magnolia-thermostat-card");
    if (!el) {
      el = document.createElement("magnolia-thermostat-card");
      el.setConfig({ entity:"climate.office", entities:{ away:"switch.office_away" } });
      document.body.appendChild(el);
    }
    el.hass = { states:s, themes:{}, formatEntityState: x => x.state, locale:{}, callService: async () => {} };
  }, s);
  const away = page.locator("magnolia-thermostat-card").locator("button.away");
  const waits = () => away.evaluate(b => b.classList.contains("wait"));
  await show(states({ away_waits_for_room:true }));
  assert.match(await away.getAttribute("title"), /once the presence sensor sees that the room is empty/);
  assert.equal(await waits(), true);
  await show(states({ away_at:"2026-12-19T12:00:00Z" }));
  assert.match(await away.getAttribute("title"), /Away turns on at \d/);
  assert.equal(await waits(), true);
  await show(states({}));
  assert.match(await away.getAttribute("title"), /Select to turn Away on/);
  assert.equal(await waits(), false);
  // Override comes first: Away has no effect meanwhile, and the card shows Override.
  const manual = states({ override:true, away:true, temperature:23 });
  manual["switch.office_away"].state = "on";
  await show(manual);
  assert.match(await away.getAttribute("title"), /Override comes first/);
  assert.equal(await page.locator("magnolia-thermostat-card").locator(".set .tl").innerText(), "Override");
}));

for (const presence of [true, false]) {
  test(`the panel explains it ${presence ? "with" : "only with"} a presence sensor`, () => withPage(PANEL, async (page) => {
    const options = { window_entity:"binary_sensor.window", temperature_entity:"sensor.temp", room_owners:["person.ana"], away_on_leave:true, home_on_return:true, away_delay:0,
      ...(presence ? { presence_entity:"binary_sensor.presence", presence_delay:15 } : {}) };
    const state = { areas:[], settings:{}, candidates:{ window_entity:[], presence_entity:[], temperature_entity:[], heater_entity:[], ac_entity:[], trv_entities:[],
      room_owners:[{ entity_id:"person.ana", name:"Ana" }] },
      thermostats:[{ entry_id:"t1", title:"Office", loaded:true, area_id:null, device_id:null, entities:{ climate:"climate.office", away:"switch.office_away" }, options }] };
    await page.evaluate(({ s, state }) => {
      const el = document.createElement("magnolia-thermostat-panel");
      el.style.display = "block"; el.style.height = "1100px";
      document.body.appendChild(el);
      el.hass = { states:s, themes:{}, callApi: async () => JSON.parse(JSON.stringify(state)), callService: async () => {} };
    }, { s:states({ away_waits_for_room:presence }), state });
    const root = page.locator("magnolia-thermostat-panel");
    await root.locator("#statusCard").waitFor();
    const status = await root.locator("#statusCard").innerText();
    assert.match(status, /All room owners away/);
    assert.equal(/Away once the room is empty/.test(status), presence);
    await root.locator("#tab-general").click();
    const row = await root.locator('label[for="f-away_on_leave"]').innerText();
    assert.equal(/waits while the presence sensor detects someone/.test(row), presence);
    await root.locator('[data-help="away_delay"]').click();
    const sheet = root.locator('[role="dialog"]').last();
    await sheet.waitFor();
    assert.match(await sheet.innerText(), /With a presence sensor/i);
  }));
}
