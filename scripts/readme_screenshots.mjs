// Takes the README's screenshots of the Thermostats page and the dashboard card,
// with sample data and Home Assistant's dark theme, into docs/images/.
// Run from the repository root: node scripts/readme_screenshots.mjs   (needs Playwright with Chromium)
// The card's icons need the @mdi/js package: npm install @mdi/js somewhere and point NODE_PATH at its node_modules.
// OUT=<dir> saves elsewhere; ONLY=<name>,<name> takes only those (names in SHOTS below).
import { readFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const dir = new URL("../custom_components/magnolia_thermostat/frontend/", import.meta.url);
const PANEL = readFileSync(new URL("magnolia-thermostat-panel.js", dir), "utf8");
const CARD = readFileSync(new URL("magnolia-thermostat-card.js", dir), "utf8");
const OUT = process.env.OUT || new URL("../docs/images/", import.meta.url).pathname;
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
mkdirSync(OUT, { recursive:true });

// Home Assistant's default dark theme.
const DARK = `
  --primary-background-color:#111111; --secondary-background-color:#282828; --card-background-color:#1c1c1c;
  --ha-card-background:#1c1c1c; --primary-text-color:#e1e1e1; --secondary-text-color:#9b9b9b;
  --disabled-text-color:#6f6f6f; --divider-color:rgba(225,225,225,.12); --primary-color:#03a9f4;
  --text-primary-color:#ffffff; --error-color:#ef5350; --success-color:#43a047; --warning-color:#ffa600;
  --state-climate-heat-color:#ff8100; --state-climate-cool-color:#2b9af9;
  --ha-card-border-radius:12px; --ha-card-border-color:rgba(225,225,225,.12);
  color-scheme:dark;`;

// ---------------------------------------------------------------- sample home

// A fixed clock, so the times shown stay the same: Wednesday 9 December 2026, 14:20 in Bucharest.
const now = Date.parse("2026-12-09T12:20:00Z");
const TZ = "Europe/Bucharest";
const iso = ms => new Date(now + ms).toISOString();
const sensor = (eid, name, state, unit, device_class) => ({ entity_id:eid, state:String(state), attributes:{ friendly_name:name, unit_of_measurement:unit, device_class, state_class:"measurement" } });
const bin = (eid, name, state, device_class) => ({ entity_id:eid, state, attributes:{ friendly_name:name, device_class } });
const sw = (eid, name, state, icon) => ({ entity_id:eid, state, attributes:{ friendly_name:name, icon } });
const valve = (eid, name, state, cur, set, action) => ({ entity_id:eid, state, attributes:{ friendly_name:name, current_temperature:cur, temperature:set, hvac_action:action, hvac_modes:["off", "heat"], min_temp:5, max_temp:30, target_temp_step:0.5 } });
const person = (eid, name, state) => ({ entity_id:eid, state, attributes:{ friendly_name:name, device_trackers:[`device_tracker.${eid.split(".")[1]}_phone`] } });
const common = { override:false, schedule_source:"global", heat_allowed:true, heat_source:"switch", away:false, away_source:null, away_since:null, min_temp:5, max_temp:35, target_temp_step:0.5 };

const STATES = Object.fromEntries([
  // Living room: underfloor heating and an A/C, Auto, heating with both.
  { entity_id:"climate.living_room", state:"auto", attributes:{ ...common, friendly_name:"Living room", temperature:22, current_temperature:21.4, hvac_modes:["auto", "heat", "cool", "off"], hvac_action:"heating",
    heat_demand:true, cool_demand:false, cool_target:24, ac_entity:"climate.living_room_ac", ac_owned:true, ac_mode:"heat", ac_resume_at:null, ac_stop_at:null,
    fan_level:"auto", ac_light:"off", outdoor_temperature:4.6, outdoor_average:3.8, outdoor_average_days:3, outdoor_average_since:iso(-3 * 86400000),
    cool_allowed:false, cool_source:"outdoor", schedule_mode:"Active", schedule_color:"#F0883E", next_switch:"2026-12-09T15:00:00Z",
    room_owners:["person.alex", "person.sam"], owners_home:["person.alex"], away_at:null, ifeel_temperature:19, ifeel_action:"start" } },
  { entity_id:"climate.living_room_ac", state:"heat", attributes:{ friendly_name:"Living room A/C", current_temperature:21.9, temperature:22, hvac_action:"heating", hvac_modes:["off", "heat", "cool", "dry", "fan_only"], fan_mode:"auto", fan_modes:["auto", "low", "medium", "high"] } },
  sw("switch.living_room_floor", "Living room floor heating", "on", "mdi:heating-coil"),
  sensor("sensor.living_room_temperature", "Living room temperature", 21.4, "°C", "temperature"),
  sensor("sensor.living_room_humidity", "Living room humidity", 44, "%", "humidity"),
  bin("binary_sensor.living_room_window", "Living room window", "off", "window"),
  bin("binary_sensor.living_room_presence", "Living room presence", "on", "occupancy"),
  sensor("sensor.living_room_floor_power", "Living room floor power", 1180, "W", "power"),
  sensor("sensor.living_room_floor_current", "Living room floor current", 5.1, "A", "current"),
  sensor("sensor.living_room_floor_voltage", "Living room floor voltage", 231.4, "V", "voltage"),
  sensor("sensor.living_room_floor_energy_today", "Living room floor energy today", 6.42, "kWh", "energy"),
  sensor("sensor.living_room_floor_energy_month", "Living room floor energy this month", 58.3, "kWh", "energy"),
  sensor("sensor.living_room_ac_power", "Living room A/C power", 640, "W", "power"),
  sensor("sensor.living_room_ac_energy_today", "Living room A/C energy today", 3.1, "kWh", "energy"),
  sensor("sensor.living_room_ac_energy_month", "Living room A/C energy this month", 27.9, "kWh", "energy"),
  sensor("sensor.living_room_total_power", "Living room total power", 1820, "W", "power"),
  sensor("sensor.living_room_total_energy_month", "Living room total energy this month", 86.2, "kWh", "energy"),
  sw("switch.living_room_ac_display", "Living room A/C display", "off", "mdi:led-on"),
  // iFeel: the temperature the thermostat tells the living room's A/C.
  sensor("sensor.living_room_ifeel_temperature", "Living room iFeel temperature", 19, "°C", "temperature"),
  { entity_id:"sensor.living_room_ifeel_last_sent", state:iso(-42000), attributes:{ friendly_name:"Living room iFeel last sent", device_class:"timestamp" } },
  bin("binary_sensor.living_room_ifeel_confirmed", "Living room iFeel confirmed by A/C", "on"),
  // Magnolia's own entities for the living room (the card finds them on the device).
  sw("switch.living_room_override", "Living room Override", "off"),
  sw("switch.living_room_away", "Living room Away", "off"),
  bin("binary_sensor.living_room_heat_demand", "Living room heat demand", "on", "heat"),
  { entity_id:"button.living_room_apply_schedule", state:"unknown", attributes:{ friendly_name:"Living room Apply schedule" } },

  // Bedroom: radiator valves and underfloor heating, Heat, idle.
  { entity_id:"climate.bedroom", state:"heat", attributes:{ ...common, friendly_name:"Bedroom", temperature:19, current_temperature:19.2, hvac_modes:["heat", "off"], hvac_action:"idle",
    heat_demand:false, trv_entities:["climate.bedroom_valve_window", "climate.bedroom_valve_door"], trv_heat:true, trv_setpoint:20,
    schedule_mode:"Sleep", schedule_color:"#6E7BDB", next_switch:"2026-12-09T20:30:00Z", room_owners:["person.alex", "person.sam"], owners_home:["person.alex"], away_at:null } },
  valve("climate.bedroom_valve_window", "Bedroom valve, window", "heat", 19.6, 20, "idle"),
  valve("climate.bedroom_valve_door", "Bedroom valve, door", "heat", 19.1, 20, "heating"),
  sw("switch.bedroom_floor", "Bedroom floor heating", "off", "mdi:heating-coil"),
  sensor("sensor.bedroom_temperature", "Bedroom temperature", 19.2, "°C", "temperature"),
  bin("binary_sensor.bedroom_window", "Bedroom window", "off", "window"),
  bin("binary_sensor.bedroom_thermostat", "Bedroom wall thermostat", "off", "heat"),

  // Kids' room: radiator valve only, away.
  { entity_id:"climate.kids_room", state:"heat", attributes:{ ...common, friendly_name:"Kids' room", temperature:15, current_temperature:17.8, hvac_modes:["heat", "off"], hvac_action:"idle",
    heat_demand:false, trv_entities:["climate.kids_room_valve"], trv_heat:true, trv_setpoint:15.5, schedule_mode:"Away", schedule_color:"#2BA89A", next_switch:null,
    away:true, away_source:"presence", away_since:iso(-2 * 3600000), room_owners:["person.robin"], owners_home:[], away_at:null } },
  valve("climate.kids_room_valve", "Kids' room valve", "heat", 18.1, 15.5, "idle"),
  sensor("sensor.kids_room_temperature", "Kids' room temperature", 17.8, "°C", "temperature"),
  bin("binary_sensor.kids_room_window", "Kids' room window", "off", "window"),

  // Bathroom: underfloor heating only, window open.
  { entity_id:"climate.bathroom", state:"heat", attributes:{ ...common, friendly_name:"Bathroom", temperature:23, current_temperature:22.1, hvac_modes:["heat", "off"], hvac_action:"idle",
    heat_demand:true, schedule_mode:"Active", schedule_color:"#F0883E", next_switch:"2026-12-09T15:00:00Z" } },
  sw("switch.bathroom_floor", "Bathroom floor heating", "off", "mdi:heating-coil"),
  sensor("sensor.bathroom_temperature", "Bathroom temperature", 22.1, "°C", "temperature"),
  bin("binary_sensor.bathroom_window", "Bathroom window", "on", "window"),
  sensor("sensor.bathroom_floor_power", "Bathroom floor power", 0, "W", "power"),
  sensor("sensor.bathroom_floor_energy_month", "Bathroom floor energy this month", 31.7, "kWh", "energy"),

  // Office: A/C only, Off.
  { entity_id:"climate.office", state:"off", attributes:{ ...common, friendly_name:"Office", temperature:21, current_temperature:18.9, hvac_modes:["auto", "heat", "cool", "off"], hvac_action:"off",
    heat_demand:false, cool_demand:false, cool_target:23, ac_entity:"climate.office_ac", ac_owned:false, ac_mode:null, fan_level:"quiet", ac_light:null,
    outdoor_temperature:4.6, cool_allowed:false, cool_source:"outdoor", schedule_mode:"Off", schedule_color:"#9AA0A6", next_switch:"2026-12-10T04:30:00Z" } },
  { entity_id:"climate.office_ac", state:"off", attributes:{ friendly_name:"Office A/C", current_temperature:19.0, temperature:21, hvac_action:"off", hvac_modes:["off", "heat", "cool", "fan_only"], fan_mode:"low", fan_modes:["auto", "low", "medium", "high"] } },
  sensor("sensor.office_temperature", "Office temperature", 18.9, "°C", "temperature"),
  bin("binary_sensor.office_window", "Office window", "off", "window"),

  // Shared.
  sw("input_boolean.heating", "Heating", "on", "mdi:radiator"),
  sw("input_boolean.cooling", "Cooling", "off", "mdi:snowflake"),
  sensor("sensor.outdoor_temperature", "Outdoor temperature", 4.6, "°C", "temperature"),
  sensor("sensor.weather_temperature", "Weather temperature", 5.0, "°C", "temperature"),
  person("person.alex", "Alex", "home"),
  person("person.sam", "Sam", "work"),
  person("person.robin", "Robin", "not_home"),
].map(s => [s.entity_id, s]));

const schedule = () => {
  const workday = [{ s:0, m:"sleep" }, { s:390, m:"active" }, { s:510, m:"away" }, { s:1020, m:"active" }, { s:1350, m:"sleep" }];
  const weekend = [{ s:0, m:"sleep" }, { s:480, m:"active" }, { s:1380, m:"sleep" }];
  const friday = [{ s:0, m:"sleep" }, { s:390, m:"active" }, { s:510, m:"away" }, { s:960, m:"active" }, { s:1410, m:"sleep" }];
  return {
    modes:{
      active:{ name:"Active", temp:22, color:"#F0883E", fan:"auto", light:"off" },
      sleep:{ name:"Sleep", temp:19, color:"#6E7BDB", fan:"quiet", light:"off" },
      away:{ name:"Away", temp:15, color:"#2BA89A", fan:"auto", light:null },
      off:{ name:"Off", temp:null, color:"#9AA0A6", fan:null, light:null },
      eco:{ name:"Eco", temp:20, color:"#7CB342", fan:"low", light:null },
    },
    profiles:[
      { id:"workday", name:"Workday", segs:workday },
      { id:"weekend", name:"Weekend", segs:weekend },
      { id:"home", name:"Home all day", segs:[{ s:0, m:"sleep" }, { s:420, m:"active" }, { s:780, m:"eco" }, { s:960, m:"active" }, { s:1350, m:"sleep" }] },
      { id:"away", name:"Away all day", segs:[{ s:0, m:"away" }] },
      { id:"off", name:"All day off", segs:[{ s:0, m:"off" }], locked:true },
    ],
    days:[workday, workday, workday, workday, friday, weekend, weekend],
    overrides:[
      { from:"2026-12-24", to:"2026-12-26", p:2, label:"Christmas" },
      { from:"2026-12-31", to:"2027-01-01", p:2, label:"New Year" },
      { from:"2027-01-15", to:"2027-01-18", p:3, label:"Ski trip" },
    ],
  };
};

const thermostat = (entry_id, title, area_id, climate, options, extra = {}) => ({
  entry_id, title, loaded:true, area_id, device_id:"dev_" + entry_id,
  entities:{ climate, override:`switch.${climate.split(".")[1]}_override`, away:`switch.${climate.split(".")[1]}_away`,
    apply_schedule:`button.${climate.split(".")[1]}_apply_schedule`, heat_demand:`binary_sensor.${climate.split(".")[1]}_heat_demand`, ...extra },
  options:{ deviation:0.3, window_grace:60, away_on_leave:true, home_on_return:true, away_delay:10, ...options },
});

const STATE = {
  thermostats:[
    thermostat("e_bath", "Bathroom", "bathroom", "climate.bathroom", { window_entity:"binary_sensor.bathroom_window", temperature_entity:"sensor.bathroom_temperature",
      heater_entity:"switch.bathroom_floor", power_entity:"sensor.bathroom_floor_power", energy_month_entity:"sensor.bathroom_floor_energy_month", deviation:0.2, window_grace:120 }),
    thermostat("e_bed", "Bedroom", "bedroom", "climate.bedroom", { window_entity:"binary_sensor.bedroom_window", temperature_entity:"sensor.bedroom_temperature",
      thermostat_request_entity:"binary_sensor.bedroom_thermostat", heater_entity:"switch.bedroom_floor",
      trv_entities:["climate.bedroom_valve_window", "climate.bedroom_valve_door"], trv_offset:1, room_owners:["person.alex", "person.sam"] }),
    thermostat("e_kids", "Kids' room", "kids_room", "climate.kids_room", { window_entity:"binary_sensor.kids_room_window", temperature_entity:"sensor.kids_room_temperature",
      trv_entities:["climate.kids_room_valve"], trv_offset:0.5, room_owners:["person.robin"], away_delay:30 }),
    thermostat("e_living", "Living room", "living_room", "climate.living_room", { window_entity:"binary_sensor.living_room_window", temperature_entity:"sensor.living_room_temperature",
      presence_entity:"binary_sensor.living_room_presence", heater_entity:"switch.living_room_floor", ac_entity:"climate.living_room_ac", ac_light_entity:"switch.living_room_ac_display",
      power_entity:"sensor.living_room_floor_power", current_entity:"sensor.living_room_floor_current", voltage_entity:"sensor.living_room_floor_voltage",
      energy_today_entity:"sensor.living_room_floor_energy_today", energy_month_entity:"sensor.living_room_floor_energy_month",
      ac_power_entity:"sensor.living_room_ac_power", ac_energy_today_entity:"sensor.living_room_ac_energy_today", ac_energy_month_entity:"sensor.living_room_ac_energy_month",
      totals_enabled:true, total_power_entity:"sensor.living_room_total_power", total_energy_month_entity:"sensor.living_room_total_energy_month",
      cool_offset:2, ac_restart_delay:5, ac_min_run:2, ac_control:"self", room_owners:["person.alex", "person.sam"],
      ifeel_enabled:true, ifeel_remote:"gree", ifeel_emitter:"infrared.living_room_ir", ifeel_confirm_mode:"auto" },
      { cool_demand:"binary_sensor.living_room_cool_demand", ifeel_temperature:"sensor.living_room_ifeel_temperature",
        ifeel_last_sent:"sensor.living_room_ifeel_last_sent", ifeel_confirmed:"binary_sensor.living_room_ifeel_confirmed" }),
    thermostat("e_office", "Office", "office", "climate.office", { window_entity:"binary_sensor.office_window", temperature_entity:"sensor.office_temperature",
      ac_entity:"climate.office_ac", ac_heat_enabled:true, ac_cool_enabled:true, room_owners:["person.sam"] }),
  ],
  candidates:{},
  areas:[["bathroom", "Bathroom"], ["bedroom", "Bedroom"], ["kids_room", "Kids' room"], ["living_room", "Living room"], ["office", "Office"]].map(([area_id, name]) => ({ area_id, name })),
  settings:{ default_master_entity:"input_boolean.heating", cool_master_entity:"input_boolean.cooling", season:"heat", schedule:schedule(),
    outdoor_entity:"sensor.outdoor_temperature", outdoor_fallback_entity:"sensor.weather_temperature", outdoor_average:true, outdoor_average_days:3,
    ac_heat_below:20, ac_cool_above:18, ac_command_delay:10, ac_startup_delay:2, sensor_timeout:6, sensor_stale_action:"stop" },
  // iFeel remotes: the built-in Gree one and one learned from a TCL remote.
  ifeel:{ learning:false,
    remotes:[
      { id:"gree", name:"Gree iFeel", built_in:true, minimum:1, maximum:50, step:1, temperatures:null, bits:16, checks:0, reports:true, command:null, needs_settings:false, error:null, data:null },
      { id:"tcl", name:"TCL Elite", built_in:false, minimum:1, maximum:50, step:1, temperatures:null, bits:32, checks:1, reports:true, needs_settings:false, error:null, data:{ format:1, name:"TCL Elite" },
        command:{ temperatures:Array.from({ length:16 }, (_, i) => i + 16), modes:["heat", "cool"], fans:["auto", "low", "medium", "high"], ifeel:true, parts:6, bits:201, unknown:150,
          fields:[{ what:"set", where:"part 1, bits 9–12" }, { what:"ifeel", where:"part 2, bit 11" }, { what:"mode", where:"part 1, bits 1–4" }, { what:"fan", where:"part 1, bits 5–6" }, { what:"checksum", where:"part 2, bits 25–32" }] } },
    ],
    emitters:[{ entity_id:"infrared.living_room_ir", name:"Living room IR emitter" }, { entity_id:"infrared.office_ir", name:"Office IR emitter" }],
    receivers:[{ entity_id:"infrared.living_room_ir_receiver", name:"Living room IR receiver" }] },
};
// The entities offered for each input, as the integration's API filters them.
const pick = (domains, cls) => Object.values(STATES).filter(s => domains.includes(s.entity_id.split(".")[0]) && (!cls || s.attributes.device_class === cls)
  && !/_(override|away|heat_demand|apply_schedule)$/.test(s.entity_id) && !/^climate\.(living_room|bedroom|kids_room|bathroom|office)$/.test(s.entity_id))
  .map(s => ({ entity_id:s.entity_id, name:s.attributes.friendly_name })).sort((a, b) => a.entity_id.localeCompare(b.entity_id));
const C = STATE.candidates;
C.master_entity = C.cool_master_entity = pick(["input_boolean"]);
C.thermostat_request_entity = C.window_entity = C.presence_entity = pick(["binary_sensor"]);
C.temperature_entity = C.outdoor_entity = C.outdoor_fallback_entity = pick(["sensor"], "temperature");
C.heater_entity = C.ac_light_entity = pick(["switch", "light"]);
C.ac_entity = C.trv_entities = pick(["climate"]);
C.room_owners = pick(["person"]);
C.ifeel_confirm = [{ entity_id:"climate.living_room_ac", name:"Living room A/C" }];
for (const [cls, keys] of Object.entries({ power:["power", "ac_power", "total_power"], current:["current", "ac_current", "total_current"], voltage:["voltage", "ac_voltage"],
  energy:["energy_today", "energy_month", "ac_energy_today", "ac_energy_month", "total_energy_today", "total_energy_month"] }))
  for (const k of keys) C[`${k}_entity`] = pick(["sensor"], cls);

// ---------------------------------------------------------------- browser

const browser = await chromium.launch();
async function page(width, height){
  const p = await browser.newPage({ viewport:{ width, height }, deviceScaleFactor:2, colorScheme:"dark", timezoneId:TZ, locale:"en-GB" });
  await p.clock.setFixedTime(now);
  p.on("pageerror", e => { console.error("page error:", e.message); process.exitCode = 1; });
  await p.setContent(`<!DOCTYPE html><html><head><style>html,body{margin:0;background:#111111;font-family:Roboto,system-ui,sans-serif}body{${DARK}}</style></head><body></body></html>`);
  return p;
}
async function openPanel(width = 1440, height = 900){
  const p = await page(width, height);
  await p.addScriptTag({ content:PANEL });
  await p.evaluate(({ states, state, h }) => {
    const el = document.createElement("magnolia-thermostat-panel");
    el.style.display = "block"; el.style.height = h + "px";
    document.body.appendChild(el);
    el.hass = { states, themes:{ darkMode:true }, user:{ is_admin:true }, locale:{ language:"en" }, language:"en",
      callApi: async (method, path) => method !== "GET" ? {} : path.endsWith("/learn") ? { step:null } : JSON.parse(JSON.stringify(state)), callService: async () => {} };
  }, { states:STATES, state:STATE, h:height });
  const root = p.locator("magnolia-thermostat-panel");
  await root.locator("#tab-status").waitFor();
  await p.waitForTimeout(300);
  return { p, root };
}
const want = name => !ONLY || ONLY.includes(name);
const save = async (loc, name) => { await (typeof loc.page === "function" ? loc.page() : loc).waitForTimeout(250); await loc.screenshot({ path:`${OUT}/${name}.png`, animations:"disabled" }); console.log("saved", name); };
const pickRoom = async (root, title) => { await root.locator(".item, [data-act='select']", { hasText:title }).first().click(); await root.page().waitForTimeout(200); };

const tab = async (root, id) => { await root.locator("#tab-" + id).click(); await root.page().waitForTimeout(200); };
const help = async (p, root, key, name) => {
  await root.locator(`[data-act="help"][data-help="${key}"]`).first().click();
  const sheet = root.locator(".sheet"); await sheet.waitFor(); await p.waitForTimeout(400);
  await save(sheet, name);
  await root.locator('.sheet [data-act="sheet-close"]').click();
};
const room = async (title, width, height) => { const o = await openPanel(width, height); await pickRoom(o.root, title); return o; };
const settings = async (id) => {
  const o = await openPanel();
  await o.root.locator("#settingsBtn").click(); await o.p.waitForTimeout(300);
  if (id) await tab(o.root, id);
  return o;
};

// An element with some room around it.
const around = async (p, loc, name, pad = 16) => {
  await loc.scrollIntoViewIfNeeded(); await p.waitForTimeout(250);
  const b = await loc.boundingBox();
  await p.screenshot({ path:`${OUT}/${name}.png`, animations:"disabled", clip:{ x:b.x - pad, y:b.y - pad, width:b.width + 2 * pad, height:b.height + 2 * pad } });
  console.log("saved", name);
};
// Outside Home Assistant there is no <ha-card> or <ha-icon>: stand-ins that draw the
// Material Design Icons (the @mdi/js package, found through NODE_PATH; without it the icons stay blank).
let mdi = {};
try { mdi = require("@mdi/js"); } catch (_) { console.warn("@mdi/js not found: the card's icons are left blank"); }
const ICONS = Object.fromEntries([...new Set([...CARD.matchAll(/mdi:[a-z0-9-]+/g), ...JSON.stringify(STATES).matchAll(/mdi:[a-z0-9-]+/g)].map(m => m[0]))]
  .map(n => [n, mdi["mdi" + n.slice(4).replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase())]]).filter(([, d]) => d));
