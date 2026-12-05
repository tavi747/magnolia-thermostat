// Magnolia Thermostat dashboard card: custom:magnolia-thermostat-card
//
// Shows one thermostat of the Magnolia Thermostat integration: an animated
// underfloor-heating scene (canvas), a status that follows the heating relay,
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
    window: { label: "Window", icon: "mdi:window-closed-variant" },
    relay: { label: "Heating relay", icon: "mdi:radiator" },
    master: { label: "Master switch", icon: "mdi:home-thermometer" },
    thermostat_request: { label: "Thermostat request", icon: "mdi:thermostat" },
    heat_demand: { label: "Heat demand", icon: "mdi:fire" },
    cool_demand: { label: "Cool demand", icon: "mdi:snowflake" },
    ac: { label: "A/C", icon: "mdi:air-conditioner" },
    fan: { label: "A/C fan", icon: "mdi:fan" },
    outdoor: { label: "Outside", icon: "mdi:home-thermometer-outline" },
    mode: { label: "Mode", icon: "mdi:power" },
    thresholds: { label: "On / off at", icon: "mdi:arrow-expand-vertical" },
  };
  // "fan" shows only on thermostats with an A/C.
  const DEFAULT_FIELDS = ["temperature", "target", "fan", "power", "energy_month", "cost_month", "window"];

  // Companion entities, keyed by the integration's translation keys.
  const ROLES = [
    "master", "thermostat_request", "window", "heater", "heat_demand", "cool_demand",
    "power", "current", "voltage", "energy_month", "energy_today",
    "deviation", "window_grace", "cool_offset", "apply_schedule",
  ];
  const MODE_TEXT = { auto: "Auto", heat: "Heat", cool: "Cool", off: "Off" };

  const DEFAULTS = {
    fields: DEFAULT_FIELDS,
    step: 0.5,
    decimals: 2,
    show_status: true,
    show_window: true,
    show_request: true,
    show_controls: true,
    show_apply: true,
    animations: true,
  };

  const num = (v) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : null;
  };
  const isOn = (st) => !!st && st.state === "on";
  const isKnown = (st) => !!st && st.state !== "unavailable" && st.state !== "unknown";
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  // ------------------------------------------------------------------ styles

  const CSS = `
:host{display:block;height:100%;
  --ct-heat:var(--state-climate-heat-color,#ff8a3d);
  --ct-cool:var(--state-climate-cool-color,#2b9af9);
  --ct-cold:var(--state-climate-cool-color,#4fa3ff);
  --ct-ok:var(--success-color,#43a047);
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
.ctl{display:flex;align-items:center;gap:8px}
.ctl button{border:0;cursor:pointer;display:grid;place-items:center;flex:none;width:44px;height:44px;border-radius:12px;
  background:rgba(127,127,127,.14);color:var(--primary-text-color);transition:background .2s,color .2s,transform .1s;-webkit-tap-highlight-color:transparent}
.ctl button:hover{background:rgba(127,127,127,.24)}
.ctl button:active{transform:scale(.92)}
.ctl button:disabled{opacity:.4;cursor:default;transform:none}
.ctl button:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}
.ctl button ha-icon{--mdc-icon-size:22px}
.ctl .mode.on{background:var(--ct-heat);color:#fff}
.ctl .ovr.on{background:var(--warning-color,#ffa726);color:#fff}
.ctl .apply.busy ha-icon{animation:ct-spin .8s linear}
@keyframes ct-spin{to{transform:rotate(360deg)}}
.ctl.locked .set .tl{color:var(--primary-text-color);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;padding:0 6px}
.ctl .set{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:0;height:44px;border-radius:12px;background:var(--ct-tile)}
.ctl .set .tv{font-size:20px;font-weight:600;line-height:22px;color:var(--primary-text-color);font-variant-numeric:tabular-nums}
.ctl .set .tl{font-size:11px;color:var(--secondary-text-color)}
.ctl .set.pending .tv{color:var(--ct-heat)}
.hidden{display:none!important}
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
      return 5;
    }

    getGridOptions() {
      return { columns: 12, min_columns: 6, rows: "auto" };
    }

    connectedCallback() {
      if (this._built && !this._scene) this._startScene();
    }

    disconnectedCallback() {
      if (this._scene) this._scene.destroy();
      this._scene = null;
      clearTimeout(this._sendTimer);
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
        <div class="status req" role="button" tabindex="0"><span class="dot"></span><span class="rtxt">Request</span></div>
        <div class="status main"><span class="dot"></span><span class="stxt"></span></div>
      </div>
    </div>
    <div class="body">
      <div class="illus" role="button" tabindex="0" aria-label="Thermostat details"><canvas></canvas></div>
      <div class="tiles"></div>
    </div>
    <div class="ctl">
      <button class="mode" aria-label="Thermostat on / off"><ha-icon icon="mdi:power"></ha-icon></button>
      <button class="minus" aria-label="Lower target temperature"><ha-icon icon="mdi:minus"></ha-icon></button>
      <div class="set"><span class="tv">--</span><span class="tl">Target</span></div>
      <button class="plus" aria-label="Raise target temperature"><ha-icon icon="mdi:plus"></ha-icon></button>
      <button class="ovr hidden" role="switch" aria-checked="false" aria-label="Override: control by hand instead of the schedule" title="Override"><ha-icon icon="mdi:hand-back-right"></ha-icon></button>
      <button class="apply hidden" aria-label="Apply schedule: turn Override off and apply the current period now" title="Apply schedule"><ha-icon icon="mdi:calendar-sync"></ha-icon></button>
    </div>
  </div>
</ha-card>`;
      const $ = (s) => this.shadowRoot.querySelector(s);
      this._el = {
        card: $("ha-card"), name: $(".name"), win: $(".win"), winIcon: $(".win ha-icon"), winText: $(".win span"),
        status: $(".status.main"), req: $(".req"), rtxt: $(".rtxt"), stxt: $(".stxt"), illus: $(".illus"), canvas: $("canvas"), tiles: $(".tiles"),
        ctl: $(".ctl"), mode: $(".mode"), minus: $(".minus"), plus: $(".plus"), set: $(".set"), tv: $(".tv"), tl: $(".set .tl"), ovr: $(".ovr"), apply: $(".apply"),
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
      this._el.illus.addEventListener("click", openMain);
      this._el.illus.addEventListener("keydown", key(openMain));
      this._el.win.addEventListener("click", openWin);
      this._el.win.addEventListener("keydown", key(openWin));
      const openReq = () => more(this._roles().thermostat_request);
      this._el.req.addEventListener("click", openReq);
      this._el.req.addEventListener("keydown", key(openReq));
      this._el.minus.addEventListener("click", () => this._nudge(-1));
      this._el.plus.addEventListener("click", () => this._nudge(1));
      this._el.mode.addEventListener("click", () => this._toggleMode());
      this._el.ovr.addEventListener("click", () => this._toggleOverride());
      this._el.apply.addEventListener("click", () => this._applySchedule());
      this._el.tiles.addEventListener("click", (e) => {
        const t = e.target.closest(".tile");
        if (t && t.dataset.id) more(t.dataset.id);
      });
      this._tileKey = null;
      this._built = true;
      if (this.isConnected) this._startScene();
    }

    _startScene() {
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
      el.stxt.textContent = status.text;
      el.status.classList.toggle("hidden", !c.show_status);

      // window indicator
      const win = this._st("window");
      const winOpen = isOn(win);
      el.win.classList.toggle("hidden", !c.show_window || !win);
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

      this._renderTiles();

      // controls
      el.ctl.classList.toggle("hidden", !c.show_controls);
      const heatMode = isKnown(st) && st.state !== "off";
      el.mode.classList.toggle("on", !!heatMode);
      el.mode.setAttribute("aria-pressed", heatMode ? "true" : "false");
      // Following the schedule (Override off): target and mode are locked.
      const sa = (st && st.attributes) || {};
      const hasOverride = !!sa.override_entity, locked = this._locked();
      el.ovr.classList.toggle("hidden", !hasOverride);
      el.ovr.classList.toggle("on", sa.override === true);
      el.ovr.setAttribute("aria-checked", sa.override === true ? "true" : "false");
      el.ovr.disabled = !available || !hasOverride;
      const applyId = this._roles().apply_schedule;
      el.apply.classList.toggle("hidden", !applyId || c.show_apply === false);
      el.apply.disabled = !available;
      el.mode.disabled = el.minus.disabled = el.plus.disabled = !available || locked;
      el.ctl.classList.toggle("locked", locked);
      el.tl.textContent = !hasOverride ? "Target" : locked ? this._scheduleText(sa) : "Override";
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
      return { cls: "idle", text: "Idle" };
    }

    _sceneState() {
      const st = this._hass.states[this._config.entity];
      const relay = this._st("heater");
      const master = this._st("master");
      const heat = relay ? isOn(relay) : !!st && st.attributes.hvac_action === "heating";
      return {
        heat,
        armed: master ? isOn(master) : isKnown(st) && st.state !== "off",
        open: isOn(this._st("window")),
        mode: isKnown(st) && st.state !== "off",
        target: this._targetValue(),
        available: isKnown(st),
      };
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

    _onOff(role, on, off, extra = {}) {
      const s = this._st(role);
      return { show: !!s, id: s && s.entity_id, value: !isKnown(s) ? "—" : isOn(s) ? on : off, cls: isOn(s) ? "on" : "", ...extra };
    }

    _field(f) {
      const h = this._hass;
      const id = this._config.entity;
      const st = h.states[id];
      const a = (st && st.attributes) || {};
      const unit = (h.config && h.config.unit_system && h.config.unit_system.temperature) || "°C";
      const temp = (v) => (v == null ? "—" : `${this._number(Number(v), 1)} ${unit}`);
      switch (f) {
        case "temperature":
          return { show: true, id: this._roles().temperature || id, value: temp(num(a.current_temperature)) };
        case "target":
          return { show: true, id, value: temp(this._targetValue()) };
        case "mode":
          return { show: true, id, value: !isKnown(st) ? "—" : MODE_TEXT[st.state] || st.state, cls: isKnown(st) && st.state !== "off" ? "on" : "" };
        case "humidity":
        case "power":
        case "current":
        case "voltage":
        case "energy_today":
        case "energy_month": {
          const s = this._st(f);
          return { show: !!s, id: s && s.entity_id, value: this._fmt(s) };
        }
        case "cost_today":
        case "cost_month": {
          const s = this._st(f === "cost_today" ? "energy_today" : "energy_month");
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
          return { show: a.outdoor_temperature != null, id, value: temp(num(a.outdoor_temperature)) };
        case "thresholds": {
          const d = this._st("deviation");
          const t = this._targetValue();
          const dv = d && num(d.state);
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
      const min = num(a.min_temp) ?? 5;
      const max = num(a.max_temp) ?? 35;
      if (isKnown(st) && t != null) {
        const locked = this._locked();
        this._el.minus.disabled = locked || t <= min;
        this._el.plus.disabled = locked || t >= max;
      }
    }

    // True while the thermostat follows its schedule (Override off).
    _locked() {
      const st = this._hass && this._hass.states[this._config.entity];
      return !!st && !!st.attributes.override_entity && st.attributes.override !== true;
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

    _toggleOverride() {
      const st = this._hass.states[this._config.entity];
      const id = st && st.attributes.override_entity;
      if (!id) return;
      this._hass.callService("switch", st.attributes.override === true ? "turn_off" : "turn_on", { entity_id: id })
        .catch((err) => this._fire("hass-notification", { message: `Could not change Override: ${err.message || err}` }));
    }

    _nudge(dir) {
      const st = this._hass.states[this._config.entity];
      if (!isKnown(st)) return;
      const a = st.attributes;
      const step = num(this._config.step) || num(a.target_temp_step) || 0.5;
      const cur = this._targetValue() ?? 21;
      const next = clamp(Math.round((cur + dir * step) / step) * step, num(a.min_temp) ?? 5, num(a.max_temp) ?? 35);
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
      this._hass.callService("climate", "set_hvac_mode", {
        entity_id: this._config.entity,
        // On: the first mode the thermostat offers (Auto when it can heat and cool).
        hvac_mode: st.state !== "off" ? "off" : (st.attributes.hvac_modes || ["heat"]).find((m) => m !== "off") || "heat",
      });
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
        { name: "show_controls", selector: { boolean: {} } },
        { name: "show_apply", selector: { boolean: {} } },
        { name: "animations", selector: { boolean: {} } },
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
    fields: "Fields to show (in this order)",
    show_status: "Show heating status",
    show_window: "Show window indicator",
    show_request: "Show thermostat request indicator",
    show_controls: "Show − / + controls",
    show_apply: "Show the Apply schedule button",
    animations: "Animations",
    step: "Target step",
    decimals: "Decimals (at most)",
    price: "Price per kWh",
    currency: "Currency",
    price_entity: "Price entity (instead of a fixed price)",
    humidity_entity: "Humidity sensor",
  };

  const HELPERS = {
    fields: "Fields whose entity is not configured on the thermostat are hidden automatically.",
    price_entity: "Used for the cost fields; overrides the fixed price.",
    decimals: "Most decimals shown on the tiles, from 0 to 2.",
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
    description: "Animated underfloor-heating card with relay status, window indicator and target controls.",
    preview: true,
    documentationURL: "https://github.com/tavi747/magnolia-thermostat",
  });
})();
