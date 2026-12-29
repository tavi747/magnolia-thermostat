// Magnolia Thermostat dashboard card: custom:magnolia-thermostat-card
//
// Shows one thermostat of the Magnolia Thermostat integration: an animated
// underfloor-heating scene (canvas) or, with `view: icons`, three state icons
// (underfloor relay, A/C, window), a status that follows the heating relay,
// a window indicator, a configurable grid of value tiles and -/+ buttons for
// the target temperature.
//
// The card finds the thermostat's companion entities (window, relay, master,
// power, energy...) on the climate entity's device, so `entity` is the only
// required option. Any of them can be overridden with `entities:`.

(() => {
  const TAG = "magnolia-thermostat-card";
  const EDITOR_TAG = `${TAG}-editor`;
  const DOMAIN = "magnolia_thermostat";
  if (customElements.get(TAG)) return;

  // ------------------------------------------------------------------ fields

  // Tiles the card can show, in their default order.
  const FIELDS = {
    temperature: { label: "Temperature", icon: "mdi:thermometer" },
    target: { label: "Target", icon: "mdi:crosshairs-gps" },
    humidity: { label: "Humidity", icon: "mdi:water-percent" },
    power: { label: "Power", icon: "mdi:flash" },
    current: { label: "Current", icon: "mdi:current-ac" },
    voltage: { label: "Voltage", icon: "mdi:sine-wave" },
    energy_today: { label: "Today", icon: "mdi:calendar-today" },
    energy_month: { label: "This month", icon: "mdi:calendar-month" },
    cost_today: { label: "Cost today", icon: "mdi:cash" },
    cost_month: { label: "Cost this month", icon: "mdi:cash-multiple" },
    floor_power: { label: "Underfloor power", icon: "mdi:flash" },
    floor_energy_today: { label: "Underfloor today", icon: "mdi:calendar-today" },
    floor_energy_month: { label: "Underfloor month", icon: "mdi:calendar-month" },
    ac_power: { label: "A/C power", icon: "mdi:flash" },
    ac_current: { label: "A/C current", icon: "mdi:current-ac" },
    ac_energy_today: { label: "A/C today", icon: "mdi:calendar-today" },
    ac_energy_month: { label: "A/C month", icon: "mdi:calendar-month" },
    window: { label: "Window", icon: "mdi:window-closed-variant" },
    relay: { label: "Heating relay", icon: "mdi:radiator" },
    master: { label: "Master switch", icon: "mdi:home-thermometer" },
    thermostat_request: { label: "Thermostat request", icon: "mdi:thermostat" },
    heat_demand: { label: "Heat demand", icon: "mdi:fire" },
    cool_demand: { label: "Cool demand", icon: "mdi:snowflake" },
    ac: { label: "A/C", icon: "mdi:air-conditioner" },
    fan: { label: "A/C fan", icon: "mdi:fan" },
    outdoor: { label: "Outside", icon: "mdi:home-thermometer-outline" },
    // The average outdoor temperature that decides heating and cooling, while it is on in Settings.
    outdoor_average: { label: "Outside average", icon: "mdi:chart-bell-curve-cumulative" },
    mode: { label: "Mode", icon: "mdi:power" },
    thresholds: { label: "On / off at", icon: "mdi:arrow-expand-vertical" },
  };
  // "fan" shows only on thermostats with an A/C.
  const DEFAULT_FIELDS = ["temperature", "target", "fan", "power", "energy_month", "cost_month", "window"];

  // Companion entities, keyed by the integration's translation keys.
  const ROLES = [
    "master", "thermostat_request", "window", "presence", "heater", "heat_demand", "cool_demand",
    "power", "current", "voltage", "energy_month", "energy_today",
    "ac_power", "ac_current", "ac_voltage", "ac_energy_month", "ac_energy_today",
    "total_power", "total_current", "total_energy_month", "total_energy_today",
    "deviation", "window_grace", "cool_offset", "apply_schedule", "away",
  ];
  const MODE_TEXT = { auto: "Auto", heat: "Heat", cool: "Cool", off: "Off" };

  // Display modes: the animated scene, or three state icons.
  const VIEWS = ["graphical", "icons"];

  // The status and presence indicators: a dot with text, or icons alone.
  const INDICATOR_STYLES = ["text", "icon"];

  const DEFAULTS = {
    view: "graphical",
    fields: DEFAULT_FIELDS,
    step: 0.5,
    decimals: 2,
    show_status: true,
    status_style: "text",
    show_window: true,
    show_request: true,
    show_presence: true,
    presence_style: "text",
    show_owners: true,
    show_controls: true,
    show_apply: true,
    show_away: true,
    animations: true,
    ac_power_threshold: 50,
  };

  // A tapped On/Off or Override shows at once. Without the thermostat's
  // confirmation within CONFIRM_MS (or CONFIRM_GRACE_MS after the call
  // returned), the button goes back to the thermostat's real state.
  const CONFIRM_MS = 8000;
  const CONFIRM_GRACE_MS = 1500;

  const num = (v) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : null;
  };
  const isOn = (st) => !!st && st.state === "on";
  const isKnown = (st) => !!st && st.state !== "unavailable" && st.state !== "unknown";
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  // A power sensor's value in W, or null.
  const watts = (st) => {
    if (!isKnown(st)) return null;
    const v = num(st.state);
    if (v == null) return null;
    const u = st.attributes.unit_of_measurement;
    return u === "kW" ? v * 1000 : u === "MW" ? v * 1e6 : u === "mW" ? v / 1000 : v;
  };
  // The entity a mirror sensor copies (the real relay or window), else itself.
  const sourceOf = (st) => (st && st.attributes.source_entity) || (st && st.entity_id);
  const AC_TEXT = { heat: "Heating", cool: "Cooling", dry: "Drying", fan_only: "Fan" };
  const ACTION_MODE = { heating: "heat", cooling: "cool", drying: "dry", fan: "fan_only" };
  const MODE_CLASS = { heat: "heat", cool: "cool", dry: "dry", fan_only: "fan" };
  // Used when Home Assistant's own icon element is not available.
  const DOMAIN_ICON = { switch: "mdi:toggle-switch-variant", light: "mdi:lightbulb", input_boolean: "mdi:toggle-switch-outline", climate: "mdi:air-conditioner", binary_sensor: "mdi:window-closed-variant" };

  // Seconds as m:ss, or h:mm:ss from an hour on.
  const clockText = (s) => {
    const two = (n) => String(n).padStart(2, "0"), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
    return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
  };

  // ------------------------------------------------------------------ styles

  const CSS = `
:host{display:block;height:100%;
  --ct-heat:var(--state-climate-heat-color,#ff8a3d);
  --ct-cool:var(--state-climate-cool-color,#2b9af9);
  --ct-cold:var(--state-climate-cool-color,#4fa3ff);
  --ct-ok:var(--success-color,#43a047);
  --ct-presence:#ff1744;
  --ct-status-heat:#ff1744;
  --ct-status-cool:#4fc3f7;
  --ct-away:#2BA89A;
  --ct-empty:#ff7b7b;
  --ct-icon-heat:#e53935;
  --ct-icon-cool:#1e88e5;
  --ct-icon-dry:#26a69a;
  --ct-icon-fan:#8d9ba8;
  --ct-tile:rgba(127,127,127,.09)}
ha-card{height:100%;box-sizing:border-box;overflow:hidden;container-type:inline-size}
.wrap{padding:12px 14px 14px;display:flex;flex-direction:column;gap:12px}
.head{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}
.name{font-size:16px;font-weight:500;color:var(--primary-text-color);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.chips{display:flex;align-items:center;gap:10px;flex:none}
.status{display:flex;align-items:center;gap:7px;font-size:14px;color:var(--secondary-text-color);white-space:nowrap}
.dot{width:10px;height:10px;border-radius:50%;background:var(--disabled-text-color,#9e9e9e);flex:none}
.heating .main{color:var(--primary-text-color)}
.heating .main .dot{background:var(--ct-heat);box-shadow:0 0 0 3px color-mix(in srgb,var(--ct-heat) 30%,transparent);animation:ct-pulse 1.8s ease-in-out infinite}
.cooling .main{color:var(--primary-text-color)}
.cooling .main .dot{background:var(--ct-cool);box-shadow:0 0 0 3px color-mix(in srgb,var(--ct-cool) 30%,transparent)}
.idle .main .dot{background:color-mix(in srgb,var(--ct-heat) 45%,var(--disabled-text-color,#9e9e9e))}
.warn .main .dot{background:var(--warning-color,#ffa726)}
.req{cursor:pointer}
.req .dot{background:var(--disabled-text-color,#9e9e9e);transition:background .3s,box-shadow .3s}
.req.on{color:var(--primary-text-color)}
.req.on .dot{background:var(--ct-heat);box-shadow:0 0 0 3px color-mix(in srgb,var(--ct-heat) 30%,transparent)}
.pres{cursor:pointer}
.pres .dot{background:var(--disabled-text-color,#9e9e9e);transition:background .3s,box-shadow .3s}
.pres.on{color:var(--primary-text-color)}
.pres.on .dot{background:var(--ct-presence);box-shadow:0 0 0 3px color-mix(in srgb,var(--ct-presence) 35%,transparent);animation:ct-pres-flash 1s ease-in-out infinite}
@keyframes ct-pres-flash{50%{opacity:.25;box-shadow:0 0 0 6px color-mix(in srgb,var(--ct-presence) 10%,transparent)}}
/* Indicators shown as icons: grey, or flashing in their color (--ci) while on. */
.status ha-icon{--mdc-icon-size:20px;flex:none;color:var(--disabled-text-color,#9e9e9e);transition:color .3s}
.pres.on ha-icon,.heating .main .sheat,.cooling .main .scool{color:var(--ci);filter:drop-shadow(0 0 3px color-mix(in srgb,var(--ci) 60%,transparent));animation:ct-icon-flash 1s ease-in-out infinite}
.pres{--ci:var(--ct-presence)}
.main .sheat{--ci:var(--ct-status-heat)}
.main .scool{--ci:var(--ct-status-cool)}
.warn .main .sheat{color:var(--warning-color,#ffa726)}
@keyframes ct-icon-flash{50%{opacity:.25;filter:drop-shadow(0 0 6px color-mix(in srgb,var(--ci) 20%,transparent))}}
.still .pres.on .dot,.still .status ha-icon{animation:none!important}
@media (prefers-reduced-motion:reduce){.pres.on .dot,.status ha-icon{animation:none!important}}
@keyframes ct-pulse{50%{box-shadow:0 0 0 6px color-mix(in srgb,var(--ct-heat) 10%,transparent)}}
.win{display:flex;align-items:center;gap:4px;font-size:12px;font-weight:500;padding:3px 9px 3px 6px;border-radius:12px;
  background:rgba(127,127,127,.12);color:var(--secondary-text-color);cursor:pointer;white-space:nowrap}
.win ha-icon{--mdc-icon-size:16px}
.win.open{background:color-mix(in srgb,var(--ct-cold) 20%,transparent);color:var(--ct-cold)}
.body{display:grid;grid-template-columns:auto minmax(0,1fr);gap:14px;align-items:start}
.illus{width:var(--ct-illustration-size,150px);aspect-ratio:120/140;border-radius:16px;overflow:hidden;cursor:pointer;
  background:radial-gradient(circle at 50% 40%,rgba(127,127,127,.10),rgba(127,127,127,.03) 70%)}
.illus canvas{width:100%;height:100%;display:block}
.unavailable .illus{opacity:.5;filter:grayscale(1)}
.tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.tiles:empty{display:none}
.tile{display:flex;flex-direction:column;padding:6px 9px;border-radius:10px;background:var(--ct-tile);min-width:0;cursor:pointer}
.tile .v{font-size:14px;font-weight:600;color:var(--primary-text-color);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tile .l{display:flex;align-items:center;gap:3px;font-size:11px;color:var(--secondary-text-color);min-width:0}
.tile .l span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tile .l ha-icon{--mdc-icon-size:13px;flex:none}
.tile[data-f=temperature] .l ha-icon{color:#29b6f6}
.tile[data-f=power] .l ha-icon,.tile.on[data-f=relay] .l ha-icon,.tile.on[data-f=heat_demand] .l ha-icon{color:var(--ct-heat)}
.tile.open[data-f=window] .l ha-icon{color:var(--ct-cold)}
.tile.on[data-f=fan] .l ha-icon{color:var(--primary-color);display:inline-flex;animation:ct-spin 2.4s linear infinite}
@media (prefers-reduced-motion:reduce){.tile.on[data-f=fan] .l ha-icon{animation:none}}
/* The target (− / value / +) on its own row, the other buttons spread out on the row below. */
.ctl{display:flex;flex-direction:column;gap:8px}
.ctl .temp,.ctl .btns{display:flex;align-items:center;gap:8px}
.ctl .btns button{flex:1 1 0;width:auto;min-width:0}
.ctl button{border:0;cursor:pointer;display:grid;place-items:center;flex:none;width:44px;height:44px;border-radius:12px;
  background:rgba(127,127,127,.14);color:var(--primary-text-color);transition:background .2s,color .2s,transform .1s;-webkit-tap-highlight-color:transparent}
.ctl button:hover{background:rgba(127,127,127,.24)}
.ctl button:active{transform:scale(.92)}
.ctl button:disabled{opacity:.4;cursor:default;transform:none}
.ctl button:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}
.ctl button ha-icon{--mdc-icon-size:22px}
.ctl .mode.on{background:var(--ct-heat);color:#fff}
.ctl .ovr.on{background:var(--warning-color,#ffa726);color:#fff}
/* Tapped, waiting for the thermostat to confirm. */
.ctl button.pending{opacity:.8}
.ctl .apply.busy ha-icon{animation:ct-spin .8s linear}
.ctl .away.on{background:var(--ct-away);color:#fff}
/* All room owners are out but Away is off: outlined, and pulsing while it waits out its delay. */
.ctl .away.out{box-shadow:inset 0 0 0 2px var(--ct-away);color:var(--ct-away)}
.ctl .away.wait{animation:ct-away-pulse 1.6s ease-in-out infinite}
@keyframes ct-away-pulse{50%{box-shadow:inset 0 0 0 2px var(--ct-away),0 0 0 4px color-mix(in srgb,var(--ct-away) 25%,transparent)}}
.still .ctl .away.wait{animation:none}
@media (prefers-reduced-motion:reduce){.ctl .away.wait{animation:none}}
.own{display:flex;align-items:center;gap:4px;font-size:12px;font-weight:500;padding:3px 9px 3px 6px;border-radius:12px;max-width:180px;
  background:rgba(127,127,127,.12);color:var(--secondary-text-color);cursor:pointer;white-space:nowrap}
.own span{overflow:hidden;text-overflow:ellipsis}
.own ha-icon{--mdc-icon-size:16px;flex:none}
.own.home{color:var(--primary-text-color)}
.own.out{background:color-mix(in srgb,var(--ct-away) 20%,transparent);color:var(--ct-away)}
/* Nobody in the room: a countdown until the target is lowered, then the lowered target, flashing light red. */
.empty{--ce:color-mix(in srgb,var(--ct-empty) 80%,var(--primary-text-color));display:flex;align-items:center;gap:3px;font-size:12px;font-weight:500;padding:3px 8px 3px 5px;border-radius:12px;
  background:rgba(127,127,127,.12);color:var(--primary-text-color);cursor:pointer;white-space:nowrap;font-variant-numeric:tabular-nums}
.empty ha-icon{--mdc-icon-size:16px;flex:none}
.empty.low{background:color-mix(in srgb,var(--ct-empty) 24%,transparent);color:var(--ce);animation:ct-empty-flash 1.4s ease-in-out infinite}
.empty:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}
/* The A/C waits out its restart delay: a countdown until it starts, orange before heating, blue before cooling. */
.acwait{--ca:var(--ct-heat);display:flex;align-items:center;gap:4px;font-size:12px;font-weight:500;padding:3px 8px 3px 6px;border-radius:12px;
  background:color-mix(in srgb,var(--ca) 20%,transparent);color:var(--primary-text-color);cursor:pointer;white-space:nowrap;font-variant-numeric:tabular-nums}
.acwait.cool{--ca:var(--ct-cool)}
.acwait ha-icon{--mdc-icon-size:16px;flex:none;color:var(--ca)}
.acwait:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}
@keyframes ct-empty-flash{50%{opacity:.35}}
.still .empty.low{animation:none}
@media (prefers-reduced-motion:reduce){.empty.low{animation:none}}
/* It leaves the room's name its place on a narrow card: the dot alone says Presence meanwhile. */
@container (max-width:400px){.empty{padding:3px 8px}.empty ha-icon{display:none}}
@container (max-width:370px){.empty:not(.hidden)~.pres span:last-child{display:none}}
/* The A/C countdown keeps its icon, to tell the two apart; a closed window and Presence shrink to their icon and dot. */
@container (max-width:480px){
  .chips:has(.acwait:not(.hidden)){gap:7px}
  .acwait:not(.hidden)~.pres span:last-child{display:none}
  .chips:has(.acwait:not(.hidden)) .win:not(.open){padding:3px 6px}
  .chips:has(.acwait:not(.hidden)) .win:not(.open) span{display:none}
}
@container (max-width:370px){.chips:has(.empty:not(.hidden)~.acwait:not(.hidden)) .win:not(.open){display:none}}
/* Narrow cards: smaller buttons, so the target keeps room. */
@container (max-width:340px){.ctl,.ctl .temp,.ctl .btns{gap:5px}.ctl button{width:36px;height:40px;border-radius:10px}.ctl .set{height:40px}.ctl button ha-icon{--mdc-icon-size:20px}}
@keyframes ct-spin{to{transform:rotate(360deg)}}
.ctl.locked .set .tl{color:var(--primary-text-color);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;padding:0 6px}
.ctl .set{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:0;height:44px;border-radius:12px;background:var(--ct-tile)}
.ctl .set .tv{font-size:20px;font-weight:600;line-height:22px;color:var(--primary-text-color);font-variant-numeric:tabular-nums}
.ctl .set .tl{font-size:11px;color:var(--secondary-text-color)}
.ctl .set.link{cursor:pointer}
.ctl .set.link:hover{background:color-mix(in srgb,var(--primary-text-color) 8%,var(--ct-tile))}
.ctl .set.link:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}
.ctl .set.pending .tv{color:var(--ct-heat)}
.hidden{display:none!important}
.body.iconview{grid-template-columns:minmax(0,1fr)}
.body.iconview .tiles{grid-template-columns:repeat(auto-fill,minmax(110px,1fr))}
.icons{display:grid;grid-template-columns:repeat(auto-fit,minmax(0,1fr));gap:8px}
.ico{--ic:var(--disabled-text-color,#9e9e9e);display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0;
  padding:12px 6px 10px;border-radius:14px;background:var(--ct-tile);cursor:pointer;-webkit-tap-highlight-color:transparent}
.ico:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}
.ico .badge{width:56px;height:56px;border-radius:50%;display:grid;place-items:center;color:var(--ic);
  background:color-mix(in srgb,var(--ic) 15%,transparent);transition:color .4s,background .4s}
.ico .badge>*{--mdc-icon-size:30px}
.ico .il{font-size:12px;color:var(--secondary-text-color);max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ico .iv{font-size:13px;font-weight:600;color:var(--primary-text-color);max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ico.heat{--ic:var(--ct-icon-heat)}
.ico.cool{--ic:var(--ct-icon-cool)}
.ico.dry{--ic:var(--ct-icon-dry)}
.ico.fan{--ic:var(--ct-icon-fan)}
.ico.warn{--ic:var(--warning-color,#ffa726)}
.ico.idle .badge{color:color-mix(in srgb,var(--ic) 55%,var(--disabled-text-color,#9e9e9e));background:color-mix(in srgb,var(--ic) 8%,transparent)}
.ico.active .badge{animation:ct-flash 2s ease-in-out infinite}
.ico.active .iv{color:var(--ic)}
@keyframes ct-flash{
  0%,100%{opacity:1;box-shadow:0 0 0 0 color-mix(in srgb,var(--ic) 0%,transparent)}
  50%{opacity:.62;box-shadow:0 0 0 6px color-mix(in srgb,var(--ic) 22%,transparent)}}
.still .ico.active .badge{animation:none}
@media (prefers-reduced-motion:reduce){.ico.active .badge{animation:none}}
@container (max-width:380px){
  .body{grid-template-columns:1fr}
  .illus{width:min(100%,var(--ct-illustration-size,170px));justify-self:center}
}
@media (prefers-reduced-motion:reduce){.heating .dot{animation:none}}
`;

  // ------------------------------------------------------------------ scene

  // Logical drawing size; the canvas is scaled to fit the box.
  const W = 120;
  const H = 140;

  // Floor in perspective: top edge narrower than the bottom edge.
  const FLOOR_TOP = 90;
  const FLOOR_BOTTOM = 130;
  const floorPoint = (u, v) => {
    const left = lerp(16, 1, v);
    const right = lerp(104, 119, v);
    return [lerp(left, right, u), lerp(FLOOR_TOP, FLOOR_BOTTOM, v)];
  };

  // Serpentine pipe, sampled into a polyline with cumulative lengths.
  const PIPE = (() => {
    const runs = [0.13, 0.38, 0.63, 0.88];
    const pts = [];
    const turn = 0.125; // half the spacing between runs, as the U-turn radius in v
    runs.forEach((v, i) => {
      const ltr = i % 2 === 0;
      const [u0, u1] = ltr ? [0.04, 0.9] : [0.9, 0.1];
      for (let k = 0; k <= 24; k++) pts.push(floorPoint(lerp(u0, u1, k / 24), v));
      if (i < runs.length - 1) {
        // U-turn on the side the run ended
        const uc = ltr ? 0.9 : 0.1;
        for (let k = 1; k < 12; k++) {
          const a = (Math.PI * k) / 12;
          const du = Math.sin(a) * 0.07 * (ltr ? 1 : -1);
          pts.push(floorPoint(uc + du, v + turn - Math.cos(a) * turn));
        }
      }
    });
    const len = [0];
    for (let i = 1; i < pts.length; i++) {
      len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    }
    return { pts, len, total: len[len.length - 1] };
  })();

  const pipeAt = (d) => {
    const { pts, len, total } = PIPE;
    d = ((d % total) + total) % total;
    let lo = 0;
    let hi = len.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (len[mid] <= d) lo = mid;
      else hi = mid;
    }
    const t = (d - len[lo]) / (len[hi] - len[lo] || 1);
    return [lerp(pts[lo][0], pts[hi][0], t), lerp(pts[lo][1], pts[hi][1], t)];
  };

  const mix = (c1, c2, t) => c1.map((v, i) => Math.round(lerp(v, c2[i], t)));
  const rgba = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const C_PIPE_OFF = [125, 135, 145];
  const C_PIPE_ARMED = [196, 140, 88];
  const C_PIPE_HOT = [255, 92, 44];
  const C_COLD = [110, 180, 255];

  class Scene {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.state = { heat: false, armed: false, open: false, mode: false, target: null, available: true };
      // Smoothed levels, so every change fades in instead of jumping.
      this.lv = { heat: 0, armed: 0, open: 0 };
      this.wisps = Array.from({ length: 20 }, () => this._newWisp(true));
      this.drafts = Array.from({ length: 16 }, () => this._newDraft(true));
      this.animate = true;
      this.visible = true;
      this._last = 0;
      this._raf = 0;
      this._scale = 1;
      this._resize = new ResizeObserver(() => this.resize());
      this._resize.observe(canvas);
      this._io = new IntersectionObserver((e) => {
        this.visible = e.some((x) => x.isIntersecting);
        this._kick();
      });
      this._io.observe(canvas);
      this._motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    }

    destroy() {
      cancelAnimationFrame(this._raf);
      this._raf = 0;
      this._resize.disconnect();
      this._io.disconnect();
    }

    set(state) {
      const changed = JSON.stringify(state) !== JSON.stringify(this.state);
      this.state = state;
      if (changed) this._kick();
    }

    resize() {
      const r = this.canvas.getBoundingClientRect();
      if (!r.width) return;
      const dpr = window.devicePixelRatio || 1;
      this.canvas.width = Math.round(r.width * dpr);
      this.canvas.height = Math.round(r.height * dpr);
      this._scale = (r.width * dpr) / W;
      this._draw(performance.now());
    }

    get _moving() {
      return this.animate && !this._motion.matches;
    }

    _kick() {
      if (this._raf || !this.visible) return;
      this._raf = requestAnimationFrame((t) => this._frame(t));
    }

    _frame(now) {
      this._raf = 0;
      this._draw(now);
      const s = this.state;
      const settling =
        Math.abs(this.lv.heat - (s.heat ? 1 : 0)) > 0.01 ||
        Math.abs(this.lv.armed - (s.armed ? 1 : 0)) > 0.01 ||
        Math.abs(this.lv.open - (s.open ? 1 : 0)) > 0.01;
      // Keep running while something moves; otherwise draw once and sleep.
      if (this.visible && (settling || (this._moving && (s.heat || s.armed || s.open)))) this._kick();
    }

    _newWisp(scatter) {
      const [x, y] = floorPoint(0.08 + Math.random() * 0.84, 0.1 + Math.random() * 0.8);
      return { x, y, y0: y, age: scatter ? Math.random() : 0, life: 2.2 + Math.random() * 1.6, phase: Math.random() * 6.28, amp: 1.5 + Math.random() * 2 };
    }

    _newDraft(scatter) {
      return { t: scatter ? Math.random() : 0, y: 18 + Math.random() * 38, speed: 0.22 + Math.random() * 0.18, wob: Math.random() * 6.28 };
    }

    _draw(now) {
      const ctx = this.ctx;
      if (!ctx || !this.canvas.width) return;
      const dt = this._last ? Math.min(0.1, (now - this._last) / 1000) : 0;
      this._last = now;
      const t = this._moving ? now / 1000 : 0;
      const s = this.state;

      const ease = (cur, goal, rate) => (this._moving ? cur + (goal - cur) * Math.min(1, dt * rate) : goal);
      this.lv.heat = ease(this.lv.heat, s.heat ? 1 : 0, 2.5);
      this.lv.armed = ease(this.lv.armed, s.armed ? 1 : 0, 2.5);
      this.lv.open = ease(this.lv.open, s.open ? 1 : 0, 3);
      const { heat, armed, open } = this.lv;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.setTransform(this._scale, 0, 0, this._scale, 0, 0);

      this._wall(heat);
      this._window(t, open);
      this._thermostat(t, heat, armed);
      this._relayBox(t, heat, armed);
      this._floor(t, heat, armed);
      if (this._moving) this._heatWisps(dt, heat);
      this._coldAir(dt, t, open);
    }

    _wall(heat) {
      const ctx = this.ctx;
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "rgba(127,127,127,.05)");
      g.addColorStop(0.6, `rgba(${mix([127, 127, 127], [255, 120, 60], heat).join(",")},${0.1 + heat * 0.14})`);
      g.addColorStop(1, "rgba(127,127,127,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    _window(t, open) {
      const ctx = this.ctx;
      const x = 26;
      const y = 12;
      const w = 40;
      const h = 48;
      // frame and the view outside
      ctx.fillStyle = "#e9edf1";
      ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
      const sky = ctx.createLinearGradient(0, y, 0, y + h);
      sky.addColorStop(0, "#8ec9f0");
      sky.addColorStop(1, "#cfe8f7");
      ctx.fillStyle = sky;
      ctx.fillRect(x, y, w, h);
      // a cloud drifting by
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      const cx = x - 10 + (((t * 3) % (w + 20)) + w + 20) % (w + 20);
      ctx.fillStyle = "rgba(255,255,255,.85)";
      ctx.beginPath();
      ctx.ellipse(cx, y + 14, 7, 3, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 5, y + 12, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // sill
      ctx.fillStyle = "#d4dae0";
      ctx.fillRect(x - 5, y + h + 3, w + 10, 3);

      // sash hinged on the left; it swings into the room when open
      const k = Math.sin((open * Math.PI) / 2) * 0.72; // 0 closed .. ~0.72 open
      const sw = w * (1 - k); // projected width
      const bulge = 7 * k; // near edge grows as it swings toward the viewer
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + sw, y - bulge);
      ctx.lineTo(x + sw, y + h + bulge);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.fillStyle = `rgba(200,230,250,${0.35 + 0.25 * k})`;
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = "#f7f9fb";
      ctx.stroke();
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = "#aab6c1";
      ctx.stroke();
      // handle and glass reflection
      ctx.fillStyle = "#8b97a3";
      ctx.fillRect(x + sw - 3.5, y + h / 2 - 3, 1.6, 6);
      ctx.strokeStyle = `rgba(255,255,255,${0.55 - 0.3 * k})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x + sw * 0.25, y + h * 0.62);
      ctx.lineTo(x + sw * 0.6, y + h * 0.18);
      ctx.stroke();
    }

    _thermostat(t, heat, armed) {
      const ctx = this.ctx;
      const x = 84;
      const y = 26;
      ctx.fillStyle = "#f7f9fb";
      ctx.strokeStyle = "#b9c1c8";
      ctx.lineWidth = 0.8;
      roundRect(ctx, x, y, 24, 30, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#1b1e22";
      roundRect(ctx, x + 3, y + 4, 18, 11, 2);
      ctx.fill();
      const s = this.state;
      const txt = s.target == null ? "--" : s.target.toFixed(1);
      ctx.fillStyle = heat > 0.5 ? "#ffa25a" : s.mode ? "#38d9ff" : "#5a6470";
      ctx.font = "600 7px Roboto, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(txt, x + 12, y + 10);
      // LED: solid orange while heating, breathing amber while the master is on
      let led = [91, 101, 112];
      let glow = 0;
      if (heat > 0.05) {
        led = mix(C_PIPE_ARMED, [255, 122, 40], heat);
        glow = heat;
      } else if (armed > 0.05) {
        const b = 0.5 + 0.5 * Math.sin(t * 2.2);
        led = mix([91, 101, 112], [255, 180, 80], armed * (0.45 + 0.55 * b));
        glow = armed * 0.5 * b;
      }
      ctx.save();
      ctx.shadowColor = rgba(led, 0.9);
      ctx.shadowBlur = 6 * glow * this._scale;
      ctx.fillStyle = rgba(led);
      ctx.beginPath();
      ctx.arc(x + 12, y + 23, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _relayBox(t, heat, armed) {
      const ctx = this.ctx;
      const x = 3;
      const y = 62;
      ctx.fillStyle = "#eef1f4";
      ctx.strokeStyle = "#b9c1c8";
      ctx.lineWidth = 0.8;
      roundRect(ctx, x, y, 14, 20, 2.5);
      ctx.fill();
      ctx.stroke();
      // lightning bolt lights up with the relay
      const c = mix([150, 160, 170], [255, 140, 31], heat);
      ctx.save();
      if (heat > 0.05) {
        ctx.shadowColor = "rgba(255,170,60,.9)";
        ctx.shadowBlur = 5 * heat * (0.75 + 0.25 * Math.sin(t * 9)) * this._scale;
      }
      ctx.fillStyle = rgba(c);
      ctx.beginPath();
      ctx.moveTo(x + 8, y + 3.5);
      ctx.lineTo(x + 4.5, y + 10.5);
      ctx.lineTo(x + 7.2, y + 10.5);
      ctx.lineTo(x + 5.8, y + 16.5);
      ctx.lineTo(x + 10, y + 8.8);
      ctx.lineTo(x + 7.4, y + 8.8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      // master LED (green) in the corner
      ctx.fillStyle = armed > 0.5 || heat > 0.5 ? "#43d36b" : "#6b7580";
      ctx.beginPath();
      ctx.arc(x + 11.3, y + 3.2, 1, 0, Math.PI * 2);
      ctx.fill();
      // feed line from the box down into the floor
      const [sx, sy] = PIPE.pts[0];
      ctx.strokeStyle = rgba(this._pipeColor(heat, armed));
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x + 7, y + 20);
      ctx.quadraticCurveTo(x + 7, sy, sx, sy);
      ctx.stroke();
    }

    _pipeColor(heat, armed) {
      return mix(mix(C_PIPE_OFF, C_PIPE_ARMED, armed * 0.8), C_PIPE_HOT, heat);
    }

    _floor(t, heat, armed) {
      const ctx = this.ctx;
      const [tl, tr, br, bl] = [floorPoint(0, 0), floorPoint(1, 0), floorPoint(1, 1), floorPoint(0, 1)];
      const quad = () => {
        ctx.beginPath();
        ctx.moveTo(...tl);
        ctx.lineTo(...tr);
        ctx.lineTo(...br);
        ctx.lineTo(...bl);
        ctx.closePath();
      };
      // screed
      quad();
      ctx.fillStyle = "#cfc7b9";
      ctx.fill();
      // slab thickness
      ctx.fillStyle = "#9c9486";
      ctx.fillRect(bl[0], bl[1], br[0] - bl[0], 6);

      // floor glow while the relay heats
      if (heat > 0.01) {
        const pulse = 0.85 + 0.15 * Math.sin(t * 1.6);
        const g = ctx.createLinearGradient(0, FLOOR_TOP, 0, FLOOR_BOTTOM);
        g.addColorStop(0, `rgba(255,120,60,${0.3 * heat * pulse})`);
        g.addColorStop(1, `rgba(255,80,40,${0.7 * heat * pulse})`);
        quad();
        ctx.fillStyle = g;
        ctx.fill();
      }

      // pipe
      const pts = PIPE.pts;
      const trace = () => {
        ctx.beginPath();
        ctx.moveTo(...pts[0]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(...pts[i]);
      };
      const col = this._pipeColor(heat, armed);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.save();
      if (heat > 0.05) {
        ctx.shadowColor = "rgba(255,110,50,.8)";
        ctx.shadowBlur = 4 * heat * this._scale;
      } else if (armed > 0.05) {
        ctx.shadowColor = "rgba(255,170,90,.6)";
        ctx.shadowBlur = 2.5 * armed * (0.5 + 0.5 * Math.sin(t * 2.2)) * this._scale;
      }
      trace();
      ctx.strokeStyle = rgba(col);
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();

      // relay on: hot water rushing through the pipe
      if (heat > 0.01) {
        trace();
        ctx.setLineDash([2.5, 5.5]);
        ctx.lineDashOffset = -t * 22;
        ctx.strokeStyle = `rgba(255,232,170,${0.85 * heat})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // master on, relay off: a slow, soft pulse travels the circuit ("ready")
      const standby = armed * (1 - heat);
      if (standby > 0.01 && this._moving) {
        const head = (t * 26) % (PIPE.total + 40);
        for (let i = 0; i < 14; i++) {
          const d = head - i * 2.2;
          if (d < 0 || d > PIPE.total) continue;
          const [px, py] = pipeAt(d);
          const a = standby * (1 - i / 14) * 0.9;
          const r = 2.8 - i * 0.12;
          const g = ctx.createRadialGradient(px, py, 0, px, py, r * 1.8);
          g.addColorStop(0, `rgba(255,214,140,${a})`);
          g.addColorStop(1, "rgba(255,170,80,0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, r * 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // tiles drawn over the screed, faint so the pipe stays visible
      ctx.save();
      quad();
      ctx.clip();
      ctx.strokeStyle = "rgba(120,108,90,.28)";
      ctx.lineWidth = 0.5;
      for (let i = 1; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(...floorPoint(i / 6, 0));
        ctx.lineTo(...floorPoint(i / 6, 1));
        ctx.stroke();
      }
      for (let j = 1; j < 3; j++) {
        ctx.beginPath();
        ctx.moveTo(...floorPoint(0, j / 3));
        ctx.lineTo(...floorPoint(1, j / 3));
        ctx.stroke();
      }
      ctx.restore();
    }

    _heatWisps(dt, heat) {
      if (heat < 0.01) return;
      const ctx = this.ctx;
      ctx.lineCap = "round";
      for (let i = 0; i < this.wisps.length; i++) {
        const w = this.wisps[i];
        w.age += dt / w.life;
        if (w.age >= 1) {
          this.wisps[i] = this._newWisp(false);
          continue;
        }
        const rise = w.age * 34;
        const a = Math.sin(w.age * Math.PI) * 0.75 * heat;
        ctx.strokeStyle = `rgba(255,${Math.round(150 - 60 * w.age)},70,${a})`;
        ctx.lineWidth = 1.3 * (1 - w.age * 0.5);
        ctx.beginPath();
        for (let k = 0; k <= 8; k++) {
          const yy = w.y0 - rise - k * 1.2;
          const xx = w.x + Math.sin(w.phase + w.age * 9 + k * 0.6) * w.amp;
          if (k === 0) ctx.moveTo(xx, yy);
          else ctx.lineTo(xx, yy);
        }
        ctx.stroke();
      }
    }

    _coldAir(dt, t, open) {
      if (open < 0.01) return;
      const ctx = this.ctx;
      ctx.lineCap = "round";
      for (let i = 0; i < this.drafts.length; i++) {
        const d = this.drafts[i];
        if (this._moving) d.t += dt * d.speed;
        if (d.t >= 1) {
          this.drafts[i] = this._newDraft(false);
          continue;
        }
        // cold air pours in at the window and sinks toward the floor
        const x0 = 46 + d.t * 70;
        const y0 = d.y + d.t * d.t * 40;
        const a = Math.sin(d.t * Math.PI) * 0.95 * open;
        ctx.strokeStyle = rgba(C_COLD, a);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let k = 0; k <= 6; k++) {
          const xx = x0 - k * 2;
          const yy = y0 - k * 0.9 * d.t + Math.sin(d.wob + t * 4 + k * 0.8) * 0.9;
          if (k === 0) ctx.moveTo(xx, yy);
          else ctx.lineTo(xx, yy);
        }
        ctx.stroke();
      }
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ------------------------------------------------------------------ card

  class MagnoliaThermostatCard extends HTMLElement {
    constructor() {
      super();
      this._opt = {}; // On/Off and Override taps waiting for the thermostat to confirm them
    }

    static getConfigElement() {
      return document.createElement(EDITOR_TAG);
    }

    static getStubConfig(hass) {
      const ent = Object.values((hass && hass.entities) || {}).find(
        (e) => e.platform === DOMAIN && e.entity_id.startsWith("climate.")
      );
      const any = Object.keys((hass && hass.states) || {}).find((id) => id.startsWith("climate."));
      return { entity: (ent && ent.entity_id) || any || "" };
    }

    setConfig(config) {
      if (!config || !config.entity) throw new Error("Choose a thermostat (entity)");
      if (!String(config.entity).startsWith("climate.")) throw new Error("entity must be a climate entity");
      this._config = { ...DEFAULTS, ...config };
      if (!VIEWS.includes(this._config.view)) this._config.view = "graphical";
      for (const k of ["status_style", "presence_style"]) if (!INDICATOR_STYLES.includes(this._config[k])) this._config[k] = "text";
      if (!Array.isArray(this._config.fields)) this._config.fields = DEFAULT_FIELDS;
      this._config.fields = this._config.fields.filter((f) => FIELDS[f]);
      this._built = false;
      this._sig = null;
      if (this._hass) this._render();
    }

    set hass(hass) {
      this._hass = hass;
      if (!this._config) return;
      const sig = this._signature();
      if (sig === this._sig && this._built) return;
      this._sig = sig;
      this._render();
    }

    getCardSize() {
      return this._config && this._config.view === "icons" ? 4 : 5;
    }

    getGridOptions() {
      return { columns: 12, min_columns: 6, rows: "auto" };
    }

    connectedCallback() {
      if (this._built && !this._scene) this._startScene();
      if (this._built && this._hass) { this._renderEmpty(); this._renderAcWait(); }
    }

    disconnectedCallback() {
      if (this._scene) this._scene.destroy();
      this._scene = null;
      clearTimeout(this._sendTimer);
      clearTimeout(this._emptyTimer);
      clearTimeout(this._acWaitTimer);
      for (const key of Object.keys(this._opt)) this._settle(key, false);
    }

    // --------------------------------------------------------- entities

    _roles() {
      const reg = this._hass.entities;
      if (reg !== this._regRef || this._roleEntity !== this._config.entity) {
        this._regRef = reg;
        this._roleEntity = this._config.entity;
        const found = {};
        const me = reg && reg[this._config.entity];
        if (me && me.device_id) {
          for (const e of Object.values(reg)) {
            if (e.device_id === me.device_id && e.platform === DOMAIN && ROLES.includes(e.translation_key)) {
              found[e.translation_key] = e.entity_id;
            }
          }
        }
        this._found = found;
      }
      const roles = { ...this._found, ...(this._config.entities || {}) };
      if (this._config.humidity_entity) roles.humidity = this._config.humidity_entity;
      return roles;
    }

    _st(role) {
      const id = this._roles()[role];
      return id ? this._hass.states[id] : undefined;
    }

    _signature() {
      const h = this._hass;
      const roles = this._roles();
      const ids = [this._config.entity, ...Object.values(roles)];
      if (this._config.price_entity) ids.push(this._config.price_entity);
      const me = h.states[this._config.entity];
      if (me && me.attributes.ac_entity) ids.push(me.attributes.ac_entity);
      if (me && Array.isArray(me.attributes.room_owners)) ids.push(...me.attributes.room_owners);
      if (this._config.view === "icons") {
        for (const r of ["heater", "window"]) {
          const s = this._st(r);
          if (s && s.attributes.source_entity) ids.push(s.attributes.source_entity);
        }
        const p = this._acPowerId();
        if (p) ids.push(p);
      }
      return ids.map((id) => {
        const s = h.states[id];
        return s ? `${s.state}|${s.last_updated}` : "-";
      }).join(";");
    }

    // --------------------------------------------------------- render

    _build() {
      if (!this.shadowRoot) this.attachShadow({ mode: "open" });
      if (this._scene) this._scene.destroy();
      this._scene = null;
      this.shadowRoot.innerHTML = `<style>${CSS}</style>
<ha-card>
  <div class="wrap">
    <div class="head">
      <div class="name"></div>
      <div class="chips">
        <div class="win" role="button" tabindex="0"><ha-icon></ha-icon><span></span></div>
        <div class="empty hidden" role="button" tabindex="0"><ha-icon></ha-icon><span></span></div>
        <div class="acwait hidden" role="button" tabindex="0"><ha-icon icon="mdi:air-conditioner"></ha-icon><span></span></div>
        <div class="own hidden" role="button" tabindex="0"><ha-icon></ha-icon><span></span></div>
        <div class="status pres" role="button" tabindex="0">${this._config.presence_style === "icon" ? `<ha-icon icon="mdi:motion-sensor"></ha-icon>` : `<span class="dot"></span><span>Presence</span>`}</div>
        <div class="status req" role="button" tabindex="0"><span class="dot"></span><span class="rtxt">Request</span></div>
        ${this._config.status_style === "icon" ? `<div class="status main" role="img"><ha-icon class="sheat" icon="mdi:fire"></ha-icon><ha-icon class="scool" icon="mdi:snowflake"></ha-icon></div>` : `<div class="status main"><span class="dot"></span><span class="stxt"></span></div>`}
      </div>
    </div>
    ${this._config.view === "icons" ? `<div class="body iconview">
      <div class="icons">
        <div class="ico" data-k="floor" role="button" tabindex="0"><div class="badge"></div><span class="il">Underfloor</span><span class="iv"></span></div>
        <div class="ico" data-k="ac" role="button" tabindex="0"><div class="badge"></div><span class="il">A/C</span><span class="iv"></span></div>
        <div class="ico" data-k="window" role="button" tabindex="0"><div class="badge"></div><span class="il">Window</span><span class="iv"></span></div>
      </div>
      <div class="tiles"></div>
    </div>` : `<div class="body">
      <div class="illus" role="button" tabindex="0" aria-label="Thermostat details"><canvas></canvas></div>
      <div class="tiles"></div>
    </div>`}
    <div class="ctl">
      <div class="temp">
      <button class="minus" aria-label="Lower target temperature"><ha-icon icon="mdi:minus"></ha-icon></button>
      <div class="set"><span class="tv">--</span><span class="tl">Target</span></div>
      <button class="plus" aria-label="Raise target temperature"><ha-icon icon="mdi:plus"></ha-icon></button>
      </div>
      <div class="btns">
      <button class="mode" aria-label="Thermostat on / off"><ha-icon icon="mdi:power"></ha-icon></button>
      <button class="ovr hidden" role="switch" aria-checked="false" aria-label="Override: control by hand instead of the schedule" title="Override"><ha-icon icon="mdi:hand-back-right"></ha-icon></button>
      <button class="apply hidden" aria-label="Apply schedule: turn Override off and apply the current period now" title="Apply schedule"><ha-icon icon="mdi:calendar-sync"></ha-icon></button>
      <button class="away hidden" role="switch" aria-checked="false" aria-label="Away: nobody is in the room, use the Away temperature" title="Away"><ha-icon icon="mdi:home-account"></ha-icon></button>
      </div>
    </div>
  </div>
</ha-card>`;
      const $ = (s) => this.shadowRoot.querySelector(s);
      this._el = {
        card: $("ha-card"), name: $(".name"), win: $(".win"), winIcon: $(".win ha-icon"), winText: $(".win span"),
        status: $(".status.main"), req: $(".req"), pres: $(".pres"), rtxt: $(".rtxt"), stxt: $(".stxt"), sheat: $(".sheat"), scool: $(".scool"), illus: $(".illus"), canvas: $("canvas"), tiles: $(".tiles"),
        ctl: $(".ctl"), mode: $(".mode"), minus: $(".minus"), plus: $(".plus"), set: $(".set"), tv: $(".tv"), tl: $(".set .tl"), ovr: $(".ovr"), apply: $(".apply"), away: $(".away"),
        own: $(".own"), ownIcon: $(".own ha-icon"), ownText: $(".own span"),
        acwait: $(".acwait"), acwaitText: $(".acwait span"), empty: $(".empty"), emptyIcon: $(".empty ha-icon"), emptyText: $(".empty span"),
      };
      const more = (id) => id && this._fire("hass-more-info", { entityId: id });
      const key = (fn) => (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          fn();
        }
      };
      const openMain = () => more(this._config.entity);
      const openWin = () => more(this._roles().window);
      if (this._el.illus) {
        this._el.illus.addEventListener("click", openMain);
        this._el.illus.addEventListener("keydown", key(openMain));
      }
      this._el.icons = {};
      this.shadowRoot.querySelectorAll(".ico").forEach((n) => {
        this._el.icons[n.dataset.k] = { root: n, badge: n.querySelector(".badge"), value: n.querySelector(".iv") };
        const open = () => more(n.dataset.id);
        n.addEventListener("click", open);
        n.addEventListener("keydown", key(open));
      });
      this._el.win.addEventListener("click", openWin);
      this._el.win.addEventListener("keydown", key(openWin));
      const openReq = () => more(this._roles().thermostat_request);
      this._el.req.addEventListener("click", openReq);
      this._el.req.addEventListener("keydown", key(openReq));
      const openPres = () => more(this._roles().presence);
      this._el.pres.addEventListener("click", openPres);
      this._el.pres.addEventListener("keydown", key(openPres));
      this._el.empty.addEventListener("click", openPres);
      this._el.empty.addEventListener("keydown", key(openPres));
      const openAc = () => { const st = this._hass.states[this._config.entity]; more(st && st.attributes.ac_entity); };
      this._el.acwait.addEventListener("click", openAc);
      this._el.acwait.addEventListener("keydown", key(openAc));
      // The room owners chip opens the first owner at home, else the first one.
      const openOwner = () => {
        const a = (this._hass.states[this._config.entity] || {}).attributes || {};
        more((a.owners_home || [])[0] || (a.room_owners || [])[0]);
      };
      this._el.own.addEventListener("click", openOwner);
      this._el.own.addEventListener("keydown", key(openOwner));
      this._el.minus.addEventListener("click", () => this._nudge(-1));
      this._el.plus.addEventListener("click", () => this._nudge(1));
      this._el.mode.addEventListener("click", () => this._toggleMode());
      this._el.ovr.addEventListener("click", () => this._toggleOverride());
      this._el.apply.addEventListener("click", () => this._applySchedule());
      this._el.away.addEventListener("click", () => this._toggleAway());
      this._el.set.addEventListener("click", () => this._openSchedule());
      this._el.set.addEventListener("keydown", key(() => this._openSchedule()));
      this._el.tiles.addEventListener("click", (e) => {
        const t = e.target.closest(".tile");
        if (t && t.dataset.id) more(t.dataset.id);
      });
      this._tileKey = null;
      this._built = true;
      if (this.isConnected) this._startScene();
    }

    // The room wants the A/C, but its restart delay holds it back: counts down to
    // its start. At 0 it stays until the thermostat reports that the wait is over.
    _renderAcWait() {
      clearTimeout(this._acWaitTimer);
      const el = this._el;
      const st = this._hass.states[this._config.entity];
      const a = (st && st.attributes) || {};
      const due = isKnown(st) && st.state !== "off" && a.ac_resume_at ? new Date(a.ac_resume_at) : null;
      const on = !!due && !isNaN(due);
      el.acwait.classList.toggle("hidden", !on);
      if (!on) return;
      const cool = a.ac_mode === "cool";
      const left = due - Date.now(), s = Math.max(0, Math.ceil(left / 1000));
      el.acwait.classList.toggle("cool", cool);
      el.acwaitText.textContent = clockText(s);
      el.acwait.title = `The A/C starts ${cool ? "cooling" : "heating"} at ${due.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}, once its restart delay is over`;
      el.acwait.setAttribute("aria-label", `${el.acwait.title}. ${el.acwaitText.textContent}`);
      if (s > 0 && this.isConnected) this._acWaitTimer = setTimeout(() => this._renderAcWait(), left - (s - 1) * 1000 + 5);
    }

    // Nobody in the room: counts down to when the thermostat lowers its target
    // (raises it while it cools), then shows the target it works with. Once
    // someone is back, counts down to when the target goes back to normal.
    _renderEmpty() {
      clearTimeout(this._emptyTimer);
      const el = this._el;
      const st = this._hass.states[this._config.entity];
      const a = (st && st.attributes) || {};
      const active = this._config.show_presence !== false && isKnown(st) && st.state !== "off";
      const setback = this._degrees(num(a.presence_setback) || 0), set = num(a.temperature);
      const lowered = active && setback > 0 && set != null;
      const when = (v) => { const d = v ? new Date(v) : null; return d && !isNaN(d) ? d : null; };
      const at = active && !lowered ? when(a.presence_setback_at) : null;
      const resume = lowered ? when(a.presence_resume_at) : null;
      const low = lowered && !resume;
      el.empty.classList.toggle("hidden", !lowered && !at);
      el.empty.classList.toggle("low", low);
      const hhmm = (d) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      if (low) {
        const cools = st.state === "cool" || a.hvac_action === "cooling";
        const target = cools ? this._fromC(num(a.cool_target)) ?? set + setback : Math.max(set - setback, num(a.min_temp) ?? this._fromC(5));
        const text = `${target.toFixed(1)}°`;
        el.emptyIcon.setAttribute("icon", cools ? "mdi:thermometer-chevron-up" : "mdi:thermometer-chevron-down");
        el.emptyText.textContent = text;
        el.empty.title = `Nobody in the room: the target is ${text} until someone is back`;
      } else if (at || resume) {
        const due = at || resume;
        const left = due - Date.now(), s = Math.max(0, Math.ceil(left / 1000));
        el.emptyIcon.setAttribute("icon", at ? "mdi:timer-sand" : "mdi:account-clock");
        el.emptyText.textContent = clockText(s);
        el.empty.title = at
          ? `Nobody in the room: the target changes at ${hhmm(at)}, to save energy`
          : `Someone is back: the target goes back to normal at ${hhmm(resume)}`;
        // Right when the next second starts; at 0 the thermostat reports the new target.
        if (s > 0 && this.isConnected) this._emptyTimer = setTimeout(() => this._renderEmpty(), left - (s - 1) * 1000 + 5);
      } else return;
      el.empty.setAttribute("aria-label", `${el.empty.title}. ${el.emptyText.textContent}`);
    }

    _startScene() {
      if (!this._el.canvas) return;
      this._scene = new Scene(this._el.canvas);
      this._scene.animate = this._config.animations !== false;
      this._scene.set(this._sceneState());
      this._scene.resize();
    }

    _render() {
      if (!this._hass || !this._config) return;
      if (!this._built) this._build();
      const c = this._config;
      const el = this._el;
      const st = this._hass.states[c.entity];
      const available = isKnown(st);
      const a = (st && st.attributes) || {};

      el.name.textContent = c.name || a.friendly_name || c.entity;

      // status follows the relay output
      const status = this._status(st);
      el.card.className = `${status.cls}${available ? "" : " unavailable"}`;
      el.card.classList.toggle("still", c.animations === false);
      if (el.stxt) el.stxt.textContent = status.text;
      else {
        const cools = this._cools(st, status.cls);
        el.scool.classList.toggle("hidden", !cools);
        el.sheat.classList.toggle("hidden", cools);
        el.status.title = status.text;
        el.status.setAttribute("aria-label", status.text);
      }
      el.status.classList.toggle("hidden", !c.show_status);

      // window indicator
      const win = this._st("window");
      const winOpen = isOn(win);
      // In the icon view the window has its own icon.
      el.win.classList.toggle("hidden", !c.show_window || !win || c.view === "icons");
      el.win.classList.toggle("open", winOpen);
      el.winIcon.setAttribute("icon", winOpen ? "mdi:window-open-variant" : "mdi:window-closed-variant");
      el.winText.textContent = !isKnown(win) ? "Window ?" : winOpen ? "Window open" : "Window closed";

      // thermostat request indicator
      const req = this._st("thermostat_request");
      const reqOn = isOn(req);
      el.req.classList.toggle("hidden", !c.show_request || !req);
      el.req.classList.toggle("on", reqOn);
      el.req.setAttribute("aria-pressed", reqOn ? "true" : "false");
      el.req.title = !isKnown(req) ? "Thermostat request unavailable" : reqOn ? "Thermostat is calling for heat" : "Thermostat request off";

      // presence indicator: grey while nobody is detected, red while someone is
      const pres = this._st("presence");
      const presOn = isOn(pres);
      el.pres.classList.toggle("hidden", !c.show_presence || !pres);
      el.pres.classList.toggle("on", presOn);
      el.pres.setAttribute("aria-pressed", presOn ? "true" : "false");
      el.pres.title = !isKnown(pres) ? "Presence unavailable" : presOn ? "Presence detected" : "No presence detected";

      this._renderEmpty();
      this._renderAcWait();

      // room owners: who is home, or that they are all out
      const owners = this._owners(a);
      el.own.classList.toggle("hidden", !c.show_owners || !owners.list.length);
      el.own.classList.toggle("home", owners.home.length > 0);
      el.own.classList.toggle("out", owners.allAway);
      el.ownIcon.setAttribute("icon", owners.home.length ? (owners.home.length > 1 ? "mdi:account-multiple" : "mdi:account") : owners.allAway ? "mdi:account-arrow-right" : "mdi:account-question");
      el.ownText.textContent = owners.home.length
        ? (owners.home.length > 2 ? `${owners.home.length} home` : owners.home.map((o) => o.name).join(", "))
        : owners.allAway ? "All away" : "Owners ?";
      el.own.title = owners.list.map((o) => `${o.name}: ${o.text}`).join("\n");
      el.own.setAttribute("aria-label", `Room owners. ${owners.list.map((o) => `${o.name}: ${o.text}`).join(". ")}`);

      this._renderTiles();
      if (c.view === "icons") this._renderIcons();

      // controls
      el.ctl.classList.toggle("hidden", !c.show_controls);
      const heatMode = this._shown("mode", isKnown(st) && st.state !== "off");
      el.mode.classList.toggle("on", !!heatMode);
      el.mode.classList.toggle("pending", !!this._opt.mode);
      el.mode.setAttribute("aria-pressed", heatMode ? "true" : "false");
      // Following the schedule (Override off): target and mode are locked.
      const sa = (st && st.attributes) || {};
      const hasOverride = !!sa.override_entity, locked = this._locked();
      el.ovr.classList.toggle("hidden", !hasOverride);
      const overrideOn = this._shown("override", sa.override === true);
      el.ovr.classList.toggle("on", overrideOn);
      el.ovr.classList.toggle("pending", !!this._opt.override);
      el.ovr.setAttribute("aria-checked", overrideOn ? "true" : "false");
      el.ovr.disabled = !available || !hasOverride;
      const applyId = this._roles().apply_schedule;
      el.apply.classList.toggle("hidden", !applyId || c.show_apply === false);
      el.apply.disabled = !available;
      // Away: the room's own switch. While on, the room uses the Away temperature.
      const awayId = this._roles().away, awaySt = awayId && this._hass.states[awayId];
      const awayOn = awaySt ? awaySt.state === "on" : sa.away === true;
      // Nothing to save in a room that is off: no button, unless it is away
      // already, so Away can always be turned off again.
      const roomOff = isKnown(st) && st.state === "off";
      el.away.classList.toggle("hidden", !awayId || c.show_away === false || (roomOff && !awayOn));
      el.away.classList.toggle("on", awayOn);
      // It follows the room owners too: outlined while they are all out and
      // Away is off, pulsing while it waits out its delay before turning on.
      const awayAt = !awayOn && owners.allAway && sa.away_at ? new Date(sa.away_at) : null;
      const timed = !!awayAt && !isNaN(awayAt);
      // Or it waits for the presence sensor to say that the room is empty.
      const waiting = timed || (!awayOn && owners.allAway && sa.away_waits_for_room === true);
      el.away.classList.toggle("out", !awayOn && owners.allAway);
      el.away.classList.toggle("wait", waiting);
      el.away.setAttribute("aria-checked", awayOn ? "true" : "false");
      el.away.firstElementChild.setAttribute("icon",
        awayOn ? "mdi:home-export-outline"
          : waiting ? "mdi:home-clock-outline" : owners.allAway ? "mdi:home-alert-outline" : "mdi:home-account");
      const atText = timed ? awayAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
      el.away.title = hasOverride && overrideOn
        ? `Away: ${awayOn ? "on" : "off"}. Override comes first: Away has no effect until Override is off`
        : awayOn
        ? (sa.away_source === "presence" ? "Away: on, since all room owners left. Select to turn it off and resume the schedule" : "Away: on. Select when you are back, to resume the schedule")
        : timed ? `All room owners are away: Away turns on at ${atText}. Select to turn it on now`
        : waiting ? "All room owners are away: Away turns on once the presence sensor sees that the room is empty. Select to turn it on now"
        : owners.allAway ? "All room owners are away. Select to turn Away on and use the away temperature"
        : "Away: select when you leave the room, to use the away temperature";
      el.away.disabled = !awaySt || !isKnown(awaySt);
      el.mode.disabled = el.minus.disabled = el.plus.disabled = !available || locked;
      el.ctl.classList.toggle("locked", locked);
      el.tl.textContent = !hasOverride ? "Target" : !locked ? "Override" : awayOn ? `${sa.schedule_mode || "Away"} · until you're back` : this._scheduleText(sa);
      // The Thermostats panel is for admins only.
      const link = !!(this._hass.user && this._hass.user.is_admin) && available;
      el.set.classList.toggle("link", link);
      if (link) {
        el.set.setAttribute("role", "button");
        el.set.tabIndex = 0;
        el.set.title = sa.schedule_source === "custom" ? "Edit this thermostat's schedule" : "Edit the global schedule";
      } else {
        el.set.removeAttribute("role");
        el.set.removeAttribute("tabindex");
        el.set.removeAttribute("title");
      }
      this._showTarget();

      if (this._scene) {
        this._scene.animate = c.animations !== false;
        this._scene.set(this._sceneState());
      }
    }

    _status(st) {
      if (!isKnown(st)) return { cls: "off", text: "Unavailable" };
      const relay = this._st("heater");
      const action = st.attributes.hvac_action;
      if (action === "cooling") return { cls: "cooling", text: "Cooling" };
      if (isOn(relay) || action === "heating") return { cls: "heating", text: "Heating" };
      if (relay && !isKnown(relay)) return { cls: "warn", text: "Relay unavailable" };
      if (st.state === "off") return { cls: "off", text: "Off" };
      const master = this._st("master");
      if (master && !isOn(master)) return { cls: "off", text: "Master off" };
      // Without its own master switch, the global settings decide (switch, outdoor temperature or season).
      if (!master && st.state === "heat" && st.attributes.heat_allowed === false) return { cls: "off", text: "Heating off" };
      return { cls: "idle", text: "Idle" };
    }

    // Which status icon shows, the snowflake or the flame: what runs, else the
    // mode, else (Auto, or off) what the thermostat may do now.
    _cools(st, cls) {
      if (cls === "cooling") return true;
      if (cls === "heating" || cls === "warn" || !st) return false;
      if (st.state === "cool" || st.state === "heat") return st.state === "cool";
      const a = st.attributes, modes = a.hvac_modes || [];
      if (!modes.includes("cool")) return false;
      return !modes.includes("heat") || (a.cool_allowed === true && a.heat_allowed === false);
    }

    _sceneState() {
      const st = this._hass.states[this._config.entity];
      const relay = this._st("heater");
      const master = this._st("master");
      const heat = relay ? isOn(relay) : !!st && st.attributes.hvac_action === "heating";
      return {
        heat,
        armed: master ? isOn(master) : isKnown(st) && st.state !== "off" && st.attributes.heat_allowed !== false,
        open: isOn(this._st("window")),
        mode: isKnown(st) && st.state !== "off",
        target: this._targetValue(),
        available: isKnown(st),
      };
    }

    // --------------------------------------------------------- icon view

    // The A/C's power sensor: the `ac_power_entity` option, else the
    // thermostat's A/C power sensor, else a power sensor on the A/C's device.
    _acPowerId() {
      const c = this._config;
      if (c.ac_power_entity) return c.ac_power_entity;
      const own = this._st("ac_power");
      if (own) return own.entity_id;
      const st = this._hass.states[c.entity];
      const ac = st && st.attributes.ac_entity;
      if (!ac) return null;
      const reg = this._hass.entities;
      if (reg !== this._acRegRef || ac !== this._acRef) {
        this._acRegRef = reg;
        this._acRef = ac;
        const dev = reg && reg[ac] && reg[ac].device_id;
        this._acPower = null;
        if (dev) {
          const hit = Object.values(reg).find((e) => {
            if (e.device_id !== dev || !e.entity_id.startsWith("sensor.") || e.disabled_by || e.hidden) return false;
            const s = this._hass.states[e.entity_id];
            return s && s.attributes.device_class === "power";
          });
          this._acPower = hit ? hit.entity_id : null;
        }
      }
      return this._acPower;
    }

    // Puts the entity's own icon (as Home Assistant shows it) in the badge.
    _setIcon(badge, stateObj, override, fallback) {
      const native = !!customElements.get("ha-state-icon") && !!stateObj;
      const tag = native ? "ha-state-icon" : "ha-icon";
      let icon = badge.firstElementChild;
      if (!icon || icon.localName !== tag) {
        badge.innerHTML = "";
        icon = document.createElement(tag);
        badge.appendChild(icon);
      }
      if (native) {
        icon.hass = this._hass;
        icon.stateObj = stateObj;
        icon.icon = override || undefined;
      } else {
        const ent = stateObj && this._hass.entities && this._hass.entities[stateObj.entity_id];
        icon.setAttribute("icon", override || (stateObj && stateObj.attributes.icon) || (ent && ent.icon) || fallback);
      }
    }

    _renderIcons() {
      const h = this._hass;
      const c = this._config;
      const st = h.states[c.entity];
      const a = (st && st.attributes) || {};
      const icons = c.icons || {};
      const on = isKnown(st) && st.state !== "off";
      this._el.card.classList.toggle("still", c.animations === false);
      const paint = (k, { show, cls, value, id, stateObj, fallback }) => {
        const x = this._el.icons[k];
        x.root.classList.toggle("hidden", !show);
        if (!show) return;
        x.root.className = `ico ${cls}`;
        x.value.textContent = value;
        x.root.title = `${x.root.querySelector(".il").textContent}: ${value}`;
        if (id) x.root.dataset.id = id;
        else delete x.root.dataset.id;
        this._setIcon(x.badge, stateObj, icons[k], fallback);
      };

      // Underfloor heating: running while the relay is on (and, with
      // `floor_power_threshold`, while the power sensor reads above it).
      const mirror = this._st("heater");
      const relayId = sourceOf(mirror);
      const relay = (relayId && h.states[relayId]) || mirror;
      if (mirror) {
        const power = this._st("power");
        const limit = num(c.floor_power_threshold);
        const w = watts(power);
        const heating = isOn(mirror) && (limit == null || w == null || w > limit);
        const master = this._st("master");
        const ready = on && st.state !== "cool" && (master ? isOn(master) : st.attributes.heat_allowed !== false);
        let cls = "off", value = "Off";
        if (!isKnown(mirror)) [cls, value] = ["warn", "Unavailable"];
        else if (heating) [cls, value] = ["heat active", power && isKnown(power) ? `Heating · ${this._fmt(power)}` : "Heating"];
        else if (isOn(mirror)) [cls, value] = ["heat idle", "On"];
        else if (ready) [cls, value] = ["heat idle", "Ready"];
        else if (master && !isOn(master)) value = "Master off";
        paint("floor", { show: true, cls, value, id: relay.entity_id, stateObj: relay, fallback: "mdi:heating-coil" });
      } else paint("floor", { show: false });

      // A/C: coloured by its mode, running while its power is above the threshold.
      const ac = a.ac_entity && h.states[a.ac_entity];
      if (a.ac_entity) {
        let cls = "off", value = "Off";
        if (!isKnown(ac)) [cls, value] = ["warn", "Unavailable"];
        else if (ac.state !== "off") {
          const action = ac.attributes.hvac_action;
          let mode = ac.state;
          if (!MODE_CLASS[mode]) mode = ACTION_MODE[action] || a.ac_mode || (action === "idle" ? null : mode);
          const pId = this._acPowerId();
          const pSt = pId && h.states[pId];
          const w = watts(pSt);
          const limit = num(c.ac_power_threshold) ?? DEFAULTS.ac_power_threshold;
          // Without a power sensor, the A/C's own action decides.
          const running = w != null ? w > limit : action ? !!ACTION_MODE[action] : true;
          const text = AC_TEXT[mode] || MODE_TEXT[ac.state] || ac.state;
          cls = `${MODE_CLASS[mode] || "fan"} ${running ? "active" : "idle"}`;
          value = running ? text : `${text.replace(/ing$/, "")} · idle`;
          if (mode === "fan_only") value = running ? "Fan" : "Fan · idle";
          if (running && w != null) value += ` · ${this._fmt(pSt)}`;
        }
        paint("ac", { show: true, cls, value, id: a.ac_entity, stateObj: ac, fallback: "mdi:air-conditioner" });
      } else paint("ac", { show: false });

      // Window: blue and flashing while open.
      const wm = this._st("window");
      const winId = sourceOf(wm);
      const win = (winId && h.states[winId]) || wm;
      if (wm) {
        const open = isOn(wm);
        paint("window", {
          show: true,
          cls: !isKnown(wm) ? "warn" : open ? "cool active" : "off",
          value: !isKnown(wm) ? "Unavailable" : open ? "Open" : "Closed",
          id: win.entity_id,
          stateObj: win,
          fallback: open ? "mdi:window-open-variant" : "mdi:window-closed-variant",
        });
      } else paint("window", { show: false });
    }

    // --------------------------------------------------------- tiles

    _renderTiles() {
      const fields = this._config.fields;
      const items = fields.map((f) => ({ f, ...this._field(f) })).filter((x) => x.show);
      const key = items.map((x) => x.f).join(",");
      if (key !== this._tileKey) {
        this._tileKey = key;
        this._el.tiles.innerHTML = items
          .map((x) => `<div class="tile" data-f="${x.f}" role="button" tabindex="0"><div class="v"></div><div class="l"><ha-icon></ha-icon><span></span></div></div>`)
          .join("");
        this._el.tiles.querySelectorAll(".tile").forEach((t) =>
          t.addEventListener("keydown", (e) => {
            if ((e.key === "Enter" || e.key === " ") && t.dataset.id) {
              e.preventDefault();
              this._fire("hass-more-info", { entityId: t.dataset.id });
            }
          })
        );
      }
      const tiles = this._el.tiles.children;
      items.forEach((x, i) => {
        const t = tiles[i];
        t.querySelector(".v").textContent = x.value;
        t.querySelector(".l span").textContent = (this._config.labels && this._config.labels[x.f]) || FIELDS[x.f].label;
        t.querySelector(".l ha-icon").setAttribute("icon", x.icon || FIELDS[x.f].icon);
        t.className = `tile${x.cls ? " " + x.cls : ""}`;
        if (x.id) t.dataset.id = x.id;
        else delete t.dataset.id;
      });
    }

    // Most decimals shown on a number: the `decimals` option, capped at 2.
    _decimals() {
      const d = num(this._config.decimals);
      return d == null ? 2 : clamp(Math.round(d), 0, 2);
    }

    // The card shows the unit system's unit, as Home Assistant does for the climate entity's
    // temperatures. The thermostat's own attributes and settings are in °C.
    _unit() {
      const h = this._hass;
      return (h && h.config && h.config.unit_system && h.config.unit_system.temperature) || "°C";
    }
    _fromC(v) {
      return v == null || this._unit() !== "°F" ? v : v * 1.8 + 32;
    }
    // A number of degrees, such as a deviation.
    _degrees(v) {
      return v == null || this._unit() !== "°F" ? v : v * 1.8;
    }

    _number(v, minDigits = 0) {
      const max = this._decimals();
      const opts = { minimumFractionDigits: Math.min(minDigits, max), maximumFractionDigits: max };
      try {
        return new Intl.NumberFormat(this._hass.locale?.language || undefined, opts).format(v);
      } catch (e) {
        return Number(v.toFixed(max)).toString();
      }
    }

    _fmt(st) {
      if (!isKnown(st)) return "—";
      const raw = String(st.state).trim();
      if (raw !== "" && Number.isFinite(Number(raw))) {
        const ent = this._hass.entities && this._hass.entities[st.entity_id];
        const prec = ent && num(ent.display_precision);
        let max = this._decimals();
        if (prec != null) max = Math.min(max, prec);
        const v = Number(raw);
        let txt;
        try {
          txt = new Intl.NumberFormat(this._hass.locale?.language || undefined, { minimumFractionDigits: prec != null ? max : 0, maximumFractionDigits: max }).format(v);
        } catch (e) {
          txt = Number(v.toFixed(max)).toString();
        }
        const u = st.attributes.unit_of_measurement;
        return u ? `${txt}${u === "%" || u === "°" ? "" : " "}${u}` : txt;
      }
      try {
        return this._hass.formatEntityState(st);
      } catch (e) {
        const u = st.attributes.unit_of_measurement;
        return u ? `${st.state} ${u}` : st.state;
      }
    }

    _kwh(st) {
      if (!isKnown(st)) return null;
      const v = num(st.state);
      if (v == null) return null;
      const u = st.attributes.unit_of_measurement || "kWh";
      return u === "Wh" ? v / 1000 : u === "MWh" ? v * 1000 : v;
    }

    _price() {
      const c = this._config;
      if (c.price_entity) {
        const p = this._hass.states[c.price_entity];
        return p ? num(p.state) : null;
      }
      return num(c.price);
    }

    _money(v) {
      const cur = this._config.currency || (this._hass.config && this._hass.config.currency) || "";
      try {
        if (/^[A-Z]{3}$/.test(cur)) {
          return new Intl.NumberFormat(this._hass.locale?.language || undefined, { style: "currency", currency: cur }).format(v);
        }
      } catch (e) { /* fall back below */ }
      return `${v.toFixed(2)}${cur ? " " + cur : ""}`;
    }

    _room(m) {
      return this._st(`total_${m}`) || this._st(m) || this._st(`ac_${m}`);
    }

    _onOff(role, on, off, extra = {}) {
      const s = this._st(role);
      return { show: !!s, id: s && s.entity_id, value: !isKnown(s) ? "—" : isOn(s) ? on : off, cls: isOn(s) ? "on" : "", ...extra };
    }

    _field(f) {
      const h = this._hass;
      const id = this._config.entity;
      const st = h.states[id];
      const a = (st && st.attributes) || {};
      const unit = this._unit();
      const temp = (v) => (v == null ? "—" : `${this._number(Number(v), 1)} ${unit}`);
      switch (f) {
        case "temperature":
          return { show: true, id: this._roles().temperature || id, value: temp(num(a.current_temperature)) };
        case "target":
          return { show: true, id, value: temp(this._targetValue()) };
        case "mode":
          return { show: true, id, value: !isKnown(st) ? "—" : MODE_TEXT[st.state] || st.state, cls: isKnown(st) && st.state !== "off" ? "on" : "" };
        case "humidity":
        case "voltage":
        case "ac_power":
        case "ac_current":
        case "ac_energy_today":
        case "ac_energy_month": {
          const s = this._st(f);
          return { show: !!s, id: s && s.entity_id, value: this._fmt(s) };
        }
        case "floor_power":
        case "floor_energy_today":
        case "floor_energy_month": {
          const s = this._st(f.slice(6));
          return { show: !!s, id: s && s.entity_id, value: this._fmt(s) };
        }
        // The room's value: the total when set, else the underfloor heating's, else the A/C's.
        case "power":
        case "current":
        case "energy_today":
        case "energy_month": {
          const s = this._room(f);
          return { show: !!s, id: s && s.entity_id, value: this._fmt(s) };
        }
        case "cost_today":
        case "cost_month": {
          const s = this._room(f === "cost_today" ? "energy_today" : "energy_month");
          const p = this._price();
          const kwh = this._kwh(s);
          return { show: !!s && p != null, id: s && s.entity_id, value: kwh == null || p == null ? "—" : this._money(kwh * p) };
        }
        case "window": {
          const s = this._st("window");
          const open = isOn(s);
          return { show: !!s, id: s && s.entity_id, value: !isKnown(s) ? "—" : open ? "Open" : "Closed", cls: open ? "open" : "",
            icon: open ? "mdi:window-open-variant" : "mdi:window-closed-variant" };
        }
        case "relay":
          return this._onOff("heater", "On", "Off");
        case "master":
          return this._onOff("master", "On", "Off");
        case "thermostat_request":
          return this._onOff("thermostat_request", "Calling", "Satisfied");
        case "heat_demand":
          return this._onOff("heat_demand", "Yes", "No");
        case "cool_demand":
          return this._onOff("cool_demand", "Yes", "No");
        case "ac": {
          const s = a.ac_entity && h.states[a.ac_entity];
          const fan = s && s.attributes.fan_mode;
          const value = !isKnown(s) ? "—" : s.state === "off" ? "Off" : `${MODE_TEXT[s.state] || s.state}${fan ? " · " + fan : ""}`;
          return { show: !!a.ac_entity, id: a.ac_entity, value, cls: isKnown(s) && s.state !== "off" ? "on" : "" };
        }
        case "fan": {
          // The A/C's own fan mode, as the A/C names it (Auto, Low, 3...).
          const s = a.ac_entity && h.states[a.ac_entity];
          const fan = s && s.attributes.fan_mode;
          const running = isKnown(s) && s.state !== "off";
          const value = !isKnown(s) ? "—" : !running ? "Off" : fan ? String(fan).charAt(0).toUpperCase() + String(fan).slice(1) : "—";
          return { show: !!a.ac_entity, id: a.ac_entity, value, cls: running && fan ? "on" : "", icon: running ? "mdi:fan" : "mdi:fan-off" };
        }
        case "outdoor":
          return { show: a.outdoor_temperature != null, id, value: temp(this._fromC(num(a.outdoor_temperature))) };
        case "outdoor_average": {
          // "21.0 °C / 3 days", under the label "Outside average".
          const days = num(a.outdoor_average_days);
          return { show: a.outdoor_average != null && days != null, id,
            value: `${temp(this._fromC(num(a.outdoor_average)))} / ${days} ${days === 1 ? "day" : "days"}` };
        }
        case "thresholds": {
          const d = this._st("deviation");
          const t = this._targetValue();
          const dv = d && this._degrees(num(d.state));
          return { show: !!d, id: d && d.entity_id, value: dv == null || t == null ? "—" : `${this._number(t - dv, 1)} – ${this._number(t + dv, 1)}` };
        }
        default:
          return { show: false };
      }
    }

    // --------------------------------------------------------- target

    _targetValue() {
      if (this._pending != null) return this._pending;
      const st = this._hass && this._hass.states[this._config.entity];
      return st ? num(st.attributes.temperature) : null;
    }

    _showTarget() {
      const t = this._targetValue();
      this._el.tv.textContent = t == null ? "--" : `${t.toFixed(1)} °`;
      this._el.set.classList.toggle("pending", this._pending != null);
      const st = this._hass.states[this._config.entity];
      const a = (st && st.attributes) || {};
      const min = num(a.min_temp) ?? this._fromC(5);
      const max = num(a.max_temp) ?? this._fromC(35);
      if (isKnown(st) && t != null) {
        const locked = this._locked();
        this._el.minus.disabled = locked || t <= min;
        this._el.plus.disabled = locked || t >= max;
      }
    }

    // True while the thermostat follows its schedule (Override off).
    _locked() {
      const st = this._hass && this._hass.states[this._config.entity];
      return !!st && !!st.attributes.override_entity && !this._shown("override", st.attributes.override === true);
    }

    // On/Off and Override answer a tap at once: the button shows what was
    // asked (`want`) while the thermostat switches its devices. Once the
    // thermostat reports it, its own state shows again. If it doesn't report
    // it in time, or the call fails, the button goes back to the real state.
    _shown(key, actual) {
      const p = this._opt[key];
      if (!p) return actual;
      if (p.want === actual) this._settle(key, false);
      return p.want;
    }

    _expect(key, want, call, what) {
      this._settle(key, false);
      const p = { want };
      p.timer = setTimeout(() => this._settle(key), CONFIRM_MS);
      this._opt[key] = p;
      this._render();
      call.then(
        // The thermostat reports the change before the call returns: a short
        // grace for that report to arrive, then the real state.
        () => { if (this._opt[key] === p) { clearTimeout(p.timer); p.timer = setTimeout(() => this._settle(key), CONFIRM_GRACE_MS); } },
        (err) => {
          if (this._opt[key] === p) this._settle(key);
          this._fire("hass-notification", { message: `Could not change ${what}: ${(err && err.message) || err}` });
        },
      );
    }

    // Stop showing the asked state (and redraw with the real one).
    _settle(key, render = true) {
      const p = this._opt[key];
      if (!p) return;
      clearTimeout(p.timer);
      delete this._opt[key];
      if (render) this._render();
    }

    // "Active · until 17:00" (or "Tue 06:30" when the change is on another day).
    _scheduleText(a) {
      let text = a.schedule_mode || "Schedule";
      const d = a.next_switch ? new Date(a.next_switch) : null;
      if (d && !isNaN(d)) {
        const time = d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
        text += " · until " + (d.toDateString() === new Date().toDateString() ? time : d.toLocaleDateString(undefined, { weekday: "short" }) + " " + time);
      }
      return text;
    }

    _applySchedule() {
      const id = this._roles().apply_schedule;
      if (!id) return;
      const b = this._el.apply;
      b.classList.remove("busy");
      void b.offsetWidth; // restart the spin
      b.classList.add("busy");
      setTimeout(() => b.classList.remove("busy"), 800);
      this._hass.callService("button", "press", { entity_id: id })
        .catch((err) => this._fire("hass-notification", { message: `Could not apply the schedule: ${err.message || err}` }));
    }

    // Open the schedule this thermostat follows now in the Thermostats panel.
    _openSchedule() {
      if (!this._el.set.classList.contains("link")) return;
      history.pushState(null, "", `/magnolia-thermostat?entity=${encodeURIComponent(this._config.entity)}`);
      window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
    }

    // The room owners (person entities on the thermostat), their names and states.
    _owners(a) {
      const list = (Array.isArray(a.room_owners) ? a.room_owners : []).map((id) => {
        const s = this._hass.states[id];
        const name = (s && s.attributes.friendly_name) || id;
        const home = !!s && s.state === "home";
        const text = !s ? "missing" : s.state === "home" ? "home" : s.state === "not_home" ? "away" : s.state;
        return { id, name, home, known: isKnown(s), text };
      });
      const home = list.filter((o) => o.home);
      return { list, home, allAway: list.length > 0 && list.every((o) => o.known && !o.home) };
    }

    // The room's Away switch (or the switch or input_boolean set in entities.away).
    _toggleAway() {
      const id = this._roles().away, st = id && this._hass.states[id];
      if (!st) return;
      const domain = id.split(".")[0];
      this._hass.callService(domain, st.state === "on" ? "turn_off" : "turn_on", { entity_id: id })
        .catch((err) => this._fire("hass-notification", { message: `Could not change Away: ${err.message || err}` }));
    }

    _toggleOverride() {
      const st = this._hass.states[this._config.entity];
      const id = st && st.attributes.override_entity;
      if (!id) return;
      const on = !this._shown("override", st.attributes.override === true);
      this._expect("override", on, this._hass.callService("switch", on ? "turn_on" : "turn_off", { entity_id: id }), "Override");
    }

    _nudge(dir) {
      const st = this._hass.states[this._config.entity];
      if (!isKnown(st)) return;
      const a = st.attributes;
      const step = num(this._config.step) || num(a.target_temp_step) || 0.5;
      const cur = this._targetValue() ?? this._fromC(21);
      const next = clamp(Math.round((cur + dir * step) / step) * step, num(a.min_temp) ?? this._fromC(5), num(a.max_temp) ?? this._fromC(35));
      this._pending = Math.round(next * 10) / 10;
      this._showTarget();
      if (this._scene) this._scene.set(this._sceneState());
      // Wait for the taps to settle, then send one service call.
      clearTimeout(this._sendTimer);
      this._sendTimer = setTimeout(() => this._sendTarget(), 800);
    }

    async _sendTarget() {
      const value = this._pending;
      if (value == null) return;
      try {
        await this._hass.callService("climate", "set_temperature", { entity_id: this._config.entity, temperature: value });
      } catch (err) {
        this._fire("hass-notification", { message: `Could not set the temperature: ${err.message || err}` });
      }
      if (this._pending === value) {
        this._pending = null;
        this._render();
      }
    }

    _toggleMode() {
      const st = this._hass.states[this._config.entity];
      if (!isKnown(st)) return;
      const on = !this._shown("mode", st.state !== "off");
      this._expect("mode", on, this._hass.callService("climate", "set_hvac_mode", {
        entity_id: this._config.entity,
        // On: the first mode the thermostat offers (Auto when it can heat and cool).
        hvac_mode: on ? (st.attributes.hvac_modes || ["heat"]).find((m) => m !== "off") || "heat" : "off",
      }), "the thermostat");
    }

    _fire(type, detail) {
      this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
    }
  }

  // ------------------------------------------------------------------ editor

  const SCHEMA = [
    { name: "entity", required: true, selector: { entity: { filter: { domain: "climate", integration: DOMAIN } } } },
    { name: "name", selector: { text: {} } },
    {
      name: "view",
      selector: { select: { mode: "dropdown", options: [
        { value: "graphical", label: "Graphical (animated scene)" },
        { value: "icons", label: "Icons (underfloor, A/C, window)" },
      ] } },
    },
    {
      name: "fields",
      selector: { select: { multiple: true, mode: "list", options: Object.entries(FIELDS).map(([value, f]) => ({ value, label: f.label })) } },
    },
    {
      type: "grid",
      name: "",
      schema: [
        { name: "show_status", selector: { boolean: {} } },
        { name: "show_window", selector: { boolean: {} } },
        { name: "show_request", selector: { boolean: {} } },
        { name: "show_presence", selector: { boolean: {} } },
        { name: "show_owners", selector: { boolean: {} } },
        { name: "show_controls", selector: { boolean: {} } },
        { name: "show_apply", selector: { boolean: {} } },
        { name: "show_away", selector: { boolean: {} } },
        { name: "animations", selector: { boolean: {} } },
      ],
    },
    {
      type: "grid",
      name: "",
      schema: [
        { name: "status_style", selector: { select: { mode: "dropdown", options: [
          { value: "text", label: "Text (dot and \"Heating\")" },
          { value: "icon", label: "Icon (flame or snowflake)" },
        ] } } },
        { name: "presence_style", selector: { select: { mode: "dropdown", options: [
          { value: "text", label: "Text (dot and \"Presence\")" },
          { value: "icon", label: "Icon" },
        ] } } },
      ],
    },
    {
      type: "grid",
      name: "",
      schema: [
        { name: "step", selector: { number: { min: 0.1, max: 5, step: 0.1, mode: "box", unit_of_measurement: "°" } } },
        { name: "decimals", selector: { number: { min: 0, max: 2, step: 1, mode: "box" } } },
      ],
    },
    {
      type: "expandable",
      name: "",
      title: "Icon view",
      schema: [
        { name: "ac_power_entity", selector: { entity: { filter: { domain: "sensor" } } } },
        {
          type: "grid",
          name: "",
          schema: [
            { name: "ac_power_threshold", selector: { number: { min: 0, step: 1, mode: "box", unit_of_measurement: "W" } } },
            { name: "floor_power_threshold", selector: { number: { min: 0, step: 1, mode: "box", unit_of_measurement: "W" } } },
          ],
        },
      ],
    },
    {
      type: "expandable",
      name: "",
      title: "Cost and extra sensors",
      schema: [
        {
          type: "grid",
          name: "",
          schema: [
            { name: "price", selector: { number: { min: 0, step: 0.0001, mode: "box" } } },
            { name: "currency", selector: { text: {} } },
          ],
        },
        { name: "price_entity", selector: { entity: { filter: { domain: ["sensor", "input_number", "number"] } } } },
        { name: "humidity_entity", selector: { entity: { filter: { domain: "sensor", device_class: "humidity" } } } },
      ],
    },
  ];

  const LABELS = {
    entity: "Thermostat",
    name: "Name (optional)",
    view: "Display",
    ac_power_entity: "A/C power sensor",
    ac_power_threshold: "A/C running above",
    floor_power_threshold: "Underfloor running above",
    fields: "Fields to show (in this order)",
    show_status: "Show heating status",
    show_window: "Show window indicator",
    show_request: "Show thermostat request indicator",
    show_presence: "Show presence indicator",
    status_style: "Heating / cooling status style",
    presence_style: "Presence indicator style",
    show_owners: "Show room owners",
    show_controls: "Show − / + controls",
    show_apply: "Show the Apply schedule button",
    show_away: "Show the Away button",
    animations: "Animations",
    step: "Target step",
    decimals: "Decimals (at most)",
    price: "Price per kWh",
    currency: "Currency",
    price_entity: "Price entity (instead of a fixed price)",
    humidity_entity: "Humidity sensor",
  };

  const HELPERS = {
    status_style: "As an icon: a flame, flashing red while heating, or a snowflake, flashing light blue while cooling.",
    presence_style: "Flashes red while someone is detected, grey while nobody is.",
    fields: "Fields whose entity is not configured on the thermostat are hidden automatically.",
    price_entity: "Used for the cost fields; overrides the fixed price.",
    decimals: "Most decimals shown on the tiles, from 0 to 2.",
    ac_power_entity: "Leave empty to use the power sensor on the A/C's device.",
    floor_power_threshold: "Leave empty to follow the relay alone. Uses the thermostat's Power sensor.",
  };

  class MagnoliaThermostatCardEditor extends HTMLElement {
    setConfig(config) {
      this._config = config;
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      if (this._form) this._form.hass = hass;
      else this._render();
    }

    _render() {
      if (!this._hass || !this._config) return;
      if (!this._form) {
        this._form = document.createElement("ha-form");
        this._form.computeLabel = (s) => LABELS[s.name] || s.name;
        this._form.computeHelper = (s) => HELPERS[s.name];
        this._form.addEventListener("value-changed", (e) => {
          const cfg = { ...e.detail.value };
          // keep the YAML small: drop empty values
          for (const k of Object.keys(cfg)) if (cfg[k] === "" || cfg[k] == null) delete cfg[k];
          this._config = cfg;
          this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: cfg }, bubbles: true, composed: true }));
        });
        this.appendChild(this._form);
      }
      this._form.hass = this._hass;
      this._form.schema = SCHEMA;
      this._form.data = { ...DEFAULTS, ...this._config };
    }
  }

  customElements.define(TAG, MagnoliaThermostatCard);
  customElements.define(EDITOR_TAG, MagnoliaThermostatCardEditor);

  window.customCards = window.customCards || [];
  window.customCards.push({
    type: TAG,
    name: "Magnolia Thermostat",
    description: "Animated underfloor-heating card, or an icon view of the underfloor heating, A/C and window, with target controls.",
    preview: true,
    documentationURL: "https://github.com/tavi747/magnolia-thermostat",
  });
})();