const STUBS = icons => {
  customElements.define("ha-card", class extends HTMLElement {
    connectedCallback(){ this.style.cssText = "display:block;background:var(--ha-card-background);border:1px solid var(--ha-card-border-color);border-radius:var(--ha-card-border-radius);color:var(--primary-text-color)"; }
  });
  customElements.define("ha-icon", class extends HTMLElement {
    static get observedAttributes(){ return ["icon"]; }
    connectedCallback(){ this.style.display = "inline-flex"; this.draw(); }
    attributeChangedCallback(){ this.draw(); }
    draw(){ const d = icons[this.getAttribute("icon")] || ""; this.innerHTML = `<svg viewBox="0 0 24 24" style="width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px);display:block"><path fill="currentColor" d="${d}"/></svg>`; }
  });
};

async function card(config, width = 520, states = STATES){
  const p = await page(width + 48, 900);
  await p.evaluate(STUBS, ICONS);
  await p.addScriptTag({ content:CARD });
  await p.evaluate(({ states, config, width }) => {
    const el = document.createElement("magnolia-thermostat-card");
    el.style.cssText = `display:block;width:${width}px;margin:24px`;
    el.setConfig(config);
    document.body.appendChild(el);
    el.hass = { states, entities:{}, themes:{ darkMode:true }, user:{ is_admin:true }, locale:{ language:"en" }, language:"en",
      formatEntityState: s => s.state, callService: async () => {} };
  }, { states, config, width });
  await p.waitForTimeout(1500);
  return { p, el:p.locator("magnolia-thermostat-card") };
}
const LIVING = {
  entity:"climate.living_room",
  entities:{ master:"input_boolean.heating", window:"binary_sensor.living_room_window", presence:"binary_sensor.living_room_presence", heater:"switch.living_room_floor",
    heat_demand:"binary_sensor.living_room_heat_demand", power:"sensor.living_room_floor_power", energy_month:"sensor.living_room_floor_energy_month", ac_power:"sensor.living_room_ac_power",
    total_power:"sensor.living_room_total_power", total_energy_month:"sensor.living_room_total_energy_month", away:"switch.living_room_away" },
  humidity_entity:"sensor.living_room_humidity", price:0.18, currency:"EUR",
};

// The living room with changes: its climate attributes, and other entities' states.
const living = (attrs, state = {}, others = {}) => {
  const out = JSON.parse(JSON.stringify(STATES)), c = out["climate.living_room"];
  Object.assign(c.attributes, attrs); Object.assign(c, state);
  for (const [eid, st] of Object.entries(others)) Object.assign(out[eid], st);
  return out;
};
const CARD_FIELDS = ["temperature", "target", "outdoor", "ac"];

// A section of the page: its heading and the card under it.
const section = async (p, root, title, name) => {
  const box = await root.evaluate((el, title) => {
    const h = [...el.shadowRoot.querySelectorAll(".sechead h3")].find(x => x.textContent.trim() === title);
    const head = h.closest(".sechead"), body = head.nextElementSibling;
    head.scrollIntoView({ block:"start" });
    const a = head.getBoundingClientRect(), b = body.getBoundingClientRect();
    return { x:Math.min(a.left, b.left), y:a.top, width:Math.max(a.right, b.right) - Math.min(a.left, b.left), height:b.bottom - a.top };
  }, title);
  await p.waitForTimeout(250);
  const pad = 16;
  await p.screenshot({ path:`${OUT}/${name}.png`, animations:"disabled", clip:{ x:box.x - pad, y:box.y - pad, width:box.width + 2 * pad, height:box.height + 2 * pad } });
  console.log("saved", name);
};
const TALL = 2600;

const SHOTS = [
  ["panel-status", async () => { const { p } = await room("Living room"); await save(p, "panel-status"); }],
  ["panel-general", async () => {
    const { p, root } = await room("Living room", 1440, TALL); await tab(root, "general");
    await section(p, root, "Room owners", "panel-room-owners");
    await section(p, root, "Devices", "panel-devices");
  }],
  ["panel-valves", async () => { const { p, root } = await room("Bedroom", 1440, TALL); await tab(root, "inputs"); await around(p, root.locator("#row-trv_entities"), "panel-valves"); }],
  ["panel-hysteresis", async () => {
    const { p, root } = await room("Living room"); await tab(root, "hysteresis");
    await save(p, "panel-hysteresis");
    await help(p, root, "deviation", "help-deviation");
  }],
  ["settings-general", async () => { const { p, root } = await settings(); await save(p, "settings-general"); }],
  ["settings-ac", async () => { const { p, root } = await settings("ac"); await save(p, "settings-ac"); await help(p, root, "outdoor_limits", "help-outdoor-limits"); }],
  ["settings-week", async () => {
    const { p, root } = await settings("week");
    await p.setViewportSize({ width:1440, height:TALL }); await p.waitForTimeout(300);
    await section(p, root, "Temperatures", "settings-temperatures");
    await section(p, root, "Week schedule", "settings-week");
  }],
  ["panel-ifeel", async () => {
    const { p, root } = await room("Living room"); await tab(root, "ifeel"); await save(p, "panel-ifeel");
  }],
  ["settings-remotes", async () => {
    const { p, root } = await settings("remotes"); await save(p, "settings-remotes");
    await root.locator('#tp-remotes [data-act="r-open"][data-id="tcl"]').click(); await p.waitForTimeout(300);
    await save(p, "settings-remote");
  }],
  ["settings-overrides", async () => { const { p, root } = await settings("overrides"); await save(p, "settings-overrides"); }],
  ["settings-profiles", async () => { const { p } = await settings("profiles"); await save(p, "settings-profiles"); }],
  ["card-icons", async () => {
    const { p, el } = await card({ ...LIVING, view:"icons", fields:CARD_FIELDS });
    await around(p, el, "card-icons", 24);
  }],
  // Status and presence as icons: the flame flashing while heating, the motion sensor icon.
  ["card-icon-styles", async () => {
    const { p, el } = await card({ ...LIVING, view:"icons", fields:CARD_FIELDS, status_style:"icon", presence_style:"icon" });
    await around(p, el, "card-icon-styles", 24);
  }],
  // The room just emptied: counting down to the lowered target, and the A/C waiting out its restart delay.
  ["card-countdowns", async () => {
    const states = living({ hvac_action:"idle", heat_demand:true, ac_mode:"heat", ac_resume_at:"2026-12-09T12:22:15Z", presence_setback_at:"2026-12-09T12:26:30Z", presence_setback:0 },
      {}, { "binary_sensor.living_room_presence":{ state:"off" }, "climate.living_room_ac":{ state:"off", attributes:{ ...STATES["climate.living_room_ac"].attributes, hvac_action:"off" } },
        "switch.living_room_floor":{ state:"off" }, "sensor.living_room_ac_power":{ state:"0" }, "sensor.living_room_floor_power":{ state:"0" } });
    const { p, el } = await card({ ...LIVING, view:"icons", fields:CARD_FIELDS }, 520, states);
    await around(p, el, "card-countdowns", 24);
  }],
  // Nobody in the room: the target is lowered by 2 °C, shown flashing until someone is back.
  ["card-empty-room", async () => {
    const states = living({ hvac_action:"idle", heat_demand:false, presence_setback:2, presence_setback_at:null },
      {}, { "binary_sensor.living_room_presence":{ state:"off" }, "switch.living_room_floor":{ state:"off" }, "sensor.living_room_floor_power":{ state:"0" },
        "climate.living_room_ac":{ attributes:{ ...STATES["climate.living_room_ac"].attributes, temperature:20, hvac_action:"idle" } }, "sensor.living_room_ac_power":{ state:"18" } });
    const { p, el } = await card({ ...LIVING, view:"icons", fields:CARD_FIELDS }, 520, states);
    await around(p, el, "card-empty-room", 24);
  }],
];

for (const [name, fn] of SHOTS) if (want(name)) await fn();
await browser.close();
