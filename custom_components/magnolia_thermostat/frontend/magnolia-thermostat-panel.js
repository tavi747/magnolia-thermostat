// Magnolia Thermostat sidebar panel: master/detail manager for all thermostats.
// Layout and styling follow the Magnolia Proxy panel.

const PANEL_CSS = `
:host{
  display:block; height:100vh; height:100dvh;
  --bg:var(--primary-background-color,#fafafa); --surface:var(--card-background-color,#fff);
  --text:var(--primary-text-color,#212121); --text2:var(--secondary-text-color,#727272);
  --line:var(--divider-color,#e0e0e0); --accent:var(--primary-color,#03a9f4);
  --ct-on-accent:var(--text-primary-color,#fff);
  --ct-danger:var(--error-color,#db4437); --ct-ok:var(--success-color,#43a047); --ct-warn:var(--warning-color,#ffa726);
  --ct-heat:var(--state-climate-heat-color,#ff8100);
  --ct-ok-text:color-mix(in srgb,var(--ct-ok) 65%,var(--text));
  --ct-warn-text:color-mix(in srgb,var(--ct-warn) 55%,var(--text));
  --ct-heat-text:color-mix(in srgb,var(--ct-heat) 70%,var(--text));
  --ct-cool:var(--state-climate-cool-color,#2b9af9);
  --ct-cool-text:color-mix(in srgb,var(--ct-cool) 70%,var(--text));
  --ct-soft:color-mix(in srgb,var(--accent) 10%,transparent);
  --ct-soft2:color-mix(in srgb,var(--accent) 18%,transparent);
  --ct-field:color-mix(in srgb,var(--text) 5%,var(--surface));
  --ct-shadow:0 10px 40px rgba(0,0,0,.35);
  --mono:ui-monospace,"SF Mono",SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;
  --sans:var(--paper-font-body1_-_font-family,Roboto),system-ui,-apple-system,"Segoe UI",Arial,sans-serif;
  --ease:cubic-bezier(.2,.8,.2,1);
  --sl:env(safe-area-inset-left,0px); --sr:env(safe-area-inset-right,0px); --sb:env(safe-area-inset-bottom,0px);
}
[hidden]{display:none!important}
#wrap{color-scheme:light;position:relative;height:100%;background:var(--bg);color:var(--text);font:16px/1.45 var(--sans);-webkit-font-smoothing:antialiased;overflow:hidden;-webkit-text-size-adjust:100%}
#wrap[data-dark]{color-scheme:dark}
option,optgroup{background:var(--surface);color:var(--text)}
.app{display:grid;grid-template-rows:minmax(0,1fr);height:100%}
*{box-sizing:border-box}
button,input,select{font:inherit;color:inherit}
button{cursor:pointer;-webkit-tap-highlight-color:transparent}
:focus{outline:none}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:6px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.mono{font-family:var(--mono)}
.i{width:20px;height:20px;flex:none}
/* ---------- Buttons / fields ---------- */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 16px;border-radius:12px;border:1px solid var(--line);background:var(--surface);color:var(--text);font-weight:600;font-size:15px;text-decoration:none;white-space:nowrap}
.btn:hover{background:var(--ct-soft)}
.btn.primary{background:var(--accent);border-color:var(--accent);color:var(--ct-on-accent)}
.btn.primary:hover{filter:brightness(1.08)}
.btn.tonal{background:var(--ct-soft2);border-color:transparent;color:var(--accent)}
.btn.danger{color:var(--ct-danger);border-color:transparent;background:transparent}
.btn.danger.solid{background:var(--ct-danger);color:var(--surface);border-color:var(--ct-danger)}
.btn.ghost{border-color:transparent;background:transparent}
.btn[disabled]{opacity:.5;cursor:not-allowed;filter:none}
.iconbtn{display:inline-grid;place-items:center;width:44px;height:44px;border-radius:12px;border:0;background:transparent;color:var(--text)}
.iconbtn:hover{background:var(--ct-soft)}
label.l,.fl{display:block;font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--text2);margin:0 0 6px}
.field{margin:0 0 16px}
.in{width:100%;min-height:48px;padding:10px 14px;border-radius:12px;border:1px solid var(--line);background:var(--ct-field);color:var(--text);font-size:16px}
.in:focus-visible{outline:2px solid var(--accent);outline-offset:1px;border-color:var(--accent)}
.in.mono{font-family:var(--mono);font-size:15px}
.in[aria-invalid="true"]{border-color:var(--ct-danger)}
select.in{appearance:none;-webkit-appearance:none;padding-right:40px;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238a97a6' stroke-width='2' stroke-linecap='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 12px center;background-size:20px}
.hint{font-size:13px;color:var(--text2);margin:6px 0 0;overflow-wrap:anywhere}
/* Entity suggestions: our own list, since iOS shows no <datalist> dropdown. */
.sugg{list-style:none;margin:6px 0 0;padding:4px;border:1px solid var(--line);border-radius:12px;background:var(--surface);
  max-height:min(260px,40vh);overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;box-shadow:0 6px 18px rgba(0,0,0,.12)}
.sugg li{display:flex;flex-direction:column;gap:1px;padding:9px 10px;border-radius:8px;cursor:pointer;-webkit-tap-highlight-color:transparent}
.sugg li[aria-selected="true"],.sugg li:hover{background:var(--ct-soft)}
.sugg li.cur .se::after{content:" ✓";color:var(--accent)}
.sugg .sn{font-size:14px;color:var(--text);overflow-wrap:anywhere}
.sugg .se{font-family:var(--mono);font-size:12.5px;color:var(--text2);overflow-wrap:anywhere}
.sugg mark{background:none;color:var(--accent);font-weight:600}
.sugg .more,.sugg .none{cursor:default;font-size:13px;color:var(--text2);background:none!important}
.hint .bad{color:var(--ct-danger);font-weight:600}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}
/* Tabs without cards: plain rows split by thin lines. */
.hint.lead{margin:2px 2px 10px}
.rows.flat{background:none;border:0;border-radius:0;overflow:visible;margin:0 0 14px}
.rows.flat .row{padding:14px 2px}
.flat{margin:0 0 14px;padding:4px 2px}
.flat+.rows.flat{border-top:1px solid var(--line)}
@media (max-width:520px){.grid2{grid-template-columns:1fr}}

/* ---------- Stage / screens ---------- */
.stage{position:relative;overflow:hidden;min-height:0}
.screen{position:absolute;inset:0;display:flex;flex-direction:column;background:var(--bg);transition:transform .34s var(--ease),visibility 0s linear 0s}
.scroll{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
#detailScreen{transform:translateX(100%);visibility:hidden;transition:transform .34s var(--ease),visibility 0s linear .34s;box-shadow:-12px 0 30px rgba(0,0,0,.12)}
.stage[data-screen="detail"] #railScreen{transform:translateX(-22%)}
.stage[data-screen="detail"] #detailScreen{transform:none;visibility:visible;transition:transform .34s var(--ease),visibility 0s}

/* ---------- Rail ---------- */
.rhead{padding:14px calc(16px + var(--sr)) 8px calc(16px + var(--sl))}
.brand{display:flex;align-items:center;gap:10px;margin:0 0 12px}
.brand .iconbtn{margin-left:-8px}
.mark{width:32px;height:32px;border-radius:10px;background:var(--ct-heat);color:#fff;display:grid;place-items:center}
.mark .i{width:18px;height:18px}
.brand .settings{margin:0 0 0 auto;color:var(--text2)}
.brand .settings,.brand .railbtn{color:var(--text2)}
.brand .railbtn{margin:0 -8px 0 0}
.brand .railbtn:hover{color:var(--text)}
.brand .settings:hover{color:var(--text)}
.brand .settings[aria-current="true"]{background:var(--ct-soft2);color:var(--accent)}
.brand h1{margin:0;font-size:20px;line-height:1.2;letter-spacing:-.02em;font-weight:700}
.brand small{display:block;margin-top:2px;color:var(--text2);font-size:12.5px;font-weight:500;letter-spacing:0}
.search{position:relative}
.search .i{position:absolute;left:13px;top:15px;width:18px;height:18px;color:var(--text2);pointer-events:none}
.search input{padding-left:42px}
.sect{margin:14px calc(16px + var(--sr)) 6px calc(16px + var(--sl));font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--text2)}
.devlist{list-style:none;margin:0 calc(10px + var(--sr)) 0 calc(10px + var(--sl));padding:0}
.dev{position:relative;display:flex;align-items:center;gap:12px;width:100%;min-height:64px;padding:8px 12px 8px 14px;border:0;border-radius:14px;background:transparent;text-align:left;margin-bottom:2px}
.dev:hover{background:var(--ct-soft)}
.dev[aria-current="true"]{background:var(--ct-soft2)}
.dev[aria-current="true"]::before{content:"";position:absolute;left:0;top:14px;bottom:14px;width:3px;border-radius:3px;background:var(--accent)}
.dot{width:10px;height:10px;border-radius:50%;flex:none;background:var(--text2);box-shadow:0 0 0 3px var(--ct-soft)}
.dot.st-heat{background:var(--ct-heat)} .dot.st-cool{background:var(--ct-cool)} .dot.st-ok{background:var(--ct-ok)} .dot.st-warn{background:var(--ct-warn)} .dot.st-off{background:transparent;border:2px solid var(--text2);box-shadow:none}
.dtxt{flex:1;min-width:0;display:flex;flex-direction:column}
.dname{font-weight:600;font-size:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsub{font-size:13px;color:var(--text2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums}
.dev .chev{color:var(--text2);width:18px;height:18px}
.dev mark{background:var(--ct-soft2);color:inherit;border-radius:3px}
.rfoot{padding:10px calc(16px + var(--sr)) calc(12px + var(--sb)) calc(16px + var(--sl));border-top:1px solid var(--line);background:var(--bg)}
.rfoot .btn{width:100%;min-height:48px}
.none{margin:24px 20px;text-align:center;color:var(--text2);font-size:14px}

/* ---------- Detail ---------- */
.dhead{padding:8px calc(12px + var(--sr)) 10px calc(8px + var(--sl));border-bottom:1px solid var(--line);background:var(--surface)}
.dtop{display:flex;align-items:center;gap:4px;min-height:44px}
.dtitle{flex:1;min-width:0;padding-left:4px}
.dtitle h2{margin:0;font-size:22px;line-height:1.15;font-weight:700;letter-spacing:-.02em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dtitle p{margin:2px 0 0;font-size:13.5px;color:var(--text2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* Name and area, editable in place: they read as the title until hovered or focused. */
#dtitle,.dtitle .tsub{overflow:visible}
.tin{font:inherit;color:inherit;letter-spacing:inherit;background:transparent;border:1px solid transparent;border-radius:8px;margin:0 0 0 -6px;padding:0 5px;min-width:3ch;max-width:calc(100% + 6px)}
.tarea{position:relative;display:inline-flex;align-items:center;gap:3px;min-width:0;margin-left:-6px;padding:0 5px;border:1px solid transparent;border-radius:8px;cursor:pointer}
.tarea #areaTxt{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tarea::after{content:"";flex:none;width:12px;height:12px;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238a97a6' stroke-width='2.4' stroke-linecap='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E") center/12px no-repeat}
.tarea select{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;font-size:16px}
.tin:hover,.tarea:hover{border-color:var(--line)}
.tin:focus,.tarea:focus-within{outline:none;border-color:var(--accent);background:var(--ct-field)}
.tin[aria-invalid="true"]{border-color:var(--ct-danger)}
.dtitle .tsub{display:flex;align-items:center;gap:4px}
.dtitle #h-name{margin:2px 0 0}
.dtitle #h-name:empty{display:none}
.dact{display:flex;gap:8px;padding:8px 0 0 8px;flex-wrap:wrap}
.dact .btn{min-height:44px;padding:0 14px;font-size:14.5px}
.tabs{display:flex;gap:2px;margin:8px -12px -10px -8px;padding:0 8px;overflow-x:auto;scrollbar-width:none}
.tabs::-webkit-scrollbar{display:none}
.tab{position:relative;flex:none;min-height:44px;padding:0 14px;border:0;border-bottom:3px solid transparent;background:none;color:var(--text2);font:inherit;font-size:14px;font-weight:600;white-space:nowrap;cursor:pointer;border-radius:8px 8px 0 0}
.tab:hover{background:var(--ct-soft);color:var(--text)}
.tab[aria-selected="true"]{color:var(--accent);border-bottom-color:var(--accent)}
.tab:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.tab .terr{display:none;position:absolute;top:9px;right:5px;width:7px;height:7px;border-radius:50%;background:var(--ct-danger)}
.tab[data-err="1"] .terr{display:block}
.tab[disabled]{opacity:.4;cursor:not-allowed;background:none;color:var(--text2)}
.row.off{opacity:.55}
.dwrap{max-width:760px;margin:0 auto;padding:16px calc(14px + var(--sr)) calc(24px + var(--sb)) calc(14px + var(--sl))}
.banner{position:sticky;top:8px;z-index:5;display:flex;gap:10px;align-items:flex-start;margin:0 0 14px;padding:12px 8px 12px 14px;border-radius:14px;background:var(--surface);border:1px solid var(--ct-danger);border-left-width:5px;box-shadow:0 6px 20px rgba(0,0,0,.12)}
.banner .i{color:var(--ct-danger);margin-top:2px}
.banner div{flex:1;min-width:0;font-size:14.5px;overflow-wrap:anywhere}
.banner strong{display:block}
.sechead{display:flex;align-items:center;gap:10px;margin:18px 2px 8px;min-height:28px}
.sechead:first-child{margin-top:4px}
.sechead h3{margin:0;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--text2)}
.chip{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:99px;font-size:13px;font-weight:600;background:color-mix(in srgb,var(--accent) 10%,var(--surface));color:var(--text2);font-variant-numeric:tabular-nums;white-space:nowrap;max-width:46vw;overflow:hidden;text-overflow:ellipsis}
.chip[data-st="on"]{background:color-mix(in srgb,#2e8b57 16%,var(--surface));color:var(--ct-ok-text)}
.chip[data-st="heating"]{background:color-mix(in srgb,var(--ct-heat) 18%,var(--surface));color:var(--ct-heat-text)}
.chip[data-st="cooling"]{background:color-mix(in srgb,var(--ct-cool) 18%,var(--surface));color:var(--ct-cool-text)}
.chip[data-st="unavailable"],.chip[data-st="unknown"],.chip[data-st="missing"]{background:color-mix(in srgb,#c98a0b 18%,var(--surface));color:var(--ct-warn-text)}
.card{background:var(--surface);border:1px solid var(--line);border-radius:18px;padding:16px;margin:0 0 14px}
.rows{list-style:none;margin:0 0 14px;padding:0;background:var(--surface);border:1px solid var(--line);border-radius:18px;overflow:hidden}
.row{padding:12px 14px}
.row+.row{border-top:1px solid var(--line)}
.rtop{display:flex;align-items:center;gap:12px;margin:0 0 10px}
.ico{flex:none;width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:var(--ct-soft2);color:var(--accent)}
.ico.heat{background:color-mix(in srgb,var(--ct-heat) 18%,transparent);color:var(--ct-heat-text)}
.ico.cool{background:color-mix(in srgb,var(--ct-cool) 18%,transparent);color:var(--ct-cool-text)}
.rtxt{flex:1;min-width:0;display:flex;flex-direction:column}
.rname{font-weight:600;font-size:16px}
.rsub{font-size:13px;color:var(--text2)}
.opt-tag{font-weight:400;font-size:13px;color:var(--text2)}

/* status tab */
.status{display:flex;flex-direction:column;gap:16px}
.status.plain{padding:18px 2px 8px}
.status .cap{font-size:12.5px}
.stop{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px 24px;align-items:start}
.room .cap{margin-bottom:8px}
.outside{display:flex;align-items:center;gap:6px;margin-top:10px;font-size:13.5px;color:var(--text2)}
.outside .i{width:15px;height:15px}
.tgt{display:flex;flex-direction:column;gap:8px;text-align:center}
.tgt .stepper{display:flex;justify-content:space-between;border:0;border-radius:12px;padding:4px;background:var(--ct-field)}
.tgt .stepper .val{flex:1;font-size:20px;font-weight:600}
.tgt .stepper .iconbtn{width:44px;height:44px}
.tcap{font-size:13.5px;color:var(--text2)}
.status .seg{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:6px;border:0;border-radius:0;overflow:visible}
.status .seg button{flex-direction:column;justify-content:center;gap:6px;min-height:66px;padding:8px 4px;border:0;border-radius:12px;background:var(--ct-field)}
.status .seg button+button{border-left:0}
.status .seg button:not([aria-pressed="true"]):not([disabled]):hover{background:color-mix(in srgb,var(--accent) 12%,var(--ct-field))}
.status .seg.locked button:not([aria-pressed="true"]){color:color-mix(in srgb,var(--text) 40%,var(--ct-field))}
.sdiv{border:0;border-top:1px solid var(--line);margin:2px 0;width:100%}
/* Away and Override rows: a switch with its title and state, and a value or action on the right. */
.trow{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 12px;min-height:48px}
.tgl{display:flex;align-items:center;gap:12px;min-width:0;padding:4px 0;border:0;background:none;text-align:left}
.tgl .knob{position:relative;width:42px;height:24px;border-radius:12px;background:var(--line);flex:none;transition:background .15s}
.tgl .knob::after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:var(--surface);box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform .15s}
.tgl[aria-checked="true"] .knob{background:var(--ct-warn)}
.tgl.away[aria-checked="true"] .knob{background:var(--ct-away,#2BA89A)}
.tgl[aria-checked="true"] .knob::after{transform:translateX(18px)}
.tgl[disabled]{cursor:not-allowed;color:color-mix(in srgb,var(--text) 40%,var(--ct-field))}
.ttxt{display:flex;flex-direction:column;min-width:0}
.ttxt b{font-size:15.5px;white-space:nowrap}
.ttxt small{font-size:13px;color:var(--text2);overflow-wrap:anywhere}
.tstate{flex:none;font-size:14px;font-weight:600;color:var(--ct-away,#2BA89A)}
.trow .apply{flex:none}
.info{display:flex;align-items:flex-start;gap:10px;padding:12px 14px;border-radius:12px;background:var(--ct-field);font-size:14px;color:var(--text2)}
.info .i{width:16px;height:16px;margin-top:2px}
.info b{color:var(--text)}
.info .sdot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px}
.info.warn{color:var(--ct-warn-text)}
/* no device checked: the explanation, then the offer to delete the thermostat */
.nodev{flex-direction:column;align-items:stretch;margin:12px 0 0}
.nodev .ntop{display:flex;gap:10px;align-items:flex-start}
.nodev .btn{align-self:flex-start;margin-left:26px}
.diags{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}
.diag{min-width:0;padding:12px 14px;border-radius:12px;background:var(--ct-field)}
.dn{display:flex;align-items:center;gap:6px;font-size:14px}
.dn .i{width:16px;height:16px;color:var(--text2)}
.dv{display:flex;align-items:center;gap:6px;margin-top:12px;font-size:14px;font-weight:600;color:var(--text2);overflow-wrap:anywhere}
.dv i{width:10px;height:10px;border-radius:50%;flex:none;background:var(--text2)}
.dv[data-st="on"]{color:var(--ct-ok-text)} .dv[data-st="on"] i{background:var(--ct-ok)}
.dv[data-st="heating"]{color:var(--ct-heat-text)} .dv[data-st="heating"] i{background:var(--ct-heat)}
.dv[data-st="cooling"]{color:var(--ct-cool-text)} .dv[data-st="cooling"] i{background:var(--ct-cool)}
.dv[data-st="missing"]{color:var(--ct-warn-text)} .dv[data-st="missing"] i{background:var(--ct-warn)}
@media (max-width:520px){.stop{grid-template-columns:1fr}.status .seg button{min-height:60px;font-size:13.5px}}
.big{font-size:44px;line-height:1;font-weight:700;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
.big small{font-size:18px;font-weight:600;color:var(--text2);margin-left:2px}
.cap{font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--text2)}
.stepper{display:inline-flex;align-items:center;gap:0;border:1px solid var(--line);border-radius:14px;padding:4px;background:var(--ct-field)}
.stepper .val{min-width:76px;text-align:center;font-size:22px;font-weight:700;font-variant-numeric:tabular-nums}
.stepper .iconbtn{width:30px;height:40px;border-radius:10px}
.seg{display:inline-flex;border:1px solid var(--line);border-radius:12px;overflow:hidden}
.seg button{min-height:44px;padding:0 18px;border:0;background:var(--surface);color:var(--text2);font-weight:600;font-size:14.5px;display:inline-flex;align-items:center;gap:6px}
.seg button+button{border-left:1px solid var(--line)}
.seg button:not([aria-pressed="true"]):not([disabled]):hover{background:color-mix(in srgb,var(--accent) 10%,var(--surface));color:var(--text)}
.seg button[aria-pressed="true"]{background:var(--accent);color:var(--ct-on-accent)}
.seg button[data-mode="heat"][aria-pressed="true"]{background:var(--ct-heat);color:#fff}
.seg button[data-mode="cool"][aria-pressed="true"]{background:var(--ct-cool);color:#fff}
.seg button[data-mode="auto"][aria-pressed="true"]{background:linear-gradient(90deg,var(--ct-heat),var(--ct-cool));color:#fff}
.cbrow+.cbrow{margin-top:14px}
.cbrow input:disabled+.rtxt{opacity:.5}
.cbrow .chip{margin-left:auto;flex:none}
.subh{margin:20px 0 12px;padding-top:16px;border-top:1px solid var(--line);font-size:14px;font-weight:700}
.spin{display:flex;align-items:center;gap:8px}
.spin .in{flex:1;min-width:0;-moz-appearance:textfield}
.spin .in::-webkit-inner-spin-button,.spin .in::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
.spin .iconbtn{flex:none;background:var(--ct-field);border:1px solid var(--line);touch-action:manipulation;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.spin .iconbtn:disabled{opacity:.4;cursor:not-allowed}
.spin .in:disabled{opacity:.5}
.awaydelay{margin:14px 0 0}
/* radiator valves: one entity field per valve, each with a remove button */
.trvline{display:flex;align-items:flex-start;gap:8px}
.trvfield{flex:1;min-width:0}
.trvline .iconbtn{flex:none;background:var(--ct-field);border:1px solid var(--line);margin-top:2px}
.trvline+.hint{margin:6px 2px 12px}
.addtrv{width:100%;margin:2px 0 0}
.addtrv svg{width:18px;height:18px}
.awaydelay.off .rtop{opacity:.5}

/* save bar */
#saveRoot{display:contents}
.savebar{position:sticky;bottom:calc(6px + var(--sb));z-index:6;display:flex;align-items:center;gap:10px;padding:12px 14px;margin:6px 0 0;border-radius:16px;background:var(--surface);border:1px solid var(--accent);box-shadow:0 -4px 24px rgba(0,0,0,.12),0 0 0 4px var(--ct-soft)}
.savebar span{flex:1;min-width:0;font-weight:600;font-size:14.5px}
.savebar .btn{min-height:44px}
.empty{text-align:center;padding:28px 18px;color:var(--text2)}
.empty .ill{width:64px;height:64px;margin:0 auto 12px;border-radius:20px;background:var(--ct-soft2);color:var(--accent);display:grid;place-items:center}
.empty .ill .i{width:30px;height:30px}
.empty h3{margin:0 0 4px;color:var(--text);font-size:18px}
.empty p{margin:0 0 14px;font-size:14.5px}
.skel{height:64px;background:linear-gradient(90deg,var(--ct-soft) 25%,var(--ct-soft2) 50%,var(--ct-soft) 75%);background-size:200% 100%;animation:shim 1.3s linear infinite;border-radius:14px;margin-bottom:8px}
@keyframes shim{to{background-position:-200% 0}}

/* ---------- Sheet ---------- */
.scrim{position:fixed;inset:0;z-index:100;background:rgba(10,16,24,.5);animation:fade .2s}
.sheet{position:fixed;z-index:101;left:0;right:0;bottom:0;max-height:92vh;max-height:92dvh;display:flex;flex-direction:column;background:var(--surface);color:var(--text);border-radius:24px 24px 0 0;box-shadow:var(--ct-shadow);animation:up .32s var(--ease)}
.grab{width:40px;height:5px;border-radius:3px;background:var(--line);margin:8px auto 0;flex:none}
.sheet h2{margin:0;padding:12px calc(20px + var(--sr)) 6px calc(20px + var(--sl));font-size:20px;letter-spacing:-.02em}
.sbody{flex:1;min-height:0;overflow-y:auto;padding:8px calc(20px + var(--sr)) 12px calc(20px + var(--sl));overscroll-behavior:contain}
.sbody p{margin:0 0 14px}
.sfoot{display:flex;gap:10px;padding:12px calc(20px + var(--sr)) calc(14px + var(--sb)) calc(20px + var(--sl));border-top:1px solid var(--line);flex:none}
.sfoot .btn{flex:1;min-height:50px}
.serr{margin:0 0 14px;padding:10px 12px;border-radius:12px;border:1px solid var(--ct-danger);font-size:14px}
@keyframes up{from{transform:translateY(100%)}to{transform:none}}
/* ---------- Help bubbles and their sheet ---------- */
.lrow{display:flex;align-items:center;gap:6px;margin:0 0 6px}
.lrow label.l{margin:0}
.subrow{margin:18px 0 0;padding-top:16px;border-top:1px dashed var(--line)}
.qb{flex:none;position:relative;display:inline-grid;place-items:center;width:20px;height:20px;padding:0;border-radius:50%;border:1.5px solid currentColor;background:transparent;color:var(--text2);font-size:12px;font-weight:700;line-height:1}
.qb::after{content:"";position:absolute;inset:-12px}
.qb:hover{color:var(--accent);background:var(--ct-soft2)}
.qb:focus-visible{border-radius:50%}
.qb.new{color:var(--accent);animation:qpulse 1.6s ease-out 3}
@keyframes qpulse{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--accent) 55%,transparent)}100%{box-shadow:0 0 0 9px transparent}}
@media (prefers-reduced-motion:reduce){.qb.new{animation:none}}
.help{font-size:15px}
.help h4{font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--text2);margin:18px 0 8px}
.help ol,.help ul{margin:0 0 14px;padding-left:22px}
.help li{margin:0 0 6px}
.hfig{background:var(--ct-soft);border-radius:14px;padding:12px;margin:4px 0 14px}
.hfig svg{display:block;width:100%;height:auto;font-family:var(--sans)}
.hfig .hcap{font-size:13px;color:var(--text2);margin:8px 2px 0}
.htry{display:flex;align-items:center;gap:12px;font-size:14px;margin:8px 2px 0}
.htry input{flex:1;min-width:0;accent-color:var(--accent)}
.htry b{min-width:70px;text-align:right}
.htip{margin:0 0 14px;padding:9px 12px;border-left:3px solid var(--accent);border-radius:0 10px 10px 0;background:var(--ct-soft2);font-size:14px}
.htip.warn{border-left-color:var(--ct-heat)}
.hrec{width:100%;border-collapse:collapse;font-size:14px;margin:0 0 14px}
.hrec th,.hrec td{padding:7px 8px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
.hrec th{font-size:12px;color:var(--text2);text-transform:uppercase;letter-spacing:.05em}
.hrec td:last-child{white-space:nowrap}
.help code{font-family:var(--mono);font-size:13px;padding:1px 5px;border-radius:6px;background:var(--ct-soft2);overflow-wrap:anywhere}
@keyframes fade{from{opacity:0}to{opacity:1}}

/* ---------- Toast / busy ---------- */
.toast{position:fixed;z-index:200;left:50%;transform:translateX(-50%);bottom:calc(84px + var(--sb));max-width:calc(100vw - 32px);padding:11px 18px;border-radius:99px;background:var(--text);color:var(--bg);font-size:14.5px;font-weight:600;box-shadow:0 8px 24px rgba(0,0,0,.3);animation:fade .2s;pointer-events:none}
.busybar{position:absolute;left:0;right:0;top:0;height:3px;z-index:70;background:var(--accent);transform-origin:left;animation:busy 1s ease-in-out infinite;display:none}
.app[data-busy="1"] .busybar{display:block}
@keyframes busy{0%{transform:scaleX(0)}60%{transform:scaleX(.8)}100%{transform:scaleX(1);opacity:.2}}
.app[data-busy="1"] .dwrap{opacity:.75;pointer-events:none}

/* Wide panel: split view */
#wrap[data-wide="1"] .stage{display:grid;grid-template-columns:minmax(290px,340px) minmax(0,1fr);grid-template-rows:minmax(0,1fr)}
#wrap[data-wide="1"] .screen{min-height:0;position:relative;inset:auto;transform:none!important;visibility:visible!important;box-shadow:none!important}
#wrap[data-wide="1"] #railScreen{border-right:1px solid var(--line)}
#wrap[data-wide="0"] .railbtn{display:none}
#wrap[data-wide="1"] .stage{transition:grid-template-columns .25s var(--ease)}
/* Collapsed rail: a strip of status dots; the list's own controls stay reachable. */
#wrap[data-wide="1"][data-rail="0"] .stage{grid-template-columns:68px minmax(0,1fr)}
#wrap[data-wide="1"][data-rail="0"] .rhead{padding:10px 12px 4px}
#wrap[data-wide="1"][data-rail="0"] .brand{flex-direction:column;gap:4px;margin:0}
#wrap[data-wide="1"][data-rail="0"] .brand .iconbtn{margin:0}
#wrap[data-wide="1"][data-rail="0"] .railbtn{order:-1}
#wrap[data-wide="1"][data-rail="0"] :is(.mark,.brand h1,.search,.sect,.dtxt,.dev .chev,.rfoot .lbl){display:none}
#wrap[data-wide="1"][data-rail="0"] .devlist{margin:0 8px}
#wrap[data-wide="1"][data-rail="0"] .dev{justify-content:center;min-height:48px;padding:8px 0}
#wrap[data-wide="1"][data-rail="0"] .dev[aria-current="true"]::before{top:12px;bottom:12px}
#wrap[data-wide="1"][data-rail="0"] .rfoot{padding:10px 8px calc(12px + var(--sb))}
#wrap[data-wide="1"][data-rail="0"] .rfoot .btn{padding:0}
#wrap[data-wide="1"] .back{display:none}
#wrap[data-wide="1"] .dhead{padding:18px 28px 16px;display:flex;align-items:flex-start;gap:16px;justify-content:space-between;background:transparent}
#wrap[data-wide="1"] .dtop{flex:1;min-width:0;padding-left:0}
#wrap[data-wide="1"] .dact{padding:0;flex:none}
#wrap[data-wide="1"] .dhead:has(.tabs){flex-wrap:wrap;padding-bottom:0;border-bottom:1px solid var(--line)}
#wrap[data-wide="1"] .tabs{flex:0 0 calc(100% + 56px);margin:0 -28px;padding:0 20px}
#wrap[data-wide="1"] .dtitle h2{font-size:28px}
#wrap[data-wide="1"] .dwrap{padding:22px 28px 40px;margin:0}
#wrap[data-wide="1"] .sheet{left:50%;right:auto;top:50%;bottom:auto;width:min(600px,calc(100vw - 48px));max-height:86vh;border-radius:22px;transform:translate(-50%,-50%);animation:pop .22s var(--ease)}
#wrap[data-wide="1"] .grab{display:none}
#wrap[data-wide="1"] .sheet h2{padding-top:22px}
#wrap[data-wide="1"] .toast{bottom:28px}
@keyframes pop{from{opacity:0;transform:translate(-50%,-48%) scale(.97)}to{opacity:1;transform:translate(-50%,-50%)}}

/* ---------- Override switch, schedule line, custom schedule checkbox ---------- */
.stepper.locked .val,.stepper.locked .iconbtn{color:color-mix(in srgb,var(--text) 40%,var(--ct-field))}
.seg.locked button{color:color-mix(in srgb,var(--text) 40%,var(--surface))}
.seg.locked button[aria-pressed="true"]{color:var(--surface);background:color-mix(in srgb,var(--accent) 50%,var(--surface))}
.seg.locked button[data-mode="heat"][aria-pressed="true"]{background:color-mix(in srgb,var(--ct-heat) 50%,var(--surface))}
.seg.locked button[data-mode="cool"][aria-pressed="true"]{background:color-mix(in srgb,var(--ct-cool) 50%,var(--surface))}
.seg.locked button[data-mode="auto"][aria-pressed="true"]{background:linear-gradient(90deg,color-mix(in srgb,var(--ct-heat) 50%,var(--surface)),color-mix(in srgb,var(--ct-cool) 50%,var(--surface)))}
.stepper.locked .iconbtn,.seg.locked button{cursor:not-allowed}
.cbrow{display:flex;align-items:center;gap:14px;cursor:pointer}
.cbrow input{width:22px;height:22px;margin:0;flex:none;accent-color:var(--accent);cursor:pointer}

/* ---------- Schedule editor ---------- */
.dwrap.wide{max-width:1440px}
.sch{container-type:inline-size}
.sch .grow{flex:1;min-width:0}
.sch .btn.sm,.schp .btn.sm{min-height:36px;padding:0 12px;font-size:14px;border-radius:999px}
.sch .btn .car{font-size:10px;opacity:.7}
.sch .sechead .rsub{flex:1;min-width:0}
.sch .hint{margin-top:10px}
.sechead .fold{display:inline-flex;align-items:center;gap:6px;background:none;border:0;padding:4px 8px 4px 4px;margin:-4px 0 -4px -4px;border-radius:8px;color:inherit;font:inherit;cursor:pointer;text-align:left}
.sechead .fold:hover{background:var(--ct-soft)}
.sechead .chev{display:inline-block;font-size:12px;color:var(--text2);transition:transform .15s}
.sechead .fold[aria-expanded="false"] .chev{transform:rotate(-90deg)}
.sch #sch-tcard.closed,.sch #sch-ocard.closed{padding:10px 12px}
.sch .tsum{display:flex;flex-wrap:wrap;gap:8px;width:100%;background:none;border:0;padding:0;text-align:left}
.sch .tsum span{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--line);border-radius:999px;padding:5px 12px 5px 9px;font-size:14px;white-space:nowrap}
.sch .tsum small{color:var(--text2);font:13px var(--mono)}
.sch .tsum:hover span{border-color:var(--text2)}
.sch .rochips{display:flex;flex-wrap:wrap;gap:8px}
.sch .rochip{display:inline-flex;align-items:center;gap:8px;padding:7px 12px 7px 10px;border-radius:10px;font-size:14px;white-space:nowrap;
  background:color-mix(in srgb,var(--c) 9%,transparent);border:1px solid color-mix(in srgb,var(--c) 28%,var(--line))}
.sch .rochip b{font-weight:500}
.sch .rochip .sdot{box-shadow:0 0 0 1px color-mix(in srgb,var(--text) 22%,transparent)}
.sch .rochip small{color:var(--text2);font:13px var(--mono);margin-left:2px}
.sch .rofoot{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:14px;padding-top:12px;border-top:1px solid var(--line);color:var(--text2);font-size:13px}
:is(.sch,.schp) .sdot{width:12px;height:12px;border-radius:50%;display:inline-block;flex:none;background:var(--c)}
.sch .modes{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}
.sch .smode{display:flex;flex-direction:column;gap:12px;padding:14px;border-radius:14px;min-width:0;
  background:linear-gradient(180deg,color-mix(in srgb,var(--c) 10%,var(--surface)) 0,var(--surface) 70px);
  border:1px solid color-mix(in srgb,var(--c) 26%,var(--line))}
.sch .mtop{display:flex;align-items:center;gap:9px;min-height:30px}
.sch .mtop .sdot{box-shadow:0 0 0 1px color-mix(in srgb,var(--text) 22%,transparent),0 0 0 4px color-mix(in srgb,var(--c) 18%,transparent)}
.sch .mname{flex:1;min-width:0;font:600 15.5px var(--sans);color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sch input.mname{background:none;border:1px solid transparent;border-radius:7px;padding:3px 6px;margin-left:-7px}
.sch input.mname:hover,.sch input.mname:focus{border-color:var(--line);background:var(--ct-field);outline:none}
.sch input[type=color]{width:30px;height:24px;border:1px solid var(--line);border-radius:6px;padding:0;background:none;flex:none;cursor:pointer}
:is(.sch,.schp) .mdel{flex:none;width:30px;height:30px;border-radius:50%;border:0;background:none;color:var(--text2);font-size:18px;line-height:1}
:is(.sch,.schp) .mdel:hover{background:var(--ct-soft);color:var(--text)}
.sch .smode .mdel{width:28px;height:28px;border-radius:8px;cursor:pointer}
.sch .smode .mdel:hover{background:color-mix(in srgb,var(--ct-danger,#e5534b) 14%,transparent);color:var(--ct-danger,#e5534b)}
.sch .mtemp{display:flex;align-items:center;justify-content:space-between;height:52px;padding:0 6px;border-radius:12px;background:var(--ct-field);border:1px solid var(--line)}
.sch .mtemp button{width:36px;height:36px;border-radius:9px;border:0;background:none;color:var(--text);font-size:20px;cursor:pointer}
.sch .mtemp button:hover{background:color-mix(in srgb,var(--text) 8%,transparent)}
.sch .mtemp .val{display:flex;align-items:baseline;gap:3px}
.sch .mtemp .val b{font:600 24px var(--mono);letter-spacing:-.02em}
.sch .mtemp .val span{font-size:13px;color:var(--text2)}
.sch .mtemp.none{margin:0;flex-direction:column;justify-content:center;align-items:flex-start;padding:0 12px;gap:0}
.sch .mtemp.none b{font-weight:600;font-size:14.5px}
.sch .mtemp.none small{color:var(--text2);font-size:12px}
.sch .mpres{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text2);cursor:pointer}
.sch .mpres input{width:16px;height:16px;margin:0;accent-color:var(--c);cursor:pointer}
.sch .opts{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.sch .opt{position:relative;display:flex;align-items:center;gap:6px;height:34px;padding:0 8px;border-radius:9px;border:1px solid var(--line);background:var(--surface);color:var(--text2);font-size:13px;min-width:0}
.sch .opt .i{width:15px;height:15px;flex:none;pointer-events:none}
.sch .opt select{position:absolute;inset:0;width:100%;height:100%;min-width:0;border:0;border-radius:inherit;background:none;color:var(--text);font:500 13px var(--sans);appearance:none;-webkit-appearance:none;cursor:pointer;outline:none;padding:0 24px 0 29px;text-overflow:ellipsis}
.sch .opt::after{content:"";margin-left:auto;pointer-events:none;width:6px;height:6px;border-right:1.5px solid var(--text2);border-bottom:1.5px solid var(--text2);transform:rotate(45deg) translateY(-2px);flex:none}
/* The open list is drawn by the browser: give it the card's colors, or light text lands on a white list. */
#wrap select option,#wrap select optgroup{background:var(--surface);color:var(--text)}
.sch .opt:focus-within{border-color:var(--accent)}
.sch .opt.dis{opacity:.45}
.sch .opt.dis select{cursor:default}
.sch .mtop .sdot.pick{position:relative;width:18px;height:18px;margin:0 2px;cursor:pointer;transition:transform .12s}
.sch .mtop .sdot.pick:hover{transform:scale(1.15)}
.sch .mtop .sdot.pick:focus-within{box-shadow:0 0 0 2px var(--surface),0 0 0 3.5px var(--accent)}
.sch .mtop .sdot.pick input[type=color]{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;border:0;padding:0}
.sch .addmode{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:200px;border:1.5px dashed var(--line);border-radius:14px;background:none;color:var(--text2);font:600 14px var(--sans);cursor:pointer}
.sch .addmode b{display:grid;place-items:center;width:36px;height:36px;border-radius:50%;background:var(--ct-soft2);color:var(--accent);font-size:20px}
.sch .addmode:hover{border-color:var(--accent);color:var(--accent)}
.sch .pnm{display:block;font:600 16px var(--sans);color:inherit;background:none;border:1px solid transparent;border-radius:6px;padding:2px 4px;margin-left:-5px;width:calc((var(--n, 12) + 2) * 1ch + 10px);min-width:100%;max-width:calc(100% + 5px);box-sizing:border-box}
.sch .pnm:hover,.sch .pnm:focus{border-color:var(--line);background:var(--ct-field)}
.sch .pbadges{display:flex;gap:6px;align-items:center;justify-content:flex-end}
.sch .plist{display:flex;flex-direction:column;gap:10px}
.sch .plist > .scale{position:sticky;top:0;z-index:4;height:26px;margin:0 15px -4px;background:var(--surface)}
.sch .day.pcard{display:flex;flex-direction:column;gap:6px;padding:10px 14px 12px;border-radius:14px;border:1px solid var(--line);background:color-mix(in srgb,var(--text) 2.5%,var(--surface));transition:border-color .15s}
.sch .day.pcard:hover,.sch .day.pcard:focus-within{border-color:color-mix(in srgb,var(--text) 22%,var(--line))}
.sch .day.pcard.locked{background:none;border-style:dashed}
.sch .phead{display:flex;align-items:center;gap:10px;min-height:34px}
.sch .phead .sdn{flex:0 1 auto;min-width:0;padding:0}
.sch .phead .pnm{font-size:15.5px}
.sch .pmeta{flex:1;min-width:0;color:var(--text2);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sch .pmeta.idle{opacity:.7}
.sch .pcard .tl{margin:0}
.sch .pcard .bar{height:42px}
.sch .pcard .hdl{height:50px}
.sch .inuse{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--accent);background:var(--ct-soft2);border-radius:999px;padding:3px 10px;white-space:nowrap;cursor:help}
.sch .inuse::before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor}
.sch .inuse:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.sch .lock{font-size:12px;font-weight:600;color:var(--text2);border:1px solid var(--line);border-radius:999px;padding:2px 10px;white-space:nowrap}
.sch span.sg{cursor:default}
.sch .padd{display:flex;flex-wrap:wrap;gap:8px}
.sch .padd .in{flex:1 1 180px;min-width:0}
.schp .lbl{display:block;font-size:12px;font-weight:600;color:var(--text2);margin:4px 10px}
.schp select.in{display:block;width:calc(100% - 20px);margin:0 10px 8px}
.sch .week{display:grid;grid-template-columns:max-content max-content max-content minmax(0,1fr);column-gap:10px;align-items:center}
.sch .scale{grid-column:4;position:sticky;top:0;z-index:4;background:var(--surface);height:30px;margin-bottom:4px}
.sch .scale span{position:absolute;bottom:8px;transform:translateX(-50%);font:12px var(--mono);color:var(--text2);white-space:nowrap}
.sch .scale span.f{transform:none}
.sch .scale span.l{transform:translateX(-100%)}
.sch .scale i{position:absolute;bottom:0;width:1px;height:6px;background:var(--text2);opacity:.6}
.sch .scale i.maj{height:9px;opacity:1}
.sch .scale .s2{display:none}
.sch .day{display:contents}
.sch .sdn{padding:6px 4px;min-width:0}
.sch .sdn b{display:block;font-size:16px}
.sch .sdn small{color:var(--text2);font-size:12px;white-space:nowrap}
.sch .day.today .sdn b{color:var(--accent)}
.sch .tl{position:relative;margin-block:7px;min-width:0}
.sch .bar{position:relative;height:46px;border-radius:10px;overflow:hidden;background:var(--ct-field);touch-action:pan-y}
.sch .bar::after{content:"";position:absolute;inset:0;pointer-events:none;z-index:1;background:repeating-linear-gradient(90deg,transparent 0 calc(100%/8 - 1px),rgba(0,0,0,.16) calc(100%/8 - 1px) calc(100%/8))}
.sch .sg{position:absolute;top:0;bottom:0;background:var(--c);color:#fff;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:600;border:0;padding:0 4px;overflow:hidden;white-space:nowrap;text-shadow:0 1px 2px rgba(0,0,0,.35);user-select:none;-webkit-user-select:none}
.sch .sg:hover{filter:brightness(1.08)}
.sch .sg.sel{box-shadow:inset 0 0 0 3px var(--text)}
.sch .sg span{position:relative;z-index:2}
.sch .sg span.hide{visibility:hidden}
.sch .hdl{position:absolute;top:-4px;width:12px;height:54px;margin-left:-6px;border-radius:6px;background:var(--surface);border:2px solid var(--text);cursor:ew-resize;z-index:3;touch-action:none;padding:0}
.sch .hdl::before{content:"";position:absolute;inset:-4px -10px}
.sch .hdl.drag{background:var(--accent);border-color:var(--accent)}
.sch .hdl.drag,.sch .hdl:hover,.sch .hdl:focus-visible{z-index:5}
.sch .tip{position:absolute;bottom:calc(100% + 6px);left:50%;transform:translateX(-50%);background:var(--text);color:var(--surface);font:600 12px var(--mono);padding:2px 7px;border-radius:5px;white-space:nowrap;pointer-events:none;z-index:6}
.sch .hdl .tip{display:none}
.sch .hdl.drag .tip,.sch .hdl:focus-visible .tip,.sch .hdl:hover .tip{display:block}
.sch .hov{position:absolute;top:-3px;height:52px;width:0;border-left:1.5px dashed var(--text);z-index:5;pointer-events:none}
.sch .now{position:absolute;top:-3px;height:52px;width:2px;background:var(--text);z-index:2;pointer-events:none}
.sch .day.flash .bar{animation:schflash .9s}
@keyframes schflash{0%{box-shadow:0 0 0 3px var(--accent)}100%{box-shadow:0 0 0 3px transparent}}
.sch .ovgrid{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(260px,1fr);gap:20px;align-items:start}
.sch .calnav{display:flex;flex-direction:column;align-items:flex-start;gap:8px;margin-bottom:10px}
.sch .calmove{display:flex;align-items:center;gap:8px}
.sch .ib:disabled{opacity:.35;cursor:default}
.sch .ib svg{width:18px;height:18px}
.sch .ovtools{display:flex;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap}
.sch .ovtools select{flex:1 1 260px;min-width:0;width:auto;min-height:36px}
.sch .ovtools .btn svg{width:16px;height:16px}
.sch .ib{width:36px;height:36px;border-radius:50%;border:1px solid var(--line);background:var(--ct-field);font-size:18px;line-height:1}
.sch .ib:hover{border-color:var(--text2)}
.sch .segc{display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:999px;padding:3px;background:var(--ct-field);gap:2px}
.sch .segc span{font-size:12px;color:var(--text2);padding:0 6px 0 8px}
.sch .segc button{font-size:13px;background:none;border:0;border-radius:999px;padding:5px 12px;min-height:30px}
.sch .segc button:hover{background:var(--surface)}
.sch .segc button[aria-pressed="true"]{background:var(--accent);color:var(--ct-on-accent);font-weight:600}
.sch .cals{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}
.sch .mon h4{margin:0 0 6px;font-size:15px;font-weight:600}
.sch .cg{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px}
.sch .cg .wd{font-size:11px;color:var(--text2);padding:4px 0;background:none;border:0;border-radius:6px}
.sch .cg .wd:hover{background:var(--ct-soft);color:var(--text)}
.sch .cd{position:relative;height:46px;border:1px solid transparent;border-radius:8px;background:var(--ct-field);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:0 4px;min-width:0}
.sch .cd b{font-size:14px;font-weight:500;line-height:1}
.sch .cd .cs{display:flex;width:80%;height:4px;border-radius:2px;overflow:hidden}
.sch .cd .cs i{display:block;height:100%}
.sch .cd:hover{border-color:var(--text2)}
.sch .cd:disabled{opacity:.35;cursor:default}
.sch .cd:disabled:hover{border-color:transparent}
.sch .cd.today b{color:var(--accent);font-weight:700}
.sch .cd.ov{background:color-mix(in srgb,var(--accent) 16%,var(--ct-field))}
.sch .cd.ov::after{content:"";position:absolute;top:4px;right:4px;width:7px;height:7px;border-radius:50%;background:#e53935}
#wrap[data-dark] .sch .cd.ov::after{background:#fdd835}
.sch .cd.insel{background:color-mix(in srgb,var(--accent) 32%,var(--ct-field));border-color:color-mix(in srgb,var(--accent) 55%,transparent)}
.sch .cd.selend{background:var(--accent);border-color:var(--accent);color:var(--ct-on-accent)}
.sch .cd.selend b{color:inherit}
.sch .ovpanel{border:1px solid var(--line);border-radius:12px;padding:14px}
.sch .ovpanel h4{margin:0;font-size:17px;line-height:1.3}
.sch .ovpanel .meta{color:var(--text2);font-size:13px;margin:2px 0 12px}
.sch .ovpanel .lbl{font-size:12px;font-weight:600;color:var(--text2);margin:12px 0 4px}
.sch .ovwarn{font-size:13px;background:color-mix(in srgb,var(--ct-warn) 18%,transparent);border-radius:8px;padding:8px 10px;margin-bottom:6px}
.sch .ovwarn button{font-size:13px;color:var(--accent);background:none;border:0;padding:0;text-decoration:underline}
.sch .plist .mi[aria-checked="true"]{background:var(--ct-soft)}
.sch .ovact{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}
.sch .ovempty{color:var(--text2);margin:6px 0 0;font-size:14.5px}
.sch .ovlist{list-style:none;margin:18px 0 0;padding:0}
.sch .ovlist h4{font-size:13px;font-weight:600;color:var(--text2);margin:0 0 6px}
.sch .ovrow{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;border-top:1px solid var(--line)}
.sch .ovrow.on{background:var(--ct-soft)}
.sch .ovmain{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:center;background:none;border:0;padding:10px 6px;text-align:left;border-radius:8px;min-width:0}
.sch .ovmain:hover{background:var(--ct-soft)}
.sch .ovmain .dt{font-weight:600}
.sch .ovmain small{display:block;color:var(--text2);font-size:13px}
.sch .ovmain .pf{display:flex;align-items:center;gap:8px;font-size:14px;white-space:nowrap}
:is(.sch,.schp) .mini{display:flex;height:8px;width:72px;border-radius:4px;overflow:hidden;margin-left:auto;flex:none}
:is(.sch,.schp) .mini i{display:block;height:100%}
.sch .ovmain .pf .mini{margin-left:0}
:is(.sch,.schp) .mi{display:flex;align-items:center;gap:10px;width:100%;font-size:14px;background:none;border:0;border-radius:8px;padding:9px 10px;text-align:left;min-height:40px}
:is(.sch,.schp) .mi:hover{background:var(--ct-soft)}
:is(.sch,.schp) .mi .ck{width:16px;color:var(--accent);font-weight:700}
.schp{font:15px/1.45 var(--sans);color:var(--text)}
.schp.pop{position:fixed;z-index:150;background:var(--surface);border:1px solid var(--line);border-radius:12px;box-shadow:var(--ct-shadow);padding:6px;min-width:250px;max-width:calc(100vw - 24px);max-height:calc(100vh - 16px);overflow-y:auto}
.schp h5{font-size:12px;font-weight:600;color:var(--text2);margin:6px 10px 4px}
.schp .mi .t{margin-left:auto;font-family:var(--mono);color:var(--text2);font-size:13px}
.schp .mi.add{color:var(--accent)}
.schp .mi:disabled{opacity:.4;cursor:default}
.schp .sep{height:1px;background:var(--line);margin:6px 4px}
.schp .pnote{color:var(--text2);font-size:13px;margin:4px 10px 8px}
.schp .chk{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:8px;cursor:pointer;min-height:40px}
.schp .chk:hover{background:var(--ct-soft)}
.schp .chk input{width:18px;height:18px;accent-color:var(--accent);margin:0}
.schp .chk.dis{opacity:.45;cursor:default}
.schp .quick{display:flex;gap:6px;padding:4px 8px 8px;flex-wrap:wrap}
.schp .quick button{font-size:12px;color:var(--accent);background:none;border:1px solid var(--line);border-radius:999px;padding:3px 10px}
.schp .pfoot{display:flex;gap:8px;justify-content:flex-end;align-items:center;padding:8px 6px 4px;border-top:1px solid var(--line);margin-top:4px}
.schp .pfoot small{color:var(--text2);margin-right:auto;font-size:12px}
.schp .pform{display:flex;gap:6px;padding:4px 6px 6px}
.schp .in{min-height:40px;padding:8px 10px;border-radius:8px}
.schp .nf{display:grid;grid-template-columns:minmax(0,1fr) 40px;gap:6px;padding:4px 6px}
.schp .nf .spin{grid-column:1/-1}
.schp .nf .spin .iconbtn{width:40px;height:40px}
.schp .nf input[type=color]{width:40px;height:40px;border:1px solid var(--line);border-radius:8px;padding:0;background:none}
.schp .nf .btn{grid-column:1/-1}
.schp.schtoast{position:fixed;z-index:200;left:50%;transform:translateX(-50%);bottom:calc(96px + var(--sb));display:flex;align-items:center;gap:8px;padding:6px 6px 6px 16px;border-radius:14px;background:var(--text);color:var(--bg);font-weight:600;box-shadow:0 8px 24px rgba(0,0,0,.3);max-width:calc(100vw - 32px)}
.schp.schtoast .btn{color:var(--bg)}
@container (max-width:900px){.sch .ovgrid{grid-template-columns:minmax(0,1fr)}}
@container (max-width:720px){
  .sch .week{grid-template-columns:minmax(0,1fr) max-content max-content}
  .sch .scale{grid-column:1/-1}.sch .scale .s1{display:none}.sch .scale .s2{display:block}
  .sch .sdn{padding:12px 2px 4px}.sch .tl{grid-column:1/-1;margin-bottom:10px}
  .sch .cals{grid-template-columns:minmax(0,1fr)}.sch .cals .mon+.mon{display:none}
  .sch .calnav{align-items:stretch}.sch .segc{display:flex}.sch .segc button{flex:1}
  .sch .calmove .btn{flex:1}
  .sch .ovtools select{flex-basis:100%}.sch .ovtools .btn{flex:1}
}
@container (max-width:480px){.sch .step{gap:2px}.sch .step b{font-size:15px;min-width:0;flex:1}.sch .step button{width:30px;height:30px}.sch .ovmain{grid-template-columns:minmax(0,1fr)}}
@media (prefers-reduced-motion:reduce){
  *,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;transition-delay:0s!important}
}/* ---------- iFeel and its remotes ---------- */
.diags.two{grid-template-columns:repeat(2,minmax(0,1fr))}
.btns{display:flex;gap:10px;flex-wrap:wrap;margin:4px 0 14px}
.card .btns{margin-bottom:0}
.btns .btn{white-space:normal}
.link{padding:0;border:0;background:none;color:var(--accent);font:inherit;font-weight:600;text-align:left}
.link:hover{text-decoration:underline}
.sendrow{display:flex;gap:10px;flex-wrap:wrap}
.sendrow .spin{flex:1 1 220px}
.sendrow .btn{min-height:48px}
textarea.in{display:block;resize:vertical;line-height:1.4;font-size:13px;overflow-wrap:anywhere}
.rrow{display:flex;align-items:center;gap:14px;width:100%;min-height:64px;padding:10px 16px;border:0;background:none;color:var(--text);text-align:left}
.rrow:hover{background:var(--ct-soft)}
.rrow .rtxt{flex:1;min-width:0}
.rrow .rname,.rrow .rsub{display:block;overflow-wrap:anywhere}
.rrow .chev{color:var(--text2)}
.rsub.bad{color:var(--ct-danger)}
.rows li+li>.rrow{border-top:1px solid var(--line)}
.subpage{display:flex;align-items:center;gap:8px;margin:0 0 14px}
.subpage>div{flex:1;min-width:0}
.subpage h3{margin:0;font-size:18px;overflow-wrap:anywhere}
.subpage h3:focus{outline:none}
#wrap[data-wide="0"] .subpage>.iconbtn{display:none}
.subpage p{margin:0;font-size:13.5px;color:var(--text2)}
.facts{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:10px 20px;margin:0;font-size:15px}
.facts dt{color:var(--text2)}
.facts dd{margin:0;font-weight:600}
.facts small{display:block;font-weight:400;font-size:13px;color:var(--text2)}
.leadp{margin:0 0 10px}
.bul,.todo{margin:0 0 16px;padding-left:22px;font-size:15px}
.bul li,.todo li{margin:0 0 8px}
.steps{display:flex;gap:8px;margin:0 0 16px;padding:0;list-style:none}
.steps li{flex:1;display:flex;align-items:center;gap:8px;min-width:0;padding-top:10px;border-top:3px solid var(--line);color:var(--text2);font-size:13.5px;font-weight:600}
.steps i{flex:none;display:grid;place-items:center;width:22px;height:22px;border-radius:50%;background:var(--ct-field);font-style:normal;font-size:12px}
.steps i .i{width:14px;height:14px}
.steps [data-st="now"]{border-color:var(--accent);color:var(--text)}
.steps [data-st="now"] i{background:var(--accent);color:var(--ct-on-accent)}
.steps [data-st="done"]{border-color:var(--ct-ok)}
.steps [data-st="done"] i{background:var(--ct-ok);color:#fff}
#wrap[data-wide="0"] .steps li:not([data-st="now"]){flex:0 0 34px;font-size:0}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin:0}
.tchip{padding:2px 2px 2px 12px;color:var(--text);font-size:15px}
.cx{display:grid;place-items:center;width:36px;height:36px;border:0;border-radius:50%;background:none;color:var(--text2)}
.cx .i{width:15px;height:15px}
.tchip[data-bad]{background:color-mix(in srgb,var(--ct-warn) 22%,var(--surface));color:var(--ct-warn-text)}
.ghostchip{min-width:64px;min-height:40px;justify-content:center;background:none;border:1.5px dashed var(--line)}
.heard{display:flex;align-items:center;gap:12px;margin:0 0 16px;padding:12px 14px;border-radius:12px;background:var(--ct-field);font-size:14.5px}
.heard span{flex:1}
.heard>i{flex:none;width:12px;height:12px;border-radius:50%;background:var(--accent);animation:listen 1.4s ease-in-out infinite}
.heard[data-st="on"]>i{background:var(--ct-ok);animation:none}
.heard[data-st="bad"]>i{background:var(--ct-warn);animation:none}
@keyframes listen{50%{opacity:.25}}
.grid2>.field{min-width:0}
.extra{margin:0 0 16px}
.extra summary{cursor:pointer;min-height:32px;color:var(--text2);font-size:14px}
.extra .field{margin:10px 0 0}
.tabpanel>.info{margin:0 0 14px}
.ifgauge{margin:16px 0 12px}
.ifgauge svg{display:block;width:100%;max-width:520px;margin:0 auto;height:auto;font-family:var(--sans)}
.iflegend{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 16px;margin:8px 0 0;font-size:13px;color:var(--text2)}
.iflegend span{display:inline-flex;align-items:center;gap:6px}
.iflegend i{width:12px;height:12px;border-radius:4px;background:var(--ct-heat);opacity:.8}
.iflegend i.cool{background:var(--ct-cool)}
.iflegend i.b{opacity:.42}
.iflegend i.c{background:var(--ct-ok);opacity:.3}
.iflegend i.d{background:var(--text2);opacity:.35}
.card>.subh:first-child{margin-top:0;padding-top:0;border-top:0}
`;

const PANEL_HTML = `
<div id="wrap" data-wide="0" data-rail="1">
<div class="app" id="app" data-busy="0">
  <div class="busybar" aria-hidden="true"></div>
  <main class="stage" id="stage" data-screen="list">
    <section class="screen" id="railScreen" aria-label="Thermostats">
      <div class="rhead">
        <div class="brand">
          <button class="iconbtn" id="menuBtn" data-act="menu" aria-label="Open sidebar" hidden><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
          <div class="mark"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"/></svg></div>
          <h1>Thermostats<small>Magnolia Thermostat</small></h1>
          <button class="iconbtn settings" id="settingsBtn" data-act="settings" aria-label="Settings" title="Settings"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg></button>
          <button class="iconbtn railbtn" id="railBtn" data-act="rail" aria-controls="railScreen" aria-expanded="true" aria-label="Collapse list" title="Collapse list"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9.5 4.5v15"/><path id="railChev" d="M16 9.5l-2.5 2.5 2.5 2.5"/></svg></button>
        </div>
        <div class="search">
          <svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>
          <label class="sr" for="q">Search thermostats</label>
          <input class="in" id="q" type="search" data-bind="q" placeholder="Search thermostats" autocomplete="off" enterkeyhint="search">
        </div>
      </div>
      <div class="scroll"><div id="railList"></div></div>
      <div class="rfoot"><button class="btn tonal" data-act="new" aria-label="New thermostat" title="New thermostat">
        <svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span class="lbl">New thermostat</span></button></div>
    </section>
    <section class="screen" id="detailScreen" aria-label="Details">
      <header class="dhead" id="dhead"></header>
      <div class="scroll" id="dscroll"><div class="dwrap" id="dbody"></div></div>
    </section>
  </main>
</div>
<div id="sheetRoot"></div>
<div id="toastRoot" role="status" aria-live="polite"></div>
</div>
`;

// The inputs, in display order. Keys match the integration's options.
const INPUTS = [
  { key:"master_entity", label:"Master switch", hint:"An input_boolean that switches this room's heating on and off.", icon:"power", optional:true, empty:"Follow Settings (leave empty)" },
  { key:"thermostat_request_entity", label:"Thermostat request", hint:"binary_sensor that is on when the wall thermostat calls for heat. Without it, this thermostat drives the underfloor heating relay directly, by the room temperature.", icon:"heat", optional:true },
  { key:"window_entity", label:"Window sensor", hint:"binary_sensor that is on when the window is open.", icon:"window" },
  { key:"presence_entity", label:"Presence sensor", hint:"binary_sensor that is on when someone is in the room.", icon:"person", optional:true },
  { key:"temperature_entity", label:"Temperature sensor", hint:"Temperature sensor of the room.", icon:"thermo" },
  { key:"heater_entity", label:"Underfloor heating relay", hint:"switch or light that drives the underfloor heating.", icon:"relay", optional:true },
  { key:"ac_entity", label:"A/C", hint:"climate entity of the A/C, which can heat and cool.", icon:"snow", optional:true },
  { key:"ac_light_entity", label:"A/C panel light", hint:"switch or light that turns the A/C's own panel light on and off. Each schedule temperature can turn it on or off.", icon:"bulb", optional:true },
  // On the iFeel tab, which shows while iFeel is used.
  { key:"ifeel_confirm", label:"Confirmation", hint:"An entity that shows the temperature the A/C itself works with, often its climate entity. It tells whether the A/C took what it was sent. Not one that shows your room sensor instead.", icon:"check", optional:true, tab:"ifeel" },
  // Optional measurements: shown as sensors on the thermostat's device.
  // group: "floor" (the underfloor heating circuit), "ac" or "total".
  ...measureInputs("floor", "", "of the underfloor heating circuit"),
  ...measureInputs("ac", "ac_", "of the A/C"),
  ...measureInputs("total", "total_", "that adds up all the room's heating devices (your own helper)", false),
];
function measureInputs(group, prefix, what, voltage = true){
  return [
    { key:prefix + "power_entity", label:"Power", hint:`Power sensor ${what}.`, icon:"bolt", optional:true, measure:true, group },
    { key:prefix + "current_entity", label:"Current", hint:`Current sensor ${what}.`, icon:"bolt", optional:true, measure:true, group },
    ...(voltage ? [{ key:prefix + "voltage_entity", label:"Voltage", hint:`Voltage sensor ${what}.`, icon:"bolt", optional:true, measure:true, group }] : []),
    { key:prefix + "energy_today_entity", label:"Energy today", hint:`Energy sensor ${what}, which resets every day.`, icon:"meter", optional:true, measure:true, group },
    { key:prefix + "energy_month_entity", label:"Energy this month", hint:`Energy sensor ${what}, which resets every month.`, icon:"meter", optional:true, measure:true, group },
  ];
}
const INPUT_ROWS = INPUTS.filter(i => !i.measure && !i.tab);
// The new-thermostat sheet: A/C and total measurements are set on the thermostat's page.
const NEW_INPUTS = INPUTS.filter(i => !i.tab && (!i.measure || i.group === "floor"));
// Radiator valves (TRVs): a list of climate entities, edited on the Inputs tab.
const TRV = { key:"trv_entities", label:"Radiator valves (TRVs)", max:10,
  hint:"Thermostatic radiator valves (climate entities). Each regulates itself: while the room may heat, it heats to the target plus the valve offset; otherwise it is turned off." };
const MEASURE_GROUPS = [
  { group:"floor", title:"Underfloor heating", sub:"optional · shown on the device page" },
  { group:"ac", title:"A/C", sub:"optional · shown on the device page" },
];
const measuresOf = g => INPUTS.filter(i => i.group === g);
// The thermostat page's tabs. Measurement tabs use the INPUTS groups as their ids.
const TABS = [
  { id:"status", label:"Status" },
  { id:"general", label:"General" },
  { id:"inputs", label:"Inputs" },
  { id:"floor", label:"U/H Measurements", title:"Underfloor heating measurements" },
  { id:"ac", label:"A/C Measurements" },
  { id:"total", label:"Aggregated Measurements" },
  { id:"hysteresis", label:"Hysteresis" },
  { id:"ifeel", label:"iFeel" },
  { id:"week", label:"Weekly Schedule" },
  { id:"overrides", label:"Override Calendar" },
];
// The Settings screen's tabs.
const SET_TABS = [
  { id:"general", label:"General" },
  { id:"ac", label:"A/C" },
  { id:"week", label:"Weekly Schedule" },
  { id:"overrides", label:"Override Calendar" },
  { id:"profiles", label:"Manage day profiles" },
  { id:"remotes", label:"iFeel remotes" },
];
// The Settings fields on the A/C tab, by error key; the others are on General.
const SET_AC_FIELDS = ["ac_heat_below", "ac_cool_above", "ac_command_delay", "ac_startup_delay"];
// The A/C input is used only while A/C heating or A/C cooling is checked in Devices.
const acOn = d => d.options.ac_heat_enabled !== false || d.options.ac_cool_enabled !== false;
// Whether any room uses an A/C. Without one, the A/C-only Settings (master cool switch, the pause
// between A/C commands, the wait after a restart, each temperature's fan and light) are hidden.
// Saved before "React to room presence" existed: Sleep, Away and Off start without it.
const reacts = (k, m) => typeof m.presence === "boolean" ? m.presence : !["sleep", "away", "off"].includes(k);
const anyAc = data => (data?.thermostats || []).some(t => !!t.options.ac_entity && acOn(t));
// Totals are used only while their checkbox is on.
// So are the A/C input and the A/C measurements, which need A/C heating or cooling.
const AC_KEYS = ["ac_entity", "ac_light_entity"];
// The underfloor heating relay and the wall thermostat's request, which only the relay uses.
const FLOOR_KEYS = ["heater_entity", "thermostat_request_entity"];
const floorOn = d => d.options.floor_enabled !== false;
// iFeel needs an A/C that regulates itself. `d` is a draft (its inputs are in `text`) or a saved thermostat.
const ifeelCan = d => acOn(d) && !!String((d.text || d.options).ac_entity || "").trim() && d.options.ac_control !== "on_off";
const ifeelOn = d => d.options.ifeel_enabled === true && ifeelCan(d);
const CONFIRM_MODES = [["auto", "Use configured A/C"], ["custom", "Use another entity"], ["disabled", "Disabled"]];
const confirmMode = o => o.ifeel_confirm_mode || (!o.ifeel_confirm ? "disabled" : o.ifeel_confirm === o.ac_entity ? "auto" : "custom");
const confirmEntity = d => {
  const mode = confirmMode(d.options), inputs = d.text || d.options;
  return (mode === "auto" ? inputs.ac_entity : mode === "custom" ? inputs.ifeel_confirm : "")?.trim() || "";
};
const inactive = (i, d) => (i.key === "ifeel_confirm" && confirmMode(d.options) !== "custom") || (i.tab === "ifeel" && !ifeelOn(d)) || (i.group === "total" && !d.options.totals_enabled)
  || ((AC_KEYS.includes(i.key) || i.group === "ac") && !acOn(d))
  || ((FLOOR_KEYS.includes(i.key) || i.group === "floor") && !floorOn(d));
// The A/C's own settings on the Hysteresis tab: hidden (and kept as saved) while the A/C is unchecked.
const AC_PARAMS = ["cool_offset", "ac_restart_delay", "ac_min_run"];
// Measurement tabs are hidden while their device is unchecked under Devices (`hide`), and the
// Override Calendar is disabled while Custom schedule is off. `back` is where a disabled current tab goes.
const AC_OFF = "Check A/C heating or A/C cooling under Devices, on the General tab, to use it.";
const TAB_NEEDS = {
  floor: { on:floorOn, hide:true, why:"Check Underfloor heating under Devices, on the General tab, to use it." },
  ac: { on:acOn, hide:true, why:AC_OFF },
  ifeel: { on:ifeelOn, hide:true, why:"Turn on iFeel under Devices, on the General tab, to use it." },
  overrides: { on:d => !!d.custom, back:"week", why:"This thermostat follows the global override calendar in Settings. Turn on Custom schedule on the Weekly Schedule tab to give it its own." },
};
const tabOff = (id, d) => !!d && !!TAB_NEEDS[id] && !TAB_NEEDS[id].on(d);
const tabBack = id => TAB_NEEDS[id]?.back || "general";
const PARAMS = {
  deviation: { min:0.1, max:5, step:0.1, def:0.3 },
  window_grace: { min:0, max:3600, step:1, def:60 },
  cool_offset: { min:0.5, max:10, step:0.1, def:2 },
  ac_restart_delay: { min:2, max:60, step:1, def:5 },
  ac_min_run: { min:1, max:5, step:1, def:2 },
  trv_offset: { min:-5, max:5, step:0.5, def:0 },
  presence_setback: { min:0, max:10, step:0.5, def:2 },
  presence_delay: { min:0, max:120, step:1, def:10, whole:true },
  presence_return_delay: { min:0, max:120, step:1, def:0, whole:true },
  ifeel_start: { min:0.1, max:3, step:0.05, def:0.5, tab:"ifeel" },
  ifeel_reduce: { min:0, max:3, step:0.05, def:0.25, tab:"ifeel" },
  ifeel_stop: { min:0.1, max:3, step:0.05, def:0.5, tab:"ifeel" },
  ifeel_correction: { min:-5, max:5, step:0.1, def:0, tab:"ifeel" },
  ifeel_ac_start: { min:1, max:5, step:1, def:2, tab:"ifeel" },
  ifeel_ac_stop: { min:1, max:5, step:1, def:1, tab:"ifeel" },
  ifeel_interval: { min:1, max:9, step:1, def:2, tab:"ifeel", whole:true },
};
// A parameter whose settings are hidden now: not checked, and kept as saved when it is invalid.
const paramOff = (k, d) => (AC_PARAMS.includes(k) && !acOn(d)) || (PARAMS[k].tab === "ifeel" && !ifeelOn(d)) || (PRESENCE_PARAMS.includes(k) && !presenceSet(d));
// Lowering the target while the room is empty needs a presence sensor.
const PRESENCE_PARAMS = ["presence_setback", "presence_delay", "presence_return_delay"];
const presenceSet = d => !!(d.text?.presence_entity ?? d.options?.presence_entity ?? "").trim();
const anyPresence = data => (data?.thermostats || []).some(t => !!t.options.presence_entity);
// iFeel: what the A/C is told, while heating and while cooling.
const FEEDBACKS = [["tight", "Tight"], ["exact", "Exact"]];
// How it is told: a remote (its signal) and the IR emitter that sends it.
const IFEEL_CHOICES = ["ifeel_remote", "ifeel_emitter"];
const IFEEL_API = "magnolia_thermostat/ifeel/";
const IFEEL_TEMP = { min:1, max:50, step:0.5, def:20 };
// What a remote can show: its set temperature, modes and fan speeds.
const REMOTE_SET = { min:10, max:35, step:0.5, def:22 };
const REMOTE_MODES = { auto:"Auto", cool:"Cool", dry:"Dry", fan:"Fan only", heat:"Heat", off:"Off" };
const REMOTE_FANS = { auto:"Auto", quiet:"Quiet", low:"Low", medium_low:"Medium low", medium:"Medium", medium_high:"Medium high", high:"High", turbo:"Turbo" };
const IFEEL_MODES = { ifeel_heat_feedback:"tight", ifeel_cool_feedback:"exact" };
const ifeelMode = (o, k) => FEEDBACKS.some(f => f[0] === o[k]) ? o[k] : IFEEL_MODES[k];
// Which devices the thermostat may use, and the input each one needs.
const DEVICES = [
  { key:"floor_enabled", needs:"heater_entity", label:"Underfloor heating", hint:"Heat with the underfloor heating relay." },
  { key:"ac_heat_enabled", needs:"ac_entity", label:"A/C heating", hint:"Heat with the A/C." },
  { key:"ac_cool_enabled", needs:"ac_entity", label:"A/C cooling", hint:"Cool with the A/C." },
  { key:"trv_enabled", needs:"trv_entities", label:"Radiator valves", hint:"Heat with the radiator valves." },
];
// The radiator valves and their offset are used only while Radiator valves is checked in Devices.
const trvOn = d => d.options.trv_enabled !== false;
const TRV_OFF = "Check Radiator valves under Devices, on the General tab, to use them.";
const TRV_SHOW = "Check to set up radiator valves on the Inputs tab and their offset on the Hysteresis tab.";
// What checking a device shows, while it is unchecked and its settings are hidden.
const FLOOR_SHOW = "Check to set up the underfloor heating relay on the Inputs tab, and its measurements.";
const AC_SHOW = "Check to set up the A/C on the Inputs tab, its settings on the Hysteresis tab, and its measurements.";
// The radiator valves of a draft, as they would be saved: filled in, each once.
const trvList = d => [...new Set((d.trvs || []).map(v => (v || "").trim()).filter(Boolean))];
// How the thermostat drives the A/C.
const AC_CONTROLS = [
  ["setpoint", "A/C regulates itself", "The A/C stays on; the thermostat sets its mode (heat or cool), setpoint and fan. Best for inverter A/Cs."],
  ["on_off", "On/off by room sensor", "The room sensor switches the A/C on and off, like the underfloor relay."],
];
// A/C fan level of each schedule temperature; mapped to each A/C's own fan modes.
const FAN_LEVELS = [["", "Unchanged"], ["auto", "Auto"], ["quiet", "Quiet"], ["low", "Low"], ["medium", "Medium"], ["high", "High"]];
// A/C panel light of each schedule temperature, set at the start of its periods.
const LIGHT_STATES = [["", "Light unchanged"], ["on", "Light on"], ["off", "Light off"]];
const MODE_LABEL = { auto:"Auto", heat:"Heat", cool:"Cool", off:"Off" };
// Room owners: how long all of them must be away before Away turns on, in minutes.
const AWAY_DELAY = { min:0, max:30 };
const OUTDOOR = { min:-30, max:45 };
// The average outdoor temperature: over how many days.
const OUT_AVG = { min:1, max:30, def:3 };
// Pause between commands to an A/C, in seconds (0: none).
const AC_DELAY = { min:0, max:20, def:10 };
// Wait after a Home Assistant restart before any A/C command, in minutes (0: none).
const AC_STARTUP = { min:0, max:5, def:2 };
// A room sensor that reports nothing for this many hours has stopped working (0: never).
const SENSOR_QUIET = { min:0, max:48, def:6 };
// Reminders that a room is still on Override while its owners are away: minutes between them.
const OV_REMIND = { min:0, max:1440, def:60 };
const TARGET = { min:5, max:35, step:0.1 };

function mount(host, root){
"use strict";
/* ---------- helpers ---------- */
const $ = (s, r=root) => r.querySelector(s);
const wrap = $("#wrap");
const isWide = () => wrap.dataset.wide === "1";
const RAIL_KEY = "magnolia_thermostat.rail_collapsed";
// The collapsed list only shows on wide screens; narrow screens keep the full list.
const railCollapsed = () => isWide() && wrap.dataset.rail === "0";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const api = (m, p, b) => host._hass.callApi(m, p, b);
const errMsg = e => (e && e.body && e.body.message) || (e && e.message) || "Something went wrong";
const num = v => { const x = Number(v); return Number.isFinite(x) ? x : null; };
const fmtT = v => { const x = num(v); return x === null ? "—" : x.toFixed(1); };
const svg = (p, c="") => `<svg class="i ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
// A number field with − and + buttons that step it by its own step, within its min and max.
// `input` is the field's HTML; it keeps its data-bind, so a step reports like typing does.
const spin = (input, label) => `<div class="spin" role="group" aria-label="${label}">${input}<button type="button" class="iconbtn" data-act="spin" data-delta="-1" aria-label="Decrease ${label}">${svg(P.minus)}</button><button type="button" class="iconbtn" data-act="spin" data-delta="1" aria-label="Increase ${label}">${svg(P.plus)}</button></div>`;
const P = {
  thermo:'<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"/>',
  power:'<path d="M12 3v8"/><path d="M6.4 7.4a8 8 0 1 0 11.2 0"/>',
  heat:'<path d="M12 3c1 3 4.5 4.5 4.5 9a4.5 4.5 0 0 1-9 0c0-2 1-3.4 2.2-4.4 0 2 .9 3.2 2 3.4C11.5 9 11 6 12 3z"/>',
  window:'<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M12 3v18M4 12h16"/>',
  person:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  relay:'<rect x="3" y="8" width="18" height="8" rx="4"/><circle cx="16" cy="12" r="2"/>',
  bolt:'<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
  fan:'<circle cx="12" cy="12" r="1.6"/><path d="M12 10.4C11 6 13 3.5 15.5 4.5S16 9.5 13.4 11.2M13.6 12c4.4-1 6.9 1 5.9 3.5S14.5 16 12.8 13.4M11.2 13.4c-1.7 2.6-6.4 3-6.9.2S7.3 10 11.6 10.4"/>',
  signal:'<circle cx="6" cy="18" r="1.6"/><path d="M6 11.5a6.5 6.5 0 0 1 6.5 6.5M6 5a13 13 0 0 1 13 13"/>',
  sync:'<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4"/>',
  bulb:'<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>',
  meter:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 10h8M8 14h5"/>',
  radiator:'<rect x="4" y="5" width="3.6" height="14" rx="1.8"/><rect x="10.2" y="5" width="3.6" height="14" rx="1.8"/><rect x="16.4" y="5" width="3.6" height="14" rx="1.8"/><path d="M2 16h2M20 16h2"/>',
  chev:'<path d="M9 6l6 6-6 6"/>', back:'<path d="M15 6l-6 6 6 6"/>', plus:'<path d="M12 5v14M5 12h14"/>', minus:'<path d="M5 12h14"/>',
  trash:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  open:'<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  snow:'<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/>',
  auto:'<path d="M12 3c1 3 4.5 4.5 4.5 9a4.5 4.5 0 0 1-4.5 4.5"/><path d="M12 16.5V21M9 19l3-2.5 3 2.5"/><path d="M7.5 9.5L12 12"/>',
  band:'<path d="M3 7.5h18M3 16.5h18" stroke-dasharray="2 2.5"/><path d="M3 13l4.5-5.5L12 16l4.5-8.5L21 13"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>',
  timer:'<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M9.5 2.5h5"/>',
  avg:'<path d="M2.5 12c1.6-6 3.2-6 4.75 0s3.15 6 4.75 0 3.15-6 4.75 0 3.15 6 4.75 0"/><path d="M2.5 12h19" stroke-width="2.6"/>',
  cloud:'<path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 9.6 4.2 4.2 0 0 0 7 18z"/>',
  remote:'<rect x="8" y="3" width="8" height="18" rx="2.5"/><path d="M12 7v.01M10.5 11h3M10.5 14h3"/>',
  clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  x:'<path d="M6 6l12 12M18 6L6 18"/>', info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>', alert:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>',
};

/* ---------- state ---------- */
const S = { data:null, loading:true, loadErr:null, sel:null, view:"thermo", tab:"status", stab:"general", sdraft:null, screen:"list", q:"", error:null, busy:false, draft:null, sheet:null, pending:{} };
const hass = () => host._hass;
const st = id => (id && hass()?.states?.[id]) || null;
// The panel works in °C, as the thermostat does. Home Assistant shows the temperatures of climate
// entities, and takes a new target, in the unit system's unit; a sensor has its own.
const systemUnit = () => hass()?.config?.unit_system?.temperature || "°C";
const toC = (v, unit) => { const x = v == null || v === "" ? null : num(v); return x === null ? null : Math.round((unit === "°F" ? (x - 32) / 1.8 : unit === "K" ? x - 273.15 : x) * 100) / 100; };
const toSystem = c => systemUnit() === "°F" ? Math.round((c * 1.8 + 32) * 100) / 100 : c;
const sensorC = s => toC(s?.state, s?.attributes.unit_of_measurement);
// A climate entity with its temperatures in °C. The thermostat's own attributes (cool_target, outdoor_temperature, …) already are.
function climateSt(id){
  const s = st(id), unit = systemUnit();
  if (!s || unit === "°C") return s;
  const attributes = { ...s.attributes };
  for (const k of ["temperature", "current_temperature", "min_temp", "max_temp"]) if (attributes[k] != null) attributes[k] = toC(attributes[k], unit);
  return { ...s, attributes };
}
const thermo = id => S.data?.thermostats.find(t => t.entry_id === id) || null;
const cur = () => S.view === "thermo" ? thermo(S.sel) : null;
const areaName = id => S.data?.areas.find(a => a.area_id === id)?.name || "";
const candidates = key => S.data?.candidates?.[key] || [];
const isCandidate = (key, eid) => candidates(key).some(c => c.entity_id === eid);

function climateOf(t){ return climateSt(t?.entities?.climate); }
function statusOf(t){
  const c = climateOf(t);
  if (!t.loaded || !c || c.state === "unavailable") return "warn";
  // An input of an unchecked device (kept as saved, but not used) doesn't need attention.
  if (INPUT_ROWS.some(i => { if ((i.optional && !t.options[i.key]) || inactive(i, t)) return false; const s = st(t.options[i.key]); return !s || ["unavailable","unknown"].includes(s.state); })) return "warn";
  if ((t.options.trv_entities || []).some(eid => { const s = st(eid); return !s || ["unavailable","unknown"].includes(s.state); })) return "warn";
  if (c.state === "off") return "off";
  return { heating:"heat", cooling:"cool" }[c.attributes.hvac_action] || "ok";
}
const statusLabel = s => ({ heat:"Heating", cool:"Cooling", ok:"Idle", off:"Off", warn:"Needs attention" }[s]);
// " · restarts 14:05" / " · stops 14:05" while the A/C waits out its restart
// delay or minimum run time.
function whenText(what, iso){
  const d = iso ? new Date(iso) : null;
  return d && !isNaN(d) && d > Date.now() ? ` · ${what} ` + d.toLocaleTimeString([], { hour:"2-digit", minute:"2-digit" }) : "";
}
function actionText(t){
  const c = climateOf(t);
  if (!t.loaded) return "Not loaded";
  if (!c || c.state === "unavailable") return "Unavailable";
  if (c.state === "off") return "Off";
  return { heating:"Heating", cooling:"Cooling" }[c.attributes.hvac_action] || "Idle";
}
function railSub(t){
  const c = climateOf(t), a = areaName(t.area_id);
  const temps = c ? `${fmtT(c.attributes.current_temperature)} °C → ${fmtT(c.attributes.temperature)} °C` : "";
  return [a, temps].filter(Boolean).join(" · ") || "—";
}
function liveInput(eid){
  if (!eid) return { text:"not set", st:"" };
  const s = st(eid);
  if (!s) return { text:"missing", st:"missing" };
  const u = s.attributes.unit_of_measurement;
  return { text: u ? `${s.state} ${u}` : s.state, st: s.state };
}

/* ---------- draft (unsaved edits of the selected thermostat) ---------- */
function newDraft(t){
  const text = {}; for (const i of INPUTS) text[i.key] = t.options[i.key] || "";
  const options = { ...t.options };
  for (const [k, p] of Object.entries(PARAMS)) if (options[k] == null) options[k] = p.def;
  for (const dv of DEVICES) options[dv.key] = options[dv.key] !== false;
  options.totals_enabled = !!options.totals_enabled;
  if (options.ac_control !== "on_off") options.ac_control = "setpoint";
  options.ifeel_enabled = options.ifeel_enabled === true;
  options.ifeel_confirm_mode = confirmMode(t.options);
  for (const k of Object.keys(IFEEL_MODES)) options[k] = ifeelMode(options, k);
  for (const k of IFEEL_CHOICES) options[k] = options[k] || "";
  options.room_owners = [...(t.options.room_owners || [])];
  delete options.trv_entities;
  options.away_on_leave = t.options.away_on_leave !== false;
  options.home_on_return = t.options.home_on_return !== false;
  options.away_delay = t.options.away_delay ?? 0;
  options.away_temperature = t.options.away_temperature || "";
  return { id:t.entry_id, name:t.title, area_id:t.area_id || "", options, text, trvs:[...(t.options.trv_entities || [])],
    custom: !!t.options.custom_schedule, schedule: t.options.schedule ? withShared(t.options.schedule) : null };
}
// Required inputs need a valid entity; optional ones may also be left empty.
function inputError(i, value){
  const v = (value || "").trim();
  if (i.optional && !v) return null;
  return isCandidate(i.key, v) ? null : "Not a valid entity for this input.";
}
function draftErrors(d){
  const e = {};
  if (!d.name.trim()) e.name = "A name is required.";
  for (const i of INPUTS) { const err = !inactive(i, d) && inputError(i, d.text[i.key]); if (err) e[i.key] = err; }
  for (const [k, p] of Object.entries(PARAMS)) { if ((k === "trv_offset" && !trvOn(d)) || paramOff(k, d)) continue; const v = num(d.options[k]); if (v === null || v < p.min || v > p.max || (p.whole && !Number.isInteger(v))) e[k] = `${p.whole ? "Whole numbers, between" : "Between"} ${p.min} and ${p.max}.`; }
  if (ifeelOn(d) && !e.ifeel_reduce && !e.ifeel_start && num(d.options.ifeel_reduce) > num(d.options.ifeel_start)) e.ifeel_reduce = "At most what starts the A/C, above.";
  if (ifeelOn(d)) {
    if (confirmMode(d.options) === "custom" && !confirmEntity(d)) e.ifeel_confirm = "Choose a confirmation entity.";
    const r = ifeelRemote(d.options.ifeel_remote), other = ifeelUser(d);
    if (!ifeelUsable(r)) e.ifeel_remote = r ? "This remote can\u2019t tell an A/C the room temperature." : d.options.ifeel_remote ? "This remote was deleted. Choose another one." : "Choose a remote.";
    if (!d.options.ifeel_emitter) e.ifeel_emitter = "Choose an IR emitter.";
    else if (other) e.ifeel_emitter = `${other.title} already sends this kind of report from this emitter.`;
  }
  const delay = num(d.options.away_delay);
  if (d.options.away_on_leave && (delay === null || !Number.isInteger(delay) || delay < AWAY_DELAY.min || delay > AWAY_DELAY.max)) e.away_delay = `Whole minutes, between ${AWAY_DELAY.min} and ${AWAY_DELAY.max}.`;
  if (trvOn(d)) (d.trvs || []).forEach((raw, i) => { const err = trvError(d, i); if (err) e["trv_" + i] = err; });
  if (!(d.text.heater_entity || "").trim() && !(acOn(d) && (d.text.ac_entity || "").trim()) && !(trvOn(d) && trvList(d).length)) e.devices = "Choose an underfloor heating relay, an A/C or a radiator valve.";
  return e;
}
// A radiator valve line: a climate entity, listed once, that isn't the room's A/C.
function trvError(d, i){
  const v = (d.trvs[i] || "").trim();
  if (!v) return "Choose a valve, or remove this line.";
  if (!isCandidate(TRV.key, v)) return "Not a valid climate entity.";
  if (d.trvs.findIndex(x => (x || "").trim() === v) < i) return "This valve is already listed.";
  if (v === (d.text.ac_entity || "").trim()) return "This is the room's A/C.";
  return null;
}
function draftChanges(d, t){
  const body = {};
  if (d.name.trim() !== t.title) body.name = d.name.trim();
  if ((d.area_id || null) !== (t.area_id || null)) body.area_id = d.area_id || null;
  const opts = {};
  // "" clears an optional input. Do not save an unfinished custom confirmation
  // after iFeel has been turned off (its field is no longer visible).
  const confirmBad = !ifeelOn(d) && confirmMode(d.options) === "custom" && (!confirmEntity(d) || !isCandidate("ifeel_confirm", confirmEntity(d)));
  for (const i of INPUTS) {
    if (i.key === "ifeel_confirm" && (confirmMode(d.options) !== "custom" || confirmBad)) continue;
    if (inactive(i, d) && inputError(i, d.text[i.key])) continue; // hidden and invalid: keep the saved value
    const v = (d.text[i.key] || "").trim(); if (v !== (t.options[i.key] || "")) opts[i.key] = v;
  }
  if (d.options.totals_enabled !== !!t.options.totals_enabled) opts.totals_enabled = d.options.totals_enabled;
  // A line being filled in counts as a change, so the save bar points to it.
  // Unchecked with a line to fix: keep the saved valves.
  const trvBad = !trvOn(d) && d.trvs.some((_, i) => trvError(d, i));
  if (!trvBad && canon(d.trvs.map(v => (v || "").trim())) !== canon(t.options.trv_entities || [])) opts.trv_entities = trvList(d);
  for (const [k, p] of Object.entries(PARAMS)) {
    const v = num(d.options[k]);
    // Hidden with the A/C unchecked or iFeel off, and invalid: keep the saved value.
    if (paramOff(k, d) && (v === null || v < p.min || v > p.max || (p.whole && !Number.isInteger(v)))) continue;
    if (v !== num(t.options[k] ?? p.def)) opts[k] = v;
  }
  for (const dv of DEVICES) { const v = d.options[dv.key] !== false; if (v !== (t.options[dv.key] !== false)) opts[dv.key] = v; }
  if (d.options.ac_control !== (t.options.ac_control === "on_off" ? "on_off" : "setpoint")) opts.ac_control = d.options.ac_control;
  if (d.options.ifeel_enabled !== (t.options.ifeel_enabled === true)) opts.ifeel_enabled = d.options.ifeel_enabled;
  if (!confirmBad && (d.options.ifeel_confirm_mode !== confirmMode(t.options) || "ifeel_confirm" in opts)) opts.ifeel_confirm_mode = d.options.ifeel_confirm_mode;
  for (const k of Object.keys(IFEEL_MODES)) if (d.options[k] !== ifeelMode(t.options, k)) opts[k] = d.options[k];
  for (const k of IFEEL_CHOICES) if (d.options[k] !== (t.options[k] || "")) opts[k] = d.options[k];
  if (d.custom !== !!t.options.custom_schedule) opts.custom_schedule = d.custom;
  // Room owners and Away.
  if (canon([...d.options.room_owners].sort()) !== canon([...(t.options.room_owners || [])].sort())) opts.room_owners = d.options.room_owners;
  for (const k of ["away_on_leave", "home_on_return"]) if (d.options[k] !== (t.options[k] !== false)) opts[k] = d.options[k];
  { const v = num(d.options.away_delay); if (v !== null && Number.isInteger(v) && v >= AWAY_DELAY.min && v <= AWAY_DELAY.max && v !== (t.options.away_delay ?? 0)) opts.away_delay = v; }
  { const v = awayTemp(d); if (v !== (t.options.away_temperature || "")) opts.away_temperature = v || null; }
  // A custom schedule keeps no temperatures or profiles: they are the central ones in Settings.
  if (d.schedule && canon(ownPart(d.schedule)) !== canon(t.options.schedule ? ownPart(t.options.schedule) : null)) opts.schedule = ownPart(d.schedule);
  if (Object.keys(opts).length) body.options = opts;
  return body;
}

/* ---------- iFeel: the temperature the A/C is told ---------- */
const ifeelData = () => S.data?.ifeel || { remotes:[], emitters:[], receivers:[], learning:false };
const ifeelRemote = id => ifeelData().remotes.find(r => r.id === id) || null;
// Whether a remote can tell an A/C the room temperature.
const ifeelUsable = r => !!r && !r.error && (r.reports || r.needs_settings);
const deg = v => `${Math.round(v * 10) / 10} °C`;
const ifeelNote = (html, warn = false) => `<div class="info${warn ? " warn" : ""}" role="status">${svg(warn ? P.alert : P.info)}<span>${html}</span></div>`;
// The other thermostat that sends the same kind of report from the same emitter.
const ifeelUser = d => S.data.thermostats.find(t => t.entry_id !== d.id && t.options.ifeel_enabled === true && IFEEL_CHOICES.every(k => d.options[k] && t.options[k] === d.options[k])) || null;
// What there is only one of, when iFeel is turned on.
function ifeelGuess(key){
  const all = key === "ifeel_emitter" ? ifeelData().emitters.map(e => e.entity_id) : ifeelData().remotes.filter(ifeelUsable).map(r => r.id);
  return all.length === 1 ? all[0] : "";
}
function ifeelOptions(key, value){
  const list = key === "ifeel_emitter" ? ifeelData().emitters.map(e => [e.entity_id, e.name])
    : ifeelData().remotes.filter(r => ifeelUsable(r) || r.id === value).map(r => [r.id, r.built_in ? `${r.name} (built in)` : r.name]);
  // A saved one may be missing for now.
  if (value && !list.some(o => o[0] === value)) list.push([value, `${value} (missing)`]);
  return `<option value="">${key === "ifeel_emitter" ? "Choose an emitter" : "Choose a remote"}</option>` + list.map(([v, l]) => `<option value="${esc(v)}" ${v === value ? "selected" : ""}>${esc(l)}</option>`).join("");
}
function ifeelAgo(d){
  if (!d || isNaN(d)) return "Never";
  const s = Math.max(0, Math.round((Date.now() - d) / 1000));
  return s < 10 ? "Just now" : s < 60 ? `${s} s ago` : s < 3600 ? `${Math.floor(s / 60)} min ago` : d.toLocaleString([], { dateStyle:"short", timeStyle:"short" });
}
// What the temperature makes the A/C do, or why none is sent.
function ifeelAction(action, cooling){
  const verb = cooling ? "cool" : "heat";
  return { start:`This makes the A/C ${verb}`, more:`This keeps a running A/C ${verb}ing strongly`, hold:"Near the target: the A/C eases off", stop:`This makes the A/C stop ${verb}ing`, exact:"The A/C decides by itself",
    idle:"Waiting: the thermostat isn\u2019t running the A/C", no_room:"Not sent: the room sensor has no reading", no_remote:"Not sent: iFeel isn\u2019t running. Check the remote and the IR emitter", no_sender:"Not sent: the IR emitter is unavailable", cannot_send:"Not sent: the remote can\u2019t send this temperature" }[action] || "\u2014";
}
function ifeelLiveHtml(t){
  const c = climateOf(t), n = st(t.entities?.ifeel_temperature);
  if (!ifeelOn(t) || !t.options.ifeel_remote) return `<p class="hint" style="margin:0">Choose a remote and an IR emitter below, and save to start sending the temperature.</p>`;
  if (!c || c.state === "unavailable") return `<p class="hint" style="margin:0">The thermostat entity is not available.</p>`;
  const a = c.attributes, cooling = a.ac_mode === "cool", reading = v => v == null || v === "" ? null : num(v), room = reading(a.current_temperature), corr = num(t.options.ifeel_correction) || 0;
  const down = !n || n.state === "unavailable", sent = down ? null : sensorC(n), why = sent === null ? "" : n.attributes?.not_sent_because || "";
  const target = cooling ? a.cool_target : a.temperature, ok = confirmEntity(t) ? st(t.entities.ifeel_confirmed)?.state : null;
  const [okText, okSt] = ok === null ? ["Not checked", "off"] : sent === null || why ? ["\u2014", "off"] : ok === "on" ? ["Yes", "on"] : ok === "off" ? ["No", "missing"] : ["Waiting", "off"];
  const last = st(t.entities.ifeel_last_sent)?.state;
  const diag = (icon, name, text, stt) => `<div class="diag"><div class="dn">${svg(P[icon])}${name}</div><div class="dv" data-st="${stt}"><i></i>${esc(text)}</div></div>`;
  // With Tight feedback: where the room is between start and stop, by the saved settings.
  const o = k => num(t.options[k] ?? PARAMS[k].def), aim = reading(target), tight = ifeelMode(t.options, cooling ? "ifeel_cool_feedback" : "ifeel_heat_feedback") === "tight";
  const gauge = !tight || room === null || aim === null ? "" : `<div class="ifgauge">${ifeelScaleSvg({ target:aim, cooling, ifStart:o("ifeel_start"), ifReduce:o("ifeel_reduce"), ifStop:o("ifeel_stop") }, Math.round((room + corr) * 100) / 100)}
    <div class="iflegend">${[["a", "starts"], ["b", "keeps its power up"], ["c", "eases off"], ["d", "stops"]].map(([k, l]) => `<span><i class="${k}${cooling ? " cool" : ""}"></i>${l}</span>`).join("")}</div></div>`;
  // Sent by hand, or the last one before the thermostat stopped the A/C.
  const alone = sent !== null && a.ifeel_temperature == null ? " The last temperature is repeated for 5 minutes at most." : "";
  return `<div class="diags two">
    ${diag("thermo", "Room", room === null ? "No reading" : `${fmtT(room + corr)} °C${corr ? ` (corrected ${corr > 0 ? "+" : "−"}${Math.abs(corr)})` : ""}`, room === null ? "missing" : "on")}
    ${diag("band", "Target", `${fmtT(target)} °C`, "on")}
    ${diag("signal", "Sent to the A/C", down ? "Emitter unavailable" : sent === null ? "Nothing" : why ? `${fmtT(sent)} °C, waiting` : `${fmtT(sent)} °C`, down ? "missing" : sent === null || why ? "off" : "on")}
    ${diag("check", "Confirmed by A/C", okText, okSt)}
    ${diag("clock", "Last sent", ifeelAgo(last ? new Date(last) : null), "off")}
    ${diag("remote", "Remote", ifeelRemote(t.options.ifeel_remote)?.name || "Deleted", ifeelRemote(t.options.ifeel_remote) ? "off" : "missing")}
  </div>${gauge}<p class="hint" id="ifeelDoes">${why ? `Nothing is sent now: ${esc(why)}.` : `${esc(ifeelAction(a.ifeel_action, cooling))}.${alone}`}</p>`;
}
// The thresholds in words, for the current target.
function ifeelText(o, target, coolOff){
  const tg = num(target), n = k => num(o[k]), [s, r, p] = ["ifeel_start", "ifeel_reduce", "ifeel_stop"].map(n);
  if (tg === null || [s, r, p].some(v => v === null)) return "";
  const b = v => `<b>${v.toFixed(2)} °C</b>`;
  const heat = ifeelMode(o, "ifeel_heat_feedback") === "tight"
    ? `Heating to ${tg.toFixed(1)} °C: the A/C is made to start at or below ${b(tg - s)}, eases off above ${b(tg - r)} and is made to stop at or above ${b(tg + p)}.`
    : "Heating: the A/C is told the room&rsquo;s temperature and decides by itself.";
  const cool = ifeelMode(o, "ifeel_cool_feedback") === "tight"
    ? `Cooling mirrors it around its own target${coolOff ? ` (in Auto, ${f1(tg + coolOff)} °C)` : ""}.`
    : "Cooling: it is told the room&rsquo;s temperature and decides by itself.";
  return `${heat} ${cool}`;
}

/* ---------- room owners and Away ---------- */
// The temperatures a draft can use: always the central ones in Settings.
const draftModes = d => settings().schedule?.modes || {};
// The temperature chosen for Away, "" for the schedule's Away one (also when the chosen one was removed).
const awayTemp = d => { const v = d.options.away_temperature; return v && v !== "away" && draftModes(d)[v] ? v : ""; };
function awayTempOptions(d){
  const sel = awayTemp(d) || "away";
  return Object.entries(draftModes(d)).map(([id, m]) => `<option value="${esc(id)}" ${id === sel ? "selected" : ""}>${esc(m.name)}${m.temp == null ? " · heating off" : ` · ${fmtT(m.temp)} °C`}${id === "away" ? " (default)" : ""}</option>`).join("");
}
// The people that may own a room: every person entity with a tracking device,
// and every saved owner, also one that lost its last tracker or no longer
// exists, so it stays checked and can be removed. A person with no tracker is
// never offered for a new assignment.
function ownerList(d){
  const people = candidates("room_owners").map(c => ({ entity_id:c.entity_id, name:c.name }));
  for (const eid of d.options.room_owners) if (!people.some(p => p.entity_id === eid)) people.push({ entity_id:eid, name:personName(eid) });
  return people;
}
// Whether a person has a device that tells whether they are home.
const hasTracker = s => Array.isArray(s?.attributes?.device_trackers) && s.attributes.device_trackers.length > 0;
// A person's state: Home, Away, a zone's name, or why it is not known.
function personState(eid){
  const s = st(eid);
  if (!s) return { text:"missing", st:"missing" };
  // Nobody can tell where they are, so Away waits until a tracker is back or they are removed.
  if (!hasTracker(s)) return { text:"No tracker · Away paused", st:"unknown" };
  if (s.state === "home") return { text:"Home", st:"on" };
  if (s.state === "not_home") return { text:"Away", st:"" };
  return { text:s.state, st:["unavailable","unknown"].includes(s.state) ? s.state : "" };
}
const personName = eid => st(eid)?.attributes?.friendly_name || eid;

/* ---------- settings (integration-wide defaults) ---------- */
const MASTER = INPUTS.find(i => i.key === "master_entity");
const settings = () => S.data?.settings || {};
const clone = o => JSON.parse(JSON.stringify(o));
// The overrides that are active now or still to come. Past ones stay saved, but are not shown
// and don't count as a use of their profile.
const todayKey = () => { const d = new Date(); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())).toISOString().slice(0, 10); };
const coming = list => { const t = todayKey(); return (list || []).filter(o => o.to >= t); };
// A custom schedule holds only its week and overrides. For editing, the central
// temperatures and profiles (Settings) are attached; they are never saved with it.
const ownPart = sc => { const { profiles, modes, ...rest } = sc; return rest; };
const withShared = sc => ({ ...clone(ownPart(sc)), modes: clone(settings().schedule?.modes || {}), profiles: clone(settings().schedule?.profiles || []) });
// A new id for a profile.
const newProfileId = () => "p" + Date.now().toString(36) + Math.floor(Math.random() * 36 * 36).toString(36);
// JSON with sorted keys, so a draft and the saved schedule compare equal whatever their key order.
const canon = v => JSON.stringify(v, (k, x) => x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(key => [key, x[key]])) : x);
function newSettingsDraft(){
  const s = settings();
  return { master: s.default_master_entity || "", coolMaster: s.cool_master_entity || "", outdoor: s.outdoor_entity || "", outdoorFallback: s.outdoor_fallback_entity || "", season: s.season || "heat", ac_heat_below: s.ac_heat_below ?? 20, ac_cool_above: s.ac_cool_above ?? 18, outdoor_average: !!s.outdoor_average, outdoor_average_days: s.outdoor_average_days ?? OUT_AVG.def, ac_command_delay: s.ac_command_delay ?? AC_DELAY.def, ac_startup_delay: s.ac_startup_delay ?? AC_STARTUP.def,
    sensor_timeout: s.sensor_timeout ?? SENSOR_QUIET.def, sensor_stale_action: s.sensor_stale_action || "stop",
    override_reminder: s.override_reminder ?? OV_REMIND.def, override_reminder_admins: s.override_reminder_admins !== false,
    schedule: s.schedule ? clone(s.schedule) : null, replacements:{}, copyOverrides:false };
}
// Errors by field: master, coolMaster, outdoor, outdoorFallback, ac_heat_below, ac_cool_above, outdoor_average_days, ac_command_delay, ac_startup_delay, sensor_timeout.
function settingsErrors(d){
  const e = {}, bad = "Not a valid entity for this input.";
  const m = d.master.trim(); if (m && !isCandidate("master_entity", m)) e.master = bad;
  const cm = d.coolMaster.trim(); if (cm && !isCandidate("cool_master_entity", cm)) e.coolMaster = bad;
  const o = d.outdoor.trim(); if (o && !isCandidate("outdoor_entity", o)) e.outdoor = bad;
  const of = d.outdoorFallback.trim(); if (of && !isCandidate("outdoor_fallback_entity", of)) e.outdoorFallback = bad;
  for (const k of ["ac_heat_below", "ac_cool_above"]) { const v = num(d[k]); if (v === null || v < OUTDOOR.min || v > OUTDOOR.max) e[k] = `Between ${OUTDOOR.min} and ${OUTDOOR.max}.`; }
  if (d.outdoor_average) { const v = num(d.outdoor_average_days); if (v === null || !Number.isInteger(v) || v < OUT_AVG.min || v > OUT_AVG.max) e.outdoor_average_days = `A whole number of days from ${OUT_AVG.min} to ${OUT_AVG.max}.`; }
  { const v = num(d.ac_command_delay); if (v === null || !Number.isInteger(v) || v < AC_DELAY.min || v > AC_DELAY.max) e.ac_command_delay = `A whole number from ${AC_DELAY.min} to ${AC_DELAY.max}.`; }
  { const v = num(d.ac_startup_delay); if (v === null || !Number.isInteger(v) || v < AC_STARTUP.min || v > AC_STARTUP.max) e.ac_startup_delay = `A whole number from ${AC_STARTUP.min} to ${AC_STARTUP.max}.`; }
  { const v = num(d.sensor_timeout); if (v === null || !Number.isInteger(v) || v < SENSOR_QUIET.min || v > SENSOR_QUIET.max) e.sensor_timeout = `A whole number of hours from ${SENSOR_QUIET.min} to ${SENSOR_QUIET.max}.`; }
  { const v = num(d.override_reminder); if (v === null || !Number.isInteger(v) || v < OV_REMIND.min || v > OV_REMIND.max) e.override_reminder = `A whole number of minutes from ${OV_REMIND.min} to ${OV_REMIND.max}.`; }
  return e;
}
const settingsError = d => Object.keys(settingsErrors(d)).length > 0;
function settingsChanges(d){
  const v = d.master.trim(), out = {}, s = settings();
  if (v !== (s.default_master_entity || "")) out.default_master_entity = v || null;
  const cm = d.coolMaster.trim(); if (cm !== (s.cool_master_entity || "")) out.cool_master_entity = cm || null;
  if (d.season !== (s.season || "heat")) out.season = d.season;
  const o = d.outdoor.trim(); if (o !== (s.outdoor_entity || "")) out.outdoor_entity = o || null;
  const of = d.outdoorFallback.trim(); if (of !== (s.outdoor_fallback_entity || "")) out.outdoor_fallback_entity = of || null;
  for (const k of ["ac_heat_below", "ac_cool_above"]) { const x = num(d[k]); if (x !== null && x !== num(s[k])) out[k] = x; }
  if (d.outdoor_average !== !!s.outdoor_average) out.outdoor_average = d.outdoor_average;
  if (d.outdoor_average) { const x = num(d.outdoor_average_days); if (x !== null && x !== num(s.outdoor_average_days ?? OUT_AVG.def)) out.outdoor_average_days = x; }
  { const x = num(d.ac_command_delay); if (x !== null && x !== num(s.ac_command_delay ?? AC_DELAY.def)) out.ac_command_delay = x; }
  { const x = num(d.ac_startup_delay); if (x !== null && x !== num(s.ac_startup_delay ?? AC_STARTUP.def)) out.ac_startup_delay = x; }
  { const x = num(d.sensor_timeout); if (x !== null && x !== num(s.sensor_timeout ?? SENSOR_QUIET.def)) out.sensor_timeout = x; }
  if (d.sensor_stale_action !== (s.sensor_stale_action || "stop")) out.sensor_stale_action = d.sensor_stale_action;
  { const x = num(d.override_reminder); if (x !== null && x !== num(s.override_reminder ?? OV_REMIND.def)) out.override_reminder = x; }
  if (d.override_reminder_admins !== (s.override_reminder_admins !== false)) out.override_reminder_admins = d.override_reminder_admins;
  if (d.schedule && canon(d.schedule) !== canon(settings().schedule)) {
    out.schedule = d.schedule;
    // Which profile replaces each deleted one, for the custom schedules' overrides.
    const ids = new Set(d.schedule.profiles.map(p => p.id)), rep = {};
    for (const [from, to] of Object.entries(d.replacements || {})) if (!ids.has(from) && ids.has(to)) rep[from] = to;
    if (Object.keys(rep).length) out.profile_replacements = rep;
  }
  // "Copy to all rooms": every coming override, not only the changed ones (the server copies those by itself).
  if (d.copyOverrides) out.copy_overrides = true;
  return out;
}

/* ---------- schedule editor ---------- */
// Edits a schedule in place: temperatures, the week, day profiles and dated overrides. On the
// Settings screen that is the global schedule (S.sdraft.schedule); on a thermostat with
// "Custom schedule" on, its own (S.draft.schedule). Each screen's save bar saves it. Its
// buttons use data-sa (not data-act) and its popovers live in #wrap, outside the sliding screens.
const SCH_DAYS = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const SCH_SWATCH = ["#F0883E","#E5534B","#D4A72C","#57AB5A","#2BA89A","#3D9BE9","#6E7BDB","#A371F7","#DB61A2","#9AA0A6"];
const SCH_FIXED = ["active","sleep","away","off"];
// Run a redraw without moving the page. iOS adjusts the scroll after a redraw
// (for a focused control that was removed), so put it back on the next frames
// too, unless the user scrolls in between or the code moves the page on purpose
// (toTop, moveTo).
let holdGen = 0;
function keepScroll(fn){
  const gen = ++holdGen;
  const boxes = [...root.querySelectorAll("#dscroll, .sbody, .scroll")].map(el => [el, el.scrollTop]);
  const put = () => boxes.forEach(([el, y]) => { if (el.isConnected && el.scrollTop !== y) el.scrollTop = y; });
  fn(); put();
  let user = false; const mark = () => { user = true; };
  for (const ev of ["touchstart", "wheel"]) root.addEventListener(ev, mark, { once:true, passive:true });
  const later = () => { if (!user && gen === holdGen) put(); };
  requestAnimationFrame(() => { later(); requestAnimationFrame(later); });
  setTimeout(() => { later(); for (const ev of ["touchstart", "wheel"]) root.removeEventListener(ev, mark); }, 350);
}
// Move the detail page on purpose: a pending keepScroll must not undo it.
function moveTo(fn){ holdGen++; fn(); }
function toTop(){ moveTo(() => { $("#dscroll").scrollTop = 0; }); }
// A selector that finds the same control again after a redraw.
const FOCUS_KEYS = ["act", "sa", "sx", "tab", "id", "delta", "mode", "k", "d", "day", "i", "v", "n", "p", "m", "w", "first", "key", "bind", "eid"];
function focusSel(a){
  if (!a || a === root.host) return null;
  if (a.id) return "#" + CSS.escape(a.id);
  const ds = a.dataset; if (!ds || !(ds.act || ds.sa || ds.sx || ds.bind)) return null;
  return a.tagName.toLowerCase() + FOCUS_KEYS.filter(k => ds[k] != null).map(k => `[data-${k}="${CSS.escape(ds[k])}"]`).join("");
}

const sch = (() => {
  const U = { sel:null, pop:null, popA:null, popX:null, undo:null, undoT:0, drag:null, clickT:0, justDragged:false, folded:false,
    tapMode:"day", pick:new Set(), anchor:null, calY:null, calM:0, ovP:0, ovLabel:"", el:null };
  try {
    U.folded = localStorage.getItem("magnolia_thermostat.temps_folded") === "1";
  } catch (_) { /* private mode */ }
  const draftOf = () => S.view === "settings" ? S.sdraft : S.draft;
  const sc = () => draftOf()?.schedule;
  const saveUi = () => S.view === "settings" ? updateSettingsUi() : updateDraftUi();
  const hm = m => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  const snap = m => Math.round(m / 15) * 15;
  const ends = (segs, i) => i + 1 < segs.length ? segs[i + 1].s : 1440;
  // Whether two days have the same periods (their keys come in any order).
  const same = (a, b) => a.length === b.length && a.every((g, i) => g.s === b[i].s && g.m === b[i].m);
  const merge = segs => segs.filter((g, i) => i === 0 || g.m !== segs[i - 1].m);
  const modeOf = id => sc().modes[id] || { name:"?", temp:null, color:"#888888" };
  const tTxt = m => m.temp == null ? "no heating" : m.temp.toFixed(1) + " °C";
  const label = m => esc(m.name) + (m.temp == null ? "" : " " + m.temp + "°");
  const profOf = d => { const p = sc().profiles.find(p => same(p.segs, sc().days[d])); return p ? p.name : "Custom"; };
  const minAt = (bar, x) => { const r = bar.getBoundingClientRect(); return Math.max(0, Math.min(1440, (x - r.left) / r.width * 1440)); };
  const unusedColor = () => SCH_SWATCH.find(c => !Object.values(sc().modes).some(m => m.color.toLowerCase() === c.toLowerCase())) || SCH_SWATCH[0];
  const pct = m => m / 14.4;
  const mini = segs => `<span class="mini">${segs.map((g, i) => `<i style="width:${pct(ends(segs, i) - g.s)}%;background:${modeOf(g.m).color}"></i>`).join("")}</span>`;
  // Dates are whole day numbers (days since 1970-01-01), so ranges are plain integers.
  const DN = (y, m, d) => Date.UTC(y, m, d) / 864e5;
  const dnDate = n => new Date(n * 864e5);
  const dnKey = n => dnDate(n).toISOString().slice(0, 10);
  const keyDn = k => { const [y, m, d] = k.split("-").map(Number); return DN(y, m - 1, d); };
  const wdOf = n => (dnDate(n).getUTCDay() + 6) % 7;
  const today = () => { const t = new Date(); return DN(t.getFullYear(), t.getMonth(), t.getDate()); };
  const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const fmtD = (n, o = { weekday:"short", day:"numeric", month:"short" }) => dnDate(n).toLocaleDateString(undefined, { ...o, timeZone:"UTC" });
  const rangeTxt = (a, b) => a === b ? fmtD(a) : `${fmtD(a)} – ${fmtD(b)}`;
  const nDays = (a, b) => `${b - a + 1} day${b > a ? "s" : ""}`;
  const ovName = o => o.label || sc().profiles[o.p]?.name || "Override";
  // A timeline row is a weekday (0-6) or a profile ("p0", "p1", ...), as in data-day.
  const rk = x => String(x)[0] === "p" ? String(x) : +x;
  const isProf = k => typeof k === "string";
  const segsOf = k => isProf(k) ? sc().profiles[+k.slice(1)].segs : sc().days[k];
  const setSegs = (k, v) => { if (isProf(k)) sc().profiles[+k.slice(1)].segs = v; else sc().days[k] = v; };
  const rowName = k => isProf(k) ? sc().profiles[+k.slice(1)].name : SCH_DAYS[k];
  const unlocked = () => sc().profiles.filter(p => !p.locked).length;
  // Weekdays that show profile `pi` (their periods are the same).
  const daysUsing = pi => SCH_DAYS.map((_, i) => i).filter(i => same(sc().days[i], sc().profiles[pi].segs));
  // Changing a profile's periods changes the weekdays that showed it, too.
  function follow(k, before){
    if (!isProf(k) || !before) return;
    sc().days.forEach((dd, i) => { if (same(dd, before)) sc().days[i] = clone(segsOf(k)); });
  }
  function mutate(k, fn){ const before = isProf(k) ? clone(segsOf(k)) : null; const r = fn(); follow(k, before); return r; }

  // Every edit rebuilds the cards, which destroys the control that was just
  // tapped; without care the browser then scrolls the page elsewhere. Keep the
  // scroll positions and put focus back on the matching control.
  function edit(){
    const a = root.activeElement, keys = ["sa", "sx", "k", "d", "day", "i", "v"];
    const sel = a && a.dataset && (a.dataset.sa || a.dataset.sx) && !a.id
      ? a.tagName.toLowerCase() + keys.filter(k => a.dataset[k] != null).map(k => `[data-${k}="${CSS.escape(a.dataset[k])}"]`).join("") : null;
    hold(() => {
      renderAll(); saveUi();
      if (sel && !a.isConnected) root.querySelector(sel)?.focus({ preventScroll:true });
    });
  }
  // The shared keepScroll; a focused handle or period is let go first (iOS
  // scrolls to it otherwise).
  function hold(fn){
    const a = root.activeElement; if (a && U.el && U.el.contains(a) && a.matches(".hdl,.sg")) a.blur();
    keepScroll(fn);
  }
  // Redraw the calendar and overrides in place; focus the control `sel` names.
  function ov(sel){
    hold(() => { renderOv(); if (sel) root.querySelector(`.sch ${sel}`)?.focus({ preventScroll:true }); });
  }
  // Rebuild the rows after a switch time moved; focus the handle again for the
  // keyboard, but not after a touch drag (iOS scrolls to the focused handle).
  function redrawAfterMove(d, i, refocus){
    hold(() => {
      renderRows(); saveUi();
      if (refocus) $(`.sch .hdl[data-day="${d}"][data-i="${i}"]`)?.focus({ preventScroll:true });
    });
  }
  function snapshot(){ U.undo = clone(sc()); U.undoCopy = !!draftOf().copyOverrides; }

  /* --- markup --- */
  function html(){
    const scope = S.view === "settings" ? "one plan for all thermostats without a custom schedule" : "this thermostat only";
    return `<div class="sch" id="sch">
    <div class="sechead"><button class="fold" id="sch-tfold" data-sa="fold" aria-controls="sch-tbody"><span class="chev" aria-hidden="true">▾</span><h3>Temperatures</h3></button><span class="rsub" id="sch-tsub"></span></div>
    <div class="card" id="sch-tcard"><button class="tsum" id="sch-tsum" data-sa="fold" aria-label="Show temperatures"></button><div id="sch-tbody"><div class="modes" id="sch-modes"></div></div></div>
    <div class="sechead"><h3>Week schedule</h3><span class="rsub">${scope}</span></div>
    <div class="card"><div class="week" id="sch-week"></div>
      <p class="hint">Drag a handle to move a switch time in 15-minute steps (arrow keys work too). Click a period to change its temperature; double-click it to split it where you clicked. Double-click a handle (or press Delete on it) to remove that switch and join the two periods.</p></div>
    </div>`;
  }
  // The override calendar: its own tab.
  function ovHtml(){
    const tap =["day","range","several"].map(m => `<button data-sa="cal-mode" data-m="${m}" aria-pressed="false">${m[0].toUpperCase() + m.slice(1)}</button>`).join("");
    return `<div class="sch" id="sch-ov">
    <p class="hint lead">Dates that follow another day profile instead of the week${S.view === "settings" ? ", for all thermostats. Saved changes are also copied to the calendars of rooms with a custom schedule, where you can then change them for that room" : ""}.</p>
    <div class="card" id="sch-ocard"><div id="sch-obody">
      <div class="ovgrid"><div>
        <div class="ovtools" id="sch-ovtools"></div>
        <div class="calnav"><div class="segc" role="group" aria-label="What a tap selects"><span>Tap</span>${tap}</div>
          <div class="calmove"><button class="ib" data-sa="cal-prev" aria-label="Previous month">‹</button><button class="btn sm" data-sa="cal-today">Today</button><button class="ib" data-sa="cal-next" aria-label="Next month">›</button></div></div>
        <div class="cals" id="sch-cals"></div>
        <p class="hint">Click picks one day. Shift-click picks a range, or stretches the selected range to the day you click. Ctrl-click (⌘ on Mac) adds or removes single days; on touch screens use the Tap switch. A weekday heading picks every such day in that month.</p>
      </div><div class="ovpanel" id="sch-ovpanel" aria-live="polite"></div></div>
      <ul class="ovlist" id="sch-ovlist"></ul>
    </div></div></div>`;
  }
  function renderModes(){
    const modes = sc().modes, n = Object.keys(modes).length;
    $("#sch-tsum").innerHTML = Object.values(modes).map(m => `<span><i class="sdot" style="--c:${m.color}"></i>${esc(m.name)}<small>${m.temp == null ? "off" : m.temp.toFixed(1) + "°"}</small></span>`).join("");
    // On a thermostat they are shown, not edited: they are shared by all thermostats.
    if (S.view !== "settings") {
      $("#sch-modes").className = "";
      $("#sch-modes").innerHTML = `<div class="rochips">${Object.values(modes).map(m => `<span class="rochip" style="--c:${m.color}"><i class="sdot"></i><b>${esc(m.name)}</b><small>${m.temp == null ? "No heating" : m.temp.toFixed(1) + " °C"}</small></span>`).join("")}</div>
        <div class="rofoot"><span>Shared by all thermostats. Add or change temperatures in Settings.</span><button class="btn sm" data-sa="tosettings">Edit in Settings</button></div>`;
      return;
    }
    $("#sch-modes").className = "modes";
    $("#sch-modes").innerHTML = Object.entries(modes).map(([k, m]) => {
      const fixed = SCH_FIXED.includes(k), nm = esc(m.name);
      const opt = (v, l) => `<option value="${v}">${l}</option>`;
      return `<div class="smode" style="--c:${m.color}">
      <div class="mtop"><label class="sdot pick" title="Change color"><input type="color" value="${m.color}" data-sx="color" data-k="${k}" aria-label="${nm} color"></label>${fixed ? `<span class="mname">${nm}</span>` : `<input class="mname" id="sch-nm-${k}" data-sx="name" data-k="${k}" value="${nm}" maxlength="40" aria-label="Temperature name">`}${fixed ? "" : `<button class="mdel" data-sa="delmode" data-k="${k}" aria-label="Delete ${nm}" title="Delete">×</button>`}</div>
      ${m.temp == null ? `<div class="mtemp none"><b>No heating</b><small>Heating and A/C off</small></div>`
        : `<div class="mtemp"><button data-sa="temp" data-k="${k}" data-d="-0.5" aria-label="Lower ${nm}">−</button><div class="val"><b>${m.temp.toFixed(1)}</b><span>°C</span></div><button data-sa="temp" data-k="${k}" data-d="0.5" aria-label="Raise ${nm}">+</button></div>`}
      <div class="opts" ${anyAc(S.data) ? "" : "hidden"}>
        ${m.temp == null ? `<label class="opt dis" title="Off has no A/C fan speed">${svg(P.fan)}<select disabled aria-label="${nm} A/C fan"><option>—</option></select></label>`
          : `<label class="opt" title="A/C fan speed in this temperature's periods">${svg(P.fan)}<select data-sx="fan" data-k="${k}" aria-label="${nm} A/C fan">${FAN_LEVELS.map(([v, l]) => opt(v, l)).join("")}</select></label>`}
        <label class="opt" title="A/C panel light at the start of this temperature's periods">${svg(P.bulb)}<select data-sx="light" data-k="${k}" aria-label="${nm} A/C panel light">${LIGHT_STATES.map(([v, l]) => opt(v, v ? l.replace("Light ", "").replace(/^./, x => x.toUpperCase()) : "Unchanged")).join("")}</select></label>
      </div>
      ${m.temp == null || !anyPresence(S.data) ? "" : `<label class="mpres" title="In this temperature's periods, a room with a presence sensor lowers its target while it is empty"><input type="checkbox" data-sx="presence" data-k="${k}" ${reacts(k, m) ? "checked" : ""}><span>React to room presence</span></label>`}</div>`;
    }).join("") + (n < 20 ? `<button class="addmode" data-sa="addmode"><b aria-hidden="true">+</b>Add temperature</button>` : "");
    // Select the saved fan and light (set after, so option labels stay simple).
    for (const sel of $("#sch-modes").querySelectorAll("select[data-sx]")) sel.value = modes[sel.dataset.k][sel.dataset.sx] || "";
  }
  function setFold(v){
    U.folded = v;
    $("#sch-tfold").setAttribute("aria-expanded", String(!v));
    $("#sch-tbody").hidden = v; $("#sch-tsum").hidden = !v; $("#sch-tcard").classList.toggle("closed", v);
    $("#sch-tsub").textContent = v ? `${Object.keys(sc().modes).length} temperatures` : S.view === "settings" ? "shared by all thermostats; each one has its own color in the schedule" : "set in Settings";
    try { localStorage.setItem("magnolia_thermostat.temps_folded", v ? "1" : "0"); } catch (_) { /* private mode */ }
  }
  // Folded, the Overrides card shows only the overrides that are active now or still to come.
  function scaleHtml(){
    let h = "";
    const lab = (x, c) => `<span class="${c}${x === 0 ? " f" : x === 24 ? " l" : ""}" style="left:${x / 24 * 100}%">${String(x).padStart(2, "0")}</span>`;
    for (let x = 0; x <= 24; x += 2) h += lab(x, "s1");
    for (let x = 0; x <= 24; x += 6) h += lab(x, "s2");
    for (let x = 0; x <= 24; x++) h += `<i class="${x % 6 ? "" : "maj"}" style="left:calc(${x / 24 * 100}% - ${x === 24 ? 1 : 0}px)"></i>`;
    return h;
  }
  function segHtml(d, i, locked){
    const segs = segsOf(d), g = segs[i], m = modeOf(g.m);
    if (locked) return `<span class="sg" style="left:${pct(g.s)}%;width:${pct(ends(segs, i) - g.s)}%;--c:${m.color}"><span data-full="${label(m)}">${label(m)}</span></span>`;
    return `<button class="sg${U.sel && U.sel.d === d && U.sel.i === i ? " sel" : ""}" style="left:${pct(g.s)}%;width:${pct(ends(segs, i) - g.s)}%;--c:${m.color}" data-sa="seg" data-day="${d}" data-i="${i}" aria-label="${esc(rowName(d))} ${hm(g.s)} to ${hm(ends(segs, i))}, ${esc(m.name)}"><span data-full="${label(m)}">${label(m)}</span></button>`;
  }
  function renderWeek(){
    const t = wdOf(today()), n = nowMin();
    $("#sch-week").innerHTML = `<div class="scale" aria-hidden="true">${scaleHtml()}</div>` + SCH_DAYS.map((name, di) => {
      const segs = sc().days[di];
      return `<div class="day${di === t ? " today" : ""}" data-day="${di}">
        <div class="sdn"><b>${name}</b><small>${esc(profOf(di))}</small></div>
        <button class="btn sm" data-sa="profile" data-day="${di}" aria-haspopup="menu">Profile <span class="car">▼</span></button>
        <button class="btn sm" data-sa="copy" data-day="${di}" aria-haspopup="dialog">Copy to <span class="car">▼</span></button>
        <div class="tl" data-day="${di}"><div class="bar">${segs.map((g, i) => segHtml(di, i)).join("")}</div>
          ${segs.slice(1).map((g, j) => `<button class="hdl" style="left:${pct(g.s)}%" data-day="${di}" data-i="${j + 1}" aria-label="${name} switch at ${hm(g.s)}"><span class="tip">${hm(g.s)}</span></button>`).join("")}
          ${di === t ? `<div class="now" style="left:${pct(n)}%"></div>` : ""}
          <div class="hov" hidden><span class="tip"></span></div>
        </div></div>`;
    }).join("");
    fit();
  }
  function fitOne(s){
    s.classList.remove("hide"); s.textContent = s.dataset.full;
    const room = s.parentNode.clientWidth - 8;
    if (s.scrollWidth > room) { s.textContent = s.textContent.split(" ")[0]; if (s.scrollWidth > room) s.classList.add("hide"); }
  }
  function fit(){ root.querySelectorAll(".sch .sg > span").forEach(fitOne); }

  /* --- overrides --- */
  const runs = () => { const r = []; for (const n of [...U.pick].sort((x, y) => x - y)) { const l = r[r.length - 1]; if (l && n === l[1] + 1) l[1] = n; else r.push([n, n]); } return r; };
  const setRange = (a, b, add) => { const t = today(); if (!add) U.pick = new Set(); for (let n = Math.min(a, b); n <= Math.max(a, b); n++) if (n >= t) U.pick.add(n); };
  // The override shown on a day: none on a past one.
  const ovAt = n => n < today() ? -1 : sc().overrides.findIndex(o => keyDn(o.from) <= n && n <= keyDn(o.to));
  const segsFor = n => { const k = ovAt(n); return k >= 0 ? sc().profiles[sc().overrides[k].p].segs : sc().days[wdOf(n)]; };
  const strip = segs => segs.map((g, i) => `<i style="width:${pct(ends(segs, i) - g.s)}%;background:${modeOf(g.m).color}"></i>`).join("");
  const exactOv = () => { const r = runs(); return r.length !== 1 ? -1 : sc().overrides.findIndex(o => keyDn(o.from) === r[0][0] && keyDn(o.to) === r[0][1]); };
  const overlapping = () => sc().overrides.map((o, k) => ({ o, k })).filter(({ o }) => { const f = keyDn(o.from), t = keyDn(o.to); for (const n of U.pick) if (n >= f && n <= t) return true; return false; });
  const short = n => fmtD(n, { day:"numeric", month:"short" });
  const selTitle = () => { const r = runs(); return r.length === 1 ? rangeTxt(r[0][0], r[0][1]) : `${U.pick.size} days selected`; };
  const selMeta = () => {
    const r = runs(); if (r.length === 1) return nDays(r[0][0], r[0][1]);
    const s = r.map(([a, b]) => a === b ? short(a) : `${short(a)}–${short(b)}`);
    return (s.length > 6 ? s.slice(0, 6).join(", ") + ` and ${s.length - 6} more` : s.join(", ")) + ` · ${r.length} overrides`;
  };
  function monthHtml(y, m){
    const first = DN(y, m, 1), len = DN(y, m + 1, 1) - first, lead = wdOf(first), t = today();
    const mname = dnDate(first).toLocaleDateString(undefined, { month:"long", timeZone:"UTC" });
    let h = `<div class="mon"><h4>${dnDate(first).toLocaleDateString(undefined, { month:"long", year:"numeric", timeZone:"UTC" })}</h4><div class="cg">`;
    h += ["Mo","Tu","We","Th","Fr","Sa","Su"].map((w, i) => `<button class="wd" data-sa="cal-wd" data-w="${i}" data-first="${first}" data-len="${len}" title="Select every ${SCH_DAYS[i]} in ${mname}">${w}</button>`).join("") + "<span></span>".repeat(lead);
    for (let n = first; n < first + len; n++) {
      const k = ovAt(n), ins = U.pick.has(n), end = ins && (!U.pick.has(n - 1) || !U.pick.has(n + 1));
      const cls = ["cd", n === t ? "today" : "", k >= 0 ? "ov" : "", ins ? "insel" : "", end ? "selend" : ""].join(" ");
      h += `<button class="${cls}" data-sa="cal-day" data-n="${n}" ${n < t ? "disabled" : ""} aria-pressed="${ins}" aria-label="${fmtD(n, { weekday:"long", day:"numeric", month:"long" })}${k >= 0 ? ", override " + esc(ovName(sc().overrides[k])) : ""}"><b>${n - first + 1}</b><span class="cs">${strip(segsFor(n))}</span></button>`;
    }
    return h + "</div></div>";
  }
  function renderOv(){
    const t = today();
    // The calendar never shows a month before the current one.
    const ty = dnDate(t).getUTCFullYear(), tm = dnDate(t).getUTCMonth();
    if (U.calY == null || U.calY * 12 + U.calM < ty * 12 + tm) { U.calY = ty; U.calM = tm; }
    const prev = root.querySelector('.sch [data-sa="cal-prev"]'); if (prev) prev.disabled = U.calY === ty && U.calM === tm;
    renderOvTools();
    $("#sch-cals").innerHTML = monthHtml(U.calY, U.calM) + monthHtml(U.calM === 11 ? U.calY + 1 : U.calY, (U.calM + 1) % 12);
    root.querySelectorAll(".sch .segc button").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.m === U.tapMode)));
    const P = sc().profiles; if (U.ovP >= P.length) U.ovP = 0;
    const ex = exactOv(), ovl = overlapping().filter(x => x.k !== ex);
    $("#sch-ovpanel").innerHTML = !U.pick.size
      ? `<h4>Pick dates</h4><p class="ovempty">Choose a day, a range or several separate days in the calendar, then pick the profile those dates should follow.</p>`
      : !P.length ? `<h4>${selTitle()}</h4><p class="ovempty">Save a day as a profile first (a day's Profile menu), then use it here.</p>`
      : `<h4>${selTitle()}</h4><p class="meta">${selMeta()}${ex >= 0 ? " · existing override" : ""}</p>
        ${ovl.length ? `<div class="ovwarn">Replaces the shared days of ${ovl.map(({ o, k }) => `<button data-sa="ov-sel" data-k="${k}">${esc(ovName(o))}</button>`).join(", ")}.</div>` : ""}
        <div class="lbl" id="sch-pl">Follow profile</div>
        <div class="plist" role="radiogroup" aria-labelledby="sch-pl">${P.map((p, pi) => `<button class="mi" role="radio" aria-checked="${pi === U.ovP}" data-sa="ov-pick" data-p="${pi}"><span class="ck">${pi === U.ovP ? "✓" : ""}</span>${esc(p.name)}${mini(p.segs)}</button>`).join("")}</div>
        <div class="lbl"><label for="sch-ovlabel">Label (optional)</label></div>
        <input class="in" id="sch-ovlabel" data-sx="ovlabel" placeholder="e.g. Holidays" value="${esc(U.ovLabel)}" maxlength="60" autocomplete="off">
        <div class="ovact">${ex >= 0 ? `<button class="btn primary" data-sa="ov-add">Update override</button><button class="btn" data-sa="ov-del" data-k="${ex}">Remove</button>` : `<button class="btn primary" data-sa="ov-add">Add override</button>`}<button class="btn ghost" data-sa="ov-clear">Clear selection</button></div>`;
    const O = sc().overrides, up = coming(O);
    $("#sch-ovlist").innerHTML = `<h4>${up.length ? `${up.length} override${up.length > 1 ? "s" : ""}` : "No coming overrides"}</h4>` + up.map(o => {
      const k = O.indexOf(o);
      const a = keyDn(o.from), b = keyDn(o.to), p = P[o.p];
      const when = a <= t ? "active now" : a - t === 1 ? "tomorrow" : `in ${a - t} days`;
      return `<li class="ovrow${k === ex ? " on" : ""}"><button class="ovmain" data-sa="ov-sel" data-k="${k}"><span><span class="dt">${rangeTxt(a, b)}</span><small>${o.label ? esc(o.label) + " · " : ""}${nDays(a, b)} · ${when}</small></span><span class="pf">${esc(p ? p.name : "?")}${p ? mini(p.segs) : ""}</span></button><button class="mdel" data-sa="ov-del" data-k="${k}" aria-label="Remove override ${rangeTxt(a, b)}" title="Remove">×</button></li>`;
    }).join("");
    const MAXSUM = 4;
    const osum = $("#sch-osum"); if (osum) osum.innerHTML = !up.length ? `<span>No upcoming overrides</span>`
      : up.slice(0, MAXSUM).map(o => `<span>${rangeTxt(keyDn(o.from), keyDn(o.to))}<small>${esc(ovName(o))}</small></span>`).join("")
        + (up.length > MAXSUM ? `<span>+${up.length - MAXSUM} more</span>` : "");
  }
  function setOverride(a, b, p, lbl){
    const out = [];
    for (const o of sc().overrides) {
      const f = keyDn(o.from), t = keyDn(o.to);
      if (t < a || f > b) { out.push(o); continue; }
      if (f < a) out.push({ ...o, to:dnKey(a - 1) });
      if (t > b) out.push({ ...o, from:dnKey(b + 1) });
    }
    out.push({ from:dnKey(a), to:dnKey(b), p, label:lbl });
    sc().overrides = out.sort((x, y) => x.from < y.from ? -1 : 1);
  }
  // The thermostats with a calendar of their own, by name: those with a saved custom
  // schedule, also while it is turned off.
  const ownCalendars = () => (S.data?.thermostats || []).filter(t => t.options.schedule).map(t => t.title);
  // Where overrides can be copied from: the global schedule (on a thermostat) and
  // every other thermostat with a custom schedule that has overrides (saved ones).
  function ovSources(){
    const out = [], here = S.view === "settings" ? null : S.sel;
    if (here) out.push({ id:"general", name:"General", n:coming(settings().schedule?.overrides).length });
    for (const t of S.data?.thermostats || []) {
      const n = coming(t.options.schedule?.overrides).length;
      if (t.entry_id !== here && t.options.custom_schedule && n) out.push({ id:t.entry_id, name:t.title, n });
    }
    return out;
  }
  // The overrides of a source (see ovSources) that are not over yet, their profiles
  // matched by id to this schedule's (a profile that no longer exists is skipped).
  function overridesOf(src){
    const saved = settings().schedule?.profiles || [];
    return coming(src === "general" ? settings().schedule?.overrides : thermo(src)?.options.schedule?.overrides).map(o => {
      const id = saved[o.p]?.id, p = sc().profiles.findIndex(x => x.id === id);
      return p < 0 ? null : { ...clone(o), p };
    }).filter(Boolean);
  }
  function replaceOverrides(src){
    const name = ovSources().find(x => x.id === src)?.name || "General";
    snapshot(); sc().overrides = overridesOf(src).sort((x, y) => x.from < y.from ? -1 : 1);
    U.pick = new Set(); U.anchor = null; U.ovLabel = ""; edit();
    const n = sc().overrides.length;
    toastUndo(src === "general" ? `Reset to the General overrides (${n})` : `Copied ${n} override${n === 1 ? "" : "s"} from ${name}`);
  }
  // "Copy to all rooms" (Settings): needs an override that is not over yet, and a room with its own calendar.
  function copyAllHtml(){
    const on = S.sdraft.copyOverrides, rooms = ownCalendars(), any = coming(sc().overrides).length > 0;
    const why = on ? "They are copied when you save"
      : !rooms.length ? "Every room follows this calendar already"
      : !any ? "There are no coming overrides to copy"
      : `Copy every coming override to ${rooms.join(", ")}. Their overrides on other dates stay.`;
    return `<button class="btn sm" data-sa="ov-copyall" ${on || !rooms.length || !any ? "disabled" : ""} title="${esc(why)}">${svg(on ? P.check : P.copy)}${on ? "Copies on save" : "Copy to all rooms"}</button>`;
  }
  function renderOvTools(){
    const el = $("#sch-ovtools"); if (!el) return;
    // Nothing left to copy (cleared, or all removed).
    if (S.view === "settings" && !coming(sc().overrides).length) S.sdraft.copyOverrides = false;
    const src = ovSources(), n = coming(sc().overrides).length;
    el.innerHTML = `<select class="in" data-sx="ovcopy" aria-label="Copy overrides from thermostat" ${src.length ? "" : "disabled"}>
        <option value="">${src.length ? "Copy overrides from thermostat…" : "No other thermostat has overrides"}</option>
        ${src.map(x => `<option value="${esc(x.id)}">${esc(x.name)} · ${x.n} override${x.n > 1 ? "s" : ""}</option>`).join("")}</select>
      ${S.view === "settings" ? copyAllHtml() : `<button class="btn sm" data-sa="ov-reset" title="Replace these overrides with the General ones">${svg(P.sync)}Reset</button>`}
      <button class="btn sm danger" data-sa="ov-clearall" ${n ? "" : "disabled"} title="Remove every override">${svg(P.trash)}Clear</button>`;
  }
  function renderAll(){ if (!U.el || !sc()) return; renderModes(); renderRows(); renderOv(); setFold(U.folded); }
  function renderRows(){ renderWeek(); renderProfiles(); }

  /* --- day profiles (Settings, Manage day profiles tab) --- */
  function profilesHtml(){
    return `<div class="sch" id="sch-prof">
    <div class="sechead"><h3>Day profiles</h3><span class="rsub">plans for a whole day: apply them to weekdays, or use them in overrides</span></div>
    <div class="card"><div class="plist" id="sch-plist"></div>
      <p class="hint">Edit a profile like a day of the week: drag a handle, click a period to change its temperature, double-click it to split it, double-click a handle to join two periods. Weekdays that show a profile change with it. ${esc(sc()?.profiles.find(p => p.locked)?.name || "All day off")} is always Off and can't be removed.</p></div>
    <div class="sechead"><h3>Add a profile</h3></div>
    <div class="card"><form class="padd" id="sch-addprof">
      <input class="in" id="sch-newpname" placeholder="Profile name, e.g. Holidays" required maxlength="40" autocomplete="off" aria-label="Profile name">
      <select class="in" id="sch-newpfrom" aria-label="Start from"></select>
      <button class="btn primary" type="submit" id="sch-newpbtn">Add profile</button></form>
      <p class="hint" id="sch-newphint"></p></div></div>`;
  }
  // Custom schedules (saved) whose coming overrides use the central profile with this id.
  function customUses(id){
    const saved = settings().schedule?.profiles || [], at = saved.findIndex(p => p.id === id);
    if (at < 0) return [];
    return (S.data?.thermostats || []).filter(t => t.options.custom_schedule && coming(t.options.schedule?.overrides).some(o => o.p === at)).map(t => t.title);
  }
  // Custom schedules (saved) with weekdays that have this profile's periods. Once a day is changed
  // there, it no longer counts. They are copies: deleting the profile leaves them as they are.
  function customDays(segs){
    return (S.data?.thermostats || []).filter(t => t.options.custom_schedule)
      .map(t => ({ name:t.title, days:(t.options.schedule?.days || []).map((dd, i) => same(dd, segs) ? i : -1).filter(i => i >= 0) })).filter(x => x.days.length);
  }
  // `replace`: uses that need another profile when this one is deleted.
  function usage(pi){
    const days = daysUsing(pi), ovs = coming(sc().overrides).filter(o => o.p === pi).length, rooms = S.view === "settings" ? customUses(sc().profiles[pi].id) : [];
    const roomDays = S.view === "settings" ? customDays(sc().profiles[pi].segs) : [], replace = days.length > 0 || ovs > 0 || rooms.length > 0;
    return { days, ovs, rooms, roomDays, replace, any: replace || roomDays.length > 0,
      text: [days.length ? days.map(i => SCH_DAYS[i]).join(", ") : "", ovs ? `${ovs} override${ovs > 1 ? "s" : ""}` : "",
        rooms.length ? `overrides of ${rooms.join(", ")}` : ""].filter(Boolean).join(" · ") };
  }
  // Weekdays in a few letters: "Mon–Fri, Sun".
  function daysShort(list){
    const runs = []; for (const i of list) { const r = runs[runs.length - 1]; if (r && i === r[1] + 1) r[1] = i; else runs.push([i, i]); }
    const d = n => SCH_DAYS[n].slice(0, 3);
    return runs.map(([a, b]) => a === b ? d(a) : b === a + 1 ? `${d(a)}, ${d(b)}` : `${d(a)}–${d(b)}`).join(", ");
  }
  // A profile's uses in a few words: "Mon–Fri · 2 overrides · Bedroom".
  function usageShort(u){
    const rooms = [...new Set([...u.roomDays.map(x => x.name), ...u.rooms])];
    return [daysShort(u.days), u.ovs ? `${u.ovs} override${u.ovs > 1 ? "s" : ""}` : "", rooms.join(", ")].filter(Boolean).join(" · ");
  }
  // The In use badge's tooltip: one line per kind of use.
  function usageTip(u){
    return [u.days.length ? `Weekdays: ${u.days.map(i => SCH_DAYS[i]).join(", ")}` : "",
      u.ovs ? `Overrides: ${u.ovs} in this schedule` : "",
      ...u.roomDays.map(x => `Weekdays of ${x.name}: ${daysShort(x.days)}`),
      u.rooms.length ? `Overrides of: ${u.rooms.join(", ")}` : ""].filter(Boolean).join("\n");
  }
  function renderProfiles(){
    const el = $("#sch-plist"); if (!el || !sc()) return;
    el.innerHTML = `<div class="scale" aria-hidden="true">${scaleHtml()}</div>` + sc().profiles.map((p, pi) => {
      const k = "p" + pi, u = usage(pi);
      return `<div class="day prow pcard${p.locked ? " locked" : ""}" data-day="${k}">
        <div class="phead">
        <div class="sdn"><input class="pnm" id="sch-pn-${pi}" data-sx="pname" data-p="${pi}" style="--n:${p.name.length}" value="${esc(p.name)}" maxlength="40" aria-label="Profile name"></div>
        <span class="pmeta${u.any ? "" : " idle"}">${p.locked ? "Always Off" : u.any ? esc(usageShort(u)) : "Not used yet"}</span>
        <span class="pbadges">${u.any ? `<span class="inuse" tabindex="0" title="${esc(usageTip(u))}" aria-label="${esc("In use. " + usageTip(u).replace(/\n/g, ". "))}">In use</span>` : ""}${p.locked ? `<span class="lock" title="Always Off; can't be removed">Locked</span>` : ""}</span>
        ${p.locked ? "" : `<button class="mdel" data-sa="pdel" data-p="${pi}" aria-haspopup="dialog" aria-label="Delete profile ${esc(p.name)}" title="Delete">×</button>`}
        </div>
        <div class="tl" data-day="${k}"><div class="bar">${p.segs.map((g, i) => segHtml(k, i, p.locked)).join("")}</div>
          ${p.locked ? "" : p.segs.slice(1).map((g, j) => `<button class="hdl" style="left:${pct(g.s)}%" data-day="${k}" data-i="${j + 1}" aria-label="${esc(p.name)} switch at ${hm(g.s)}"><span class="tip">${hm(g.s)}</span></button>`).join("")}
          <div class="hov" hidden><span class="tip"></span></div>
        </div></div>`;
    }).join("");
    // Start a new profile from a profile or a weekday.
    const from = $("#sch-newpfrom");
    if (from) {
      const v = from.value;
      from.innerHTML = `<optgroup label="Copy a profile">${sc().profiles.map((p, pi) => `<option value="p${pi}">${esc(p.name)}</option>`).join("")}</optgroup>`
        + `<optgroup label="Copy a weekday">${SCH_DAYS.map((n, i) => `<option value="${i}">${n}</option>`).join("")}</optgroup>`;
      if (v && [...from.options].some(o => o.value === v)) from.value = v;
      const full = unlocked() >= 30;
      $("#sch-newpbtn").disabled = full;
      $("#sch-newphint").textContent = full ? "30 profiles is the limit: delete one to add another." : "The new profile starts as a copy; change it in the list above.";
    }
    fit();
  }
  function addProfile(){
    const nm = $("#sch-newpname"), name = nm.value.trim(); if (!name || unlocked() >= 30) return;
    if (sc().profiles.some(p => p.name.toLowerCase() === name.toLowerCase())) { toastUndo(`There is already a profile called ${name}`); return; }
    snapshot();
    // New profiles go before the locked one, which stays last.
    const P = sc().profiles, at = P.findIndex(p => p.locked), segs = clone(segsOf(rk($("#sch-newpfrom").value)));
    const pi = at < 0 ? P.length : at;
    P.splice(pi, 0, { id:newProfileId(), name, segs });
    sc().overrides.forEach(o => { if (o.p >= pi) o.p++; });
    nm.value = ""; edit(); flash(["p" + pi]); toastUndo(`Added profile ${name}`);
  }
  // Remove profile `pi`; days and overrides that use it switch to profile `to`.
  function removeProfile(pi, to){
    const s = sc(), P = s.profiles, name = P[pi].name, u = usage(pi), toName = to != null ? P[to].name : "";
    snapshot();
    if (to != null) {
      u.days.forEach(i => { s.days[i] = clone(P[to].segs); }); s.overrides.forEach(o => { if (o.p === pi) o.p = to; });
      // Custom schedules' overrides switch on save (see settingsChanges).
      if (S.view === "settings" && S.sdraft) S.sdraft.replacements[P[pi].id] = P[to].id;
    }
    // Only past overrides can still use it (those don't count as a use): they go with it.
    s.overrides = s.overrides.filter(o => o.p !== pi);
    P.splice(pi, 1);
    s.overrides.forEach(o => { if (o.p > pi) o.p--; });
    closePop(); edit();
    toastUndo(to != null ? `Deleted ${name}; ${u.text}: now ${toName}` : `Deleted profile ${name}${u.roomDays.length ? `; ${keepDays(u)}` : ""}`);
  }
  const keepDays = u => `the weekdays of ${u.roomDays.map(x => x.name).join(", ")} keep their periods`;
  function deleteMenu(btn, pi){
    const P = sc().profiles, p = P[pi], u = usage(pi), def = P.findIndex(x => x.locked);
    open(btn, `<h5>Delete ${esc(p.name)}?</h5>
      <p class="pnote">It is used by ${esc(u.text)}. Pick the profile they should use instead.${u.roomDays.length ? ` ${esc(keepDays(u).replace(/^t/, "T"))}.` : ""}</p>
      <label class="lbl" for="sch-prep">Replace with</label>
      <select class="in" id="sch-prep">${P.map((x, i) => i === pi ? "" : `<option value="${i}" ${i === def ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>
      <div class="pfoot"><button class="btn ghost sm" data-sa="close">Cancel</button><button class="btn danger sm" data-sa="pdel-ok">Delete</button></div>`, "Delete profile");
    U.pop.dataset.p = pi;
  }

  /* --- popovers and undo toast (in #wrap, position:fixed) --- */
  function closePop(keepSel){
    const was = !!U.pop;
    if (U.pop) { U.pop.remove(); U.pop = null; }
    if (U.sel && !keepSel) { U.sel = null; root.querySelectorAll(".sch .sg.sel").forEach(x => x.classList.remove("sel")); }
    return was;
  }
  function place(){
    const r = U.popA.getBoundingClientRect(), w = U.pop.offsetWidth, h = U.pop.offsetHeight;
    let x = U.popX ?? r.left, y = r.bottom + 6;
    x = Math.max(12, Math.min(x, innerWidth - w - 12));
    if (y + h > innerHeight - 8 && r.top - h - 6 > 8) y = r.top - h - 6;
    U.pop.style.left = x + "px"; U.pop.style.top = Math.max(8, y) + "px";
  }
  function open(anchor, inner, lbl, x0){
    if (U.pop) U.pop.remove();
    U.pop = document.createElement("div"); U.pop.className = "schp pop"; U.pop.setAttribute("role", "dialog"); U.pop.setAttribute("aria-label", lbl);
    U.pop.innerHTML = inner; $("#wrap").append(U.pop); U.popA = anchor; U.popX = x0; place();
    (U.pop.querySelector("input:not([disabled]),button:not([disabled])") || U.pop).focus({ preventScroll:true });
  }
  function toastUndo(msg){
    let el = $("#schToast");
    if (!el) { el = document.createElement("div"); el.id = "schToast"; el.className = "schp schtoast"; el.setAttribute("role", "status"); $("#wrap").append(el); }
    el.innerHTML = `<span>${esc(msg)}</span>${U.undo ? `<button class="btn ghost sm" data-sa="undo">Undo</button>` : ""}`;
    clearTimeout(U.undoT); U.undoT = setTimeout(() => { el.remove(); U.undo = null; }, 6000);
  }
  function flash(ds){ ds.forEach(d => { const r = $(`.sch .day[data-day="${d}"]`); if (r) { r.classList.add("flash"); setTimeout(() => r.classList.remove("flash"), 900); } }); }

  function segMenu(d, i, at, x0){
    const segs = segsOf(d), g = segs[i], e = ends(segs, i);
    const t = at == null ? g.s + snap((e - g.s) / 2) : snap(at);
    U.sel = { d, i }; renderRows();
    const anchor = $(`.sch .sg[data-day="${d}"][data-i="${i}"]`);
    open(anchor, `<h5>${esc(rowName(d))} · ${hm(g.s)} – ${hm(e)}</h5>
      ${Object.entries(sc().modes).map(([k, m]) => `<button class="mi" data-sa="setmode" data-m="${k}"><span class="ck">${k === g.m ? "✓" : ""}</span><span class="sdot" style="--c:${m.color}"></span>${esc(m.name)}<span class="t">${tTxt(m)}</span></button>`).join("")}
      ${Object.keys(sc().modes).length < 20 ? `<button class="mi add" data-sa="newmode"><span class="ck">+</span>New temperature…</button><div id="sch-nf"></div>${S.view === "settings" ? "" : `<p class="pnote">Temperatures are shared by all thermostats: a new one is saved to Settings right away.</p>`}` : ""}
      <div class="sep"></div>
      <button class="mi" data-sa="split" data-t="${t}" ${t - g.s < 15 || e - t < 15 ? "disabled" : ""}><span class="ck"></span>Split at ${hm(t)}</button>
      <button class="mi" data-sa="remove" ${segs.length < 2 ? "disabled" : ""}><span class="ck"></span>Remove this period</button>`, "Period", x0);
    U.pop.dataset.d = d; U.pop.dataset.i = i;
  }
  // Removing switch `i` joins the periods on either side: keep the left or the right one's temperature.
  function joinMenu(d, i){
    const segs = segsOf(d), a = segs[i - 1], b = segs[i], from = a.s, to = ends(segs, i);
    // Same temperature on both sides (a fresh split): nothing to choose.
    if (a.m === b.m) { join(d, i, "left"); edit(); flash([d]); return; }
    const row = (side, g, arrow) => { const m = modeOf(g.m); return `<button class="mi" data-sa="join" data-keep="${side}"><span class="ck">${arrow}</span><span class="sdot" style="--c:${m.color}"></span>${esc(m.name)}<span class="t">${tTxt(m)}</span></button>`; };
    const anchor = $(`.sch .hdl[data-day="${d}"][data-i="${i}"]`);
    open(anchor, `<h5>${esc(rowName(d))} · remove the switch at ${hm(b.s)}</h5>
      <p class="pnote">${hm(from)} – ${hm(to)} becomes one period. Keep:</p>
      ${row("left", a, "←")}${row("right", b, "→")}`, "Remove switch");
    U.pop.dataset.d = d; U.pop.dataset.i = i;
  }
  function join(d, i, keep){
    mutate(d, () => { const segs = segsOf(d); segs[i - 1].m = keep === "right" ? segs[i].m : segs[i - 1].m; segs.splice(i, 1); setSegs(d, merge(segs)); });
  }
  function newModeForm(){
    const w = U.pop && U.pop.querySelector("#sch-nf"); if (!w) return;
    w.innerHTML = `<form class="nf" id="sch-nfform"><input class="in" id="sch-nfname" placeholder="Name, e.g. Comfort" required maxlength="40" autocomplete="off"><input type="color" id="sch-nfcol" value="${unusedColor()}" aria-label="Color">${spin(`<input class="in" id="sch-nftemp" type="number" inputmode="decimal" min="5" max="35" step="0.5" value="20" aria-label="Temperature °C">`, "Temperature °C")}<button class="btn primary sm" type="submit">Add and use here</button></form>`;
    U.pop.querySelector("[data-sa=newmode]").hidden = true;
    syncSpins(U.pop); place(); U.pop.querySelector("#sch-nfname").focus();
  }
  function profileMenu(btn, d){
    const full = unlocked() >= 30;
    open(btn, `<h5>Apply a profile to ${SCH_DAYS[d]}</h5>
      ${sc().profiles.map((p, pi) => `<button class="mi" data-sa="apply" data-p="${pi}"><span class="ck">${same(p.segs, sc().days[d]) ? "✓" : ""}</span>${esc(p.name)}${mini(p.segs)}</button>`).join("") || `<p class="pnote">No profiles yet.</p>`}
      <div class="sep"></div>
      <h5>Save ${SCH_DAYS[d]} as a profile</h5>
      ${S.view === "settings" ? "" : `<p class="pnote">Profiles are shared by all thermostats: it is saved to Settings right away.</p>`}
      <form class="pform" id="sch-saveform"><input class="in" id="sch-pname" placeholder="Profile name" autocomplete="off" required maxlength="40"><button class="btn primary sm" type="submit">Save</button></form>
      ${full ? `<p class="pnote">30 profiles is the limit; reuse a name to replace one.</p>` : ""}`, "Profile");
    U.pop.dataset.d = d;
  }
  function copyMenu(btn, d){
    open(btn, `<h5>Copy ${SCH_DAYS[d]} to</h5>
      <div class="quick"><button data-sa="q" data-q="wd">Weekdays</button><button data-sa="q" data-q="we">Weekend</button><button data-sa="q" data-q="all">All</button><button data-sa="q" data-q="none">None</button></div>
      ${SCH_DAYS.map((x, i) => `<label class="chk${i === d ? " dis" : ""}"><input type="checkbox" data-sx="cp" value="${i}" ${i === d ? "disabled" : ""}>${x}${mini(sc().days[i])}</label>`).join("")}
      <div class="pfoot"><small id="sch-cpn">Pick one or more days</small><button class="btn ghost sm" data-sa="close">Cancel</button><button class="btn primary sm" data-sa="docopy" disabled>Copy</button></div>`, "Copy to");
    U.pop.dataset.d = d;
  }
  function cpCount(){ const n = U.pop.querySelectorAll("input:checked").length; U.pop.querySelector("[data-sa=docopy]").disabled = !n; U.pop.querySelector("#sch-cpn").textContent = n ? `Replaces ${n} day${n > 1 ? "s" : ""}` : "Pick one or more days"; }
  function splitAt(d, i, t){
    const segs = segsOf(d), g = segs[i], e = ends(segs, i); t = snap(t);
    if (t - g.s < 15 || e - t < 15) return false;
    segs.splice(i + 1, 0, { s:t, m:g.m }); return true;
  }

  /* --- actions --- */
  const A = {
    fold: () => setFold(!U.folded),
    tosettings: () => { closePop(); S.stab = "week"; openSettings(); },
    temp: b => { const m = sc().modes[b.dataset.k]; m.temp = Math.min(35, Math.max(5, Math.round((m.temp + Number(b.dataset.d)) * 10) / 10)); edit(); },
    addmode: () => { const id = "m" + Date.now().toString(36); sc().modes[id] = { name:"New temperature", temp:20, color:unusedColor() }; edit(); const n = $(`#sch-nm-${id}`); if (n) { n.focus(); n.select(); } },
    delmode: b => {
      const k = b.dataset.k, s = sc(), name = s.modes[k].name;
      const rooms = (S.data?.thermostats || []).filter(t => t.options.custom_schedule && (t.options.schedule?.days || []).some(dd => dd.some(g => g.m === k))).map(t => t.title);
      const used = rooms.length || s.days.some(dd => dd.some(g => g.m === k)) || s.profiles.some(p => p.segs.some(g => g.m === k));
      snapshot(); delete s.modes[k];
      const fix = segs => merge(segs.map(g => g.m === k ? { ...g, m:"off" } : g));
      s.days = s.days.map(fix); s.profiles.forEach(p => { p.segs = fix(p.segs); });
      edit(); toastUndo(used ? `Deleted ${name}; its periods${rooms.length ? `, also in ${rooms.join(", ")},` : ""} are now Off once saved` : `Deleted ${name}`);
    },
    seg: (b, e) => {
      const d = rk(b.dataset.day), i = +b.dataset.i, at = e.detail ? minAt(b.parentNode, e.clientX) : null, x = e.detail ? e.clientX : null;
      clearTimeout(U.clickT); if (e.detail > 1) return;
      U.clickT = setTimeout(() => segMenu(d, i, at, x), e.detail ? 240 : 0);
    },
    profile: b => { closePop(); profileMenu(b, +b.dataset.day); },
    copy: b => { closePop(); copyMenu(b, +b.dataset.day); },
    close: () => closePop(),
    setmode: b => { const d = rk(U.pop.dataset.d), i = +U.pop.dataset.i; mutate(d, () => { segsOf(d)[i].m = b.dataset.m; setSegs(d, merge(segsOf(d))); }); closePop(); edit(); },
    newmode: () => newModeForm(),
    join: b => { const d = rk(U.pop.dataset.d), i = +U.pop.dataset.i; join(d, i, b.dataset.keep); closePop(); edit(); flash([d]); },
    split: b => { const d = rk(U.pop.dataset.d), i = +U.pop.dataset.i; mutate(d, () => splitAt(d, i, +b.dataset.t)); closePop(); edit(); },
    remove: () => { const d = rk(U.pop.dataset.d), i = +U.pop.dataset.i; mutate(d, () => { const segs = segsOf(d); if (i === 0) segs[1].s = 0; segs.splice(i, 1); setSegs(d, merge(segs)); }); closePop(); edit(); },
    apply: b => { const d = +U.pop.dataset.d, p = sc().profiles[+b.dataset.p]; snapshot(); sc().days[d] = clone(p.segs); closePop(); edit(); flash([d]); toastUndo(`${SCH_DAYS[d]} now uses ${p.name}`); },
    q: b => { const q = b.dataset.q; U.pop.querySelectorAll("input:not([disabled])").forEach(c => { const i = +c.value; c.checked = q === "all" || (q === "wd" && i < 5) || (q === "we" && i > 4); }); cpCount(); },
    docopy: () => { const d = +U.pop.dataset.d, to = [...U.pop.querySelectorAll("input:checked")].map(c => +c.value); snapshot(); to.forEach(i => { sc().days[i] = clone(sc().days[d]); }); closePop(); edit(); flash(to); toastUndo(`Copied ${SCH_DAYS[d]} to ${to.length} day${to.length > 1 ? "s" : ""}`); },
    undo: () => { if (U.undo) { const d = draftOf(); d.schedule = U.undo; if (S.view === "settings") d.copyOverrides = U.undoCopy; U.undo = null; edit(); } $("#schToast")?.remove(); },
    "cal-mode": b => { U.tapMode = b.dataset.m; ov(`.segc [data-m="${U.tapMode}"]`); },
    "cal-prev": () => { if (--U.calM < 0) { U.calM = 11; U.calY--; } ov('[data-sa="cal-prev"]:not([disabled])'); },
    "ov-reset": () => replaceOverrides("general"),
    "ov-copyall": () => {
      const n = coming(sc().overrides).length, rooms = ownCalendars();
      snapshot(); S.sdraft.copyOverrides = true; edit();
      toastUndo(`Save to copy ${n} override${n === 1 ? "" : "s"} to ${rooms.join(", ")}`);
    },
    "ov-clearall": () => {
      const n = coming(sc().overrides).length; if (!n) return;
      snapshot(); sc().overrides = [];
      U.pick = new Set(); U.anchor = null; U.ovLabel = ""; edit(); toastUndo(`Cleared ${n} override${n > 1 ? "s" : ""}`);
    },
    "cal-next": () => { if (++U.calM > 11) { U.calM = 0; U.calY++; } ov(); },
    "cal-today": () => { U.calY = null; ov(); },
    "cal-day": (b, e) => {
      // Shift = range, Ctrl/⌘ = separate days, plain = one day; the Tap switch does the same on touch.
      const n = +b.dataset.n, mode = e.ctrlKey || e.metaKey ? "several" : e.shiftKey ? "range" : U.tapMode;
      if (mode === "range") {
        const r = runs();
        if (!U.pick.size) { U.pick = new Set([n]); U.anchor = n; }
        else if (r.length === 1) setRange(Math.min(r[0][0], n), Math.max(r[0][1], n), false);
        else setRange(U.anchor ?? n, n, true);
      }
      else if (mode === "several") { U.pick.has(n) ? U.pick.delete(n) : U.pick.add(n); U.anchor = n; }
      else if (U.pick.size === 1 && U.pick.has(n)) { U.pick = new Set(); U.anchor = null; }
      else { U.pick = new Set([n]); U.anchor = n; }
      const ex = exactOv(); if (ex >= 0) { U.ovP = sc().overrides[ex].p; U.ovLabel = sc().overrides[ex].label || ""; }
      ov(`.cd[data-n="${n}"]`);
    },
    "cal-wd": (b, e) => {
      const w = +b.dataset.w, first = +b.dataset.first, len = +b.dataset.len, t = today(), ds = [];
      for (let n = first; n < first + len; n++) if (wdOf(n) === w && n >= t) ds.push(n);
      const all = ds.length && ds.every(n => U.pick.has(n));
      if (!(U.tapMode === "several" || e.ctrlKey || e.metaKey || e.shiftKey)) U.pick = new Set();
      ds.forEach(n => all ? U.pick.delete(n) : U.pick.add(n)); U.anchor = ds[0] ?? U.anchor; ov(`.wd[data-w="${w}"][data-first="${first}"]`);
    },
    pdel: b => {
      const pi = +b.dataset.p; if (sc().profiles[pi]?.locked) return;
      closePop();
      if (usage(pi).replace) deleteMenu(b, pi); else removeProfile(pi, null);
    },
    "pdel-ok": () => { const pi = +U.pop.dataset.p, to = +U.pop.querySelector("#sch-prep").value; removeProfile(pi, to); },
    "ov-pick": b => { U.ovP = +b.dataset.p; ov(`.plist [data-p="${U.ovP}"]`); },
    "ov-clear": () => { U.pick = new Set(); U.anchor = null; U.ovLabel = ""; ov(); },
    "ov-sel": b => {
      const o = sc().overrides[+b.dataset.k], a = keyDn(o.from), z = keyDn(o.to);
      U.pick = new Set(); for (let n = a; n <= z; n++) U.pick.add(n);
      U.anchor = a; U.ovP = o.p; U.ovLabel = o.label || ""; U.calY = dnDate(a).getUTCFullYear(); U.calM = dnDate(a).getUTCMonth(); ov();
    },
    "ov-add": () => {
      snapshot(); const upd = exactOv() >= 0, r = runs(), txt = selTitle();
      r.forEach(([x, y]) => setOverride(x, y, U.ovP, U.ovLabel.trim()));
      U.pick = new Set(); U.anchor = null; U.ovLabel = ""; edit();
      toastUndo(r.length > 1 ? `Added ${r.length} overrides (${txt})` : `${upd ? "Updated" : "Added"} override ${txt}`);
    },
    "ov-del": b => {
      snapshot(); const k = +b.dataset.k, o = sc().overrides[k], a = keyDn(o.from), z = keyDn(o.to);
      sc().overrides.splice(k, 1);
      const r = runs(); if (r.length === 1 && r[0][0] === a && r[0][1] === z) { U.pick = new Set(); U.anchor = null; U.ovLabel = ""; }
      edit(); toastUndo(`Removed override ${rangeTxt(a, z)}`);
    },
  };

  /* --- dragging: the handle captures the pointer; only its two neighbouring periods update in place --- */
  function setSwitch(d, i, t){
    const segs = segsOf(d), lo = segs[i - 1].s + 15, hi = ends(segs, i) - 15;
    segs[i].s = Math.max(lo, Math.min(hi, snap(t))); return segs[i].s;
  }
  function paintSwitch(d, i){
    const segs = segsOf(d), tl = $(`.sch .tl[data-day="${d}"]`);
    for (const k of [i - 1, i]) { const el = tl.querySelector(`.sg[data-i="${k}"]`); el.style.left = pct(segs[k].s) + "%"; el.style.width = pct(ends(segs, k) - segs[k].s) + "%"; fitOne(el.firstElementChild); }
    const h = tl.querySelector(`.hdl[data-i="${i}"]`); h.style.left = pct(segs[i].s) + "%"; h.firstElementChild.textContent = hm(segs[i].s);
  }
  function endDrag(e){
    if (!U.drag || e.pointerId !== U.drag.id) return;
    const { d, i, h, moved, before, touch } = U.drag; U.drag = null; h.classList.remove("drag");
    if (moved) { follow(d, before); U.justDragged = true; setTimeout(() => { U.justDragged = false; }, touch ? 400 : 0); redrawAfterMove(d, i, !touch); }
  }

  /* --- events, delegated from the shadow root once --- */
  const inSch = t => t && t.closest && t.closest(".sch,.schp");
  root.addEventListener("click", e => {
    if (U.justDragged) { U.justDragged = false; return; }
    if (!sc()) return;
    const b = e.target.closest("[data-sa]");
    if (U.pop && !U.pop.contains(e.target) && !(b && ["seg","profile","copy","pdel"].includes(b.dataset.sa))) { closePop(); if (!b) return; }
    if (!b || b.disabled || !inSch(b)) return;
    const fn = A[b.dataset.sa]; if (fn) { e.preventDefault(); fn(b, e); }
  });
  root.addEventListener("dblclick", e => {
    const h = e.target.closest(".sch .hdl");
    if (h && sc()) { e.preventDefault(); closePop(); joinMenu(rk(h.dataset.day), +h.dataset.i); return; }
    const s = e.target.closest(".sch .sg"); if (!s || !s.dataset.day || !sc()) return;
    clearTimeout(U.clickT); closePop();
    const d = rk(s.dataset.day);
    if (mutate(d, () => splitAt(d, +s.dataset.i, minAt(s.parentNode, e.clientX)))) { edit(); flash([d]); }
  });
  root.addEventListener("input", e => {
    const x = e.target.dataset?.sx; if (!x || !sc()) return;
    if (x === "color") { sc().modes[e.target.dataset.k].color = e.target.value; e.target.closest(".smode").style.setProperty("--c", e.target.value); hold(() => { renderRows(); renderOv(); saveUi(); }); }
    if (x === "ovlabel") U.ovLabel = e.target.value;
    // A profile name field grows with its name.
    if (x === "pname") e.target.style.setProperty("--n", e.target.value.length);
  });
  root.addEventListener("change", e => {
    const x = e.target.dataset?.sx; if (!x || !sc()) return;
    if (x === "color") edit();
    if (x === "name") { const v = e.target.value.trim(); if (v) sc().modes[e.target.dataset.k].name = v; edit(); }
    if (x === "pname") {
      const pi = +e.target.dataset.p, v = e.target.value.trim();
      if (v && !sc().profiles.some((p, i) => i !== pi && p.name.toLowerCase() === v.toLowerCase())) sc().profiles[pi].name = v;
      else toastUndo(v ? `There is already a profile called ${v}` : "A profile needs a name");
      edit();
    }
    if (x === "fan") { sc().modes[e.target.dataset.k].fan = e.target.value || null; edit(); }
    if (x === "light") { sc().modes[e.target.dataset.k].light = e.target.value || null; edit(); }
    if (x === "presence") { sc().modes[e.target.dataset.k].presence = e.target.checked; edit(); }
    if (x === "cp" && U.pop) cpCount();
    if (x === "ovcopy" && e.target.value) replaceOverrides(e.target.value);
  });
  root.addEventListener("submit", e => {
    if (!inSch(e.target)) return;
    if (e.target.id === "sch-addprof") { e.preventDefault(); addProfile(); return; }
    if (!U.pop) return;
    e.preventDefault();
    const d = rk(U.pop.dataset.d);
    if (e.target.id === "sch-saveform") {
      const name = U.pop.querySelector("#sch-pname").value.trim(); if (!name) return;
      const P = sc().profiles, ex = P.find(p => p.name.toLowerCase() === name.toLowerCase());
      if (ex?.locked) { toastUndo(`${ex.name} can't be changed; pick another name`); return; }
      if (!ex && unlocked() >= 30) return;
      const profile = ex ? { ...clone(ex), segs:clone(sc().days[d]) } : { id:newProfileId(), name, segs:clone(sc().days[d]) };
      // On a thermostat, the profile goes to the central profiles in Settings at once.
      if (S.view !== "settings") { closePop(); saveSharedProfile(profile); return; }
      snapshot();
      if (ex) ex.segs = profile.segs; else P.push(profile);
      closePop(); edit(); toastUndo(ex ? `Updated profile ${name}` : `Saved ${SCH_DAYS[d]} as ${name}`);
    }
    if (e.target.id === "sch-nfform") {
      const name = U.pop.querySelector("#sch-nfname").value.trim(); if (!name) return;
      const temp = Math.min(35, Math.max(5, Math.round((Number(U.pop.querySelector("#sch-nftemp").value) || 20) * 2) / 2));
      const id = "m" + Date.now().toString(36), i = +U.pop.dataset.i;
      if (Object.values(sc().modes).some(m => m.name.toLowerCase() === name.toLowerCase())) { toastUndo(`There is already a temperature called ${name}`); return; }
      const mode = { name, temp, color:U.pop.querySelector("#sch-nfcol").value, fan:null, light:null, presence:true };
      const use = () => { mutate(d, () => { segsOf(d)[i].m = id; setSegs(d, merge(segsOf(d))); }); edit(); };
      closePop();
      // On a thermostat, the temperature goes to the central ones in Settings at once.
      if (S.view !== "settings") { saveSharedMode(id, mode).then(ok => { if (ok && sc()?.modes[id]) use(); }); return; }
      sc().modes[id] = mode; use(); toastUndo(`Added ${name} (${temp.toFixed(1)} °C)`);
    }
  });
  root.addEventListener("keydown", e => {
    const h = e.target.closest && e.target.closest(".sch .hdl");
    if (h && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); closePop(); joinMenu(rk(h.dataset.day), +h.dataset.i); return; }
    if (h && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault(); const d = rk(h.dataset.day), i = +h.dataset.i;
      mutate(d, () => setSwitch(d, i, segsOf(d)[i].s + (e.key === "ArrowLeft" ? -15 : 15)));
      redrawAfterMove(d, i, true);
    }
  });
  root.addEventListener("pointerdown", e => {
    const h = e.target.closest && e.target.closest(".sch .hdl"); if (!h || e.button > 0 || !sc()) return;
    e.preventDefault(); closePop();
    const d = rk(h.dataset.day), i = +h.dataset.i, bar = h.parentNode.querySelector(".bar");
    U.drag = { d, i, h, bar, grab:minAt(bar, e.clientX) - segsOf(d)[i].s, id:e.pointerId, moved:false, touch:e.pointerType === "touch", before:isProf(d) ? clone(segsOf(d)) : null };
    h.setPointerCapture(e.pointerId); h.classList.add("drag"); if (!U.drag.touch) h.focus({ preventScroll:true });
  });
  root.addEventListener("pointermove", e => {
    if (U.drag && e.pointerId === U.drag.id) {
      const g = U.drag, prev = segsOf(g.d)[g.i].s;
      if (setSwitch(g.d, g.i, minAt(g.bar, e.clientX) - g.grab) !== prev) { g.moved = true; paintSwitch(g.d, g.i); }
      return;
    }
    if (!U.el) return;
    const bar = e.target.closest && e.target.closest(".sch .bar");
    root.querySelectorAll(".sch .hov:not([hidden])").forEach(x => { if (!bar || x.parentNode !== bar.parentNode) x.hidden = true; });
    if (!bar || e.pointerType === "touch") return;
    const hov = bar.parentNode.querySelector(".hov"), t = snap(minAt(bar, e.clientX));
    hov.hidden = false; hov.style.left = pct(t) + "%"; hov.firstElementChild.textContent = hm(t);
  });
  root.addEventListener("pointerup", endDrag);
  root.addEventListener("pointercancel", endDrag);
  root.addEventListener("lostpointercapture", endDrag, true);
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => fit()) : null;

  return {
    html,
    ovHtml,
    profilesHtml,
    // Called after the Settings screen is (re)drawn.
    mounted(){
      // A full redraw follows a load, save or discard, so an older undo no longer applies.
      closePop(); U.undo = null; $("#schToast")?.remove();
      // Another schedule (Settings or another thermostat): start with a clean selection.
      const ctx = S.view === "settings" ? "settings" : S.sel;
      if (U.ctx !== ctx) { U.ctx = ctx; U.pick = new Set(); U.anchor = null; U.ovLabel = ""; U.calY = null; U.sel = null; }
      U.el = $("#sch"); if (!U.el || !sc()) return;
      if (ro) { ro.disconnect(); ro.observe(U.el); for (const id of ["#sch-ov", "#sch-prof"]) { const x = $(id); if (x) ro.observe(x); } }
      renderAll();
    },
    closePop: () => closePop(),
    busy: () => !!(U.pop || U.drag),
    onScroll: () => { if (U.pop) closePop(); },
  };
})();

/* ---------- rendering ---------- */
/* ---------- iFeel remotes: the Settings tab that lists, imports and learns them ---------- */
// What it shows is in R; it is drawn with the rest of the Settings screen. Its actions are `actions`
// (r-*, learn-*), its fields are bound as r.d (a remote's draft), r.l (learning) and r.c (a command).
const ifr = (() => {
  // view: { kind:"remote", id } | { kind:"import" } | { kind:"learn" } | null (the list)
  const R = { view:null, draft:null, learn:null, form:{}, cmd:{} };
  const D = () => ifeelData(), remote = ifeelRemote, usable = ifeelUsable;
  const usersOf = id => S.data.thermostats.filter(t => t.options.ifeel_enabled === true && t.options.ifeel_remote === id);
  const val = v => v == null || String(v).trim() === "" ? null : num(v);
  const btn = (act, label, { icon = "", cls = "", data = "", off = false } = {}) => `<button type="button" class="btn${cls ? " " + cls : ""}" data-act="${act}"${data}${off ? " disabled" : ""}>${icon ? svg(P[icon]) : ""}${label}</button>`;
  const numberField = (id, bind, key, value, o, label) => spin(`<input class="in" id="${id}" type="number" inputmode="decimal" data-bind="${bind}" data-key="${key}" min="${o.min}" max="${o.max}" step="${o.step}" data-def="${o.def}" value="${esc(value)}">`, esc(label));
  const field = (id, label, control, hint = "") => `<div class="field"><label class="l" for="${id}">${label}</label>${control}${hint ? `<p class="hint">${hint}</p>` : ""}</div>`;
  const select = (id, bind, key, options, value, empty = "") => `<select class="in" id="${id}" data-bind="${bind}" data-key="${key}">${empty ? `<option value="">${esc(empty)}</option>` : ""}${options.map(([v, l]) => `<option value="${esc(v)}"${v === value ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
  const nameField = (id, bind, value, label, hint, ph = "") => field(id, label, `<input class="in" id="${id}" data-bind="${bind}" data-key="name" value="${esc(value)}" maxlength="100" autocomplete="off"${ph ? ` placeholder="${ph}"` : ""}>`, hint);
  const dataField = (rows, hint, ph = "") => field("r-data", "Remote data", `<textarea class="in mono" id="r-data" data-bind="r.d" data-key="data" rows="${rows}" spellcheck="false"${ph ? ` placeholder='${ph}'` : ""}>${esc(R.draft.data)}</textarea>`, hint);
  const sect = (title, sub = "") => `<div class="sechead"><h3>${title}</h3>${sub ? `<span class="rsub">${sub}</span>` : ""}</div>`;
  const head = (title, sub, actions = "") => `<div class="subpage"><button type="button" class="iconbtn" data-act="r-list" aria-label="Back to the remotes" title="Back to the remotes">${svg(P.back)}</button><div><h3 id="r-title" tabindex="-1">${esc(title)}</h3><p>${esc(sub)}</p></div>${actions}</div>`;
  const empty = (icon, title, text) => `<div class="empty"><div class="ill">${svg(P[icon])}</div><h3>${title}</h3><p>${text}</p></div>`;

  /* ---- the list ---- */
  function listHtml(){
    const d = D();
    const row = (act, id, icon, name, sub, warn = false) => `<li><button type="button" class="rrow" data-act="${act}" data-id="${esc(id)}"><span class="ico">${svg(P[icon])}</span><span class="rtxt"><span class="rname">${esc(name)}</span><span class="rsub${warn ? " bad" : ""}">${esc(sub)}</span></span>${svg(P.chev, "chev")}</button></li>`;
    const about = r => { const n = usersOf(r.id).length; return r.error ? "Can\u2019t be used" : `${r.built_in ? "Built in" : "Learned"} · ${!usable(r) ? "command only" : n ? `used by ${n} thermostat${n > 1 ? "s" : ""}` : "not used"}`; };
    return `<p class="hint lead">How an A/C&rsquo;s own remote tells it the room temperature. Choose one for each room on its thermostat&rsquo;s iFeel tab.</p>`
      + (d.learning ? `<ul class="rows" role="list">${row("r-learn", "", "signal", "Learning a remote", learnSub())}</ul>` : "")
      + `<ul class="rows" role="list">${d.remotes.map(r => row("r-open", r.id, "remote", r.name, about(r), !!r.error)).join("")}</ul>
      <div class="btns">${d.learning ? "" : btn("r-learn", "Learn a remote", { icon:"plus", cls:"tonal" })}${btn("r-import", "Import a remote")}</div>`;
  }
  const learnSub = () => {
    const l = R.learn;
    return !l?.step ? "Continue" : l.problem ? "Needs attention" : l.needed ? `${STEPS[stepAt(l.step)]}: ${l.total - l.needed} of ${l.total}` : l.step === "done" ? "Ready to save" : STEPS[stepAt(l.step)];
  };

  /* ---- one remote ---- */
  const rangeText = p => p.temperatures ? `Only ${p.temperatures.map(deg).join(", ")}` : `${p.minimum} to ${p.maximum} °C, in steps of ${p.step} °C`;
  function remoteHtml(){
    const r = remote(R.view.id), users = usersOf(r.id);
    const sends = r.reports ? esc(rangeText(r)) : r.needs_settings ? "Sent together with all settings<small>the mode, set temperature and fan speed come from the room&rsquo;s A/C</small>" : "Not learned<small>so it can&rsquo;t be used for iFeel</small>";
    const facts = `<div class="card"><dl class="facts"><dt>Room temperature</dt><dd>${sends}</dd>${r.reports ? `<dt>Message</dt><dd>${r.bits} bits${r.checks ? `, with ${r.checks === 1 ? "a checksum" : r.checks + " checksums"}` : ""}</dd>` : ""}
      ${r.command ? commandFacts(r.command) : ""}<dt>Used by</dt><dd>${users.length ? users.map(t => `<button type="button" class="link" data-act="r-room" data-id="${esc(t.entry_id)}">${esc(t.title)}</button>`).join(", ") : `No thermostat yet${usable(r) ? "<small>choose it on a thermostat&rsquo;s iFeel tab</small>" : ""}`}</dd></dl></div>`;
    return head(r.name, r.built_in ? "Built in" : "Learned remote", r.built_in ? "" : btn("r-ask-delete", "Delete", { icon:"trash", cls:"danger" }))
      + (r.error ? ifeelNote(`<b>This remote can&rsquo;t be used.</b> ${esc(r.error)}`, true) : sect("What it sends") + facts + (r.command && !r.built_in ? sect("Send a command", "by hand") + `<div class="card">${commandForm(r.command, "r-send")}</div>` : ""))
      + (r.built_in ? "" : sect("Name and data") + `<div class="card">${nameField("r-name", "r.d", R.draft.name, "Name", "")}${dataField(5, "Copy it to use this remote in another Home Assistant.")}
        <div class="btns"><button type="button" class="btn primary" id="r-save" data-act="r-save">Save the remote</button>${btn("r-copy", "Copy the data", { icon:"copy", data:' data-from="r-data"' })}</div></div>`);
  }
  const importHtml = () => head("Import a remote", "One that was learned in another Home Assistant")
    + `<div class="card">${dataField(7, "Paste what &ldquo;Copy the data&rdquo; gave you on the remote&rsquo;s page there.", '{"format": 1, …}')}${nameField("r-name", "r.d", R.draft.name, "Name (optional)", "Empty: the name in the data.")}
      <div class="btns"><button type="button" class="btn primary" id="r-go" data-act="r-do-import">Import</button>${btn("r-list", "Cancel", { cls:"ghost" })}</div></div>`;
  const remoteDraft = r => ({ name:r?.name || "", data:r?.data ? JSON.stringify(r.data) : "" });
  // The unsaved changes of a learned remote, as the request's body, or null.
  function changes(){
    const r = R.view?.kind === "remote" && remote(R.view.id); if (!r || r.built_in || !R.draft) return null;
    const was = remoteDraft(r), out = {};
    if (R.draft.name.trim() !== was.name) out.name = R.draft.name.trim();
    if (R.draft.data !== was.data) out.data = R.draft.data;
    return Object.keys(out).length ? out : null;
  }

  /* ---- a remote's full command ---- */
  const names = (map, keys) => keys.map(k => map[k] || k).join(", ");
  // What the remote sends, as one line.
  const readText = (r, c) => [REMOTE_MODES[r.mode] || r.mode, r.set === null ? "" : deg(r.set), `fan ${(REMOTE_FANS[r.fan] || r.fan).toLowerCase()}`, c?.ifeel ? `iFeel ${r.ifeel ? "on" : "off"}` : "", r.room === null ? "" : `room ${deg(r.room)}`].filter(Boolean).join(" · ");
  function commandFacts(c){
    const t = c.temperatures, where = what => { const w = c.fields.filter(f => f.what === what).map(f => f.where).join("; "); return w ? `<small>${esc(w)}</small>` : ""; };
    const even = t.length > 2 && t.every((x, i) => !i || x - t[i - 1] === t[1] - t[0]);
    const sums = c.fields.filter(f => f.what === "checksum").length, mixed = c.fields.filter(f => f.what.includes("+"));
    return `<dt>Set temperature</dt><dd>${even ? `${t[0]} to ${deg(t.at(-1))}` : esc(t.map(deg).join(", "))}${where("set")}</dd>
      <dt>iFeel</dt><dd>${c.ifeel ? `On and off${where("ifeel")}` : "Not known"}</dd>
      ${c.room ? `<dt>Room temperature</dt><dd>A part of the command<small>only while iFeel is on</small>${where("room")}</dd>` : ""}
      <dt>Mode</dt><dd>${esc(names(REMOTE_MODES, c.modes))}${where("mode")}</dd><dt>Fan</dt><dd>${esc(names(REMOTE_FANS, c.fans))}${where("fan")}</dd>
      ${sums ? `<dt>${sums > 1 ? "Checksums" : "Checksum"}</dt><dd>${sums}${where("checksum")}</dd>` : ""}
      ${mixed.length ? `<dt>Depends on more than one</dt><dd>${mixed.map(f => `${esc(f.what.split("+").join(" and "))}<small>${esc(f.where)}</small>`).join("")}</dd>` : ""}
      ${Object.entries(c.some_fans || {}).map(([m, fans]) => `<dt>${esc(REMOTE_MODES[m] || m)}</dt><dd>Only with fan ${esc(names(REMOTE_FANS, fans).toLowerCase())}<small>other fan speeds aren&rsquo;t known in this mode</small></dd>`).join("")}
      <dt>Whole command</dt><dd>${c.bits} bits in ${c.parts} part${c.parts > 1 ? "s" : ""}<small>${c.unknown} never changed: what they mean isn&rsquo;t known</small></dd>`;
  }
  // Send the full command: in the last learning step and on the remote's page.
  function commandForm(c, act){
    const f = R.cmd, em = D().emitters, pick = (key, label, options, value, hint = "") => field(`rc-${key}`, label, select(`rc-${key}`, "r.c", key, options, f[key] || value), hint);
    return `${pick("emitter", "IR emitter", em.map(e => [e.entity_id, e.name]), em[0]?.entity_id, em.length ? "" : "Home Assistant has no infrared emitter yet.")}
      <div class="grid2">${pick("mode", "Mode", c.modes.map(k => [k, REMOTE_MODES[k] || k]), c.modes[0])}${pick("fan", "Fan speed", c.fans.map(k => [k, REMOTE_FANS[k] || k]), c.fans[0])}
      ${field("rc-set", "Set temperature", numberField("rc-set", "r.c", "set", f.set ?? (c.temperatures.includes(22) ? 22 : c.temperatures[0]), REMOTE_SET, "set temperature to send"))}${c.ifeel ? pick("ifeel", "iFeel", [["off", "Off"], ["on", "On"]], "off") : ""}
      ${c.room ? field("rc-room", "Room temperature", numberField("rc-room", "r.c", "room", f.room ?? "22", { ...IFEEL_TEMP, step:1 }, "room temperature to send"), "Only used with iFeel on.") : ""}</div>
      ${btn(act, "Send the command", { off:!em.length })}<p class="hint">This changes everything above in the A/C at once.</p>`;
  }
  const commandBody = () => { const v = k => $("#rc-" + k)?.value; return { emitter:v("emitter"), mode:v("mode"), fan:v("fan"), set:val(v("set")), ifeel:v("ifeel") === "on", ...($("#rc-room") ? { room:val(v("room")) } : {}) }; };

  /* ---- learning ---- */
  const STEPS = ["Prepare", "Set temperature", "iFeel", "Room", "Mode and fan", "Save"];
  const stepAt = step => ({ set:1, ifeel:2, room:3, options:4, done:5 }[step] ?? 0);
  const stepper = at => `<ol class="steps" aria-label="Steps">${STEPS.map((s, i) => `<li data-st="${i < at ? "done" : i === at ? "now" : ""}"${i === at ? ' aria-current="step"' : ""}><i>${i < at ? svg(P.check) : i + 1}</i>${s}</li>`).join("")}</ol>`;
  const optionField = (key, label, map, value, empty = "") => field(`rl-${key}`, label, select(`rl-${key}`, "r.l", key, Object.entries(map), value, empty));
  // The numbers to start with: what the remote showed last, one step further the same way.
  function defaults(){
    const l = R.learn, f = R.form; if (!l?.step) return;
    const sets = l.presses.filter(p => p.set !== null).map(p => p.set), down = sets.length > 1 && sets.at(-1) < sets.at(-2);
    f.set = l.problem === "range" ? String(l.wanted_set) : l.shown.set === null ? "" : String(Math.min(REMOTE_SET.max, Math.max(REMOTE_SET.min, l.shown.set + (down ? -1 : 1))));
    f.room = l.step === "ifeel" && l.shown.room !== null ? String(l.shown.room) : "";
    f.mode = l.shown.mode; f.fan = l.shown.fan;
  }
  const go = (step, label, cls = "") => btn("learn-go", label, { cls, data:` data-step="${step}"` });
  const does = (what, label, cls = "") => btn("learn-do", label, { cls, data:` data-do="${what}"` });
  const PROBLEMS = {
    no_rule: l => `<b>The set temperature wasn&rsquo;t found.</b> These presses don&rsquo;t show how it is sent. ${l.suspect ? "The marked one seems wrong: remove it and press again." : "Often one was entered a degree off: remove it and press again, or add another."} Without a rule you can capture <b>every</b> set temperature and use only those.`,
    range: l => `<b>One more press, please: ${deg(l.wanted_set)}.</b> The set temperature is found, but only from ${l.command.temperatures[0]} to ${deg(l.command.temperatures.at(-1))}. Press temperature ${l.wanted_set > l.command.temperatures[0] ? "up" : "down"} until the remote shows <b>${deg(l.wanted_set)}</b>, then keep that press. The presses on the way don&rsquo;t matter.`,
    no_fit: l => `<b>These presses don&rsquo;t go with the earlier ones.</b> ${l.suspect ? "The marked one seems wrong: remove it and press again." : "Was the mode, fan or swing changed, or a temperature entered wrong? Remove it and press again."}`,
    no_ifeel: () => "<b>iFeel makes no difference.</b> The remote sends exactly the same as with iFeel off. Check that it is on, remove these presses and do them again.",
    same_set: () => "<b>The room temperature was found.</b> But the set temperature was the same every time. Press temperature up or down once more, to check that they are sent separately.",
    inside: l => `<b>The room temperature isn&rsquo;t sent on its own.</b> Your presses are fine${l.room_inside == null ? "" : `, and it was found: <b>${deg(l.room_inside)}</b>`}. But it is a part of the full command, so every report would also set the A/C&rsquo;s mode, temperature and fan. Go on without it and keep the command.`,
    not_found: () => "<b>The room temperature wasn&rsquo;t found.</b> Perhaps one was entered a degree off, or the remote sends it only now and then. Remove a wrong one, or capture more.",
  };
  function pressChips(l){
    const own = l.presses.filter(p => p.step === l.step);
    const text = p => l.step === "options" ? `${REMOTE_MODES[p.mode] || p.mode} · ${(REMOTE_FANS[p.fan] || p.fan).toLowerCase()}` : deg(p.set);
    return own.length || l.needed ? `<div class="chips">${own.map(p => `<span class="chip tchip"${p.id === l.suspect ? " data-bad" : ""}>${esc(text(p))}<button type="button" class="cx" data-act="learn-forget" data-id="${p.id}" aria-label="Remove ${esc(text(p))}">${svg(P.x)}</button></span>`).join("")}${`<span class="chip ghostchip">?</span>`.repeat(l.needed)}</div>` : "";
  }
  const decoded = c => sect("What was decoded") + `<div class="card"><dl class="facts">${commandFacts(c)}</dl></div>`;
  function prepareHtml(){
    const d = D(), f = R.form;
    if (!d.receivers.length) return empty("signal", "No infrared receiver", "Home Assistant has none yet. A Shelly IR Controller is one: turn on raw IR receiving in its settings.");
    return `<div class="card"><p class="leadp">You need the A/C&rsquo;s own remote. You don&rsquo;t need the A/C yet.</p>
      <ul class="bul"><li>If the remote shows °F, <b>set it to °C</b> while learning, because the temperatures are entered in °C.</li><li>Then you press temperature up 5 times, and enter the temperature the remote shows.</li><li>After that you do the same with <b>iFeel</b> (or <b>Follow me</b>, <b>I sense</b>) on. You can skip that.</li>
        <li>You may leave this page and come back: learning goes on for up to 2 hours.</li></ul>
      ${field("rl-receiver", "IR receiver", select("rl-receiver", "r.l", "receiver", d.receivers.map(e => [e.entity_id, e.name]), f.receiver || d.receivers[0].entity_id), "You point the remote at this one.")}
      <div class="grid2">${optionField("mode", "Mode on the remote now", REMOTE_MODES, f.mode || "", "Choose")}${optionField("fan", "Fan speed on the remote now", REMOTE_FANS, f.fan || "", "Choose")}</div>
      <p class="hint" style="margin:0 0 14px">Leave the mode and fan alone until step 5.</p>
      <button type="button" class="btn primary" id="rl-go" data-act="learn-start">Start</button></div>`;
  }
  function learnHtml(){
    const l = R.learn, f = R.form, d = D();
    const top = head("Learn a remote", "Press its buttons, one step at a time", l?.step ? btn("learn-ask-end", "End learning", { icon:"x", cls:"danger" }) : "") + stepper(stepAt(l?.step));
    if (!l?.step) return top + prepareHtml();
    const bad = l.problem ? ifeelNote(PROBLEMS[l.problem](l), true) : "";
    const setField = () => field("rl-set", "Set temperature on the remote", numberField("rl-set", "r.l", "set", f.set ?? "", REMOTE_SET, "set temperature"));
    const roomField = () => field("rl-room", "Room temperature on the remote", numberField("rl-room", "r.l", "room", f.room ?? "", IFEEL_TEMP, "room temperature"), "Optional. It helps with remotes that are hard to decode.");
    // Both temperatures are read from the signal where that is possible.
    const unread = `${l.reads_set ? "" : setField()}<details class="extra"${val(f.room) === null ? "" : " open"}><summary>My remote shows the room temperature</summary>${roomField()}</details>`;
    const more = l.problem === "range" ? does("accept_range", `Go on with ${l.command.temperatures[0]} to ${deg(l.command.temperatures.at(-1))} only`)
      : (l.can_use_table ? does("use_table", "Use only the captured temperatures") : "")
      + (["no_rule", "no_fit", "no_ifeel"].includes(l.problem) ? does("skip_command", "Skip the command, learn only the room temperature") : "")
      + (l.problem && l.problem !== "same_set" ? btn("learn-captures", "Show the captured data") : "");
    const skip = l.can_skip_report ? does("skip_report", l.problem === "inside" ? "Go on without it" : l.step === "ifeel" ? "Skip iFeel and room temperature" : "Skip", l.problem === "inside" ? "primary" : "") : "";
    const keep = `<button type="button" class="btn primary" id="rl-go" data-act="learn-capture">Keep this press</button>`;
    // After going back, or when something went wrong, the presses there are can be looked at again.
    const again = l.problem !== "range" && !l.needed && l.step !== "options" && l.presses.some(p => p.step === l.step) ? does("analyze", l.problem ? "Look again" : "Continue") : "";
    const list = (title, hint) => { const c = pressChips(l); return c ? `<div class="card"><h4 class="subh">${title}</h4>${c}<p class="hint">${hint}</p></div>` : ""; };
    if (l.step === "set") return top + bad
      + list("Set temperatures, iFeel off", l.problem === "range" ? `Still missing: ${deg(l.wanted_set)}.` : l.needed ? `${l.needed} more to go, each different.` : "Enough. You can add more.")
      + `<div class="card"><ol class="todo"><li>Turn <b>iFeel off</b> on the remote and point it at the receiver.</li>
        <li>Press <b>temperature up or down</b> once. Start near 22 °C and go up one degree at a time.</li><li>Enter the <b>set</b> temperature it shows now.</li></ol>
        <div id="heard"></div>${setField()}<div class="btns">${keep}${again}${more}</div></div>`;
    if (l.step === "ifeel") return top + bad + list("With iFeel on", l.needed ? `${l.needed} more to go.` : "Enough. You can add more.")
      + `<div class="card"><ol class="todo"><li>Turn <b>iFeel on</b>, and leave it on.</li><li>Press <b>temperature up</b> once, then <b>Keep this press</b>. Do that 3 times.</li></ol>
        <div id="heard"></div>${unread}<div class="btns">${keep}${again}${more}${skip}${go("set", "Back", "ghost")}</div></div>`;
    if (l.step === "room" && l.problem === "inside") return top + bad + `<div class="btns">${skip}${more}${go("ifeel", "Back", "ghost")}</div>` + (l.command ? decoded(l.command) : "");
    if (l.step === "room") return top + bad + (l.problem ? list("Presses", "Remove one that went wrong.") : "")
      + `<div class="card"><p class="leadp">${l.presses.some(p => p.step === "room") && !l.problem ? "<b>Not found yet.</b> Warm the remote a little more and press again." : "Hold the remote in your hand for a few minutes, so that it gets warmer. Then press <b>temperature up or down</b> once."}</p>
        <div id="heard"></div>${unread}<div class="btns">${keep}${more}${skip}${go("ifeel", "Back", "ghost")}</div></div>`;
    const p = l.profile, c = l.command;
    if (l.step === "options") return top
      + ifeelNote(`<b>The command${p.reports ? " and the room temperature are" : " is"} decoded.</b> ${c.room ? "iFeel and the room temperature are a part of it. " : p.reports || l.shown.ifeel ? "" : "Turn <b>iFeel off</b> on the remote now. "}You can also teach the other modes and fan speeds. This is optional.`)
      + `<div class="btns">${go("done", "Go on", "primary")}${go(l.presses.some(x => x.step === "room") ? "room" : "ifeel", "Back", "ghost")}</div>`
      + (c.linked === false ? ifeelNote("<b>Not every combination is known yet.</b> Stay in one mode and go through <b>all</b> fan speeds, also those you captured in another mode.", true) : "")
      + list("Modes and fan speeds", "Those you skip stay unknown.")
      + `<div class="card"><ol class="todo"><li>Press <b>mode</b> or <b>fan</b> once. Go through all modes first, then through all fan speeds in one mode.</li><li>Choose what the remote shows now.</li></ol>
        <div id="heard"></div><div class="grid2">${optionField("mode", "Mode", REMOTE_MODES, f.mode)}${optionField("fan", "Fan speed", REMOTE_FANS, f.fan)}</div><div class="btns"><button type="button" class="btn" id="rl-go" data-act="learn-capture">Keep this press</button></div></div>`
      + sect("What was decoded") + `<div class="card"><dl class="facts">${commandFacts(c)}${c.room ? "" : `<dt>Room temperature</dt><dd>${p.reports ? `${esc(rangeText(p))}<small>sent on its own, ${p.bits} bits</small>` : "Skipped"}</dd>`}</dl></div>`;
    return top + ifeelNote(p.reports ? `<b>It works.</b> The room temperature is sent on its own. ${esc(rangeText(p))}.` : c?.room ? "<b>The command is decoded, with iFeel and the room temperature.</b> They are sent together. The mode, set temperature and fan speed are read from the room&rsquo;s A/C and sent along with each room temperature." : "<b>The command is decoded.</b> Without the room temperature this remote can&rsquo;t be used for iFeel. You can send its commands from its page.")
      + (c ? sect("Check", "press any button on the remote") + `<div class="card"><div id="heard"></div><p class="hint" style="margin:0">This should say what the remote shows.</p></div>` : "")
      + (p.reports ? sect("Try the room temperature", "optional") + `<div class="card">${field("rl-emitter", "IR emitter", select("rl-emitter", "r.l", "emitter", d.emitters.map(e => [e.entity_id, e.name]), f.emitter || d.emitters[0]?.entity_id, d.emitters.length ? "" : "No emitter"))}
        <label class="l" for="rl-try">Room temperature</label><div class="sendrow">${numberField("rl-try", "r.l", "try", f.try ?? "30", IFEEL_TEMP, "temperature to send")}${btn("learn-try", "Send", { off:!d.emitters.length })}</div>
        <p class="hint">With iFeel on in the A/C. While it heats, 30 °C should make it stop; while it cools, 18 °C should.</p></div>` : "")
      + (c ? sect("Try the full command", "optional") + `<div class="card">${commandForm(c, "learn-try-command")}</div>` : "")
      + sect("Save") + `<div class="card">${nameField("rl-name", "r.l", f.name || "", "Name", "Type a name to save the remote, for example the A/C&rsquo;s brand and model.", "TCL Elite")}<div class="btns"><button type="button" class="btn primary" id="rl-go" data-act="learn-save">Save the remote</button>${go(c ? "options" : "room", "Back", "ghost")}</div></div>`
      + (c ? decoded(c) : "");
  }
  // What the receiver hears, live.
  function heardHtml(l){
    const when = l.last_heard ? ifeelAgo(new Date(l.last_heard)).toLowerCase() : "", known = l.command && ["options", "done"].includes(l.step);
    const text = !l.heard ? "Listening. Nothing heard yet." : !l.readable ? `Heard ${l.heard} signal${l.heard > 1 ? "s" : ""}, but none can be read. Hold the remote closer and point it at the receiver.`
      : l.heard_set != null ? `Heard: set to <b>${deg(l.heard_set)}</b>.`
      : l.read ? `<b>${esc(readText(l.read, l.command))}</b>` : l.heard_skipped_ifeel ? "<b>iFeel is on.</b> You skipped iFeel, so this isn&rsquo;t a part of what was learned. Turn it off on the remote and press again." : known ? "Heard something that isn&rsquo;t known yet, such as a new mode or fan speed." : `Heard ${l.readable} signal${l.readable > 1 ? "s" : ""}, the last ${when}.`;
    return `<div class="heard" data-st="${l.readable && (l.read || !known || l.step === "options") ? "on" : l.heard ? "bad" : ""}"><i></i><span>${text}</span>${l.heard ? `<button type="button" class="link" data-act="learn-do" data-do="clear">Forget</button>` : ""}</div>`
      + (l.known ? ifeelNote(`This is already known: <b>${esc(l.known.name)}</b>, reporting ${deg(l.known.temperature)}. To send it room temperatures you don&rsquo;t need to learn this remote: choose it on the thermostat&rsquo;s iFeel tab.`) : "");
  }
  // Everything the step's button needs is there.
  function ready(l){
    const f = R.form;
    if (!l?.step) return !!(f.mode && f.fan);
    if (l.step === "done") return !!(f.name || "").trim();
    return !!l.readable && (l.step === "options" ? !!(f.mode && f.fan) : l.reads_set || val(f.set) !== null);
  }

  /* ---- what the Settings screen calls ---- */
  const html = () => ({ remote:remoteHtml, import:importHtml, learn:learnHtml })[R.view?.kind]?.() ?? listHtml();
  const open = () => S.view === "settings" && S.stab === "remotes";
  // Buttons and what is heard, without a redraw.
  function update(){
    const v = R.view; if (!v) return;
    if (v.kind === "import") { const b = $("#r-go"); if (b) b.disabled = S.busy || !R.draft.data.trim(); }
    if (v.kind === "remote") { const b = $("#r-save"), c = changes(); if (b) b.disabled = S.busy || !c || !R.draft.name.trim(); }
    if (v.kind === "learn") {
      const l = R.learn, h = $("#heard"), b = $("#rl-go");
      if (h && l) { const t = heardHtml(l); if (h._html !== t) { h.innerHTML = t; h._html = t; } }
      if (b) b.disabled = S.busy || !ready(l);
    }
  }
  function show(view){
    R.view = view; R.draft = remoteDraft(view?.kind === "remote" ? remote(view.id) : null); R.cmd = {}; S.error = null;
    render(); toTop(); $("#r-title")?.focus({ preventScroll:true });
  }
  // After the state was read again: leave a remote that is gone, and follow a session started elsewhere.
  async function loaded(keep){
    if (R.view?.kind === "remote") { const r = remote(R.view.id); if (!r) R.view = null; else if (!keep) R.draft = remoteDraft(r); }
    if (D().learning && !R.learn) { try { R.learn = await api("GET", IFEEL_API + "learn"); defaults(); } catch (_) { /* the next load tries again */ } }
    if (!D().learning) R.learn = null;
  }
  // Run a request with the buttons held; show its error on the page.
  async function run(fn){
    if (S.busy) return false;
    S.busy = true; S.error = null; update();
    let ok = true;
    try { await fn(); } catch (e) { S.error = errMsg(e); ok = false; }
    S.busy = false; render();
    if (!ok) toTop();
    return ok;
  }
  let polling = false;
  async function poll(){
    if (polling || S.busy || !open() || R.view?.kind !== "learn" || !R.learn?.step) return;
    polling = true;
    try {
      const l = await api("GET", IFEEL_API + "learn"), was = R.learn;
      if (!S.busy && R.view?.kind === "learn" && R.learn === was) {
        R.learn = l;
        if (!l.step) { R.learn = null; S.data.ifeel.learning = false; S.error = "The learning session has ended. Start again."; render(); }
        // Moved on in another window: draw the new step. Otherwise only what is heard.
        else if (["step", "problem", "suspect", "presses"].some(k => JSON.stringify(l[k]) !== JSON.stringify(was[k]))) { defaults(); render(); }
        else if (open()) update();
      }
    } catch (_) { /* offline for a moment: the next poll tries again */ }
    polling = false;
  }
  const learnDo = (action, body = {}) => run(async () => { R.learn = await api("POST", IFEEL_API + "learn/" + action, body); });
  // The same, when it changes the presses or the step: the fields start again.
  const learnMove = async (action, body) => { if (await learnDo(action, body)) { defaults(); render(); toTop(); } };
  const ended = () => { R.learn = null; R.form = {}; R.cmd = {}; };
  const actions = {
    "r-list": () => show(null),
    "r-open": el => show({ kind:"remote", id:el.dataset.id }),
    "r-import": () => show({ kind:"import" }),
    "r-learn": () => show({ kind:"learn" }),
    "r-room": el => { S.tab = "ifeel"; selectThermo(el.dataset.id); },
    "r-save": async () => {
      const id = R.view.id, c = changes(); if (!c || !R.draft.name.trim()) return;
      if (await run(async () => { await api("PATCH", IFEEL_API + "remotes/" + id, c); await load(); R.draft = remoteDraft(remote(id)); })) toast("Remote saved");
    },
    "r-ask-delete": () => {
      const users = usersOf(R.view.id);
      if (users.length) { S.error = `It is used by ${users.map(t => t.title).join(", ")}. Choose another remote there first.`; render(); toTop(); } else openSheet({ type:"r-delete" });
    },
    "r-do-delete": async () => {
      const id = R.view.id; S.sheet = null;
      if (await run(async () => { await api("DELETE", IFEEL_API + "remotes/" + id); R.view = null; await load(); })) toast("Remote deleted");
    },
    "r-do-import": async () => {
      const b = { data:R.draft.data, name:R.draft.name.trim() }; let id;
      if (await run(async () => { id = (await api("POST", IFEEL_API + "remotes", b)).id; await load(); })) { show({ kind:"remote", id }); toast("Remote imported"); }
    },
    "r-send": async () => { const id = R.view.id, b = commandBody(); if (await run(() => api("POST", `${IFEEL_API}remotes/${id}/send`, b))) toast("Command sent"); },
    "r-copy": async el => {
      const t = $("#" + el.dataset.from); let ok = false;
      // The clipboard API needs https; Home Assistant often runs without.
      try { await navigator.clipboard.writeText(t.value); ok = true; } catch (_) { t.select(); try { ok = document.execCommand("copy"); } catch (_e) { /* left selected */ } }
      toast(ok ? "Copied" : "Selected: copy it with your keyboard");
    },
    "learn-start": () => run(async () => {
      const { mode, fan } = R.form, receiver = $("#rl-receiver").value;
      R.learn = await api("POST", IFEEL_API + "learn", { receiver, mode, fan }); R.form = {}; R.cmd = {}; S.data.ifeel.learning = true; defaults();
    }),
    "learn-capture": () => {
      const f = R.form, l = R.learn, step = l.step;
      return learnMove("capture", { step, ...(step === "options" ? { mode:f.mode, fan:f.fan } : { ...(l.reads_set ? {} : { set:val(f.set) }), ...(step === "set" ? {} : { room:val(f.room) }) }) });
    },
    "learn-forget": el => learnMove("forget", { id:Number(el.dataset.id) }),
    "learn-go": el => learnMove("go", { step:el.dataset.step }),
    "learn-do": el => el.dataset.do === "clear" ? learnDo("clear") : learnMove(el.dataset.do),
    "learn-try": async () => { const t = val($("#rl-try").value); if (await learnDo("try", { emitter:$("#rl-emitter").value, temperature:t })) toast(`Sent ${deg(t)}`); },
    "learn-try-command": async () => { if (await learnDo("try_command", commandBody())) toast("Command sent"); },
    "learn-save": async () => {
      let id; const forRoom = usable(R.learn.profile);
      if (await run(async () => { id = (await api("POST", IFEEL_API + "learn/save", { name:R.form.name.trim() })).id; ended(); await load(); })) {
        show({ kind:"remote", id }); toast(forRoom ? "Saved. Choose it on a thermostat\u2019s iFeel tab" : "Remote saved");
      }
    },
    "learn-captures": async () => { let c; if (await run(async () => { c = (await api("POST", IFEEL_API + "learn/captures", {})).captures; })) openSheet({ type:"r-captures", data:JSON.stringify(c) }); },
    "learn-ask-end": () => openSheet({ type:"r-end" }),
    "learn-end": async () => { S.sheet = null; await run(async () => { await api("DELETE", IFEEL_API + "learn"); ended(); S.data.ifeel.learning = false; }); },
  };
  // A confirmation or the captured data, as [title, body, footer].
  const sheet = s => ({
    "r-delete": () => [`Delete ${remote(R.view?.id)?.name || "this remote"}?`, "<p>To use it again you would have to learn or import it.</p>", `<button class="btn" data-act="sheet-close">Keep it</button><button class="btn danger solid" data-act="r-do-delete">Delete remote</button>`],
    "r-end": () => ["End learning?", "<p>What you captured so far is lost.</p>", `<button class="btn" data-act="sheet-close">Go on</button><button class="btn danger solid" data-act="learn-end">End learning</button>`],
    "r-captures": () => ["Captured data", `<p class="hint" style="margin:0 0 8px">Copy this into a bug report.</p><textarea class="in mono" id="capt" rows="8" readonly>${esc(s.data)}</textarea>`, `<button class="btn" data-act="sheet-close">Close</button><button class="btn primary" data-act="r-copy" data-from="capt">${svg(P.copy)}Copy</button>`],
  })[s.type]?.();
  function bind(group, key, v){ ({ d:R.draft, l:R.form, c:R.cmd })[group][key] = v; update(); }
  // Enter in a learning field presses its button.
  root.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches?.("#rl-set,#rl-room,#rl-name")) { const b = $("#rl-go"); if (b && !b.disabled) b.click(); } });
  return { html, update, changes, loaded, poll, actions, sheet, bind,
    // Something is being filled in: a background refresh waits.
    busy: () => open() && (!!changes() || ["import", "learn"].includes(R.view?.kind)),
    // One level up, from a remote to the list; false when the list is shown already.
    up: () => { if (!open() || !R.view) return false; show(null); return true; },
    openList: learn => { R.view = learn ? { kind:"learn" } : null; R.draft = remoteDraft(null); } };
})();

// Redraw everything. The page stays where it was and the control that had
// focus gets it back; code that means to move the page calls toTop or scrollTo after.
function render(){
  const a = root.activeElement, sel = focusSel(a);
  const tabsX = $("#dhead .tabs")?.scrollLeft || 0;
  keepScroll(() => {
    renderRail(); renderDetail(); renderSheet(); applyScreen(); syncSpins();
    // The tab bar stays where it was too, with the current tab in view.
    const bar = $("#dhead .tabs"), on = bar?.querySelector('[aria-selected="true"]');
    if (on) { const x = on.offsetLeft - bar.offsetLeft; bar.scrollLeft = Math.min(x, Math.max(tabsX, x + on.offsetWidth - bar.clientWidth)); }
    $("#app").dataset.busy = S.busy ? "1" : "0";
    if (sel && root.activeElement !== a && !(a && a.isConnected)) root.querySelector(sel)?.focus({ preventScroll:true });
  });
}

function hl(text, q){
  if (!q) return esc(text);
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return esc(text);
  return esc(text.slice(0,i)) + "<mark>" + esc(text.slice(i,i+q.length)) + "</mark>" + esc(text.slice(i+q.length));
}

function renderRail(){
  const el = $("#railList");
  $("#settingsBtn").setAttribute("aria-current", S.view === "settings" ? "true" : "false");
  if (S.loading) { el.innerHTML = `<div style="padding:16px 14px">${'<div class="skel"></div>'.repeat(3)}</div>`; return; }
  if (S.loadErr) { el.innerHTML = `<div class="none">Could not load thermostats.<br>${esc(S.loadErr)}<br><br><button class="btn" data-act="retry">Retry</button></div>`; return; }
  const mini = railCollapsed(), q = mini ? "" : S.q.trim().toLowerCase();
  const list = S.data.thermostats.filter(t => !q || t.title.toLowerCase().includes(q) || areaName(t.area_id).toLowerCase().includes(q));
  let h = `<h2 class="sect">Rooms</h2>`;
  if (!list.length) h += `<div class="none">${q ? "No thermostat matches &ldquo;" + esc(S.q) + "&rdquo;" : "No thermostats yet."}</div>`;
  else h += `<ul class="devlist" role="list">` + list.map(t => {
    const s = statusOf(t);
    return `<li><button class="dev" data-act="select" data-id="${esc(t.entry_id)}" ${mini ? `aria-label="${esc(t.title)}" title="${esc(t.title + " · " + railSub(t))}"` : ""} ${S.view === "thermo" && S.sel === t.entry_id ? 'aria-current="true"' : ""}>
      <span class="dot st-${s}" data-dot="${esc(t.entry_id)}" role="img" aria-label="${esc(statusLabel(s))}"></span>
      <span class="dtxt"><span class="dname">${hl(t.title, q ? S.q.trim() : "")}</span><span class="dsub" data-railsub="${esc(t.entry_id)}">${esc(railSub(t))}</span></span>
      ${svg(P.chev, "chev")}</button></li>`;
  }).join("") + `</ul>`;
  el.innerHTML = h + `<div style="height:12px"></div>`;
}

function renderDetail(){
  const head = $("#dhead"), body = $("#dbody");
  body.classList.toggle("wide", isWideBody());
  if (S.view !== "settings") sch.closePop();
  const backBtn = `<button class="iconbtn back" data-act="back" aria-label="Back to thermostats">${svg(P.back)}</button>`;
  if (S.loading) { head.innerHTML = `<div class="dtop">${backBtn}<div class="dtitle"><h2>Loading…</h2></div></div>`; body.innerHTML = '<div class="skel"></div>'.repeat(4); return; }
  if (S.loadErr) { head.innerHTML = `<div class="dtop">${backBtn}<div class="dtitle"><h2>Unavailable</h2></div></div>`; body.innerHTML = `<div class="empty"><div class="ill">${svg(P.alert)}</div><h3>Can&rsquo;t load the thermostats</h3><p>${esc(S.loadErr)}</p><button class="btn primary" data-act="retry">Try again</button></div>`; return; }
  if (S.view === "settings") { renderSettings(head, body, backBtn); return; }
  const t = cur();
  if (!t) {
    head.innerHTML = `<div class="dtop">${backBtn}<div class="dtitle"><h2>Thermostats</h2></div></div>`;
    body.innerHTML = `<div class="empty"><div class="ill">${svg(P.thermo)}</div><h3>No thermostats yet</h3><p>Each thermostat controls one room&rsquo;s heating relay.</p><button class="btn primary" data-act="new">Create your first thermostat</button></div>`;
    return;
  }
  const d = S.draft;
  if (tabOff(S.tab, d)) S.tab = tabBack(S.tab);
  // Name and area are edited right in the title; they save with the save bar.
  head.innerHTML = `<div class="dtop">${backBtn}<div class="dtitle"><h2 id="dtitle" tabindex="-1"><input class="tin" id="f-name" data-bind="name" value="${esc(d.name)}" autocomplete="off" maxlength="80" aria-label="Name" title="Rename"></h2>
      <p class="tsub"><span class="tarea" title="Change area"><span id="areaTxt">${esc(areaName(d.area_id) || "No area")}</span>${areaSelect("f-area", "area", d.area_id, "", "Area")}</span><span>· <span data-headact>${esc(actionText(t))}</span></span></p>
      <p class="hint" id="h-name"></p></div></div>
    <div class="dact">
      ${t.device_id ? `<button class="btn" data-act="open-device">${svg(P.open)}Device</button>` : ""}
      <button class="btn danger" data-act="delete">${svg(P.trash)}Delete</button></div>
    ${tabBar(TABS, S.tab, "Thermostat settings", id => tabOff(id, d))}`;

  let h = "";
  if (S.error) h += `<div class="banner" role="alert">${svg(P.alert)}<div><strong>That didn&rsquo;t work</strong>${esc(S.error)}</div><button class="iconbtn" data-act="dismiss" aria-label="Dismiss error">${svg(P.x)}</button></div>`;
  if (!t.loaded) h += `<div class="banner" role="status">${svg(P.alert)}<div><strong>This thermostat is not running</strong>Check its input entities on the General and Inputs tabs, or the Home Assistant log.</div></div>`;

  const inputRow = i => {
    const lv = liveInput(t.options[i.key]);
    return `<li class="row" id="row-${i.key}"><div class="rtop"><span class="ico ${{ heat:"heat", snow:"cool" }[i.icon] || ""}">${svg(P[i.icon])}</span>
        <span class="rtxt"><span class="rname lrow" style="margin:0"><label for="in-${esc(i.key)}">${esc(i.label)}${i.optional && !i.measure ? ` <span class="opt-tag">(optional)</span>` : ""}</label>${helpBtn("in:" + i.key)}</span></span>
        <span class="chip" data-live="${esc(i.key)}" data-st="${esc(lv.st)}">${esc(lv.text)}</span></div>
      ${entityInput("in-" + i.key, i.key, d.text[i.key] ?? "", i.optional && (i.empty || true))}<p class="hint" id="h-${i.key}"></p></li>`;
  };
  // Every tab is drawn, and only the current one is shown: switching tabs keeps
  // the draft, the focus and the hints without a redraw.
  const panels = {};

  // Status: the live state and controls, straight on the page (no card).
  panels.status = `<div class="status plain" id="statusCard">${statusHtml(t)}</div>`;
  // General: room owners, master switch, devices.
  let g = "";
  // Room owners and Away: who uses the room, what happens when they are all out, and the away temperature.
  const people = ownerList(d);
  g += `<div class="sechead"><h3>Room owners</h3><span class="rsub">the people who use this room</span></div><div class="card">
    ${people.length ? people.map((p, i) => { const lv = personState(p.entity_id); return `<label class="cbrow" for="ow-${i}">
      <input type="checkbox" id="ow-${i}" data-bind="owner" data-eid="${esc(p.entity_id)}" ${d.options.room_owners.includes(p.entity_id) ? "checked" : ""}>
      <span class="rtxt"><span class="rname">${esc(p.name)}</span><span class="rsub">${esc(p.entity_id)}</span></span>
      <span class="chip" data-person="${esc(p.entity_id)}" data-st="${esc(lv.st)}">${esc(lv.text)}</span></label>`; }).join("")
      : `<p class="hint" style="margin:0">There are no people in Home Assistant yet. Add them under Settings &rarr; People, each with a device that tells whether they are home.</p>`}
    <h4 class="subh">When all room owners are away</h4>
    <label class="cbrow" for="f-away_on_leave"><input type="checkbox" id="f-away_on_leave" data-bind="awayflag" data-key="away_on_leave" ${d.options.away_on_leave ? "checked" : ""}>
      <span class="rtxt"><span class="rname">Turn on &ldquo;Away&rdquo; mode automatically</span><span class="rsub">Once the last of them has left home, after the delay below.${presenceSet(d) ? ` It waits while the presence sensor detects someone, and until the room has been empty for the \u201cRoom empty for\u201d time.` : ""}</span></span></label>
    <div class="awaydelay" id="awayDelayRow">
    ${rowHead("timer", "Delay (minutes)", "away_delay", { forId:"f-away_delay" })}
    <div class="spin" role="group" aria-label="Delay before Away turns on">
      <input class="in" id="f-away_delay" type="number" inputmode="numeric" data-bind="awaydelay" min="${AWAY_DELAY.min}" max="${AWAY_DELAY.max}" step="1" value="${esc(d.options.away_delay)}">
      <button type="button" class="iconbtn" data-act="away-step" data-delta="-1" aria-label="Shorter delay">${svg(P.minus)}</button>
      <button type="button" class="iconbtn" data-act="away-step" data-delta="1" aria-label="Longer delay">${svg(P.plus)}</button></div>
    <p class="hint" id="h-away_delay"></p></div>
    <label class="cbrow" for="f-home_on_return" style="margin-top:18px"><input type="checkbox" id="f-home_on_return" data-bind="awayflag" data-key="home_on_return" ${d.options.home_on_return ? "checked" : ""}>
      <span class="rtxt"><span class="rname">Turn Away off when one of them is back</span><span class="rsub">The schedule resumes, however Away was turned on.</span></span></label>
    <p class="hint" id="h-owners" style="margin:12px 0 0"></p>
    <h4 class="subh">While away</h4>
    <div class="field" style="margin:0"><label class="l" for="f-away_temperature">Temperature</label>
      <select class="in" id="f-away_temperature" data-bind="awaytemp">${awayTempOptions(d)}</select>
      <p class="hint">Used while Away is on, whether you turned it on or the room owners left. Its A/C fan and light are used too. Edit the temperatures on the Schedule.</p></div>
  </div>`;
  g += `<div class="sechead"><h3>Master switch</h3></div><ul class="rows" role="list">${inputRow(MASTER)}</ul>`;
  // Devices: which of the room's devices the thermostat may use.
  g += `<div class="sechead"><h3>Devices</h3><span class="rsub">which ones this thermostat may use</span></div><div class="card">${DEVICES.map(dv => `<label class="cbrow" for="dv-${dv.key}">
      <input type="checkbox" id="dv-${dv.key}" data-bind="device" data-key="${dv.key}" ${d.options[dv.key] !== false ? "checked" : ""}>
      <span class="rtxt"><span class="rname">${esc(dv.label)}</span><span class="rsub" id="dvh-${dv.key}">${esc(dv.hint)}</span></span></label>`).join("")}
    <p class="hint" id="h-devices" style="margin:10px 0 0"></p>
    <div class="info warn nodev" id="noDevices" role="status" hidden><div class="ntop">${svg(P.alert)}<span><b>No device is checked.</b> This thermostat can&rsquo;t heat or cool the room: check the underfloor heating, the A/C or the radiator valves above. If the room no longer needs it, delete the thermostat.</span></div>
      <button type="button" class="btn danger" data-act="delete">${svg(P.trash)}Delete thermostat</button></div>
    <div class="field" style="margin:14px 0 0">${helpLabel("f-ac_control", "A/C control", "ac_control")}
      <select class="in" id="f-ac_control" data-bind="acctl">${AC_CONTROLS.map(([v, l]) => `<option value="${v}" ${d.options.ac_control === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>
      <p class="hint" id="h-ac_control"></p></div>
    <div id="ifeelRow" style="margin:14px 0 0"><label class="cbrow" for="f-ifeel_enabled"><input type="checkbox" id="f-ifeel_enabled" data-bind="ifeel" ${d.options.ifeel_enabled ? "checked" : ""}>
      <span class="rtxt"><span class="rname">iFeel</span><span class="rsub" id="h-ifeel_enabled"></span></span></label></div></div>`;
  panels.general = g;

  // Inputs: everything but the master switch, which is on General.
  // Inputs, measurements and hysteresis: plain rows, no section headings or cards.
  panels.inputs = `<p class="hint lead">An underfloor heating relay, an A/C, radiator valves, or any of them together.</p><ul class="rows flat" role="list">${INPUT_ROWS.filter(i => i !== MASTER).map(inputRow).join("")}${trvRow(d)}</ul>`;

  for (const mg of MEASURE_GROUPS) {
    panels[mg.group] = `<p class="hint lead">${esc(mg.sub[0].toUpperCase() + mg.sub.slice(1))}.</p><ul class="rows flat" role="list">${measuresOf(mg.group).map(inputRow).join("")}</ul>`;
  }
  // Aggregated: the user's own helpers that add up the room's devices.
  panels.total = `<p class="hint lead">For rooms with more than one heating device.</p><div class="flat"><label class="cbrow" for="f-totals">
      <input type="checkbox" id="f-totals" data-bind="totals" ${d.options.totals_enabled ? "checked" : ""}>
      <span class="rtxt"><span class="rname">Totals of all heating devices</span><span class="rsub">${d.options.totals_enabled
        ? "Choose your own helpers that add up the underfloor heating&rsquo;s and the A/C&rsquo;s measurements. They are shown as Total sensors on the device page, and the dashboard card&rsquo;s Power, Energy and Cost tiles use them."
        : "Turn on when the room has underfloor heating and an A/C, and you have helpers that add up their power and energy."}</span></span></label></div>`;
  if (d.options.totals_enabled) panels.total += `<ul class="rows flat" role="list">${measuresOf("total").map(inputRow).join("")}</ul>`;

  // One row per parameter, like the other tabs: icon, name and ? bubble, then the field.
  const paramRow = (key, icon, name, mode, help, cls = "") => {
    const p = PARAMS[key];
    return `<li class="row">${rowHead(icon, name, help, { cls, forId:"p-" + key })}
      ${spin(`<input class="in" id="p-${key}" type="number" inputmode="${mode}" data-bind="param" data-key="${key}" min="${p.min}" max="${p.max}" step="${p.step}" value="${esc(d.options[key])}">`, esc(name))}<p class="hint" id="h-${key}"></p></li>`;
  };
  panels.hysteresis = `<p class="hint lead" id="bandHint"></p><ul class="rows flat" role="list">
    ${paramRow("deviation", "band", "Deviation (°C)", "decimal", "deviation", "heat")}
    ${paramRow("window_grace", "window", "Window grace time (s)", "numeric", "window_grace")}
    ${paramRow("cool_offset", "snow", "Cooling offset (°C, A/C)", "decimal", "cool_offset", "cool")}
    ${paramRow("trv_offset", "radiator", "Radiator valve offset (°C)", "decimal", "trv_offset", "heat")}
    ${paramRow("presence_setback", "person", "Lower temp by, room empty (°C)", "decimal", "presence_setback", "heat")}
    ${paramRow("presence_delay", "timer", "Room empty for (min)", "numeric", "presence_delay")}
    ${paramRow("presence_return_delay", "timer", "Someone back for (min)", "numeric", "presence_return_delay")}
    ${paramRow("ac_restart_delay", "sync", "A/C restart delay (min)", "numeric", "ac_restart_delay")}
    ${paramRow("ac_min_run", "timer", "A/C minimum run time (min)", "numeric", "ac_min_run")}</ul>`;

  // iFeel: what the A/C is told, live, and how it follows from the room's temperature.
  const feedback = (key, label) => `<div class="field" style="margin:0"><label class="l" for="f-${key}">${label}</label>
      <select class="in" id="f-${key}" data-bind="opt" data-key="${key}">${FEEDBACKS.map(([v, l]) => `<option value="${v}" ${d.options[key] === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>`;
  const ifeelChoice = (key, icon, name) => `<li class="row">${rowHead(icon, name, key, { forId:"f-" + key })}
      <select class="in" id="f-${key}" data-bind="opt" data-key="${key}">${ifeelOptions(key, d.options[key])}</select><p class="hint" id="h-${key}"></p></li>`;
  panels.ifeel = `<div class="sechead"><h3>iFeel now</h3></div><div class="card" id="ifeelLive">${ifeelLiveHtml(t)}</div>
    <div class="sechead"><h3>Sent through</h3></div><ul class="rows" role="list">
    ${ifeelChoice("ifeel_remote", "remote", "Remote")}
    ${ifeelChoice("ifeel_emitter", "signal", "IR emitter")}
    <li class="row" id="row-ifeel_confirm">${rowHead("check", "Confirmation", "in:ifeel_confirm", { forId:"f-ifeel_confirm_mode" })}
      <select class="in" id="f-ifeel_confirm_mode" data-bind="opt" data-key="ifeel_confirm_mode">${CONFIRM_MODES.map(([v,l]) => `<option value="${v}" ${d.options.ifeel_confirm_mode === v ? "selected" : ""}>${l}</option>`).join("")}</select>
      <div id="ifeelConfirmCustom" style="margin-top:8px">${entityInput("in-ifeel_confirm", "ifeel_confirm", d.text.ifeel_confirm, false)}</div>
      <p class="hint" id="h-ifeel_confirm"></p></li>
    ${paramRow("ifeel_interval", "timer", "Repeat every (minutes)", "numeric", "ifeel_interval")}</ul>
    <div class="sechead"><h3>Test</h3>${helpBtn("ifeel_test")}<span class="rsub">sends a temperature by hand</span></div><div class="card"><div class="sendrow">
      ${spin(`<input class="in" id="f-ifeel_test" type="number" inputmode="decimal" data-bind="ifeeltest" min="${IFEEL_TEMP.min}" max="${IFEEL_TEMP.max}" step="${IFEEL_TEMP.step}" value="${esc(S.ifeelTest ?? "30")}" aria-label="Test temperature">`, "test temperature")}
      <button type="button" class="btn tonal" data-act="ifeel-test">Send</button><button type="button" class="btn" data-act="ifeel-test-stop">Stop sending</button></div>
      <p class="hint" id="h-ifeel_test"></p></div>
    <div class="sechead"><h3>Feedback</h3>${helpBtn("ifeel")}</div><div class="card"><div class="grid2">${feedback("ifeel_heat_feedback", "While heating")}${feedback("ifeel_cool_feedback", "While cooling")}</div>
      <p class="hint" id="ifeelHint" style="margin:12px 0 0"></p></div>
    <ul class="rows" role="list">
    ${paramRow("ifeel_start", "heat", "Start this far short of the target (°C)", "decimal", "ifeel_start", "heat")}
    ${paramRow("ifeel_reduce", "band", "Reduce power this far short of the target (°C)", "decimal", "ifeel_reduce")}
    ${paramRow("ifeel_stop", "power", "Stop this far past the target (°C)", "decimal", "ifeel_stop")}
    ${paramRow("ifeel_correction", "thermo", "Room sensor correction (°C)", "decimal", "ifeel_correction")}</ul>
    <div class="sechead"><h3>Advanced</h3><span class="rsub">how the A/C itself behaves</span></div><ul class="rows" role="list">
    ${paramRow("ifeel_ac_start", "fan", "The A/C starts this far from its setpoint (°C)", "numeric", "ifeel_ac")}
    ${paramRow("ifeel_ac_stop", "fan", "The A/C stops this far past its setpoint (°C)", "numeric", "ifeel_ac")}</ul>`;

  // Weekly Schedule and Override Calendar: the global schedule, or this thermostat's own (which then takes precedence).
  panels.week = `<div class="sechead"><h3>Schedule</h3></div><div class="card"><label class="cbrow" for="f-custom">
      <input type="checkbox" id="f-custom" data-bind="custom" ${d.custom ? "checked" : ""}>
      <span class="rtxt"><span class="rname">Custom schedule</span><span class="rsub">${d.custom
        ? "This thermostat follows its own schedule below instead of the global one."
        : "Off: this thermostat follows the global schedule and override calendar from Settings. Turn on to give it its own."}</span></span></label></div>`;
  // Off, the Override Calendar tab is disabled (TAB_NEEDS). Its own overrides stay saved but
  // are not used: the thermostat follows the global schedule and its overrides.
  if (d.custom && d.schedule) { panels.week += sch.html(); panels.overrides = sch.ovHtml(); }
  else panels.overrides = "";

  h += TABS.map(tb => `<div class="tabpanel" role="tabpanel" id="tp-${tb.id}" aria-labelledby="tab-${tb.id}" ${S.tab === tb.id ? "" : "hidden"}>${panels[tb.id]}</div>`).join("");
  h += `<div id="saveRoot"></div>`;
  body.innerHTML = h;
  foldable(body, "thermo");
  sch.mounted();
  updateDraftUi();
  fitName();
}

// The radiator valves: one entity field per valve, each with a remove button, and an Add button.
function trvRow(d){
  const lines = d.trvs.map((v, i) => `<div class="trvline"><div class="trvfield"><input class="in mono" type="text" id="in-trv-${i}" data-cands="${TRV.key}" role="combobox" aria-autocomplete="list" aria-expanded="false" data-bind="trv" data-i="${i}" value="${esc(v)}" placeholder="climate.radiator_valve" aria-label="Radiator valve ${i + 1}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"></div>
      <button type="button" class="iconbtn" data-act="trv-remove" data-i="${i}" aria-label="Remove radiator valve ${i + 1}" title="Remove">${svg(P.trash)}</button></div>
    <p class="hint" id="h-trv-${i}"></p>`).join("");
  return `<li class="row" id="row-${TRV.key}"><div class="rtop"><span class="ico heat">${svg(P.radiator)}</span>
      <span class="rtxt"><span class="rname lrow" style="margin:0"><label for="in-trv-0">${esc(TRV.label)} <span class="opt-tag">(optional)</span></label>${helpBtn("in:" + TRV.key)}</span></span>
      <span class="chip" id="trvChip" data-st=""></span></div>
    ${lines}
    <button type="button" class="btn addtrv" data-act="trv-add" ${d.trvs.length >= TRV.max ? "disabled" : ""}>${svg(P.plus)}${d.trvs.length ? "Add another valve" : "Add a radiator valve"}</button>
    <p class="hint" id="h-${TRV.key}"></p></li>`;
}
// Each valve line's hint: the valve's name and live state, or what to fix.
function trvHints(d, errs){
  d.trvs.forEach((raw, i) => {
    const v = (raw || "").trim(), err = errs["trv_" + i], h = $("#h-trv-" + i), inp = $("#in-trv-" + i);
    if (inp) inp.setAttribute("aria-invalid", err ? "true" : "false");
    if (!h) return;
    const c = !err && candidates(TRV.key).find(x => x.entity_id === v), lv = c && trvLive(v);
    h.innerHTML = err ? `<span class="bad">${esc(err)}</span>` : c ? `<b>${esc(c.name)}</b> · ${esc(lv.text)}` : "";
  });
}
// A valve's live state: its mode and what it measures.
function trvLive(eid){
  const s = climateSt(eid);
  if (!s) return { text:"missing", st:"missing" };
  if (["unavailable","unknown"].includes(s.state)) return { text:s.state, st:s.state };
  const a = s.attributes, cur = num(a.current_temperature), set = num(a.temperature);
  const act = a.hvac_action === "heating" ? "heating" : s.state;
  return { text:[act, cur !== null ? `${fmtT(cur)} °C` : "", set !== null && s.state !== "off" ? `set ${fmtT(set)} °C` : ""].filter(Boolean).join(" · "), st:act === "heating" ? "heating" : s.state === "off" ? "" : "on" };
}

// A tab bar; `off(id)` disables a tab.
function tabBar(tabs, current, label, off){
  return `<div class="tabs" role="tablist" aria-label="${esc(label)}">${tabs.map(tb => `<button class="tab" role="tab" id="tab-${tb.id}" data-act="tab" data-tab="${tb.id}" aria-controls="tp-${tb.id}" aria-selected="${current === tb.id}" tabindex="${current === tb.id ? 0 : -1}"${off(tb.id) ? ` disabled aria-disabled="true"${TAB_NEEDS[tb.id].hide ? " hidden" : ""} title="${esc(TAB_NEEDS[tb.id].why)}"` : tb.title ? ` title="${esc(tb.title)}"` : ""}>${esc(tb.label)}<span class="terr" aria-hidden="true"></span></button>`).join("")}</div>`;
}
// The tabs of the page shown now, and which of them are disabled.
const pageTabs = () => S.view === "settings" ? SET_TABS : TABS;
const pageTabOff = id => S.view !== "settings" && tabOff(id, S.draft);
// Show tab `id` of the thermostat page or the Settings screen, without redrawing it.
function showTab(id, focus){
  const tabs = pageTabs();
  if (!tabs.some(tb => tb.id === id) || pageTabOff(id)) return;
  if (S.view === "settings") S.stab = id; else S.tab = id;
  sch.closePop();
  for (const tb of tabs) {
    const btn = $("#tab-" + tb.id), p = $("#tp-" + tb.id), on = tb.id === id;
    if (btn) { btn.setAttribute("aria-selected", String(on)); btn.tabIndex = on ? 0 : -1; }
    if (p) p.hidden = !on;
  }
  $("#dbody").classList.toggle("wide", isWideBody());
  const btn = $("#tab-" + id);
  if (btn) { btn.scrollIntoView({ block:"nearest", inline:"nearest" }); if (focus) btn.focus(); }
  toTop();
}
// The week schedule needs the full width; everything else reads better narrow.
const isWideBody = () => (S.view === "settings" && !["general", "ac", "remotes"].includes(S.stab)) || (S.view === "thermo" && !!S.draft?.custom && (S.tab === "week" || S.tab === "overrides"));
// Which tab shows the field with error key `k`.
function tabOfError(k){
  if (k === "name") return null; // in the title, on every tab
  if (k === "devices" || k === "master_entity" || k === "away_delay") return "general";
  if (k in PARAMS) return PARAMS[k].tab || "hysteresis";
  if (k.startsWith("trv_")) return "inputs";
  if (IFEEL_CHOICES.includes(k)) return "ifeel";
  const i = INPUTS.find(x => x.key === k);
  return i?.measure ? i.group : i?.tab || "inputs";
}

/* ---------- collapsible sections ---------- */
// Every section heading folds what follows it, up to the next heading. The
// schedule editor's Temperatures and Overrides keep their own fold (with a
// summary). Folded sections are remembered per page kind, across thermostats.
const FOLD_KEY = "magnolia_thermostat.folded_sections";
const foldedSet = () => { try { return new Set(JSON.parse(localStorage.getItem(FOLD_KEY) || "[]")); } catch (_) { return new Set(); } };
function foldable(body, scope){
  const folded = foldedSet();
  body.querySelectorAll(".sechead").forEach((head, i) => {
    const h3 = head.querySelector("h3");
    if (!h3 || head.querySelector(".fold")) return;
    // A tab holding one section only has nothing to fold it against.
    if (head.parentNode.querySelectorAll(":scope > .sechead").length < 2) return;
    const key = `${scope}:${h3.textContent.trim()}`;
    const parts = [];
    for (let n = head.nextElementSibling; n && !n.classList.contains("sechead") && n.id !== "saveRoot"; n = n.nextElementSibling) {
      if (!n.id) n.id = `sec-${scope}-${i}-${parts.length}`;
      parts.push(n);
    }
    if (!parts.length) return;
    const btn = document.createElement("button");
    btn.className = "fold"; btn.dataset.act = "fold-sec"; btn.dataset.key = key;
    btn.setAttribute("aria-controls", parts.map(n => n.id).join(" "));
    btn.innerHTML = `<span class="chev" aria-hidden="true">▾</span>`;
    h3.replaceWith(btn); btn.append(h3);
    setSectionFold(btn, folded.has(key), false);
  });
}
function setSectionFold(btn, v, save = true){
  btn.setAttribute("aria-expanded", String(!v));
  for (const id of btn.getAttribute("aria-controls").split(" ")) { const n = root.getElementById(id); if (n) n.hidden = v; }
  if (!save) return;
  const set = foldedSet(); v ? set.add(btn.dataset.key) : set.delete(btn.dataset.key);
  try { localStorage.setItem(FOLD_KEY, JSON.stringify([...set])); } catch (_) { /* private mode */ }
}
// Unfold the section whose heading reads `title` on the page shown now.
function unfoldSection(title){
  const btn = [...$("#dbody").querySelectorAll('[data-act="fold-sec"]')].find(b => b.querySelector("h3")?.textContent.trim() === title);
  if (btn && btn.getAttribute("aria-expanded") === "false") setSectionFold(btn, false);
}

function renderSettings(head, body, backBtn){
  const d = S.sdraft || (S.sdraft = newSettingsDraft());
  if (!SET_TABS.some(tb => tb.id === S.stab)) S.stab = "general";
  head.innerHTML = `<div class="dtop">${backBtn}<div class="dtitle"><h2 id="dtitle" tabindex="-1">Settings</h2>
      <p>Defaults, the heating schedule and the iFeel remotes</p></div></div>
    <div class="dact"><button class="btn" data-act="open-integration">${svg(P.open)}Integration</button></div>
    ${tabBar(SET_TABS, S.stab, "Settings", () => false)}`;
  let h = "";
  if (S.error) h += `<div class="banner" role="alert">${svg(P.alert)}<div><strong>That didn&rsquo;t work</strong>${esc(S.error)}</div><button class="iconbtn" data-act="dismiss" aria-label="Dismiss error">${svg(P.x)}</button></div>`;
  const entityField = (id, cands, bind, value, placeholder) => `<input class="in mono" type="text" id="${id}" data-cands="${cands}" role="combobox" aria-autocomplete="list" aria-expanded="false" data-bind="${bind}" value="${esc(value)}" placeholder="${placeholder}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false">`;
  const panels = {};
  const noAc = anyAc(S.data) ? "" : "hidden";
  // General: the master switches, the outdoor temperature and the room sensors.
  panels.general = `<div class="sechead"><h3>Master switches</h3></div><ul class="rows" role="list">
    <li class="row">${rowHead("heat", "Master heat switch", "master_heat", { cls:"heat", chip:"data-slive", forId:"s-master" })}
      ${entityField("s-master", "master_entity", "s.master", d.master, "Not used (leave empty)")}
      <p class="hint" id="sh-master"></p></li>
    <li class="row" ${noAc}>${rowHead("snow", "Master cool switch", "master_cool", { cls:"cool", chip:"data-clive", forId:"s-coolmaster" })}
      ${entityField("s-coolmaster", "cool_master_entity", "s.coolmaster", d.coolMaster, "Not used (leave empty)")}
      <p class="hint" id="sh-coolMaster"></p></li>
    <li class="row" id="s-season-row">${rowHead("power", "Season", "season")}
      <div class="seg" role="group" aria-label="Season" style="margin-top:12px">${[["heat", "Heating", P.heat], ["cool", "Cooling", P.snow], ["off", "Off", P.power]].map(([v, l, ic]) =>
        `<button type="button" data-act="s-season" data-mode="${v}" aria-pressed="${d.season === v}">${svg(ic)}${l}</button>`).join("")}</div>
      <p class="hint" id="sh-season"></p></li></ul>`;
  panels.general += `<div class="sechead"><h3>Outdoor temperature</h3><span class="rsub">helps decide heating or cooling</span></div><ul class="rows" role="list">
    <li class="row">${rowHead("sun", "Outdoor temperature sensor", "outdoor_sensor", { chip:"data-olive", forId:"s-outdoor" })}
      ${entityField("s-outdoor", "outdoor_entity", "s.outdoor", d.outdoor, "Not used (leave empty)")}
      <p class="hint" id="sh-outdoor"></p>
      <div class="subrow">${rowHead("cloud", "Weather service temperature", "outdoor_fallback", { chip:"data-oflive", forId:"s-outdoor-fb" })}</div>
      ${entityField("s-outdoor-fb", "outdoor_fallback_entity", "s.outdoorfb", d.outdoorFallback, "Not used (leave empty)")}
      <p class="hint" id="sh-outdoorFallback"></p></li>
    <li class="row" id="s-avg-row">${rowHead("avg", "Average outdoor temperature", "outdoor_average", { chip:"data-avglive", forId:"s-avg" })}
      <label class="cbrow" for="s-avg" style="margin-top:12px"><input type="checkbox" id="s-avg" data-bind="s.avg" ${d.outdoor_average ? "checked" : ""}>
        <span class="rtxt"><span class="rname">Use average temperature</span><span class="rsub">Heating and cooling follow the average over the last days, not the reading of the moment.</span></span></label>
      <div class="field awaydelay" id="s-avg-days-row"><label class="l" for="s-avg-days">Number of days to record (${OUT_AVG.min}–${OUT_AVG.max})</label>
          ${spin(`<input class="in" id="s-avg-days" type="number" inputmode="numeric" step="1" min="${OUT_AVG.min}" max="${OUT_AVG.max}" data-bind="s.num" data-key="outdoor_average_days" value="${esc(d.outdoor_average_days)}">`, "Number of days to record")}<p class="hint" id="sh-outdoor_average_days"></p></div></li></ul>`;
  panels.general += `<div class="sechead"><h3>Room sensors</h3><span class="rsub">when one stops reporting</span></div><ul class="rows" role="list">
    <li class="row">${rowHead("thermo", "Room sensor time limit", "sensor_timeout")}
      <div class="field"><label class="l" for="s-sensor-timeout">Time without a report (hours, ${SENSOR_QUIET.min}–${SENSOR_QUIET.max}; 0 = no limit)</label>
          ${spin(`<input class="in" id="s-sensor-timeout" type="number" inputmode="numeric" step="1" min="${SENSOR_QUIET.min}" max="${SENSOR_QUIET.max}" data-bind="s.num" data-key="sensor_timeout" value="${esc(d.sensor_timeout)}">`, "Room sensor time limit")}</div>
      <div class="field" id="s-stale-row"><span class="fl" id="s-stale-label">After that</span>
        <div class="seg" role="group" aria-labelledby="s-stale-label">${[["stop", "Stop heating and cooling", P.power], ["notify", "Only notify me", P.info]].map(([v, l, ic]) =>
        `<button type="button" data-act="s-stale" data-mode="${v}" aria-pressed="${d.sensor_stale_action === v}">${svg(ic)}${l}</button>`).join("")}</div></div>
      <p class="hint" id="sh-sensor_timeout"></p></li></ul>`;
  panels.general += `<div class="sechead"><h3>Manual override</h3><span class="rsub">while the room owners are away</span></div><ul class="rows" role="list">
    <li class="row" id="s-remind-row">${rowHead("info", "Reminder", "override_reminder")}
      <div class="field"><label class="l" for="s-remind">Notify every (minutes, ${OV_REMIND.min}–${OV_REMIND.max}; 0 = never)</label>
          ${spin(`<input class="in" id="s-remind" type="number" inputmode="numeric" step="1" min="${OV_REMIND.min}" max="${OV_REMIND.max}" data-bind="s.num" data-key="override_reminder" value="${esc(d.override_reminder)}">`, "Minutes between reminders")}</div>
      <label class="cbrow" for="s-remind-admins" style="margin-top:12px"><input type="checkbox" id="s-remind-admins" data-bind="s.remindadmins" ${d.override_reminder_admins ? "checked" : ""}>
        <span class="rtxt"><span class="rname">Also notify administrators</span><span class="rsub">Every Home Assistant administrator with the companion app, not only the room owners.</span></span></label>
      <p class="hint" id="sh-override_reminder"></p></li></ul>`;
  // A/C: the outdoor limits, and how commands are sent.
  panels.ac = `<div class="sechead"><h3>Outdoor limits</h3><span class="rsub">how Auto picks heating or cooling</span></div><ul class="rows" role="list">
    <li class="row">${rowHead("heat", "A/C heats when outside is below", "outdoor_limits", { cls:"heat" })}
      <div class="field"><label class="l" for="s-heat-below">Outside temperature (°C)</label>
          ${spin(`<input class="in" id="s-heat-below" type="number" inputmode="decimal" step="0.5" min="${OUTDOOR.min}" max="${OUTDOOR.max}" data-bind="s.num" data-key="ac_heat_below" value="${esc(d.ac_heat_below)}">`, "A/C heats below")}<p class="hint" id="sh-ac_heat_below"></p></div></li>
    <li class="row">${rowHead("snow", "A/C cools when outside is above", "outdoor_limits", { cls:"cool" })}
      <div class="field"><label class="l" for="s-cool-above">Outside temperature (°C)</label>
          ${spin(`<input class="in" id="s-cool-above" type="number" inputmode="decimal" step="0.5" min="${OUTDOOR.min}" max="${OUTDOOR.max}" data-bind="s.num" data-key="ac_cool_above" value="${esc(d.ac_cool_above)}">`, "A/C cools above")}<p class="hint" id="sh-ac_cool_above"></p></div></li></ul>`;
  if (anyAc(S.data)) panels.ac += `<div class="sechead"><h3>A/C commands</h3><span class="rsub">for all A/Cs</span></div><ul class="rows" role="list">
    <li class="row">${rowHead("timer", "Pause between A/C commands", "ac_command_delay")}
      <div class="field"><label class="l" for="s-ac-delay">Pause (seconds, ${AC_DELAY.min}–${AC_DELAY.max})</label>
          ${spin(`<input class="in" id="s-ac-delay" type="number" inputmode="numeric" step="1" min="${AC_DELAY.min}" max="${AC_DELAY.max}" data-bind="s.num" data-key="ac_command_delay" value="${esc(d.ac_command_delay)}">`, "Pause between A/C commands")}<p class="hint" id="sh-ac_command_delay"></p></div></li>
    <li class="row">${rowHead("sync", "Wait after a restart", "ac_startup_delay")}
      <div class="field"><label class="l" for="s-ac-startup">Wait (minutes, ${AC_STARTUP.min}–${AC_STARTUP.max})</label>
          ${spin(`<input class="in" id="s-ac-startup" type="number" inputmode="numeric" step="1" min="${AC_STARTUP.min}" max="${AC_STARTUP.max}" data-bind="s.num" data-key="ac_startup_delay" value="${esc(d.ac_startup_delay)}">`, "Wait after a restart")}<p class="hint" id="sh-ac_startup_delay"></p></div></li></ul>`;
  // Weekly Schedule: temperatures and the week. Override Calendar. Profiles: the day profiles.
  panels.week = d.schedule ? sch.html() : "";
  panels.overrides = d.schedule ? sch.ovHtml() : "";
  panels.profiles = d.schedule ? sch.profilesHtml() : "";
  panels.remotes = ifr.html();
  h += SET_TABS.map(tb => `<div class="tabpanel" role="tabpanel" id="tp-${tb.id}" aria-labelledby="tab-${tb.id}" ${S.stab === tb.id ? "" : "hidden"}>${panels[tb.id]}</div>`).join("");
  h += `<div id="saveRoot"></div>`;
  body.innerHTML = h;
  foldable(body, "settings");
  sch.mounted();
  updateSettingsUi();
  ifr.update();
}
// Refresh the hint, live chip and save bar without re-rendering the form.
function updateSettingsUi(){
  const d = S.sdraft; if (!d) return;
  const errs = settingsErrors(d), err = settingsError(d), v = d.master.trim(), o = d.outdoor.trim();
  const h = $("#sh-master");
  if (h) h.innerHTML = errs.master ? `<span class="bad">${esc(errs.master)}</span>` : v ? inputHint("master_entity", v, null) : `No master heat switch: thermostats without their own heat ${o || d.outdoorFallback.trim() ? "while it is colder outside than the heating limit" : "as the season below says"}.`;
  const inp = $("#s-master"); if (inp) inp.setAttribute("aria-invalid", errs.master ? "true" : "false");
  const chip = root.querySelector("[data-slive]");
  if (chip) { const lv = liveInput(errs.master ? null : v || null); chip.textContent = lv.text; chip.dataset.st = lv.st; }
  const cm = d.coolMaster.trim(), ch = $("#sh-coolMaster");
  if (ch) ch.innerHTML = errs.coolMaster ? `<span class="bad">${esc(errs.coolMaster)}</span>` : cm ? inputHint("cool_master_entity", cm, null) : `No master cool switch: the A/Cs cool ${o || d.outdoorFallback.trim() ? "while it is warmer outside than the cooling limit" : "as the season below says"}.`;
  const cin = $("#s-coolmaster"); if (cin) cin.setAttribute("aria-invalid", errs.coolMaster ? "true" : "false");
  const cchip = root.querySelector("[data-clive]");
  if (cchip) { const lv = liveInput(errs.coolMaster ? null : cm || null); cchip.textContent = lv.text; cchip.dataset.st = lv.st; }
  const oh = $("#sh-outdoor");
  if (oh) oh.innerHTML = errs.outdoor ? `<span class="bad">${esc(errs.outdoor)}</span>` : o ? inputHint("outdoor_entity", o, null) : "No outdoor sensor: Auto decides from the room temperature alone.";
  const oin = $("#s-outdoor"); if (oin) oin.setAttribute("aria-invalid", errs.outdoor ? "true" : "false");
  { const of = d.outdoorFallback.trim(), fh = $("#sh-outdoorFallback");
    if (fh) fh.innerHTML = errs.outdoorFallback ? `<span class="bad">${esc(errs.outdoorFallback)}</span>` : of ? inputHint("outdoor_fallback_entity", of, null) : "";
    const fin = $("#s-outdoor-fb"); if (fin) fin.setAttribute("aria-invalid", errs.outdoorFallback ? "true" : "false");
    const fchip = root.querySelector("[data-oflive]");
    if (fchip) { const lv = liveInput(errs.outdoorFallback ? null : of || null); fchip.textContent = lv.text; fchip.dataset.st = lv.st; } }
  const ochip = root.querySelector("[data-olive]");
  if (ochip) { const lv = liveInput(errs.outdoor ? null : o || null); ochip.textContent = lv.text; ochip.dataset.st = lv.st; }
  for (const k of ["ac_heat_below", "ac_cool_above", "ac_command_delay", "ac_startup_delay"]) { const x = $("#sh-" + k); if (x) x.innerHTML = errs[k] ? `<span class="bad">${esc(errs[k])}</span>` : ""; }
  // Room sensors: what happens after the limit matters only while there is one.
  { const off = num(d.sensor_timeout) === 0, bad = errs.sensor_timeout, x = $("#sh-sensor_timeout");
    $("#s-sensor-timeout")?.setAttribute("aria-invalid", bad ? "true" : "false");
    for (const b of root.querySelectorAll('[data-act="s-stale"]')) b.disabled = off;
    if (x) x.innerHTML = bad ? `<span class="bad">${esc(bad)}</span>`
      : off ? "No limit: the last reading is used however old it is."
      : d.sensor_stale_action === "notify" ? "You get a notification; the last reading is still used."
      : "You get a notification, and the underfloor heating and the A/C stay off until the sensor reports again."; }
  { const off = num(d.override_reminder) === 0, bad = errs.override_reminder, x = $("#sh-override_reminder");
    $("#s-remind")?.setAttribute("aria-invalid", bad ? "true" : "false");
    const cb = $("#s-remind-admins"); if (cb) cb.disabled = off;
    if (x) x.innerHTML = bad ? `<span class="bad">${esc(bad)}</span>`
      : off ? "Off: nobody is told that a room is still on Manual override."
      : "Until Manual override is off or a room owner is back."; }
  // The average needs an outdoor sensor; its days need "Use average temperature".
  { const sensor = !!(o || d.outdoorFallback.trim()), on = sensor && d.outdoor_average;
    const cb = $("#s-avg"); if (cb) cb.disabled = !sensor;
    $("#s-avg-days-row")?.classList.toggle("off", !on);
    const din = $("#s-avg-days"); if (din) { din.disabled = !on; din.setAttribute("aria-invalid", errs.outdoor_average_days ? "true" : "false"); }
    const dh = $("#sh-outdoor_average_days");
    if (dh) dh.innerHTML = errs.outdoor_average_days ? `<span class="bad">${esc(errs.outdoor_average_days)}</span>`
      : !sensor ? "Set an outdoor sensor above to use it."
      : !d.outdoor_average ? "Off: the reading of the moment decides."
      : `The own sensor first, the weather service while it has no reading. Home Assistant keeps ${RECORDER_DAYS} days of history by default; a longer average fills in as days pass.`;
    const chip = root.querySelector("[data-avglive]");
    if (chip) { const av = outdoorAvg(); chip.hidden = !av; chip.textContent = av ? avgText(av) : ""; chip.dataset.st = "on"; } }
  // The season decides only what no master switch and no outdoor sensor decides.
  { const outdoorSet = !!(o || d.outdoorFallback.trim()), heat = !v, cool = !cm, row = $("#s-season-row");
    if (row) row.hidden = outdoorSet || (!heat && !cool);
    const sh = $("#sh-season");
    if (sh) sh.textContent = heat && cool ? "It decides heating and cooling." : heat ? "It decides heating, for thermostats without their own master switch. Cooling follows the master cool switch." : "It decides cooling. Heating follows the master heat switch."; }
  for (const id of ["general", "ac"]) { const tb = $("#tab-" + id); if (tb) tb.dataset.err = Object.keys(errs).some(k => SET_AC_FIELDS.includes(k) === (id === "ac")) ? "1" : "0"; }
  syncSpins();
  const sr = $("#saveRoot"); if (!sr) return;
  const names = { schedule:"schedule", profile_replacements:null, copy_overrides:"copy overrides to all rooms", default_master_entity:"master heat switch", cool_master_entity:"master cool switch", season:"season", outdoor_entity:"outdoor sensor", outdoor_fallback_entity:"fallback outdoor sensor", ac_heat_below:"heating limit", ac_cool_above:"cooling limit", outdoor_average:"average temperature", outdoor_average_days:"days to record", ac_command_delay:"pause between A/C commands", ac_startup_delay:"wait after a restart", sensor_timeout:"room sensor time limit", sensor_stale_action:"what happens after it", override_reminder:"override reminder", override_reminder_admins:"who is reminded" };
  const what = Object.keys(settingsChanges(d)).map(k => names[k]).filter(Boolean);
  setSaveBar(sr, what.length ? `<div class="savebar"><span>${err ? "Fix the highlighted field" : "Unsaved changes: " + what.join(", ")}</span>
      <button class="btn ghost" data-act="discard-settings">Discard</button><button class="btn primary" data-act="save-settings" ${err || S.busy ? "disabled" : ""}>${S.busy ? "Saving…" : "Save"}</button></div>` : "");
}

// "17:00" today, else "Tue 06:30".
function fmtNext(iso){
  const d = new Date(iso); if (isNaN(d)) return "";
  const time = d.toLocaleTimeString(undefined, { hour:"2-digit", minute:"2-digit" });
  return d.toDateString() === new Date().toDateString() ? time : d.toLocaleDateString(undefined, { weekday:"short" }) + " " + time;
}
// Home Assistant's recorder keeps this many days of history unless set otherwise.
const RECORDER_DAYS = 10;
// The average outdoor temperature from a thermostat's attributes: "Avg 4.3 °C / 3 days",
// with how much history it has while that is less than the days asked.
function avgText(a, long){
  const days = a.outdoor_average_days, since = a.outdoor_average_since ? new Date(a.outdoor_average_since) : null;
  const have = since && !isNaN(since) ? (Date.now() - since) / 86400000 : null;
  const short = have !== null && days && have < days - 0.1 ? (long ? ` (${f1(Math.round(have * 10) / 10)} days of history so far)` : "*") : "";
  return `Avg ${fmtT(a.outdoor_average)} °C / ${days} ${days === 1 ? "day" : "days"}${short}`;
}
// The average outdoor temperature as the thermostats see it (the same for all), or null.
function outdoorAvg(){
  for (const t of S.data?.thermostats || []) { const a = climateOf(t)?.attributes; if (a && a.outdoor_average != null) return a; }
  return null;
}
function statusHtml(t){
  const c = climateOf(t);
  if (!c) return `<div class="cap" style="grid-column:1/-1">The thermostat entity is not available.</div>`;
  const a = c.attributes, pend = S.pending[t.entry_id];
  const target = pend !== undefined ? pend : a.temperature;
  const mode = c.state;
  const demand = st(t.entities.heat_demand), cdemand = st(t.entities.cool_demand);
  const act = actionText(t);
  const masterOff = st(t.options.master_entity)?.state === "off";
  // Without its own master switch, Settings decide whether it may heat.
  const heatOffWhy = masterOff || a.heat_allowed !== false || mode === "cool" || mode === "off" ? ""
    : { switch:"The master heat switch in Settings is off", outdoor:a.outdoor_average != null ? "The average outdoor temperature is too warm to heat (see the heating limit in Settings)" : "It is too warm outside to heat (see the heating limit in Settings)", season:"The season in Settings isn't Heating" }[a.heat_source] || "";
  const modes = ["auto", "heat", "cool", "off"].filter(m => (a.hvac_modes || ["heat", "off"]).includes(m));
  // The A/C counts only while A/C heating or cooling is checked under Devices; it may cool only with A/C cooling.
  const acUsed = !!t.options.ac_entity && acOn(t), mayCool = acUsed && t.options.ac_cool_enabled !== false;
  const ac = acUsed ? st(a.ac_entity || t.options.ac_entity) : null, fan = ac?.attributes?.fan_mode;
  const acText = !ac ? "" : ["unavailable","unknown"].includes(ac.state) ? ac.state : ac.state === "off" ? "off" + whenText("restarts", a.ac_resume_at) : `${ac.state}${fan ? " · fan " + fan : ""}${a.ac_owned ? "" : " (by hand)"}${whenText("stops", a.ac_stop_at)}`;
  // Override off: the schedule sets target and mode, and the controls are locked.
  const ovEnt = a.override_entity || t.entities.override, ov = a.override === true, lock = !ov ? "disabled" : "";
  const src = a.schedule_source === "custom" ? "Own schedule" : "Global schedule";
  // Away: nobody is in the room. Hidden while the room is off, unless it is away already.
  const awayEnt = t.entities.away, away = a.away === true, showAway = !!awayEnt && (away || mode !== "off");
  const owners = a.room_owners || [], home = a.owners_home || [];
  const ownersText = !owners.length ? "" : home.length ? `Home: ${home.map(personName).join(", ")}` : `All room owners away${away ? "" : a.away_at ? " · Away at " + fmtNext(a.away_at) : a.away_waits_for_room ? " · Away once the room is empty" : ""}`;
  const ownersTip = owners.map(o => `${personName(o)}: ${personState(o).text}`).join("\n");
  const back = owners.length && t.options.home_on_return !== false ? "a room owner is back" : "you turn Away off";
  const dot = `<i class="sdot" style="background:${esc(a.schedule_color || "var(--text2)")}"></i>`;
  const info = ov
    ? away ? "Controlled by hand. The room is away: turn Override off to use the away temperature." : "Controlled by hand. Turn Override off to return to the schedule."
    : away
    ? `${dot}Away: <b>${esc(a.schedule_mode || "Away")}</b> until ${back}.`
    : `${dot}${src}: <b>${esc(a.schedule_mode || "—")}</b>${a.next_switch ? " until " + esc(fmtNext(a.next_switch)) : ""}.`;
  const setpoint = ov ? "Manual setpoint" : away ? "Away setpoint" : "Schedule setpoint";
  const bad = s => ["unavailable","unknown"].includes(s.state);
  const binSt = s => !s || bad(s) ? "missing" : s.state === "on" ? "on" : "off";
  const acSt = !ac ? "" : bad(ac) ? "missing" : ({ heat:"heating", cool:"cooling", off:"off" }[ac.state] || "on");
  // Radiator valves: how many are open (heating) and the setpoint they got.
  const trvs = a.trv_entities || t.options.trv_entities || [], trvStates = trvs.map(st);
  const trvBad = trvStates.filter(s => !s || bad(s)).length, trvOpen = trvStates.filter(s => s && s.attributes.hvac_action === "heating").length;
  const trvText = !trvs.length ? "" : (a.trv_heat ? `${trvOpen ? `${trvOpen} of ${trvs.length} heating` : `${trvs.length === 1 ? "on" : "all on"}, idle`}${a.trv_setpoint != null ? ` · set ${fmtT(a.trv_setpoint)} °C` : ""}` : "off") + (trvBad ? ` · ${trvBad} unavailable` : "");
  const trvSt = trvBad === trvs.length ? "missing" : trvOpen ? "heating" : a.trv_heat ? "on" : "off";
  const diag = (icon, name, text, stt) => `<div class="diag"><div class="dn">${svg(P[icon])}${esc(name)}</div><div class="dv" data-st="${stt}"><i></i>${esc(capFirst(text))}</div></div>`;
  return `<div class="stop">
      <div class="room"><div class="cap">Room temperature</div>
        <div class="big">${fmtDeg(a.current_temperature)}<small>C</small></div>
        ${a.outdoor_temperature != null ? `<div class="outside">${svg(P.thermo)}Outside: ${fmtT(a.outdoor_temperature)} °C</div>` : ""}
        ${a.outdoor_average != null ? `<div class="outside" title="Heating and cooling follow this average (Settings)">${svg(P.avg)}${esc(avgText(a, true))}</div>` : ""}</div>
      <div class="tgt"><div class="cap">Target temperature</div>
        <div class="stepper${ov ? "" : " locked"}" role="group" aria-label="Target temperature">
          <button class="iconbtn" data-act="target" data-delta="-1" aria-label="Lower target" ${lock}>${svg(P.minus)}</button>
          <span class="val" aria-live="polite">${fmtDeg(target)}</span>
          <button class="iconbtn" data-act="target" data-delta="1" aria-label="Raise target" ${lock}>${svg(P.plus)}</button></div>
        <div class="tcap">${setpoint}</div></div>
    </div>
    <div class="seg${ov ? "" : " locked"}" role="group" aria-label="Mode" style="--n:${modes.length}">
      ${modes.map(m => `<button data-act="mode" data-mode="${m}" aria-pressed="${mode === m}" ${lock}>${svg(P[{ auto:"auto", heat:"heat", cool:"snow", off:"power" }[m]])}${MODE_LABEL[m]}</button>`).join("")}</div>
    <hr class="sdiv">
    ${showAway ? `<div class="trow">
      <button class="tgl away" data-act="away" role="switch" aria-checked="${away}" title="${ov ? "Manual override comes first: Away has no effect until Override is off" : away ? "Turn off when someone is back, to resume the schedule" : "Turn on when nobody is in the room, to use the Away temperature until you turn it off"}"><span class="knob" aria-hidden="true"></span>
        <span class="ttxt"><b>Away mode</b><small${ownersTip ? ` title="${esc(ownersTip)}"` : ""}>${esc(ownersText || (away ? "On" : "Off"))}</small></span></button>
      ${away ? `<span class="tstate">${ov ? "After override" : "Active"}</span>` : ""}</div>` : ""}
    <div class="trow">
      <button class="tgl" data-act="override" role="switch" aria-checked="${ov}" ${ovEnt ? "" : "disabled"}><span class="knob" aria-hidden="true"></span>
        <span class="ttxt"><b>Manual override</b><small>${ov ? "Enabled" : "Disabled"}</small></span></button>
      ${t.entities.apply_schedule ? `<button class="btn apply" data-act="apply-schedule" title="Turn Override and Away off and apply the current period now, including the A/C's mode, setpoint and fan">${svg(P.sync)}Apply schedule</button>` : ""}</div>
    <div class="info">${svg(P.info)}<span>${info}</span></div>
    ${masterOff ? `<div class="info warn">${svg(P.alert)}<span>The master heating switch is off, so heating is kept off${mayCool ? " (the A/C may still cool)" : ""}. Settings can still be changed.</span></div>` : ""}
    ${heatOffWhy ? `<div class="info warn">${svg(P.alert)}<span>${esc(heatOffWhy)}, so heating is kept off${mayCool && a.cool_allowed ? " (the A/C may still cool)" : ""}.</span></div>` : ""}
    ${a.sensor_stale_since ? `<div class="info warn" id="staleSensor">${svg(P.alert)}<span>The room sensor last reported ${esc(fmtNext(a.sensor_stale_since))}. ${a.current_temperature == null ? "The underfloor heating and the A/C stay off until it reports again." : "Its last reading is still used."}</span></div>` : ""}
    <hr class="sdiv">
    <div class="cap">System diagnostics</div>
    <div class="diags">
      ${diag("thermo", "Activity", act, { Heating:"heating", Cooling:"cooling" }[act] || "off")}
      ${diag("heat", "Heat demand", demand ? demand.state : "—", binSt(demand))}
      ${cdemand && acUsed ? diag("snow", "Cool demand", cdemand.state, binSt(cdemand)) : ""}
      ${ac ? diag("fan", "Air conditioning", acText, acSt) : ""}
      ${trvs.length && t.options.trv_enabled !== false ? diag("radiator", "Radiator valves", trvText, trvSt) : ""}
    </div>`;
}

const fmtDeg = v => fmtT(v) + "°";
const capFirst = s => s ? s[0].toUpperCase() + s.slice(1) : s;

function entityInput(id, key, value, optional){
  return `<input class="in mono" type="text" id="${esc(id)}" data-cands="${esc(key)}" role="combobox" aria-autocomplete="list" aria-expanded="false" data-bind="input" data-key="${esc(key)}" value="${esc(value)}" placeholder="${optional ? (typeof optional === "string" ? optional : "Not used (leave empty)") : "domain.entity_id"}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false">`;
}
// The title's name field is exactly as wide as the name (plus room to type).
let measureCtx = null;
function fitName(){
  const el = $("#f-name"); if (!el) return;
  const cs = getComputedStyle(el);
  measureCtx = measureCtx || document.createElement("canvas").getContext("2d");
  measureCtx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const w = measureCtx.measureText(el.value || "").width;
  el.style.width = Math.ceil(w + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 4) + "px";
}
function areaSelect(id, bind, value, cls = "in", label = ""){
  return `<select${cls ? ` class="${cls}"` : ""} id="${esc(id)}" data-bind="${bind}"${label ? ` aria-label="${esc(label)}"` : ""}><option value="">No area</option>${S.data.areas.map(a => `<option value="${esc(a.area_id)}" ${a.area_id === value ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</select>`;
}
function bandText(opts, target, hasAc){
  const dev = num(opts.deviation), tg = num(target), off = num(opts.cool_offset);
  if (dev === null || tg === null) return "";
  let txt = `With the current target of ${tg.toFixed(1)} °C, heating starts at or below <b>${(tg - dev).toFixed(2)} °C</b> and stops at or above <b>${(tg + dev).toFixed(2)} °C</b>.`;
  const trvOff = num(opts.trv_offset);
  if (S.draft && trvOn(S.draft) && trvList(S.draft).length && trvOff !== null) txt += ` The radiator valves regulate themselves, to <b>${(tg + trvOff).toFixed(1)} °C</b> (target ${trvOff >= 0 ? "+" : "−"} ${Math.abs(trvOff).toFixed(1)} °C valve offset).`;
  if (hasAc && off !== null) { const ct = tg + off; txt += ` In Auto, the A/C cools from <b>${(ct + dev).toFixed(2)} °C</b> down to <b>${(ct - dev).toFixed(2)} °C</b>; in Cool, from ${(tg + dev).toFixed(2)} °C down to ${(tg - dev).toFixed(2)} °C.`; }
  // With an A/C: how the window grace time, the minimum run time and the restart delay combine.
  if (hasAc) txt += ` ${helpBtn("timing")}`;
  return txt;
}
/* ---------- Help bubbles: a "?" after a setting's label opens a sheet with its explanation ---------- */
const HELP_SEEN_KEY = "magnolia_thermostat.help_seen";
const helpSeen = () => { try { return new Set(JSON.parse(localStorage.getItem(HELP_SEEN_KEY) || "[]")); } catch (_) { return new Set(); } };
function markHelpSeen(key){
  const s = helpSeen(); if (s.has(key)) return; s.add(key);
  try { localStorage.setItem(HELP_SEEN_KEY, JSON.stringify([...s])); } catch (_) { /* private mode */ }
}
// A label followed by its bubble. A bubble never opened yet pulses a few times.
// The help of a key: a HELP entry, or "in:<input key>" for an input entity of a thermostat.
function helpOf(key){
  if (HELP[key]) return HELP[key];
  const i = key.startsWith("in:") && INPUTS.find(x => x.key === key.slice(3));
  if (!i) return null;
  const extra = i.key === "master_entity" ? `
    <ol><li><b>Set</b>: this thermostat heats only while the switch is on.</li>
      <li><b>Empty</b>: Settings decide: their master heat switch, else the outdoor temperature, else the season.</li></ol>
    ${tip("Use one switch for the whole house, or a separate one for a part of it, such as a flat with its own heating season.")}`
    : i.optional ? `<p class="hint">Optional: leave it empty when the room has none.</p>` : "";
  return { title:i.label, body: () => `<p>${esc(i.hint)}</p>${extra}` };
}
function helpBtn(key){
  return `<button type="button" class="qb${helpSeen().has(key) ? "" : " new"}" data-act="help" data-help="${esc(key)}" aria-haspopup="dialog" aria-label="About ${esc(helpOf(key).title)}" title="What is this?">?</button>`;
}
// A settings row's header: icon, name with its ? bubble, and an optional live chip.
function rowHead(icon, name, key, { cls = "", chip = "", forId = "" } = {}){
  const nm = forId ? `<label for="${forId}">${name}</label>` : name;
  return `<div class="rtop"><span class="ico${cls ? " " + cls : ""}">${svg(P[icon])}</span>
    <span class="rtxt"><span class="rname lrow" style="margin:0">${nm}${helpBtn(key)}</span></span>${chip ? `<span class="chip" ${chip}></span>` : ""}</div>`;
}
function helpLabel(forId, text, key){
  return `<div class="lrow"><label class="l" for="${forId}">${text}</label>${helpBtn(key)}</div>`;
}
// The values the diagrams use: the setting being edited, or its default.
function helpVals(){
  const o = S.draft?.options || {}, s = S.sdraft || {};
  const pick = (v, def) => { const n = num(v); return n === null ? def : n; };
  const tg = num(climateOf(cur())?.attributes?.temperature);
  const target = S.view === "thermo" && tg !== null ? tg : 21, rd = S.view === "thermo" ? pick(climateOf(cur())?.attributes?.current_temperature, target - 0.4) : target - 0.4;
  const corr = pick(o.ifeel_correction, 0), remote = ifeelRemote(o.ifeel_remote);
  return {
    target,
    // iFeel: the reading, and the room used for it, within the slider's range.
    read:rd, ifCorr:corr, room: Math.min(target + 2, Math.max(target - 2, rd + corr)), ifKind: remote ? (remote.reports ? "own" : "full") : "",
    ifAcStart: pick(o.ifeel_ac_start, PARAMS.ifeel_ac_start.def), ifAcStop: pick(o.ifeel_ac_stop, PARAMS.ifeel_ac_stop.def), ifEvery: pick(o.ifeel_interval, PARAMS.ifeel_interval.def),
    ifStep: remote?.step || 1, ifAcStep: pick(st(o.ac_entity)?.attributes?.target_temp_step, 0) || 1,
    dev: pick(o.deviation, PARAMS.deviation.def), grace: pick(o.window_grace, PARAMS.window_grace.def),
    off: pick(o.cool_offset, PARAMS.cool_offset.def), restart: pick(o.ac_restart_delay, PARAMS.ac_restart_delay.def),
    minrun: pick(o.ac_min_run, PARAMS.ac_min_run.def), setback: pick(o.presence_setback, PARAMS.presence_setback.def), emptyFor: pick(o.presence_delay, PARAMS.presence_delay.def), backFor: pick(o.presence_return_delay, PARAMS.presence_return_delay.def), trvOff: pick(o.trv_offset, PARAMS.trv_offset.def), ifStart: pick(o.ifeel_start, PARAMS.ifeel_start.def), ifReduce: pick(o.ifeel_reduce, PARAMS.ifeel_reduce.def), ifStop: pick(o.ifeel_stop, PARAMS.ifeel_stop.def), away: pick(o.away_delay, 10), awayOn: o.away_on_leave !== false,
    avgDays: pick(s.outdoor_average_days ?? settings().outdoor_average_days, OUT_AVG.def), heatBelow: pick(s.ac_heat_below ?? settings().ac_heat_below, 20), coolAbove: pick(s.ac_cool_above ?? settings().ac_cool_above, 18),
    cmdDelay: pick(s.ac_command_delay ?? settings().ac_command_delay, AC_DELAY.def), startup: pick(s.ac_startup_delay ?? settings().ac_startup_delay, AC_STARTUP.def),
    remind: pick(s.override_reminder ?? settings().override_reminder, OV_REMIND.def),
    quiet: pick(s.sensor_timeout ?? settings().sensor_timeout, SENSOR_QUIET.def),
  };
}
const f1 = v => (Math.round(v * 100) / 100).toLocaleString(undefined, { maximumFractionDigits:2 });
const sv = (c, extra = "") => `style="fill:var(${c})${extra}"`;   // SVG colors follow the theme
// Room temperature over time with the relay going on and off: the hysteresis at work.
function hystSvg(dev, target){
  const W = 420, H = 240, L = 42, R = W - 8, T = 12, B = 180, sy = 204;
  const lo = target - dev, hi = target + dev, span = Math.max(dev * 1.9, 0.7), ymin = target - span, ymax = target + span;
  const y = v => T + (ymax - v) / (ymax - ymin) * (B - T), X = i => L + i / 240 * (R - L);
  let t = hi - 0.01, on = false, pts = [], runs = [], s = null;
  for (let i = 0; i <= 240; i++) {
    if (t <= lo) on = true; else if (t >= hi) on = false;
    if (on && s === null) s = i; if (!on && s !== null) { runs.push([s, i]); s = null; }
    pts.push(X(i).toFixed(1) + "," + y(t).toFixed(1));
    t += on ? 0.06 : -0.035;
  }
  if (s !== null) runs.push([s, 240]);
  const line = (v, c, lbl, below, dash) => `<line x1="${L}" x2="${R}" y1="${y(v)}" y2="${y(v)}" style="stroke:var(${c})" stroke-width="1.5"${dash ? ' stroke-dasharray="4 4"' : ""}/>`
    + `<text x="${L - 6}" y="${y(v) + 4}" font-size="12.5" text-anchor="end" ${sv(c)}>${f1(v)}</text>`
    + (lbl ? `<text x="${R - 4}" y="${y(v) + (below ? 15 : -6)}" font-size="12.5" font-weight="600" text-anchor="end" ${sv(c)}>${lbl}</text>` : "");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="The room temperature swings between ${f1(lo)} and ${f1(hi)} °C; the heating runs ${runs.length} times">
    <rect x="${L}" y="${y(hi)}" width="${R - L}" height="${y(lo) - y(hi)}" ${sv("--accent", ";opacity:.12")}/>
        ${line(hi, "--ct-cool", "Heating stops", false)}${line(target, "--text2", "", false, true)}${line(lo, "--ct-heat", "Heating starts", true)}
    <polyline points="${pts.join(" ")}" fill="none" style="stroke:var(--text)" stroke-width="2.2" stroke-linejoin="round"/>
    <text x="${L}" y="${sy - 6}" font-size="12.5" ${sv("--text2")}>Heating</text>
    <rect x="${L}" y="${sy}" width="${R - L}" height="16" rx="4" ${sv("--line")}/>
    ${runs.map(([a, b]) => `<rect x="${X(a)}" y="${sy}" width="${Math.max(2, X(b) - X(a))}" height="16" rx="4" ${sv("--ct-heat")}/>`).join("")}
    <text x="${L}" y="${H - 6}" font-size="12.5" ${sv("--text2")}>time →</text>
    <text x="${R}" y="${H - 6}" font-size="12.5" text-anchor="end" ${sv("--text2")}>${runs.length} heating cycles</text></svg>`;
}
// Auto mode: the heating band and the cooling band on one temperature scale.
function bandsSvg(target, dev, off){
  const W = 420, H = 150, L = 14, R = W - 14, ct = target + off, vmin = target - dev - 1.5, vmax = ct + dev + 1.5;
  const x = v => L + (v - vmin) / (vmax - vmin) * (R - L);
  const tick = (v, dy) => `<line x1="${x(v)}" x2="${x(v)}" y1="58" y2="96" style="stroke:var(--text2)"/><text x="${x(v)}" y="${110 + dy}" font-size="12.5" text-anchor="middle" ${sv("--text2")}>${f1(v)}</text>`;
  const close = 2 * dev > off - 0.4;   // labels of the inner ticks would collide
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Heating from ${f1(target - dev)} to ${f1(target + dev)} °C, cooling from ${f1(ct + dev)} down to ${f1(ct - dev)} °C">
    <rect x="${L}" y="66" width="${R - L}" height="22" rx="11" ${sv("--ct-soft2")}/>
    <rect x="${x(target - dev)}" y="66" width="${x(target + dev) - x(target - dev)}" height="22" ${sv("--ct-heat", ";opacity:.6")}/>
    <rect x="${x(ct - dev)}" y="66" width="${x(ct + dev) - x(ct - dev)}" height="22" ${sv("--ct-cool", ";opacity:.6")}/>
    <text x="${x(target)}" y="30" font-size="13" font-weight="600" text-anchor="middle" ${sv("--ct-heat-text")}>Heating band</text>
    <text x="${x(target)}" y="46" font-size="12.5" text-anchor="middle" ${sv("--text2")}>target ${f1(target)} ± ${f1(dev)}</text>
    <text x="${x(ct)}" y="30" font-size="13" font-weight="600" text-anchor="middle" ${sv("--ct-cool-text")}>Cooling band</text>
    <text x="${x(ct)}" y="46" font-size="12.5" text-anchor="middle" ${sv("--text2")}>${f1(target)} + ${f1(off)} ± ${f1(dev)}</text>
    ${off > 2 * dev ? `<text x="${(x(target + dev) + x(ct - dev)) / 2}" y="81" font-size="12.5" text-anchor="middle" ${sv("--text")}>neither runs</text>` : ""}
    ${tick(target - dev, 0)}${tick(target + dev, close ? 12 : 0)}${tick(ct - dev, 0)}${tick(ct + dev, close ? 12 : 0)}
    <text x="${(x(target) + x(ct)) / 2}" y="${H - 4}" font-size="12.5" text-anchor="middle" ${sv("--text2")}>← cooling offset ${f1(off)} °C →</text></svg>`;
}
// Lanes of bars over time. Bars: [from, to, color var, label, faded]; marks: {t, l, c, a: text anchor, r: 1 for a second label row}.
function timelineSvg(lanes, marks, unit = "time"){
  const rows = marks.some(m => m.r) ? 2 : 1, W = 420, L = 74, R = W - 12, lh = 34, H = lanes.length * lh + 38 + rows * 14, x = v => L + v / 100 * (R - L);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-hidden="true">`;
  for (const m of marks) s += `<line x1="${x(m.t)}" x2="${x(m.t)}" y1="4" y2="${H - 16 - rows * 14 + (m.r ? 14 : 0)}" style="stroke:var(${m.c || "--text2"})" stroke-dasharray="3 3"/><text x="${x(m.t)}" y="${H - 2 - rows * 14 + (m.r ? 14 : 0)}" font-size="12.5" text-anchor="${m.a || "middle"}" ${sv(m.c || "--text2")}>${m.l}</text>`;
  lanes.forEach((ln, i) => {
    const y0 = 10 + i * lh;
    s += `<text x="${L - 8}" y="${y0 + 15}" font-size="13" text-anchor="end" ${sv("--text")}>${ln.n}</text><rect x="${L}" y="${y0}" width="${R - L}" height="20" rx="5" ${sv("--ct-soft2")}/>`;
    for (const [a, b, c, lbl, faded] of ln.bars) s += `<rect x="${x(a)}" y="${y0}" width="${x(b) - x(a)}" height="20" rx="5" ${sv(c, faded ? ";opacity:.45" : "")}/>`
      + (lbl ? `<text x="${(x(a) + x(b)) / 2}" y="${y0 + 14}" font-size="12.5" font-weight="600" text-anchor="middle" style="fill:#fff">${lbl}</text>` : "");
  });
  return s + `<text x="${R}" y="${H - 2}" font-size="12.5" text-anchor="end" ${sv("--text2")}>${unit} →</text></svg>`;
}
// Outdoor temperature: when Auto lets the A/C heat or cool.
function outdoorSvg(heatBelow, coolAbove){
  const coolFrom = Math.max(heatBelow, coolAbove), vmin = Math.min(heatBelow, coolFrom) - 12, vmax = coolFrom + 12;
  const W = 420, H = 120, L = 10, R = W - 10, x = v => L + (v - vmin) / (vmax - vmin) * (R - L);
  const gap = coolFrom > heatBelow;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Outdoor temperature: the A/C may heat below ${f1(heatBelow)} °C and cool above ${f1(coolFrom)} °C">
    <rect x="${L}" y="40" width="${x(heatBelow) - L}" height="26" rx="6" ${sv("--ct-heat", ";opacity:.6")}/>
    ${gap ? `<rect x="${x(heatBelow)}" y="40" width="${x(coolFrom) - x(heatBelow)}" height="26" ${sv("--ct-soft2")}/>` : ""}
    <rect x="${x(coolFrom)}" y="40" width="${R - x(coolFrom)}" height="26" rx="6" ${sv("--ct-cool", ";opacity:.6")}/>
    <text x="${(L + x(heatBelow)) / 2}" y="30" font-size="13" font-weight="600" text-anchor="middle" ${sv("--ct-heat-text")}>may heat, never cools</text>
    <text x="${(x(coolFrom) + R) / 2}" y="30" font-size="13" font-weight="600" text-anchor="middle" ${sv("--ct-cool-text")}>may cool</text>
    ${gap ? `<text x="${(x(heatBelow) + x(coolFrom)) / 2}" y="57" font-size="12.5" text-anchor="middle" ${sv("--text")}>neither starts</text>` : ""}
    <text x="${x(heatBelow)}" y="84" font-size="12.5" text-anchor="middle" ${sv("--text2")}>${f1(heatBelow)} °C</text>
    ${gap ? `<text x="${x(coolFrom)}" y="84" font-size="12.5" text-anchor="middle" ${sv("--text2")}>${f1(coolFrom)} °C</text>` : ""}
    <text x="${R}" y="${H - 8}" font-size="12.5" text-anchor="end" ${sv("--text2")}>outdoor temperature →</text></svg>`;
}
// The average outdoor temperature: days of warm afternoons and cold nights, and their flat average.
function avgSvg(days, heatBelow, coolAbove){
  const coolFrom = Math.max(heatBelow, coolAbove), n = Math.min(Math.max(Math.round(days), 1), 7), one = coolFrom - heatBelow < 1.5;
  const avg = heatBelow - 3, amp = Math.max(coolFrom - avg + 2.5, 6), vmin = avg - amp - 1, vmax = avg + amp + 1;
  // The curve on the right, the labels in the left margin.
  const W = 420, H = 214, L = 96, R = W - 8, T = 12, B = 176, y = v => T + (vmax - v) / (vmax - vmin) * (B - T);
  const pts = [];
  for (let i = 0; i <= 240; i++) { const t = i / 240 * n; pts.push(`${(L + i / 240 * (R - L)).toFixed(1)},${y(avg - amp * Math.cos((t - 0.1) * 2 * Math.PI)).toFixed(1)}`); }
  const line = (v, c) => `<path d="M${L} ${y(v).toFixed(1)}H${R}" style="stroke:var(${c});stroke-width:1.6;fill:none" stroke-dasharray="5 4"/>`;
  const label = (v, c, text, dy = 4) => `<text x="${L - 8}" y="${(y(v) + dy).toFixed(1)}" font-size="12" font-weight="600" text-anchor="end" ${sv(c)}>${text}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Outdoor temperature over ${n} days with its average below the heating limit">
    ${one ? line(heatBelow, "--ct-heat") : line(coolFrom, "--ct-cool") + line(heatBelow, "--ct-heat")}
    ${one ? label(heatBelow, "--ct-heat-text", `limit ${f1(heatBelow)} °C`)
      : label(coolFrom, "--ct-cool-text", `cools ${f1(coolFrom)} °C`, -2) + label(heatBelow, "--ct-heat-text", `heats ${f1(heatBelow)} °C`, 11)}
    <polyline points="${pts.join(" ")}" style="fill:none;stroke:var(--text2);stroke-width:1.6"/>
    <path d="M${L} ${y(avg).toFixed(1)}H${R}" style="stroke:var(--accent);stroke-width:3.5;fill:none"/>
    ${label(avg, "--accent", `average ${f1(avg)} °C`)}
    ${Array.from({ length:n }, (_, i) => `<text x="${(L + (i + 0.5) / n * (R - L)).toFixed(1)}" y="${H - 20}" font-size="12" text-anchor="middle" ${sv("--text2")}>day ${i + 1}</text>`).join("")}
    <text x="${R}" y="${H - 2}" font-size="12.5" text-anchor="end" ${sv("--text2")}>${n < days ? `last ${n} of ${f1(days)} days` : "time"} →</text></svg>`;
}
// The underfloor heating's wiring: the inputs, the thermostat and the relay. With the
// wall thermostat's request, both must want heat; without it, the thermostat decides alone.
function requestFlowSvg(withRequest){
  const id = withRequest ? "rqa" : "rqb", W = 420, H = 136;
  const box = (x, y, w, h, c, op, dashed) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" ${dashed ? `style="fill:none;stroke:var(--text2)" stroke-dasharray="4 4"` : sv(c, `;opacity:${op}`)}/>`;
  const txt = (x, y, t, c = "--text", w = 600, sz = 13) => `<text x="${x}" y="${y}" font-size="${sz}" font-weight="${w}" text-anchor="middle" ${sv(c)}>${t}</text>`;
  const arrow = (x1, y1, x2, y2, lbl, ly) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" style="stroke:var(--text2)" stroke-width="1.6" marker-end="url(#${id})"/>`
    + (lbl ? txt((x1 + x2) / 2, ly ?? (Math.min(y1, y2) - 5), lbl, "--text2", 400, 11.5) : "");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${withRequest
      ? "The wall thermostat's request and the room sensor go to this thermostat, which switches the heating relay only while both want heat"
      : "Only the room sensor goes to this thermostat, which switches the heating relay itself"}">
    <defs><marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" style="fill:var(--text2)"/></marker></defs>
    ${withRequest ? box(4, 10, 112, 46, "--ct-heat", .22) : box(4, 10, 112, 46, "", 1, true)}
    ${txt(60, 30, "Wall thermostat", withRequest ? "--text" : "--text2")}${txt(60, 46, withRequest ? "request sensor" : "not set", "--text2", 400, 12)}
    ${box(4, 80, 112, 46, "--ct-soft2", 1)}${txt(60, 100, "Room sensor")}${txt(60, 116, "temperature", "--text2", 400, 12)}
    ${box(142, 30, 114, 76, "--accent", .2)}${txt(199, 56, "This thermostat")}
    ${withRequest ? txt(199, 74, "heats only while", "--text2", 400, 12) + txt(199, 89, "both want heat", "--text2", 400, 12)
      : txt(199, 74, "decides alone,", "--text2", 400, 12) + txt(199, 89, "by the deviation", "--text2", 400, 12)}
    ${box(300, 30, 116, 76, "--ct-heat", .55)}${txt(358, 56, "Heating relay", "--text")}${txt(358, 74, "underfloor", "--text", 400, 12)}${txt(358, 89, "heating", "--text", 400, 12)}
    ${withRequest ? arrow(116, 38, 140, 52, "") : ""}${arrow(116, 98, 140, 84, "")}
    ${arrow(256, 74, 298, 74, "on / off", 66)}</svg>`;
}
// Radiator valves: the thermostat decides whether the room may heat and the setpoint;
// each valve then regulates itself with its own sensor.
function trvFlowSvg(target, off){
  const W = 420, H = 168, id = "trva";
  const box = (x, y, w, h, c, op) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" ${sv(c, `;opacity:${op}`)}/>`;
  const txt = (x, y, t, c = "--text", w = 600, sz = 13) => `<text x="${x}" y="${y}" font-size="${sz}" font-weight="${w}" text-anchor="middle" ${sv(c)}>${t}</text>`;
  const arrow = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" style="stroke:var(--text2)" stroke-width="1.6" marker-end="url(#${id})"/>`;
  const valve = (x, y) => `<g transform="translate(${x} ${y})">${[0, 8, 16, 24].map(dx => `<rect x="${dx}" y="0" width="5.5" height="24" rx="2.75" ${sv("--ct-heat", ";opacity:.75")}/>`).join("")}</g>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="The thermostat sends each radiator valve heat with a setpoint of ${f1(target + off)} °C, or off while the room may not heat">
    <defs><marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" style="fill:var(--text2)"/></marker></defs>
    ${box(4, 8, 150, 64, "--accent", .2)}${txt(79, 30, "This thermostat")}${txt(79, 47, `target ${f1(target)} °C`, "--text2", 400, 12)}${txt(79, 62, "schedule · Away · Override", "--text2", 400, 10.5)}
    ${box(4, 96, 150, 64, "--ct-soft2", 1)}${txt(79, 118, "May the room heat?")}${txt(79, 135, "mode · master switch", "--text2", 400, 12)}${txt(79, 150, "season · window", "--text2", 400, 12)}
    ${arrow(79, 94, 79, 74)}
    ${box(222, 8, 194, 64, "--ct-heat", .22)}${valve(234, 28)}${txt(334, 32, "Valves heat")}${txt(334, 50, `setpoint ${f1(target + off)} °C`, "--text", 400, 12.5)}${txt(334, 65, "each regulates itself", "--text2", 400, 11.5)}
    ${box(222, 96, 194, 64, "--ct-soft2", 1)}${txt(319, 124, "Valves off", "--text2")}${txt(319, 142, "(or lowest setpoint)", "--text2", 400, 11.5)}
    ${arrow(154, 40, 220, 40)}${txt(187, 33, "yes", "--text2", 600, 11.5)}${txt(187, 56, `${off >= 0 ? "+" : "−"}${f1(Math.abs(off))} °C`, "--ct-heat-text", 600, 11.5)}
    ${arrow(154, 128, 220, 128)}${txt(187, 121, "no", "--text2", 600, 11.5)}</svg>`;
}
// The valve offset: a valve measures next to its radiator, warmer than the room.
function trvOffsetSvg(target, off, [from, to] = ["room target", "valve setpoint"]){
  const W = 420, H = 120, L = 20, R = W - 20, set = target + off, vmin = Math.min(target, set) - 2, vmax = Math.max(target, set) + 2;
  const x = v => L + (v - vmin) / (vmax - vmin) * (R - L);
  // Two marks close together: each label on its own side.
  const near = Math.abs(x(set) - x(target)) < 110, side = v => !near || set === target ? "middle" : v === Math.min(set, target) ? "end" : "start";
  const mark = (v, c, top, bottom) => `<line x1="${x(v)}" x2="${x(v)}" y1="44" y2="76" style="stroke:var(${c})" stroke-width="2.5"/>`
    + `<text x="${x(v)}" y="34" font-size="13" font-weight="600" text-anchor="${side(v)}" ${sv(c)}>${top}</text>`
    + `<text x="${x(v)}" y="94" font-size="12.5" text-anchor="${side(v)}" ${sv("--text2")}>${bottom}</text>`;
  const same = Math.abs(off) < 0.05;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${capFirst(from)} ${f1(target)} °C, ${to} ${f1(set)} °C">
    <rect x="${L}" y="52" width="${R - L}" height="16" rx="8" ${sv("--ct-soft2")}/>
    ${same ? "" : `<rect x="${x(Math.min(target, set))}" y="52" width="${Math.abs(x(set) - x(target))}" height="16" ${sv("--ct-heat", ";opacity:.45")}/>`}
    ${same ? mark(target, "--ct-heat-text", "target = valve setpoint", `${f1(target)} °C`)
      : mark(target, "--text", from, `${f1(target)} °C`) + mark(set, "--ct-heat-text", to, `${f1(set)} °C`)}
    <text x="${R}" y="${H - 4}" font-size="12.5" text-anchor="end" ${sv("--text2")}>temperature →</text></svg>`;
}
/* ---- iFeel ---- */
// What a heating A/C is told for a room at `room` °C, and what that makes it do: the same rules as ifeel.py.
function ifeelTold(room, v, exact){
  const sp = Math.round(v.target / v.ifAcStep) * v.ifAcStep, past = Math.round((room - v.target) * 100) / 100, cap = x => Math.max(-5, Math.min(5, x));
  const to = (x, how) => Math.round(Math[how](Math.round(x / v.ifStep * 1e6) / 1e6) * v.ifStep * 100) / 100, near = x => to(x + v.ifStep / 2, "floor");
  if (exact) return [near(sp + cap(past)), "exact"];
  if (past <= -v.ifStart) return [to(sp + cap(Math.min(-v.ifAcStart, past)), "floor"), "start"];
  if (past <= -Math.min(v.ifReduce, v.ifStart)) return [to(sp - Math.max(0, Math.min(1, v.ifAcStart - v.ifStep)), "ceil"), "more"];
  if (past >= v.ifStop) return [to(sp + cap(Math.max(v.ifAcStop, past)), "ceil"), "stop"];
  return [near(sp), "hold"];
}
const IFEEL_DOES = { start:"The A/C heats hard", more:"It keeps its power up", hold:"It eases off", stop:"It stops" };
// The four zones around the target on one temperature scale: [from, to, color, opacity]. Mirrored while cooling.
function ifeelZones(v, lo, hi){
  const s = v.cooling ? -1 : 1, c = v.cooling ? "--ct-cool" : "--ct-heat", red = Math.min(v.ifReduce, v.ifStart);
  const at = [-99, -v.ifStart, -red, v.ifStop, 99].map(d => Math.min(hi, Math.max(lo, v.target + s * d)));
  return [[c, .8], [c, .42], ["--ct-ok", .3], ["--text2", .35]].map(([col, op], i) => [Math.min(at[i], at[i + 1]), Math.max(at[i], at[i + 1]), col, op]);
}
// The zones as a bar, with the room on it. `nums`: numbers in the zones; `told`: what the A/C is told.
function ifeelScaleSvg(v, room, { nums = false, told = null } = {}){
  const W = 420, L = 12, R = W - 12, span = Math.max(v.ifStart, v.ifStop) * 2 + 0.2, lo = v.target - span, hi = v.target + span, top = told === null ? 30 : 50, H = top + 62;
  const x = t => L + (Math.min(hi, Math.max(lo, t)) - lo) / (hi - lo) * (R - L), zones = ifeelZones(v, lo, hi);
  const rx = x(room), mid = Math.min(R - 62, Math.max(L + 62, rx)), id = `ifz${nums ? 1 : 0}`;
  // Labels below: the target first, then those that don't touch one that is there.
  const put = [], label = t => { const p = x(t); if (put.some(q => Math.abs(q - p) < 40)) return ""; put.push(p); return `<text x="${p.toFixed(1)}" y="${top + 40}" font-size="12.5" text-anchor="middle" ${sv("--text2")}>${f1(t)}</text>`; };
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Target ${f1(v.target)} °C, room ${f1(room)} °C${told === null ? "" : `, the A/C is told ${f1(told)} °C`}">
    <clipPath id="${id}"><rect x="${L}" y="${top}" width="${R - L}" height="22" rx="11"/></clipPath>
    <g clip-path="url(#${id})">${zones.map(([a, b, c, op]) => `<rect x="${x(a).toFixed(1)}" y="${top}" width="${(x(b) - x(a)).toFixed(1)}" height="22" ${sv(c, `;opacity:${op}`)}/>`).join("")}</g>
    ${nums ? zones.map(([a, b], i) => x(b) - x(a) < 14 ? "" : `<text x="${((x(a) + x(b)) / 2).toFixed(1)}" y="${top + 16}" font-size="13" font-weight="700" text-anchor="middle" ${sv("--text")}>${i + 1}</text>`).join("") : ""}
    <line x1="${x(v.target)}" x2="${x(v.target)}" y1="${top - 4}" y2="${top + 26}" style="stroke:var(--text)" stroke-width="2"/>
    ${label(v.target)}${zones.slice(0, 3).map(z => label(v.cooling ? z[0] : z[1])).join("")}
    <path d="M${(rx - 6).toFixed(1)} ${top - 12}h12l-6 9z" ${sv("--accent")}/><text x="${mid.toFixed(1)}" y="${top - 17}" font-size="13" font-weight="600" text-anchor="middle" ${sv("--accent")}>room ${f1(room)} °C</text>
    ${told === null ? "" : `<text x="${mid.toFixed(1)}" y="${top - 35}" font-size="13" font-weight="600" text-anchor="middle" ${sv("--text")}>told ${f1(told)} °C</text>`}
    <text x="${L}" y="${H - 3}" font-size="12.5" ${sv("--text2")}>target ${f1(v.target)} °C</text><text x="${R}" y="${H - 3}" font-size="12.5" text-anchor="end" ${sv("--text2")}>room temperature →</text></svg>`;
}
// What the slider on the feedback help shows: a room temperature, and what it leads to.
function ifeelTryHtml(v, room){
  const [told, does] = ifeelTold(room, v);
  return `${ifeelScaleSvg({ ...v, cooling:false }, room, { nums:true, told })}<p class="hcap"><b>${IFEEL_DOES[does]}.</b> Exact would tell it ${f1(ifeelTold(room, v, true)[0])} °C.</p>`;
}
// The room over time with the zones behind it, and what the A/C does. `hl`: the threshold this help is about.
function ifeelTimeSvg(v, hl){
  const W = 420, H = 246, L = 46, R = W - 92, T = 10, B = 176, sy = 202, span = Math.max(v.ifStart, v.ifStop, 0.35) * 1.75, lo = v.target - span, hi = v.target + span;
  const y = t => T + (hi - t) / (hi - lo) * (B - T), X = i => L + i / 240 * (R - L), red = Math.min(v.ifReduce, v.ifStart);
  let t = v.target - v.ifStart * 1.35, on = false; const pts = [], runs = [];
  for (let i = 0; i <= 240; i++) {
    const past = t - v.target; if (past <= -v.ifStart) on = true; else if (past >= v.ifStop) on = false;
    const does = !on ? "off" : past <= -red ? "hard" : "ease", last = runs.at(-1);
    if (last?.does === does) last.b = i; else runs.push({ does, a:i, b:i });
    pts.push(`${X(i).toFixed(1)},${y(t).toFixed(1)}`);
    t += span * (does === "hard" ? 0.032 : does === "ease" ? 0.017 : -0.02);
  }
  const lines = [["ifStart", v.target - v.ifStart, "--ct-heat-text", "start"], ["ifReduce", v.target - red, "--ct-heat-text", "reduce power"], ["ifStop", v.target + v.ifStop, "--text2", "stop"]].sort((a, b) => (b[0] === hl) - (a[0] === hl));
  const put = [], free = p => put.every(q => Math.abs(q - p) > 13) && !!put.push(p);
  const line = ([k, at, c, name]) => { const me = k === hl, p = y(at);
    return `<line x1="${L}" x2="${R}" y1="${p}" y2="${p}" style="stroke:var(${c})" stroke-width="${me ? 2.6 : 1.2}"${me ? "" : ' stroke-dasharray="4 4"'}/>`
      + (free(p) ? `<text x="${L - 6}" y="${p + 4}" font-size="12.5" font-weight="${me ? 700 : 400}" text-anchor="end" ${sv(c)}>${f1(at)}</text><text x="${R + 6}" y="${p + 4}" font-size="12.5" font-weight="${me ? 700 : 400}" ${sv(c)}>${name}</text>` : ""); };
  const bars = { hard:1, ease:.5 };
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="The room warms up and cools down between ${f1(v.target - v.ifStart)} and ${f1(v.target + v.ifStop)} °C">
    ${ifeelZones({ ...v, cooling:false }, lo, hi).map(([a, b, c, op]) => `<rect x="${L}" y="${y(b).toFixed(1)}" width="${R - L}" height="${(y(a) - y(b)).toFixed(1)}" ${sv(c, `;opacity:${(op * .4).toFixed(2)}`)}/>`).join("")}
    ${lines.map(line).join("")}
    <line x1="${L}" x2="${R}" y1="${y(v.target)}" y2="${y(v.target)}" style="stroke:var(--text2)" stroke-width="1"/>${free(y(v.target)) ? `<text x="${L - 6}" y="${y(v.target) + 4}" font-size="12.5" text-anchor="end" ${sv("--text2")}>${f1(v.target)}</text><text x="${R + 6}" y="${y(v.target) + 4}" font-size="12.5" ${sv("--text2")}>target</text>` : ""}
    <polyline points="${pts.join(" ")}" fill="none" style="stroke:var(--text)" stroke-width="2.2" stroke-linejoin="round"/>
    <text x="${L}" y="${sy - 6}" font-size="12.5" ${sv("--text2")}>A/C power</text><rect x="${L}" y="${sy}" width="${R - L}" height="16" rx="4" ${sv("--line")}/>
    ${runs.filter(r => bars[r.does]).map(r => { const h = r.does === "hard" ? 16 : 8; return `<rect x="${X(r.a).toFixed(1)}" y="${sy + 16 - h}" width="${Math.max(2, X(Math.min(240, r.b + 1)) - X(r.a)).toFixed(1)}" height="${h}" rx="2" ${sv("--ct-heat", `;opacity:${bars[r.does]}`)}/>`; }).join("")}
    <text x="${L}" y="${H - 6}" font-size="12.5" ${sv("--text2")}>tall: hard · low: easing off · empty: stopped</text><text x="${W - 8}" y="${H - 6}" font-size="12.5" text-anchor="end" ${sv("--text2")}>time →</text></svg>`;
}
// Where an A/C starts and stops: one bar per way, on a shared scale.
function ifeelSwingSvg(rows, at, atLabel){
  const W = 420, L = 64, R = W - 26, lh = 48, H = rows.length * lh + 30, lo = Math.min(...rows.map(r => r.lo)) - 0.3, hi = Math.max(...rows.map(r => r.hi)) + 0.3, x = t => L + (t - lo) / (hi - lo) * (R - L);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${rows.map(r => `${r.n}: from ${f1(r.lo)} to ${f1(r.hi)} °C`).join("; ")}">
    <line x1="${x(at)}" x2="${x(at)}" y1="2" y2="${H - 18}" style="stroke:var(--text)" stroke-width="1.6" stroke-dasharray="4 3"/>
    ${rows.map((r, i) => { const y = 8 + i * lh; return `<text x="${L - 10}" y="${y + 17}" font-size="13" font-weight="600" text-anchor="end" ${sv("--text")}>${r.n}</text>
      <rect x="${L}" y="${y + 8}" width="${R - L}" height="8" rx="4" ${sv("--ct-soft2")}/><rect x="${x(r.lo).toFixed(1)}" y="${y}" width="${(x(r.hi) - x(r.lo)).toFixed(1)}" height="24" rx="6" ${sv(r.c, `;opacity:${r.o}`)}/>
      <text x="${x(r.lo).toFixed(1)}" y="${y + 38}" font-size="12.5" text-anchor="middle" ${sv("--text2")}>${r.l || ""}${f1(r.lo)}</text><text x="${x(r.hi).toFixed(1)}" y="${y + 38}" font-size="12.5" text-anchor="middle" ${sv("--text2")}>${r.h || ""}${f1(r.hi)}</text>`; }).join("")}
    <text x="${x(at)}" y="${H - 4}" font-size="12.5" font-weight="600" text-anchor="middle" ${sv("--text")}>${atLabel} ${f1(at)} °C</text></svg>`;
}
// Small pictures: an A/C unit and an IR emitter.
const acPic = (x, y, label, c = "--ct-soft2") => `<rect x="${x}" y="${y}" width="104" height="34" rx="8" style="fill:var(${c});stroke:var(--text2)" stroke-width="1.4"/><path d="M${x + 14} ${y + 25}h76" style="stroke:var(--text2)" stroke-width="2.4" stroke-linecap="round"/><text x="${x + 52}" y="${y + 17}" font-size="12.5" font-weight="600" text-anchor="middle" ${sv("--text")}>${label}</text>`;
const emitterPic = (x, y) => `<rect x="${x}" y="${y}" width="30" height="38" rx="8" ${sv("--accent")}/><circle cx="${x + 15}" cy="${y + 13}" r="5" ${sv("--surface")}/><path d="M${x + 9} ${y + 27}h12" style="stroke:var(--surface)" stroke-width="2.4" stroke-linecap="round"/>`;
// Why iFeel: the unit sits in the warm air under the ceiling, the sensor where you are.
function ifeelRoomSvg(target){
  const up = target + 3;
  return `<svg viewBox="0 0 420 196" role="img" aria-label="Under the ceiling, where the A/C measures, it is ${f1(up)} °C; where you sit it is ${f1(target)} °C. The thermostat sends the A/C the second one.">
    <defs><linearGradient id="ifair" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--ct-heat)" stop-opacity=".42"/><stop offset=".6" style="stop-color:var(--ct-heat)" stop-opacity=".06"/><stop offset="1" style="stop-color:var(--ct-cool)" stop-opacity=".16"/></linearGradient>
      <marker id="ifarr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" ${sv("--accent")}/></marker></defs>
    <rect x="4" y="4" width="412" height="170" rx="12" style="fill:url(#ifair);stroke:var(--line)" stroke-width="1.4"/>
    ${acPic(22, 18, "A/C", "--surface")}<text x="138" y="32" font-size="13" font-weight="600" ${sv("--ct-heat-text")}>${f1(up)} °C up here</text><text x="138" y="48" font-size="12.5" ${sv("--text2")}>its own sensor</text>
    <path d="M30 172v-34a8 8 0 0 1 8-8h6a8 8 0 0 1 8 8v10h62v-10a8 8 0 0 1 8-8h6a8 8 0 0 1 8 8v34z" ${sv("--text2", ";opacity:.35")}/><circle cx="83" cy="112" r="11" ${sv("--text2", ";opacity:.55")}/><path d="M66 148v-10a17 14 0 0 1 34 0v10z" ${sv("--text2", ";opacity:.55")}/>
    <rect x="166" y="128" width="100" height="36" rx="10" style="fill:var(--surface);stroke:var(--accent)" stroke-width="1.6"/><text x="216" y="143" font-size="12.5" text-anchor="middle" ${sv("--text2")}>room sensor</text><text x="216" y="158" font-size="13" font-weight="700" text-anchor="middle" ${sv("--accent")}>${f1(target)} °C</text>
    <path d="M266 146H334V122" fill="none" style="stroke:var(--accent)" stroke-width="2" marker-end="url(#ifarr)"/>
    ${emitterPic(319, 80)}<text x="356" y="97" font-size="12.5" ${sv("--text")}>IR</text><text x="356" y="111" font-size="12.5" ${sv("--text")}>emitter</text>
    <path d="M316 92 C270 86 200 80 132 56" fill="none" style="stroke:var(--accent)" stroke-width="2" stroke-dasharray="2 6" stroke-linecap="round" marker-end="url(#ifarr)"/><text x="236" y="70" font-size="13" font-weight="600" ${sv("--accent")}>told by infrared</text>
    <text x="210" y="192" font-size="12.5" text-anchor="middle" ${sv("--text2")}>an example, while heating</text></svg>`;
}
// A remote's message: the temperature on its own, or inside the full command. `now`: the kind in use.
function ifeelMessageSvg(now){
  const row = (y, parts, label, kind) => { let x = 12; const on = now === kind;
    return `<text x="12" y="${y}" font-size="13" font-weight="600" ${sv(on ? "--accent" : "--text")}>${label}${on ? " · your choice" : ""}</text>` + parts.map(([t, w, hot]) => { const s = `<rect x="${x}" y="${y + 10}" width="${w}" height="30" rx="7" style="fill:var(${hot ? "--ct-heat" : "--text2"});opacity:${hot ? .45 : .2}"/><text x="${x + w / 2}" y="${y + 30}" font-size="12.5" font-weight="600" text-anchor="middle" ${sv("--text")}>${t}</text>`; x += w + 6; return s; }).join(""); };
  return `<svg viewBox="0 0 420 132" role="img" aria-label="Some remotes send the room temperature on its own, others inside a command with the mode, set temperature and fan speed">
    ${row(16, [["room 21 °C", 96, true]], "On its own", "own")}${row(82, [["mode", 64], ["set to", 64], ["fan", 56], ["iFeel on", 74], ["room 21 °C", 96, true]], "Inside the full command", "full")}</svg>`;
}
function ifeelEmitterSvg(){
  const half = (x, ok) => `${acPic(x + 46, 10, "A/C")}${emitterPic(x + 83, 112)}
    ${ok ? [0, 1, 2].map(i => `<path d="M${x + 84 - i * 9} ${100 - i * 16}q${14 + i * 9} ${-12 - i * 3} ${28 + i * 18} 0" fill="none" style="stroke:var(--accent)" stroke-width="2.6" stroke-linecap="round"/>`).join("")
      : `<path d="M${x + 84} 102q14 -12 28 0" fill="none" style="stroke:var(--accent)" stroke-width="2.6" stroke-linecap="round"/><rect x="${x + 36}" y="70" width="124" height="12" rx="3" ${sv("--text2", ";opacity:.6")}/>`}
    <circle cx="${x + 24}" cy="130" r="12" ${sv(ok ? "--ct-ok" : "--ct-danger")}/><path d="${ok ? `M${x + 18} 130l4 4 8-8` : `M${x + 19} 125l10 10M${x + 29} 125l-10 10`}" fill="none" style="stroke:#fff" stroke-width="2.4" stroke-linecap="round"/>
    <text x="${x + 98}" y="170" font-size="12.5" text-anchor="middle" ${sv("--text2")}>${ok ? "a clear view" : "something in the way"}</text>`;
  return `<svg viewBox="0 0 420 178" role="img" aria-label="The emitter needs a clear view of the A/C; a shelf or a door in between blocks it">${half(4, true)}<line x1="210" x2="210" y1="10" y2="168" style="stroke:var(--line)"/>${half(216, false)}</svg>`;
}
const fig = (svg, cap, extra = "") => `<div class="hfig">${svg}${extra}${cap ? `<p class="hcap">${cap}</p>` : ""}</div>`;
const tip = (t, warn) => `<div class="htip${warn ? " warn" : ""}">${t}</div>`;
// A threshold's drawing with a slider, to see what another value would do. It changes nothing.
const ifeelThreshold = (v, key, min, max) => fig(`<div id="hfig">${ifeelTimeSvg(v, key)}</div>`, `With a target of ${f1(v.target)} °C, while heating.`,
  `<div class="htry"><label for="help-if">Try it</label><input type="range" id="help-if" data-bind="help.if" data-key="${key}" min="${min}" max="${max}" step="0.05" value="${v[key]}"><b id="help-ifv">${f1(v[key])} °C</b></div>`);
// Each entry: title, and body(v) with v from helpVals() (deviation's slider value in v.try).
const HELP = {
  deviation: { title:"Deviation (hysteresis)", body: v => `
    <p>The thermostat doesn't switch the heating exactly at the target. It waits until the room is <b>a bit below</b> the target to start, and <b>a bit above</b> it to stop. The deviation is that distance, in °C; the band between the two is the <i>hysteresis</i>.</p>
    ${fig(`<div id="hfig">${hystSvg(v.try, v.target)}</div>`, `With a target of ${f1(v.target)} °C. Shaded: the band where it keeps doing what it was doing. A small deviation keeps the room closer to the target but switches more often; a large one switches less, and the room swings more.`,
      `<div class="htry"><label for="help-dev">Try it</label><input type="range" id="help-dev" data-bind="help.dev" min="0.1" max="1.5" step="0.1" value="${v.try}"><b id="help-devv">± ${f1(v.try)} °C</b></div>`)}
    <h4>How it works</h4>
    <ol><li>The room cools down to <b>target − deviation</b>: heating starts.</li>
      <li>It keeps heating past the target, up to <b>target + deviation</b>: heating stops.</li>
      <li>In between, nothing changes: it keeps doing what it was doing. That stops the relay from clicking on and off around one temperature.</li></ol>
    <p>A/C cooling uses the same deviation, around its cooling target (see <i>Cooling offset</i>). With <i>A/C regulates itself</i>, the A/C stays on and the deviation only decides when it starts heating or cooling.</p>
    <h4>What to choose</h4>
    <table class="hrec"><tr><th>Device</th><th>Deviation</th></tr>
      <tr><td>Underfloor heating: slow, and the floor keeps warming after it stops</td><td>0.2 – 0.3 °C</td></tr>
      <tr><td>A/C, on/off by room sensor</td><td>0.5 – 1 °C</td></tr>
      <tr><td>A/C that regulates itself</td><td>0.3 – 0.5 °C</td></tr></table>
    ${tip("If the room overshoots the target a lot, lower the deviation. If the relay switches often, or the A/C starts and stops every few minutes, raise it.")}
    <p class="hint">From ${PARAMS.deviation.min} to ${PARAMS.deviation.max} °C, in steps of 0.1. Now: ${f1(v.dev)} °C.</p>` },
  window_grace: { title:"Window grace time", body: v => `
    <p>When a window opens, heating and cooling don't stop straight away: they go on for this many seconds. If the window is closed again within that time, nothing is interrupted.</p>
    <p>The A/C is never <em>started</em> while the window is open, even within the grace time: a start would commit it to its minimum run time with the window open. An A/C that is already running keeps going through the grace time like the other devices.</p>
    ${fig(timelineSvg([{ n:"Window", bars:[[20, 75, "--accent", "open"]] }, { n:"Heating", bars:[[0, 20, "--ct-heat", "on"], [20, 34, "--ct-heat", "grace", true], [75, 100, "--ct-heat", "on"]] }],
      [{ t:20, l:"opens", a:"end" }, { t:34, l:`+${f1(v.grace)} s`, c:"--ct-heat-text", a:"start" }, { t:75, l:"closes" }]),
      "Heating goes on during the grace time, stops while the window stays open, and resumes once it is closed.")}
    <h4>Why</h4>
    <p>A short opening (letting the cat out, a door that bumps its sensor) shouldn't turn the heating off and on. Airing the room should, so you don't heat the street.</p>
    <ul><li><b>0</b>: stop the moment the window opens.</li><li><b>30 – 120 s</b>: suits most rooms.</li><li>Up to 3600 s (1 hour).</li></ul>
    ${tip("It holds for the underfloor heating and the A/C. When the A/C went off because of the window, its <i>restart delay</i> still applies once the window is closed.")}` },
  cool_offset: { title:"Cooling offset", body: v => `
    <p>In <b>Auto</b>, the A/C can heat and cool. If it heated and cooled around the same temperature, it would keep flipping between the two. The cooling offset puts the cooling target <b>above</b> the heating target, so there is a comfortable gap where neither runs.</p>
    ${fig(bandsSvg(v.target, v.dev, v.off), `With a target of ${f1(v.target)} °C, a deviation of ${f1(v.dev)} °C and an offset of ${f1(v.off)} °C.`)}
    <ul><li>In <b>Cool</b> mode the offset isn't used: the A/C cools to the target itself.</li><li>In <b>Heat</b> mode there is no cooling, so it doesn't matter.</li></ul>
    ${tip(`2 – 3 °C suits most rooms. Keep it above twice the deviation (now ${f1(2 * v.dev)} °C), so the two bands never touch.`, v.off <= 2 * v.dev)}` },
  "in:trv_entities": { title:"Radiator valves (TRVs)", body: v => `
    <p>Thermostatic radiator valves, as Home Assistant <i>climate</i> entities (Zigbee, Z-Wave, Tado, Netatmo, &hellip;). Add one line per valve in the room; up to ${TRV.max}. They are <b>optional</b> and work beside the underfloor heating and the A/C.</p>
    ${fig(trvFlowSvg(v.target, v.trvOff), `With a target of ${f1(v.target)} °C and a valve offset of ${f1(v.trvOff)} °C.`)}
    <h4>How they are driven</h4>
    <ol><li>While the room <b>may heat</b> (Heat or Auto mode, heating allowed, window closed), each valve is set to <b>heat</b>, with the target plus the <i>valve offset</i> as its setpoint.</li>
      <li>Otherwise (Off or Cool mode, master switch off, the season, an open window) each valve is turned <b>off</b>; a valve with no Off mode gets its lowest setpoint.</li>
      <li>Each valve <b>regulates itself</b> with its own sensor: it opens and closes to hold its setpoint. It doesn't wait for the wall thermostat or the room sensor.</li></ol>
    <p>The schedule, Away and Override change the target, and the valves follow. A change made on a valve itself lasts until the next schedule period.</p>
    ${fig(timelineSvg([{ n:"Window", bars:[[44, 70, "--accent", "open"]] }, { n:"Valves", bars:[[0, 54, "--ct-heat", "heat"], [54, 70, "--text2", "off", true], [70, 100, "--ct-heat", "heat"]] }],
      [{ t:44, l:"opens", a:"end" }, { t:54, l:"grace over", a:"start", r:1 }, { t:70, l:"closes", a:"start" }]),
      "An open window turns the valves off once its grace time is over, like the other devices.")}
    ${tip("If a valve has its own open-window detection, it can stay on: the two don't fight. Turn off <b>Radiator valves</b> under Devices to stop using them without removing them.")}` },
  trv_offset: { title:"Radiator valve offset", body: v => `
    <p>A valve measures the temperature <b>right next to its radiator</b>, where it is warmer than in the middle of the room. Held at the room&rsquo;s target, it closes too soon and the room stays cool. The offset is added to the target for the valves&rsquo; setpoint.</p>
    ${fig(trvOffsetSvg(v.target, v.trvOff), `With a target of ${f1(v.target)} °C and an offset of ${f1(v.trvOff)} °C, the valves heat to ${f1(v.target + v.trvOff)} °C.`)}
    <ul><li><b>0</b>: the valves get the target itself.</li><li><b>+0.5 – +2 °C</b>: the room stays below the target while the valves are satisfied.</li><li><b>Negative</b>: the room ends up warmer than the target.</li></ul>
    ${tip("Compare the room sensor with the valve's own reading after an hour of heating, and set the offset to the gap. Some valves can also use an external sensor or a calibration of their own: then leave this at 0.")}
    <p class="hint">From ${PARAMS.trv_offset.min} to +${PARAMS.trv_offset.max} °C, in steps of ${PARAMS.trv_offset.step}. Now: ${f1(v.trvOff)} °C.</p>` },
  presence_setback: { title:"Lower temperature when the room is empty", body: v => `
    <p>With a <b>presence sensor</b> on the Inputs tab, the room can save energy while nobody is in it. Once the sensor has seen nobody for the <i>room empty</i> time, the heating target is <b>lowered</b> by this much, and the A/C&rsquo;s cooling target <b>raised</b> by as much. When someone is detected again, the target goes back, at once or after the <i>someone back</i> time.</p>
    <p>Only in the periods whose temperature has <b>React to room presence</b> checked, in Settings. A presence sensor may miss someone asleep or sitting still, so leave it unchecked for temperatures like <b>Sleep</b>: the room then never drops below the temperature you set. While <b>Manual override</b> is on, the target you set is never lowered.</p>
    <ul><li><b>0</b>: never lower the target.</li><li><b>1 – 3 °C</b>: suits most rooms; the room warms up again quickly.</li><li>Up to ${PARAMS.presence_setback.max} °C.</li></ul>
    ${tip("An unavailable or unknown presence sensor counts as someone being there: the target is not lowered.")}
    <p class="hint">From ${PARAMS.presence_setback.min} to ${PARAMS.presence_setback.max} °C, in steps of ${PARAMS.presence_setback.step}. Now: ${f1(v.setback)} °C, so a target of ${f1(v.target)} °C becomes ${f1(v.target - v.setback)} °C.</p>` },
  presence_delay: { title:"Room empty for", body: v => `
    <p>How long the presence sensor must see <b>nobody</b> before the target is lowered. A short trip out of the room, or a sensor that loses someone for a moment, then changes nothing.</p>
    <ul><li><b>0</b>: lower the target as soon as nobody is detected.</li><li><b>10 – 30 min</b>: suits most rooms.</li><li>Up to ${PARAMS.presence_delay.max} minutes.</li></ul>
    <p class="hint">Now: ${f1(v.emptyFor)} min.</p>` },
  presence_return_delay: { title:"Someone back for", body: v => `
    <p>Once the room has been empty and its target lowered, how long the presence sensor must see <b>someone</b> again before the target goes back to normal. Someone passing through, or a pet setting the sensor off, then doesn&rsquo;t heat the room up again.</p>
    <p>If the sensor sees nobody again before the time is up, the target simply stays lowered.</p>
    <ul><li><b>0</b>: back to normal as soon as someone is detected.</li><li><b>2 – 10 min</b>: ignores short visits.</li><li>Up to ${PARAMS.presence_return_delay.max} minutes.</li></ul>
    ${tip("An unavailable or unknown presence sensor brings the target back at once.")}
    <p class="hint">Now: ${f1(v.backFor)} min.</p>` },
  timing: { title:"Window and A/C timing", body: v => {
    const sec = `${f1(v.grace)} s`, run = `${f1(v.minrun)} min`, rest = `${f1(v.restart)} min`;
    return `
    <p>Three times decide when the devices stop and start around an open window: the <b>window grace time</b> (now ${sec}), the <b>A/C minimum run time</b> (${run}) and the <b>A/C restart delay</b> (${rest}). The grace time decides <i>whether</i> the room wants heat or cooling; the two A/C times only decide <i>when</i> the A/C may follow, and they always win.</p>
    <h4>The window opens while the A/C runs</h4>
    ${fig(timelineSvg([
        { n:"Window", bars:[[22, 62, "--accent", "open"]] },
        { n:"Floor", bars:[[0, 22, "--ct-heat", "on"], [22, 32, "--ct-heat", "", true], [62, 100, "--ct-heat", "on"]] },
        { n:"A/C", bars:[[8, 32, "--ct-heat", "heat"], [32, 48, "--ct-heat", "min run", true], [48, 82, "--text2", "resting", true], [82, 100, "--ct-heat", "heat"]] }],
      [{ t:8, l:"A/C starts", a:"end", r:1 }, { t:22, l:"opens", a:"end" }, { t:32, l:`+${sec}`, c:"--ct-heat-text", a:"start" }, { t:48, l:`start +${run}`, c:"--ct-heat-text", a:"start", r:1 },
       { t:62, l:"closes", a:"start" }, { t:82, l:`off +${rest}`, c:"--ct-heat-text", a:"start", r:1 }]),
      "Not to scale. The A/C started just before the window opened: it runs on past the grace time until its minimum run time is over. After the window closes, the floor heating comes back at once, the A/C only once its restart delay is over.")}
    <h4>The window opens while the A/C rests</h4>
    ${fig(timelineSvg([
        { n:"Window", bars:[[24, 62, "--accent", "open"]] },
        { n:"A/C", bars:[[0, 34, "--text2", "resting", true], [34, 62, "--text2", "waits", true], [62, 100, "--ct-heat", "heat"]] }],
      [{ t:24, l:"opens", a:"end" }, { t:34, l:"rest over", a:"end", r:1 }, { t:40, l:`+${sec}`, c:"--ct-heat-text", a:"start" }, { t:62, l:"closes", a:"start" }]),
      "Not to scale. The restart delay ends while the window is open: the A/C isn't started, even within the grace time, and starts once the window is closed.")}
    <h4>In short</h4>
    <ol><li><b>Window opens</b>: nothing changes for the grace time. A window closed again within it interrupts nothing.</li>
      <li><b>Grace time over</b>: the floor heating and the radiator valves stop at once. The A/C stops too, but no sooner than its minimum run time after it started.</li>
      <li><b>While the window is open</b>: the A/C is never started, not even within the grace time, since a start would commit it to its minimum run time.</li>
      <li><b>Window closes</b>: the floor heating and the valves resume at once. The A/C starts once its restart delay, counted from when it went off, is over, at once if it already is.</li></ol>
    ${tip("An A/C started by hand is left alone: the thermostat only stops an A/C it started itself.")}`; } },
  ac_restart_delay: { title:"A/C restart delay", body: v => `
    <p>A compressor that has stopped must rest before it starts again: the pressure in its refrigerant circuit needs time to even out. Starting it too soon wears it, and can trip its own protection.</p>
    ${fig(timelineSvg([{ n:"Wanted", bars:[[0, 30, "--ct-heat", "heat"], [40, 100, "--ct-heat", "heat"]] }, { n:"A/C", bars:[[0, 30, "--ct-heat", "running"], [30, 58, "--text2", "resting", true], [58, 100, "--ct-heat", "running"]] }],
      [{ t:30, l:"goes off", a:"end" }, { t:40, l:"wanted again", a:"start", r:1 }, { t:58, l:`+${f1(v.restart)} min`, c:"--ct-heat-text", a:"start" }]),
      "The room wants heat again soon after the A/C stopped; it starts once the restart delay is over.")}
    <p>It applies after every stop: the room reached its temperature, a window opened, a period turned Off, a master switch went off, or someone turned the A/C off by hand.</p>
    ${tip("3 – 5 minutes is usual. Check the A/C's manual: many have a 3-minute guard of their own.")}` },
  ac_min_run: { title:"A/C minimum run time", body: v => `
    <p>Once the A/C has started, it runs at least this long, even when the room is comfortable sooner. Very short runs are hard on a compressor and use more energy per degree.</p>
    ${fig(timelineSvg([{ n:"Wanted", bars:[[10, 24, "--ct-heat", "heat"]] }, { n:"A/C", bars:[[10, 44, "--ct-heat", `at least ${f1(v.minrun)} min`]] }],
      [{ t:10, l:"starts", a:"end" }, { t:24, l:"comfortable" }, { t:44, l:"may stop", c:"--ct-heat-text", a:"start" }]),
      "The room was warm enough after a short while, but the A/C runs on until its minimum run time is over.")}
    ${tip("Every stop waits for it, a window opening included. Keep it short: 1 – 3 minutes.", true)}` },
  "in:thermostat_request_entity": { title:"Thermostat request", body: () => {
    const set = !!(S.draft?.text?.thermostat_request_entity || "").trim();
    return `
    <p>A <i>binary_sensor</i> that is on while the room's wall thermostat calls for heat. It is <b>optional</b>, and only the underfloor heating relay uses it.</p>
    <h4>With a request sensor${set ? " (now)" : ""}</h4>
    ${fig(requestFlowSvg(true), "The wall thermostat and this thermostat must both want heat.")}
    ${fig(timelineSvg([{ n:"Wall", bars:[[8, 62, "--ct-heat", "calling"]] }, { n:"Room", bars:[[30, 86, "--accent", "wants heat"]] }, { n:"Relay", bars:[[30, 62, "--ct-heat", "on"]] }],
      [{ t:30, l:"both want heat", a:"end" }, { t:62, l:"wall satisfied", a:"start" }]),
      "The relay runs only while both want heat: the wall thermostat acts as a second limit, such as a floor-temperature guard.")}
    <h4>Without it${set ? "" : " (now)"}</h4>
    ${fig(requestFlowSvg(false), "Leave the field empty and this thermostat drives the heating relay directly.")}
    <ul><li>The relay turns on below <b>target − deviation</b> and off above <b>target + deviation</b>, by the room sensor alone.</li>
      <li>The master switch, the window, the mode and the schedule still apply, as always.</li>
      <li>The A/C never waits for the request, with or without it.</li></ul>
    ${tip("Leave it empty when the relay is wired straight to the floor heating, with no wall thermostat in between, or when the wall thermostat should no longer have a say.")}`; } },
  away_delay: { title:"Turn Away on automatically", body: v => `
    <p>With <b>Turn on &ldquo;Away&rdquo; mode automatically</b> ticked, Away turns on by itself when the <b>last</b> room owner leaves home, after <b>${v.away ? f1(v.away) + " min" : "no delay"}</b>. 0 turns it on at once.${v.awayOn ? "" : " <b>It is unticked now</b>: Away turns on only when you turn it on."}</p>
    ${fig(timelineSvg([{ n:"Owner 1", bars:[[0, 20, "--ct-ok", "home"]] }, { n:"Owner 2", bars:[[0, 40, "--ct-ok", "home"]] }, { n:"Away", bars:v.away ? [[40, 64, "--text2", "delay", true], [64, 100, "--accent", "on"]] : [[40, 100, "--accent", "on"]] }],
      v.away ? [{ t:40, l:"last one leaves", a:"end" }, { t:64, l:`+${f1(v.away)} min: Away on`, c:"--accent", a:"start" }] : [{ t:40, l:"last one leaves: Away on at once", c:"--accent", a:"start" }]),
      v.away ? "If one of them comes back during the delay, Away isn't turned on." : "With 0 there is no delay.")}
    <h4>With a presence sensor</h4>
    <p>Away also waits until the room is empty: the sensor has seen nobody for <b>Room empty for</b> (on the Hysteresis tab, ${f1(v.emptyFor)} min). So the room stays on its schedule for someone whose phone is off, or for a guest. A sensor that is unavailable counts as someone being there.</p>
    <h4>Turned off by hand</h4>
    ${fig(timelineSvg([{ n:"Owners", bars:[[0, 76, "--text2", "all away", true], [76, 100, "--ct-ok", "home"]] }, { n:"Away", bars:[[0, 34, "--accent", "on"], [34, 76, "--text2", "off, stays off", true]] }],
      [{ t:34, l:"you turn it off", a:"end" }, { t:76, l:"one is back", c:"--ct-ok-text", a:"start" }]),
      "Turning Away off while they are all out lasts until one of them is back: it isn't turned on again meanwhile.")}
    <h4>Unticked</h4>
    ${fig(timelineSvg([{ n:"Owners", bars:[[0, 40, "--ct-ok", "home"], [40, 100, "--text2", "all away", true]] }, { n:"Away", bars:[[0, 100, "--text2", "off", true]] }],
      [{ t:40, l:"last one leaves: nothing changes", a:"start" }]),
      "The room keeps its schedule. The Away switch, the card and automations can still turn Away on, and \u201cTurn Away off when one of them is back\u201d still works.")}
    ${tip(`The delay keeps a quick trip outside, or a phone that briefly loses its location, from switching the room to Away. 10 – 20 minutes works well; at most ${AWAY_DELAY.max}.`)}` },
  ac_control: { title:"A/C control", body: () => `
    <h4>A/C regulates itself (default)</h4>
    <p>The A/C stays on and holds the room at the setpoint with its own sensor. The thermostat only sets its mode (heat or cool), its setpoint and its fan. Best for inverter A/Cs, which slow down instead of stopping.</p>
    <h4>On/off by room sensor</h4>
    <p>The thermostat switches the A/C on and off by the room sensor and the deviation, like the underfloor heating relay. Use it when the A/C's own sensor reads wrong (high on the wall, in the sun) and the room ends up too warm or too cold.</p>
    ${tip("The restart delay and the minimum run time protect the compressor in both.")}` },
  ifeel: { title:"iFeel feedback", body: v => `
    <p>An A/C measures the air at its own unit, high on the wall, which is often warmer than the room. With <b>iFeel</b> it works with a temperature it is told instead.</p>
    ${fig(ifeelRoomSvg(v.target), "The thermostat works the temperature out every minute and sends it by infrared, like the A/C&rsquo;s own remote does.")}
    <h4>Tight or Exact</h4>
    ${fig(ifeelSwingSvg([{ n:"Exact", lo:v.target - v.ifAcStart, hi:v.target + v.ifAcStop, c:"--text2", o:.5 }, { n:"Tight", lo:v.target - v.ifStart, hi:v.target + v.ifStop, c:"--ct-heat", o:.75 }], v.target, "target"), "While heating: where the A/C starts (left) and stops (right). The room may go a little past either end, since it reacts slowly.")}
    <ul><li><b>Exact</b>: it is told the room&rsquo;s temperature, and starts and stops by its own, wide margins.</li>
      <li><b>Tight</b>: it is told the temperature that makes it do what the room needs, so the room stays closer to the target.</li></ul>
    <h4>What Tight tells it</h4>
    ${fig(`<div id="hfig">${ifeelTryHtml(v, v.room)}</div>`, "Slide the room temperature to see what the A/C is told.", `<div class="htry"><label for="help-if">Room</label><input type="range" id="help-if" data-bind="help.if" data-key="room" min="${v.target - 2}" max="${v.target + 2}" step="0.05" value="${v.room}"><b id="help-ifv">${f1(v.room)} °C</b></div>`)}
    <ol><li>At or below <b>${f1(v.target - v.ifStart)} °C</b>: cold enough to <b>start</b>. The further from the target, the colder it is told, and the harder it works.</li>
      <li>Up to <b>${f1(v.target - Math.min(v.ifReduce, v.ifStart))} °C</b>: a running A/C keeps its power up. One that has stopped stays off.</li>
      <li>Near the target: its own setpoint. It <b>eases off</b>.</li>
      <li>At or above <b>${f1(v.target + v.ifStop)} °C</b>: warm enough to <b>stop</b>.</li></ol>
    <p>Cooling is the same, mirrored.</p>
    ${tip("iFeel must be on in the A/C: turn it on once with its remote. Then take the remote away or turn iFeel off on it, since it sends its own temperature too.", true)}
    <p class="hint">When nothing is sent any more, the A/C goes back to its own sensor (see <i>Repeat every</i>).</p>` },
  ifeel_start: { title:"Start", body: v => `
    <p>How far the room may fall <b>short of the target</b> before the A/C is told to start. With a target of ${f1(v.target)} °C it starts at <b>${f1(v.target - v.ifStart)} °C</b> while heating.</p>
    ${ifeelThreshold(v, "ifStart", 0.1, 1.5)}
    <ul><li><b>Smaller</b>: the room stays closer to the target, but the A/C starts more often.</li><li><b>Larger</b>: fewer, longer runs, and a cooler room before each one.</li></ul>
    ${tip("If the A/C starts too often, raise it.")}
    <p class="hint">Only Tight feedback uses it. Cooling mirrors it: the A/C starts this far above its target.</p>` },
  ifeel_reduce: { title:"Reduce power", body: v => `
    <p>How far short of the target a running A/C begins to <b>ease off</b>. Until there it is told it is still too cold, and keeps its power up; after that it is told its own setpoint.</p>
    ${ifeelThreshold(v, "ifReduce", 0, v.ifStart)}
    <ul><li><b>Larger</b>: it eases off sooner, and arrives at the target gently.</li><li><b>Smaller</b>: it works hard for longer, and may go past the target.</li><li>More than <b>Start</b> (now ${f1(v.ifStart)} °C) makes no difference.</li></ul>
    ${tip("An inverter A/C heats on for a while after it was told to ease off. If the room goes too far past the target, raise it.")}
    <p class="hint">Only Tight feedback uses it.</p>` },
  ifeel_stop: { title:"Stop", body: v => `
    <p>How far <b>past the target</b> the room may go before the A/C is told to stop. With a target of ${f1(v.target)} °C it stops at <b>${f1(v.target + v.ifStop)} °C</b> while heating.</p>
    ${ifeelThreshold(v, "ifStop", 0.1, 1.5)}
    <ul><li><b>Smaller</b>: less warming past the target, but more stops and starts.</li><li><b>Larger</b>: the A/C can run on at low power, which suits an inverter.</li></ul>
    ${tip("If the room gets too warm before the A/C stops, lower it.")}
    <p class="hint">Only Tight feedback uses it.</p>` },
  ifeel_remote: { title:"Remote", body: v => `
    <p>How this A/C&rsquo;s own remote tells it the room temperature. Choose the one that matches your A/C. There are two kinds:</p>
    ${fig(ifeelMessageSvg(v.ifKind), "What one infrared message holds.")}
    <ul><li><b>On its own</b>: only the temperature is sent. Nothing else in the A/C changes.</li>
      <li><b>Inside the full command</b>: the mode, set temperature and fan speed go along. They are read from the room&rsquo;s A/C just before, so they stay as they are. Nothing is sent while the A/C is off.</li></ul>
    ${tip("Is yours not in the list? Learn it from the remote, or import it, in <b>Settings &rarr; iFeel remotes</b>.")}` },
  ifeel_emitter: { title:"IR emitter", body: () => `
    <p>The infrared device that sends the temperature, for example a Shelly IR Controller. Like a remote, it has to <b>see</b> the A/C.</p>
    ${fig(ifeelEmitterSvg(), "Infrared doesn&rsquo;t go through furniture or doors.")}
    ${tip("Not sure that it arrives? Send a temperature under <b>Test</b> and watch the A/C, or set a <b>Confirmation</b>.")}` },
  "in:ifeel_confirm": { title:"Confirmation", body: () => `
    <p>By default, use the A/C chosen on the Inputs tab. If its climate entity does not show the temperature <b>the A/C itself works with</b>, choose another entity or disable confirmation. Matching temperatures suggest the report arrived; there is no direct infrared acknowledgement.</p>
    ${fig(timelineSvg([{ n:"Sent", bars:[[0, 34, "--accent", "23 °C"], [34, 100, "--accent", "21 °C"]] }, { n:"A/C shows", bars:[[0, 48, "--ct-heat", "23 °C"], [48, 100, "--ct-heat", "21 °C"]] }, { n:"Confirmed", bars:[[0, 34, "--ct-ok", "yes"], [34, 48, "--text2", "", true], [48, 100, "--ct-ok", "yes"]] }],
      [{ t:34, l:"sent", a:"end" }, { t:48, l:"the A/C follows", c:"--ct-ok-text", a:"start" }]), "It arrived: the A/C shows the new temperature a little later.")}
    ${fig(timelineSvg([{ n:"Sent", bars:[[0, 26, "--accent", "23 °C"], [26, 100, "--accent", "21 °C"]] }, { n:"A/C shows", bars:[[0, 100, "--ct-heat", "still 23 °C"]] }, { n:"Confirmed", bars:[[0, 26, "--ct-ok", "yes"], [26, 66, "--text2", "waiting", true], [66, 100, "--ct-danger", "no"]] }],
      [{ t:26, l:"sent", a:"end" }, { t:66, l:"+3 min", c:"--ct-warn-text" }]), "It didn&rsquo;t arrive: after 3 minutes it counts as not confirmed.")}
    ${tip("Don&rsquo;t choose an entity that shows your room sensor: it says nothing about the A/C. Some climate entities do, when their integration is set to use a room sensor in place of the A/C&rsquo;s own.", true)}
    <p class="hint">Optional, and only for you to see: sending goes on either way.</p>` },
  ifeel_interval: { title:"Repeat every", body: v => { const dots = (a, b) => { const out = []; for (let x = a; x < b - 2; x += Math.max(5, v.ifEvery * 4.4)) out.push([x, x + 2.4, "--accent", ""]); return out; }; return `
    <p>The temperature is sent <b>when it changes</b>, and again every <b>${f1(v.ifEvery)} min</b> while it stays the same.</p>
    ${fig(timelineSvg([{ n:"Told", bars:[[0, 30, "--ct-heat", "21 °C"], [30, 58, "--ct-heat", "22 °C"]] }, { n:"Sent", bars:[...dots(0, 30), ...dots(30, 58)] }, { n:"A/C uses", bars:[[0, 88, "--ct-ok", "what it was told"], [88, 100, "--text2", "own", true]] }],
      [{ t:30, l:"changes", a:"middle" }, { t:58, l:"sending ends", a:"middle" }, { t:88, l:"goes back", c:"--ct-warn-text", a:"middle" }]),
      "Not to scale. When nothing comes any more, the A/C goes back to its own sensor. A Gree Fairy did so after 11 minutes.")}
    <ul><li><b>Short</b>: a message that got lost is made up for sooner.</li><li><b>Long</b>: fewer signals, but one lost message counts for more.</li></ul>
    ${tip("Stay well below the time after which your A/C goes back to its own sensor.")}`; } },
  ifeel_test: { title:"Test", body: () => `
    <p>Sends a temperature of your choice, to see whether the A/C takes it.</p>
    ${fig(timelineSvg([{ n:"Told", bars:[[0, 24, "--text2", "room", true], [24, 72, "--accent", "30 °C (test)"], [72, 100, "--text2", "room", true]] }, { n:"A/C", bars:[[0, 34, "--ct-heat", "heats"], [34, 80, "--text2", "stops", true], [80, 100, "--ct-heat", "heats"]] }],
      [{ t:24, l:"you send", a:"middle" }, { t:72, l:"the next one is sent", a:"middle" }]), "A heating A/C that is told 30 °C thinks the room is warm, and stops.")}
    <table class="hrec"><tr><th>The A/C is</th><th>Send</th><th>It should</th></tr><tr><td>heating</td><td>30 °C</td><td>stop</td></tr><tr><td>heating</td><td>18 °C</td><td>work hard</td></tr><tr><td>cooling</td><td>18 °C</td><td>stop</td></tr><tr><td>cooling</td><td>30 °C</td><td>work hard</td></tr></table>
    ${tip("An A/C takes a minute or more to react. While the thermostat runs the A/C, its next temperature ends the test within a minute; otherwise the test stops after 5 minutes.")}` },
  ifeel_correction: { title:"Room sensor correction", body: v => { const ex = !v.ifCorr, c = ex ? -0.5 : v.ifCorr; return `
    <p>Added to the room sensor&rsquo;s reading before it is used for iFeel. Use it when the sensor reads too low or too high for where you sit.</p>
    ${fig(trvOffsetSvg(v.read, c, ["sensor reads", "used for iFeel"]), ex ? "An example with −0.5 °C. It is 0 now: the reading is used as it is." : `With your correction of ${c > 0 ? "+" : "−"}${f1(Math.abs(c))} °C.`)}
    <ul><li><b>Negative</b>: the sensor reads too high, for example next to a lamp or a TV.</li><li><b>Positive</b>: it reads too low, for example on an outside wall.</li></ul>
    ${tip("It changes only what the A/C is told. The room temperature shown, the heat demand and the other devices keep using the sensor as it is.")}`; } },
  ifeel_ac: { title:"How the A/C behaves", body: v => `
    <p>The A/C&rsquo;s own margins: how far the temperature it is told must be from its setpoint to make it <b>start</b>, and to make it <b>stop</b>.</p>
    ${fig(ifeelSwingSvg([{ n:"Told", lo:25 - v.ifAcStart, hi:25 + v.ifAcStop, c:"--ct-heat", o:.5, l:"starts at ", h:"stops at " }], 25, "setpoint"), "While heating, for a setpoint of 25 °C. In between, it keeps doing what it was doing.")}
    <p>They depend on the A/C. A Gree Fairy, measured while heating, started when told <b>23</b> (2 from its setpoint) and stopped when told <b>26</b> (1 past it). Those are the defaults.</p>
    <table class="hrec"><tr><th>If the A/C</th><th>Raise</th></tr><tr><td>doesn&rsquo;t start when it is told to</td><td>the first</td></tr><tr><td>doesn&rsquo;t stop when it is told to</td><td>the second</td></tr></table>
    <p class="hint"><b>Tight</b> feedback uses them; <b>Exact</b> doesn&rsquo;t.</p>` },
  season: { title:"Season", body: v => `
    <p>Whether heating, and cooling, may run at all is decided by the first of these that is set:</p>
    <ol><li><b>A master switch.</b> Heating: the thermostat's own, else the master heat switch here. Cooling: the master cool switch. It runs while the switch is on.</li>
      <li><b>The outdoor sensor</b> (or its fallback). Heating runs while it is colder outside than ${f1(v.heatBelow)} °C, cooling while it is warmer than ${f1(Math.max(v.heatBelow, v.coolAbove))} °C. Once on, each stays on until the outdoor temperature is 0.5 °C past its limit, so a reading that hovers at a limit can't flip it.</li>
      <li><b>This season</b>, chosen by hand.</li></ol>
    ${fig(timelineSvg([{ n:"Heating", bars:[[0, 38, "--ct-heat", "Heating"]] }, { n:"Cooling", bars:[[62, 100, "--ct-cool", "Cooling"]] }, { n:"Neither", bars:[[38, 62, "--text2", "Off", true]] }],
      [{ t:38, l:"spring" }, { t:62, l:"summer" }], "the year"), "Heating in winter, nothing in between, cooling in summer: switch the season when the weather turns.")}
    <ul><li><b>Heating</b>: the underfloor heating and the A/Cs may heat; no A/C cools.</li>
      <li><b>Cooling</b>: the A/Cs may cool; nothing heats.</li>
      <li><b>Off</b>: nothing heats or cools. The thermostats still follow their schedules, ready for when you switch back.</li></ul>
    ${tip("The season appears only while something needs it: a master switch is missing and there's no outdoor sensor.")}` },
  master_heat: { title:"Master heat switch", body: () => `
    <p>One <i>input_boolean</i> for every thermostat that has no master switch of its own: they heat only while it is on. Turn it off in spring, and every room stops heating at once.</p>
    ${fig(timelineSvg([{ n:"Switch", bars:[[0, 60, "--ct-ok", "on"], [60, 100, "--text2", "off", true]] },
        { n:"Heating", bars:[[6, 24, "--ct-heat", "heat"], [38, 56, "--ct-heat", "heat"], [70, 90, "--ct-heat", "wanted", true]] }],
      [{ t:60, l:"switched off" }]), "While the switch is off, a room that wants heat stays off; the relay is switched off at once.")}
    <ul><li>A thermostat with its own master switch (on its General tab) follows that one instead.</li>
      <li>It is optional. Without it, the outdoor temperature decides, else the <i>Season</i> (see its ?).</li>
      <li>A/C cooling isn't affected: that is the master cool switch.</li></ul>` },
  master_cool: { title:"Master cool switch", body: () => `
    <p>One <i>input_boolean</i> for every thermostat: the A/Cs cool only while it is on. While it is off, an A/C that is cooling stops (after its minimum run time).</p>
    ${fig(timelineSvg([{ n:"Switch", bars:[[0, 40, "--text2", "off", true], [40, 100, "--ct-ok", "on"]] },
        { n:"Cooling", bars:[[14, 32, "--ct-cool", "wanted", true], [52, 74, "--ct-cool", "cool"]] }],
      [{ t:40, l:"switched on" }]), "Cooling waits for the switch; heating and the underfloor heating aren't affected.")}
    <ul><li>It is optional. Without it, the outdoor temperature decides, else the <i>Season</i>.</li>
      <li>Even with it on, an A/C never cools while it is colder outside than the heating limit.</li></ul>` },
  outdoor_sensor: { title:"Outdoor temperature sensor", body: v => `
    <p>The temperature outside. It does two jobs:</p>
    ${fig(outdoorSvg(v.heatBelow, v.coolAbove), `Heating limit ${f1(v.heatBelow)} °C, cooling limit ${f1(v.coolAbove)} °C.`)}
    <ol><li><b>Without a master switch</b>, it decides whether heating and cooling may run at all: heating while it is colder outside than the heating limit, cooling while it is warmer than the cooling limit.</li>
      <li><b>In Auto</b>, an A/C starts heating only below the heating limit, and starts cooling only above the cooling limit. Once running, it keeps going until the room is comfortable.</li></ol>
    ${tip("Below the heating limit an A/C never cools, in any mode: it's heating weather.", true)}
    <p>Without an outdoor sensor, the room temperature alone decides. The limits are set on the <b>A/C</b> tab.</p>` },
  ac_command_delay: { title:"Pause between A/C commands", body: v => `
    <p>Cloud A/Cs (Gree, TCL, …) may miss commands sent back to back. When a period starts, the mode, setpoint, fan and light are sent <b>${f1(v.cmdDelay)} s apart</b>, then checked.</p>
    ${fig(timelineSvg([{ n:"Sent", bars:[[0, 14, "--accent", "mode"], [20, 38, "--accent", "setpoint"], [44, 58, "--accent", "fan"], [64, 78, "--accent", "light"]] },
        { n:"Checked", bars:[[84, 100, "--ct-warn", "again"]] }],
      [{ t:17, l:`${f1(v.cmdDelay)} s`, c:"--text2" }, { t:84, l:"not reported", a:"end", r:1 }]), "A setting the A/C doesn't report back is sent again, up to 5 times.")}
    ${tip("10 s suits most cloud A/Cs. For an A/C on your own network (local integration), 0 sends them all at once.")}` },
  ac_startup_delay: { title:"Wait after a restart", body: v => `
    <p>After Home Assistant restarts, A/C integrations take a while to connect, and may report a stale state. For <b>${f1(v.startup)} minutes</b> after Home Assistant has started, no command goes to an A/C or its panel light.</p>
    ${fig(timelineSvg([{ n:"Home Asst.", bars:[[0, 24, "--text2", "starting", true], [24, 100, "--ct-ok", "running"]] },
        { n:"A/C", bars:[[24, 58, "--text2", "held", true], [58, 100, "--accent", "commands"]] },
        { n:"Underfloor", bars:[[24, 100, "--ct-heat", "not held"]] }],
      [{ t:24, l:"started", a:"end" }, { t:58, l:`+${f1(v.startup)} min`, c:"--accent", a:"start" }]), "The underfloor heating isn't held. After the wait, only what differs from the period is sent.")}
    <p>0 sends commands right away.</p>` },
  sensor_timeout: { title:"Room sensor time limit", body: v => { const h = v.quiet || SENSOR_QUIET.def; return `
    <p>A sensor with an empty battery can keep showing its last temperature. If that is a cold one, the room would keep heating. So a room sensor that has reported nothing for <b>${f1(h)} ${h === 1 ? "hour" : "hours"}</b> counts as stopped.${v.quiet ? "" : " (An example: the limit is off now.)"}</p>
    ${fig(timelineSvg([{ n:"Sensor", bars:[[0, 24, "--accent", "reports"], [24, 84, "--text2", "quiet", true], [84, 100, "--accent", "reports"]] },
        { n:"Heating", bars:[[6, 64, "--ct-heat", "may run"], [64, 84, "--text2", "off", true], [84, 100, "--ct-heat", "may run"]] }],
      [{ t:24, l:"last report", a:"end" }, { t:64, l:`+${f1(h)} h`, a:"end" }, { t:84, l:"back", a:"start" }]), "With Stop heating and cooling. It starts again by itself once the sensor reports.")}
    <ul><li><b>Stop heating and cooling</b>: the underfloor heating and the A/C go off, as when the sensor is unavailable. Radiator valves measure for themselves and keep working.</li>
      <li><b>Only notify me</b>: the last reading is still used.</li>
      <li>You get a notification in Home Assistant either way. It goes away once the sensor reports.</li></ul>
    ${tip("Many battery sensors report only when the temperature changes, and combined sensors (a min/max or a group helper) only when one of theirs does. In a steady room that can take hours: a limit that is too short stops the heating while nothing is wrong.", true)}
    <p>0 turns the limit off.</p>`; } },
  override_reminder: { title:"Manual override reminder", body: v => `
    <p>Manual override comes before Away, so a room left on it keeps the temperature you set after everyone has left. While <b>all room owners are away</b> and Manual override is on, the room owners get a notification on their phones, ${v.remind ? `again every <b>${f1(v.remind)} min</b>` : "again and again (<b>off now</b>)"}.</p>
    <ul><li>The first one comes after the room&rsquo;s own away delay (<b>Room owners</b> on its General tab).</li>
      <li>They stop, and the notification goes away, once Manual override is off or a room owner is back.</li>
      <li>The Home Assistant administrators get them too, unless you untick it.</li>
      <li>A room with no room owners has no reminders.</li></ul>
    ${tip("Phones need the Home Assistant companion app, signed in as that person. If none has it, the notification appears in Home Assistant instead.")}
    <p>0 turns the reminders off.</p>` },
  outdoor_fallback: { title:"Weather service temperature", body: () => `
    <p>A second outdoor temperature, used only while the outdoor sensor above has <b>no reading</b>: its battery is flat, it's out of range, or its integration is still loading after a restart.</p>
    ${fig(timelineSvg([
        { n:"Outdoor", bars:[[0, 22, "--accent", "reading"], [22, 78, "--text2", "no reading", true], [78, 100, "--accent", "reading"]] },
        { n:"Weather", bars:[[0, 42, "--ct-cool", "reading"], [42, 58, "--text2", "", true], [58, 100, "--ct-cool", "reading"]] },
        { n:"Used", bars:[[0, 22, "--accent", "sensor"], [22, 42, "--ct-cool", "weather"], [42, 58, "--text2", "last", true], [58, 78, "--ct-cool", "weather"], [78, 100, "--accent", "sensor"]] }],
      [{ t:22, l:"sensor drops", a:"end" }, { t:42, l:"both out", a:"start", r:1 }, { t:78, l:"sensor back", a:"start" }]),
      "The outdoor sensor always comes first. While it has no reading, the weather service stands in; while neither has one, the last reading is kept, also across a restart.")}
    <h4>What to pick</h4>
    <ul><li>A <b>temperature sensor</b> from a weather integration, such as Open-Meteo, OpenWeatherMap or AccuWeather.</li>
      <li>A <i>weather.…</i> entity can't be picked directly. Make a template sensor from it: <code>{{ state_attr('weather.home', 'temperature') }}</code>, with device class <i>temperature</i> and unit °C.</li></ul>
    ${tip("Weather services update every 10 to 60 minutes and measure in the open, not on your wall, so they can be a degree or two off. That's fine for a stand-in.")}
    <p class="hint">Without it, the last reading of the outdoor sensor is used while it has none.</p>` },
  outdoor_average: { title:"Average outdoor temperature", body: v => `
    <p>A sunny winter afternoon can warm the outdoor sensor past the cooling limit for an hour or two. With <b>Use average temperature</b>, heating and cooling follow the average of the last <b>${f1(v.avgDays)} ${v.avgDays === 1 ? "day" : "days"}</b> instead, so the A/C switches between heating and cooling only when the weather really turns.</p>
    ${fig(avgSvg(v.avgDays, v.heatBelow, v.coolAbove), `The afternoons pass ${f1(Math.max(v.heatBelow, v.coolAbove))} °C, but the average stays below ${f1(v.heatBelow)} °C: the A/C keeps heating.`)}
    <ul><li><b>Number of days to record</b>: how far back the average reaches, ${OUT_AVG.min} to ${OUT_AVG.max} days. More days: steadier, but slower to follow a change of season.</li>
      <li>The own outdoor sensor counts first. While it has no reading, the weather service stands in; time with neither is left out.</li>
      <li>Each reading counts for as long as it lasted, so a sensor that reports often in the afternoon doesn't outweigh the night.</li>
      <li>It starts from Home Assistant's history, so it is right at once, also after a restart.</li>
      <li>The limits and their 0.5 °C margin stay as they are; the average takes the place of the reading.</li></ul>
    ${tip(`Home Assistant keeps ${RECORDER_DAYS} days of history by default (the recorder's <code>purge_keep_days</code>). For a longer average, the days beyond fill in as they pass; until then the status shows how many days it has.`)}
    <p>The average shows on each A/C room's status, and the dashboard card can show it too (field <i>Outside average</i>).</p>` },
  outdoor_limits: { title:"Outdoor limits for the A/C", body: v => `
    <p>In <b>Auto</b>, the outdoor temperature decides whether the A/C may <b>start</b> heating or cooling, so it doesn't cool on a mild winter afternoon or heat on a cool summer morning.</p>
    ${fig(outdoorSvg(v.heatBelow, v.coolAbove), `Heats below ${f1(v.heatBelow)} °C, cools above ${f1(Math.max(v.heatBelow, v.coolAbove))} °C.` + (v.coolAbove < v.heatBelow ? ` The cooling limit (${f1(v.coolAbove)} °C) is below the heating limit, so cooling waits for ${f1(v.heatBelow)} °C.` : ""))}
    <ul><li><b>A/C heats when outside is below</b>: Auto starts heating only while it is colder outside than this.</li>
      <li><b>A/C cools when outside is above</b>: Auto starts cooling only while it is warmer outside than this.</li>
      <li>Below the heating limit it never cools, in <b>any</b> mode: it is heating weather. An A/C that is cooling then is turned off.</li>
      <li>An A/C that already runs keeps going until the room is comfortable, so a reading near a limit can't make it flap.</li></ul>
    <p>Without a master switch, the same limits also decide whether heating and cooling may run at all, in every mode: heating below the heating limit, cooling above the cooling limit (see <i>Season</i>).</p>
    ${tip("Without an outdoor sensor (on the <b>General</b> tab) these limits aren't used, and the room temperature alone decides.")}` },
};

function inputHint(key, text, err){
  if (err) return `<span class="bad">${esc(err)}</span>`;
  const c = candidates(key).find(x => x.entity_id === text.trim());
  return c ? `<b>${esc(c.name)}</b>` : "";
}

function updateIfeelHint(){
  const h = $("#ifeelHint"), a = climateOf(cur())?.attributes, o = S.draft?.options;
  if (h && o) h.innerHTML = ifeelText(o, a?.temperature, climateOf(cur())?.state === "auto" ? num(o.cool_offset) : 0);
}

// Refresh hints, validity and the save bar without re-rendering the form.
function updateDraftUi(){
  const t = cur(), d = S.draft; if (!t || !d) return;
  const errs = draftErrors(d);
  for (const i of INPUTS) {
    const h = $("#h-" + i.key); if (h) h.innerHTML = inputHint(i.key, d.text[i.key] || "", errs[i.key]);
    const inp = $("#in-" + i.key); if (inp) inp.setAttribute("aria-invalid", errs[i.key] ? "true" : "false");
  }
  const fn = $("#f-name"); if (fn) fn.setAttribute("aria-invalid", errs.name ? "true" : "false");
  for (const k of ["deviation", "window_grace", "name"]) {
    const h = $("#h-" + k); if (h) h.innerHTML = errs[k] ? `<span class="bad">${esc(errs[k])}</span>` : "";
  }
  const mh = $("#h-ac_min_run"); if (mh) mh.innerHTML = errs.ac_min_run ? `<span class="bad">${esc(errs.ac_min_run)}</span>` : "";
  const rh = $("#h-ac_restart_delay"); if (rh) rh.innerHTML = errs.ac_restart_delay ? `<span class="bad">${esc(errs.ac_restart_delay)}</span>` : "";
  const ch = $("#h-cool_offset"); if (ch) ch.innerHTML = errs.cool_offset ? `<span class="bad">${esc(errs.cool_offset)}</span>` : "";
  // Radiator valves: each line's name and live state, or what to fix.
  const trvs = trvList(d), trvUsed = trvOn(d);
  for (const el of root.querySelectorAll('#row-trv_entities input, #row-trv_entities [data-act="trv-remove"]')) el.disabled = !trvUsed;
  { const add = $('[data-act="trv-add"]'); if (add) add.disabled = !trvUsed || d.trvs.length >= TRV.max; }
  trvHints(d, errs);
  const tc = $("#trvChip");
  if (tc) { tc.textContent = !trvUsed ? "not used" : !trvs.length ? "not set" : trvs.length === 1 ? "1 valve" : `${trvs.length} valves`; tc.dataset.st = trvs.length && trvUsed ? "on" : ""; }
  const th = $("#h-" + TRV.key); if (th) th.textContent = !trvUsed ? TRV_OFF : !d.trvs.length ? TRV.hint : d.trvs.length >= TRV.max ? `At most ${TRV.max} valves.` : "";
  // Unchecked under Devices: the valves and their offset are hidden (and kept as saved).
  { const r = $("#row-" + TRV.key); if (r) r.hidden = !trvUsed; }
  // The valve offset matters only with valves.
  const toh = $("#h-trv_offset");
  if (toh) {
    const off = num(d.options.trv_offset), tg = num(climateOf(t)?.attributes?.temperature);
    toh.innerHTML = errs.trv_offset ? `<span class="bad">${esc(errs.trv_offset)}</span>` : !trvUsed ? TRV_OFF : !trvs.length ? "Used only with radiator valves (set them on the Inputs tab)."
      : tg !== null && off !== null ? `The valves heat to <b>${fmtT(tg + off)} °C</b> with the current target of ${fmtT(tg)} °C.` : "";
  }
  // Lowering the target while the room is empty: only with a presence sensor.
  {
    const has = presenceSet(d), a = climateOf(t)?.attributes || {};
    for (const k of PRESENCE_PARAMS) { const po = $("#p-" + k); if (po) { po.disabled = !has; const r = po.closest(".row"); if (r) r.hidden = !has; } }
    const sh = $("#h-presence_setback");
    if (sh) {
      const back = num(a.presence_setback), at = a.presence_setback_at ? new Date(a.presence_setback_at) : null;
      const resume = a.presence_resume_at ? new Date(a.presence_resume_at) : null;
      sh.innerHTML = errs.presence_setback ? `<span class="bad">${esc(errs.presence_setback)}</span>`
        : !has ? "" : back && resume ? `Someone is back: the target is lowered by <b>${fmtT(back)} °C</b> until ${esc(resume.toLocaleTimeString([], { hour:"2-digit", minute:"2-digit" }))}.`
        : back ? `The room is empty: the target is lowered by <b>${fmtT(back)} °C</b> now.`
        : at ? `The room is empty: the target is lowered at ${esc(at.toLocaleTimeString([], { hour:"2-digit", minute:"2-digit" }))}.`
        : a.override === true ? "Not now: Manual override is on, so the target you set is kept."
        : a.presence_reacts === false ? "Not now: the temperature in effect doesn't react to room presence (Settings)." : "Only in the periods whose temperature reacts to room presence (Settings).";
    }
    const dh = $("#h-presence_delay"); if (dh) dh.innerHTML = errs.presence_delay ? `<span class="bad">${esc(errs.presence_delay)}</span>` : "";
    const rh = $("#h-presence_return_delay"); if (rh) rh.innerHTML = errs.presence_return_delay ? `<span class="bad">${esc(errs.presence_return_delay)}</span>` : "";
  }
  { const po = $("#p-trv_offset"); if (po) { po.disabled = !trvUsed; const r = po.closest(".row"); if (r) { r.hidden = !trvUsed; r.classList.toggle("off", !trvs.length); } } }
  const acUsed = acOn(d), floorUsed = floorOn(d);
  const band = $("#bandHint"); if (band) band.innerHTML = bandText(d.options, climateOf(t)?.attributes?.temperature, acUsed && !!(d.text.ac_entity || "").trim());
  // Unchecked under Devices: the A/C's and the underfloor heating's inputs and settings
  // are hidden (and kept as saved). The A/C needs A/C heating or A/C cooling.
  for (const [keys, used] of [[AC_KEYS, acUsed], [FLOOR_KEYS, floorUsed]]) for (const k of keys) {
    const inp = $("#in-" + k); if (inp) inp.disabled = !used;
    const r = $("#row-" + k); if (r) r.hidden = !used;
  }
  for (const k of AC_PARAMS) { const po = $("#p-" + k); if (po) { po.disabled = !acUsed; const r = po.closest(".row"); if (r) r.hidden = !acUsed; } }
  { const f = $("#f-ac_control")?.closest(".field"); if (f) f.hidden = !acUsed; }
  const acc = $("#f-ac_control"), hasAc = acUsed && !!(d.text.ac_entity || "").trim();
  if (acc) acc.disabled = !hasAc;
  const ach = $("#h-ac_control"); if (ach) ach.textContent = hasAc ? (AC_CONTROLS.find(c => c[0] === d.options.ac_control) || AC_CONTROLS[0])[2] : "Set the A/C on the Inputs tab to use it.";
  // iFeel: its checkbox needs an A/C that regulates itself; its tab shows while it is on.
  const canIfeel = ifeelCan(d), useIfeel = ifeelOn(d);
  { const r = $("#ifeelRow"); if (r) r.hidden = !acUsed; const cb = $("#f-ifeel_enabled"); if (cb) cb.disabled = !canIfeel; }
  const ifh = $("#h-ifeel_enabled"); if (ifh) ifh.textContent = !hasAc ? "Set the A/C on the Inputs tab to use it." : !canIfeel ? "Only for an A/C that regulates itself."
    : useIfeel ? "The A/C follows this room\u2019s temperature sensor. Set it up on the iFeel tab." : "Make the A/C follow this room\u2019s temperature sensor instead of its own. Needs an infrared emitter that the A/C can receive.";
  if (ifh && useIfeel && (errs.ifeel_remote || errs.ifeel_emitter)) ifh.textContent = "Choose the remote and the IR emitter on the iFeel tab.";
  for (const k of IFEEL_CHOICES) {
    const h = $("#h-" + k), s = $("#f-" + k); if (s) s.setAttribute("aria-invalid", errs[k] ? "true" : "false");
    const html = errs[k] ? `<span class="bad">${esc(errs[k])}</span> ` : k === "ifeel_emitter" ? (ifeelData().emitters.length ? "It needs a clear view of the A/C." : "Home Assistant has no infrared emitter yet. Add one first, for example a Shelly IR Controller.")
      : ifeelRemote(d.options[k])?.needs_settings ? "It sends the mode, set temperature and fan speed along, read from this room&rsquo;s A/C. Nothing is sent while the A/C is off. " : "";
    if (h) h.innerHTML = html + (k === "ifeel_remote" ? `<button type="button" class="link" data-act="remotes">Manage the remotes</button>` : "");
  }
  // What the confirming entity shows now, to tell the A/C's own reading from the room sensor's.
  { const mode = confirmMode(d.options), h = $("#h-ifeel_confirm"), eid = confirmEntity(d), s = !errs.ifeel_confirm && st(eid), v = s && (eid.startsWith("climate.") ? toC(s.attributes.current_temperature, systemUnit()) : sensorC(s));
    const custom = $("#ifeelConfirmCustom"), inp = $("#in-ifeel_confirm");
    if (custom) custom.hidden = mode !== "custom";
    if (inp) { inp.disabled = mode !== "custom"; inp.setAttribute("aria-label", "Custom confirmation entity"); }
    if (h && !errs.ifeel_confirm) h.innerHTML = mode === "disabled" ? "Temperature is sent without confirmation." : mode === "auto"
      ? `Inherited from Inputs → A/C: <b>${esc(eid || "Not set")}</b>` + (v == null ? "" : ` · shows ${deg(v)} now`)
      : inputHint("ifeel_confirm", eid, null) + (v == null ? "" : ` · shows ${deg(v)} now`); }
  // A test goes through what is saved.
  { const runs = ifeelOn(t) && t.loaded && !!t.options.ifeel_remote && !IFEEL_CHOICES.some(k => d.options[k] !== t.options[k]), h = $("#h-ifeel_test");
    for (const b of root.querySelectorAll('[data-act="ifeel-test"],[data-act="ifeel-test-stop"]')) b.disabled = !runs || S.busy;
    if (h) h.textContent = runs ? "Pick one far from the real one, to see the A/C react: while it heats, 30 °C makes it stop and 18 °C makes it work. iFeel must be on in the A/C. It stops after 5 minutes, or when the thermostat sends the next temperature, within a minute." : "Save first: a test is sent with the saved remote and IR emitter."; }
  for (const [k, p] of Object.entries(PARAMS)) if (p.tab === "ifeel") {
    const h = $("#h-" + k); if (h) h.innerHTML = errs[k] ? `<span class="bad">${esc(errs[k])}</span>` : "";
    const inp = $("#p-" + k); if (inp) inp.setAttribute("aria-invalid", errs[k] ? "true" : "false");
    // Only Tight feedback uses the thresholds and the A/C's own margins.
    if (!["ifeel_correction", "ifeel_interval"].includes(k)) inp?.closest(".row").classList.toggle("off", !Object.keys(IFEEL_MODES).some(m => d.options[m] === "tight"));
  }
  updateIfeelHint();
  // Room owners: their options need at least one owner; the delay needs "Turn Away on".
  const owned = d.options.room_owners.length > 0;
  for (const id of ["f-away_on_leave", "f-home_on_return"]) { const cb = $("#" + id); if (cb) cb.disabled = !owned; }
  const delayOn = owned && d.options.away_on_leave;
  $("#awayDelayRow")?.classList.toggle("off", !delayOn);
  const ad = $("#f-away_delay"); if (ad) { ad.disabled = !delayOn; ad.setAttribute("aria-invalid", errs.away_delay ? "true" : "false"); }
  { const v = num(d.options.away_delay); for (const b of root.querySelectorAll('[data-act="away-step"]')) b.disabled = !delayOn || (v !== null && (b.dataset.delta < 0 ? v <= AWAY_DELAY.min : v >= AWAY_DELAY.max)); }
  const adh = $("#h-away_delay"); if (adh) adh.innerHTML = errs.away_delay ? `<span class="bad">${esc(errs.away_delay)}</span>` : owned && !d.options.away_on_leave ? "Away isn't turned on by itself: turn it on by hand." : num(d.options.away_delay) === 0 ? "0: no delay, as soon as the last one leaves." : "";
  const oh = $("#h-owners"); if (oh) oh.textContent = owned ? "" : "Choose at least one room owner to use these.";
  // The temperatures follow the schedule in use, which may be edited on the Schedule tab.
  const at = $("#f-away_temperature"); if (at && root.activeElement !== at) { const html = awayTempOptions(d); if (at.dataset.html !== html) { at.innerHTML = html; at.dataset.html = html; } }
  const dh = $("#h-devices"); if (dh) dh.innerHTML = errs.devices ? `<span class="bad">${esc(errs.devices)}</span>` : "";
  // No device checked: explain, and offer to delete the thermostat.
  { const nd = $("#noDevices"); if (nd) nd.hidden = DEVICES.some(dv => d.options[dv.key] !== false); }
  for (const dv of DEVICES) {
    const cb = $("#dv-" + dv.key), has = dv.needs === TRV.key ? trvList(d).length > 0 : !!(d.text[dv.needs] || "").trim(); if (!cb) continue;
    // Each checkbox switches its inputs on, so it is never locked by them.
    const isAc = dv.needs === "ac_entity", isTrv = dv.needs === TRV.key;
    cb.disabled = false;
    // Unchecked with its settings hidden: what checking it shows.
    const hiddenNow = isAc ? !acUsed : isTrv ? !trvUsed : !floorUsed;
    const sub = $("#dvh-" + dv.key);
    if (sub) sub.textContent = !cb.checked ? (hiddenNow ? (isAc ? AC_SHOW : isTrv ? TRV_SHOW : FLOOR_SHOW) : dv.hint)
      : has ? dv.hint : `Set the ${isAc ? "A/C" : isTrv ? "radiator valves" : "underfloor heating relay"} on the Inputs tab to use it.`;
  }
  // A dot on each tab that holds a field to fix.
  const errTabs = new Set(Object.keys(errs).map(tabOfError));
  for (const tb of TABS) {
    const b = $("#tab-" + tb.id); if (!b) continue;
    b.dataset.err = errTabs.has(tb.id) ? "1" : "0";
    const off = tabOff(tb.id, d);
    b.disabled = off; b.setAttribute("aria-disabled", String(off));
    b.hidden = off && !!TAB_NEEDS[tb.id].hide;
    if (off) b.title = TAB_NEEDS[tb.id].why; else if (tb.title) b.title = tb.title; else b.removeAttribute("title");
  }
  if (tabOff(S.tab, d)) showTab(tabBack(S.tab));
  const changes = draftChanges(d, t), n = Object.keys(changes).length + (changes.options ? Object.keys(changes.options).length - 1 : 0);
  const bad = Object.keys(errs).length > 0;
  syncSpins();
  const sr = $("#saveRoot"); if (!sr) return;
  setSaveBar(sr, n ? `<div class="savebar"><span>${bad ? "Fix the highlighted fields" : n === 1 ? "1 unsaved change" : n + " unsaved changes"}</span>
      <button class="btn ghost" data-act="discard">Discard</button><button class="btn primary" data-act="save" ${bad || S.busy ? "disabled" : ""}>${S.busy ? "Saving…" : "Save"}</button></div>` : "");
}
// Write the save bar only when it changes. Live updates arrive many times a minute; replacing the
// buttons between pointerdown and pointerup sends the click to the container, and Save does nothing.
function setSaveBar(sr, html){
  if (sr._html === html && (html === "" || sr.firstElementChild)) return;
  sr._html = html; sr.innerHTML = html;
}

/* ---------- new / delete sheets ---------- */
function openSheet(s){ S.sheet = Object.assign({ fresh:true, error:null }, s); render(); }
function closeSheet(){
  const key = S.sheet?.type === "help" ? S.sheet.key : null;
  S.sheet = null; render();
  if (key) $(`[data-act="help"][data-help="${key}"]`)?.focus({ preventScroll:true });
}
function renderSheet(){
  const r = $("#sheetRoot"), s = S.sheet;
  if (!s) { r.innerHTML = ""; return; }
  const fresh = s.fresh; s.fresh = false;
  let title = "", body = "", foot = "";
  if (s.type === "new") {
    title = "New thermostat";
    const n = s.draft;
    body = `<div class="grid2"><div class="field"><label class="l" for="n-name">Room name</label><input class="in" id="n-name" data-bind="n.name" value="${esc(n.name)}" placeholder="e.g. Kitchen" autocomplete="off"></div>
        <div class="field"><label class="l" for="n-area">Area</label>${areaSelect("n-area", "n.area", n.area_id)}</div></div>
      <div class="info warn" id="n-devices" role="status" style="margin:0 0 16px" ${newHasDevice(n) ? "hidden" : ""}>${svg(P.alert)}<span><b>Choose at least one device.</b> An underfloor heating relay, an A/C or a radiator valve, below. Without one the thermostat has nothing to heat or cool with, so it can&rsquo;t be created.</span></div>` +
      NEW_INPUTS.map(i => `<div class="field"><label class="l" for="n-in-${i.key}">${esc(i.group === "floor" ? "Underfloor heating " + i.label.toLowerCase() : i.label)}${i.optional ? " (optional)" : ""}</label>
        <input class="in mono" type="text" id="n-in-${i.key}" data-cands="${i.key}" role="combobox" aria-autocomplete="list" aria-expanded="false" data-bind="n.input" data-key="${i.key}" value="${esc(n.text[i.key] || "")}" placeholder="${i.optional ? "Not used (leave empty)" : "domain.entity_id"}" autocomplete="off" autocapitalize="none" spellcheck="false">
        <p class="hint" id="nh-${i.key}">${esc(i.hint)}</p></div>${i.key === "ac_light_entity" ? `<div class="field"><label class="l" for="n-in-${TRV.key}">Radiator valve (optional)</label>
        <input class="in mono" type="text" id="n-in-${TRV.key}" data-cands="${TRV.key}" role="combobox" aria-autocomplete="list" aria-expanded="false" data-bind="n.input" data-key="${TRV.key}" value="${esc(n.text[TRV.key] || "")}" placeholder="Not used (leave empty)" autocomplete="off" autocapitalize="none" spellcheck="false">
        <p class="hint" id="nh-${TRV.key}">A thermostatic radiator valve (climate entity). Add more valves on the thermostat&rsquo;s page.</p></div>` : ""}`).join("") +
      `<div class="grid2"><div class="field"><label class="l" for="n-dev">Deviation (°C)</label>${spin(`<input class="in" id="n-dev" type="number" step="0.1" min="0.1" max="5" data-bind="n.param" data-key="deviation" value="${esc(n.options.deviation)}">`, "Deviation (°C)")}</div>
        <div class="field"><label class="l" for="n-grace">Window grace time (s)</label>${spin(`<input class="in" id="n-grace" type="number" step="1" min="0" max="3600" data-bind="n.param" data-key="window_grace" value="${esc(n.options.window_grace)}">`, "Window grace time (s)")}</div></div>
      <p class="hint" style="margin:0">Choose an underfloor heating relay, an A/C, a radiator valve, or several of them. The thermostat starts in Off mode with a target of 22 °C. Which devices it uses, and the A/C&rsquo;s cooling offset, can be changed on its page.</p>`;
    foot = `<button class="btn" data-act="sheet-close">Cancel</button><button class="btn primary" id="n-go" data-act="do-new" ${newReady() && !S.busy ? "" : "disabled"}>${S.busy ? "Creating…" : "Create thermostat"}</button>`;
  } else if (s.type === "help") {
    const hp = helpOf(s.key), v = helpVals(); if (!hp) { S.sheet = null; r.innerHTML = ""; return; }
    if (s.try === undefined) s.try = Math.min(1.5, Math.max(0.1, Math.round(v.dev * 10) / 10));
    v.try = s.try;
    title = hp.title; body = `<div class="help">${hp.body(v)}</div>`;
    foot = `<button class="btn primary" data-act="sheet-close">Got it</button>`;
  } else if (s.type === "delete") {
    const t = thermo(s.id); if (!t) { S.sheet = null; r.innerHTML = ""; return; }
    title = "Delete this thermostat?";
    body = `<p><b>${esc(t.title)}</b>, its device and its entities will be removed. The relay is switched off. Your input entities are not touched.</p>`;
    foot = `<button class="btn" data-act="sheet-close">Keep it</button><button class="btn danger solid" data-act="do-delete" ${S.busy ? "disabled" : ""}>${S.busy ? "Deleting…" : "Delete thermostat"}</button>`;
  } else [title, body, foot] = ifr.sheet(s);
  const err = s.error ? `<div class="serr" role="alert">${esc(s.error)}</div>` : "";
  r.innerHTML = `<div class="scrim" data-act="sheet-close"></div>
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheetTitle" tabindex="-1" ${fresh ? "" : 'style="animation:none"'}>
      <div class="grab"></div><h2 id="sheetTitle">${esc(title)}</h2><div class="sbody">${err}${body}</div><div class="sfoot">${foot}</div></div>`;
  if (!fresh) { const sc = $(".scrim"); if (sc) sc.style.animation = "none"; }
  // Not when a field of the sheet already has the focus: what is being entered would go to the first one.
  if (fresh) setTimeout(() => { if (S.sheet !== s || (r.contains(root.activeElement) && root.activeElement.matches("input, select, textarea"))) return; const f = (s.type !== "help" && r.querySelector("input.in")) || r.querySelector(".sheet"); f && f.focus({ preventScroll:true }); }, 30);
}
// A new thermostat needs a device to drive: an underfloor heating relay, an A/C or a radiator valve.
const newHasDevice = n => ["heater_entity", "ac_entity", TRV.key].some(k => (n.text[k] || "").trim());
function newReady(){
  const n = S.sheet?.draft; if (!n) return false;
  if (!n.name.trim()) return false;
  if (INPUTS.some(i => inputError(i, n.text[i.key]))) return false;
  const trv = (n.text[TRV.key] || "").trim();
  if (trv && (!isCandidate(TRV.key, trv) || trv === (n.text.ac_entity || "").trim())) return false;
  if (!newHasDevice(n)) return false;
  return Object.entries(PARAMS).every(([k, p]) => { const v = num(n.options[k]); return v !== null && v >= p.min && v <= p.max; });
}
function updateNewUi(){
  const n = S.sheet?.draft; if (!n) return;
  for (const i of INPUTS) {
    const h = $("#nh-" + i.key), v = (n.text[i.key] || "").trim(), c = candidates(i.key).find(x => x.entity_id === v);
    if (h) h.innerHTML = c ? `<b>${esc(c.name)}</b>` : v ? `<span class="bad">Not a valid entity for this input.</span>` : esc(i.hint);
  }
  { const h = $("#nh-" + TRV.key), v = (n.text[TRV.key] || "").trim(), c = candidates(TRV.key).find(x => x.entity_id === v);
    if (h) h.innerHTML = c && v === (n.text.ac_entity || "").trim() ? `<span class="bad">This is the room&rsquo;s A/C.</span>` : c ? `<b>${esc(c.name)}</b>` : v ? `<span class="bad">Not a valid climate entity.</span>` : "A thermostatic radiator valve (climate entity). Add more valves on the thermostat&rsquo;s page."; }
  // Without a device the thermostat would have nothing to heat or cool with, so it can't be created.
  const nd = $("#n-devices"); if (nd) nd.hidden = newHasDevice(n);
  const go = $("#n-go"); if (go) go.disabled = !newReady() || S.busy;
  syncSpins();
}

/* ---------- screens ---------- */
function applyScreen(){
  $("#stage").dataset.screen = S.screen;
  const desk = isWide();
  $("#railScreen").inert = (!desk && S.screen === "detail") || !!S.sheet;
  $("#detailScreen").inert = (!desk && S.screen === "list") || !!S.sheet;
}

/* ---------- data ---------- */
const settingsDirty = () => !!(S.sdraft && S.data && Object.keys(settingsChanges(S.sdraft)).length);
const isDirty = () => {
  if (settingsDirty()) return true;
  const t = cur(); return !!(t && S.draft && Object.keys(draftChanges(S.draft, t)).length);
};
async function load(){
  const data = await api("GET", "magnolia_thermostat/state");
  // Keep unsaved edits; otherwise follow changes made elsewhere (options dialog, number entities).
  const t0 = thermo(S.sel), keep = !!(t0 && S.draft && Object.keys(draftChanges(S.draft, t0)).length), keepSettings = settingsDirty(), keepRemote = !!ifr.changes();
  S.data = data; S.loading = false; S.loadErr = null;
  if (!keepSettings) S.sdraft = newSettingsDraft();
  if (!thermo(S.sel)) S.sel = S.data.thermostats[0]?.entry_id || null;
  const t = thermo(S.sel);
  if (!t) S.draft = null;
  else if (!S.draft || S.draft.id !== t.entry_id || !keep) S.draft = newDraft(t);
  // A kept draft whose overrides were not edited takes those copied to the room meanwhile.
  if (keep && t && S.draft.schedule && t.options.schedule && t0.options.schedule
    && canon(S.draft.schedule.overrides || []) === canon(t0.options.schedule.overrides || [])) S.draft.schedule.overrides = clone(t.options.schedule.overrides || []);
  // A kept custom schedule follows the central temperatures: a removed one's periods become Off.
  const modes = settings().schedule?.modes;
  if (S.draft?.schedule && modes) {
    const sc = S.draft.schedule;
    sc.modes = clone(modes);
    sc.days = sc.days.map(dd => dd.map(g => modes[g.m] ? g : { ...g, m:"off" }).filter((g, i, a) => i === 0 || g.m !== a[i - 1].m));
  }
  await ifr.loaded(keepRemote);
}
async function initialLoad(){
  S.loading = true; S.loadErr = null; render();
  try { await load(); } catch (e) { S.loading = false; S.loadErr = errMsg(e); }
  render();
  openFromUrl();
}
// Deep link from the dashboard card: ?entity=climate.x opens the schedule that
// thermostat follows now: its own one, or the global one in Settings.
function openFromUrl(){
  const q = new URLSearchParams(location.search), eid = q.get("entity");
  if (!eid || !S.data) return;
  q.delete("entity");
  const rest = q.toString();
  history.replaceState(history.state, "", location.pathname + (rest ? "?" + rest : "") + location.hash);
  const t = S.data.thermostats.find(x => x.entities?.climate === eid);
  if (!t) return;
  const src = climateOf(t)?.attributes?.schedule_source;
  if (src ? src === "custom" : !!t.options.custom_schedule) { S.tab = "week"; selectThermo(t.entry_id); }
  else { S.stab = "week"; openSettings(); }
  unfoldSection("Week schedule");
  requestAnimationFrame(() => moveTo(() => $("#sch")?.scrollIntoView({ block:"start" })));
}
async function act(fn, ok, inSheet){
  if (S.busy) return false;
  S.busy = true; S.error = null; if (S.sheet) S.sheet.error = null;
  render();
  let success = false;
  try { await fn(); success = true; } catch (e) { const m = errMsg(e); if (inSheet && S.sheet) S.sheet.error = m; else S.error = m; }
  try { await load(); } catch (e) { S.error = S.error || errMsg(e); }
  S.busy = false;
  render();
  if (success && ok) toast(ok);
  return success;
}
let toastT;
function toast(msg){
  const r = $("#toastRoot"); r.innerHTML = `<div class="toast">${esc(msg)}</div>`;
  clearTimeout(toastT); toastT = setTimeout(() => { r.innerHTML = ""; }, 2600);
}

// Live values come from hass.states; update them in place so typing is never interrupted.
function updateLive(){
  if (!S.data) return;
  for (const t of S.data.thermostats) {
    const s = statusOf(t), dot = root.querySelector(`[data-dot="${CSS.escape(t.entry_id)}"]`);
    if (dot) { dot.className = "dot st-" + s; dot.setAttribute("aria-label", statusLabel(s)); }
    const sub = root.querySelector(`[data-railsub="${CSS.escape(t.entry_id)}"]`); if (sub) sub.textContent = railSub(t);
  }
  if (S.view === "settings") { updateSettingsUi(); return; }
  const t = cur(); if (!t) return;
  for (const i of INPUTS) {
    const el = root.querySelector(`[data-live="${i.key}"]`); if (!el) continue;
    const lv = liveInput(t.options[i.key]); el.textContent = lv.text; el.dataset.st = lv.st;
  }
  if (S.draft?.trvs?.length) trvHints(S.draft, draftErrors(S.draft));
  root.querySelectorAll("[data-person]").forEach(el => { const lv = personState(el.dataset.person); el.textContent = lv.text; el.dataset.st = lv.st; });
  const c = climateOf(t), pend = S.pending[t.entry_id];
  if (pend !== undefined && c && Math.round(num(c.attributes.temperature) * 10) / 10 === pend) delete S.pending[t.entry_id];
  // Redraw the status card (Override can lock or unlock it) and keep focus on the same control.
  const sc = $("#statusCard");
  if (sc) {
    const f = sc.contains(root.activeElement) ? root.activeElement : null;
    const same = f && (n => n.dataset.act === f.dataset.act && n.dataset.delta === f.dataset.delta && n.dataset.mode === f.dataset.mode);
    sc.innerHTML = statusHtml(t);
    if (same) [...sc.querySelectorAll("[data-act]")].find(same)?.focus({ preventScroll:true });
  }
  { const il = $("#ifeelLive"); if (il) il.innerHTML = ifeelLiveHtml(t); updateIfeelHint(); }
  const ha = root.querySelector("[data-headact]"); if (ha) ha.textContent = actionText(t);
  const band = $("#bandHint"); if (band && S.draft) band.innerHTML = bandText(S.draft.options, c?.attributes?.temperature, !!(S.draft.text.ac_entity || "").trim());
}

/* ---------- target temperature (debounced) ---------- */
const targetTimers = {};
function stepTarget(delta){
  const t = cur(), c = climateOf(t); if (!c) return;
  const base = S.pending[t.entry_id] ?? num(c.attributes.temperature) ?? 22;
  const next = Math.min(TARGET.max, Math.max(TARGET.min, Math.round((base + delta * TARGET.step) * 10) / 10));
  S.pending[t.entry_id] = next;
  const v = $("#statusCard .val"); if (v) v.textContent = fmtDeg(next);
  const band = $("#bandHint"); if (band && S.draft) band.innerHTML = bandText(S.draft.options, next, !!(S.draft.text.ac_entity || "").trim());
  clearTimeout(targetTimers[t.entry_id]);
  const eid = t.entities.climate, id = t.entry_id;
  targetTimers[id] = setTimeout(() => {
    hass().callService("climate", "set_temperature", { entity_id: eid, temperature: toSystem(next) })
      .catch(e => { delete S.pending[id]; S.error = errMsg(e); render(); });
  }, 700);
}

/* ---------- navigation ---------- */
function navigate(path){
  history.pushState(null, "", path);
  window.dispatchEvent(new CustomEvent("location-changed", { detail:{ replace:false } }));
}
function selectThermo(id){
  if (S.sel !== id || S.view !== "thermo") {
    // Coming back to the same thermostat (from Settings) keeps its unsaved edits.
    if (S.draft?.id !== id) S.draft = newDraft(thermo(id));
    S.sel = id; S.view = "thermo"; S.error = null;
  }
  if (!isWide()) S.screen = "detail";
  render(); toTop();
}
// Add or update a central profile (saved from a custom schedule) in Settings right away.
// Unsaved edits on either screen are kept, and get the profile too.
async function saveSharedProfile(profile){
  const saved = settings().schedule; if (!saved) return;
  const put = list => { const i = list.findIndex(p => p.id === profile.id); if (i >= 0) list[i] = clone(profile); else list.push(clone(profile)); };
  const profiles = clone(saved.profiles); put(profiles);
  const ok = await act(() => api("PATCH", "magnolia_thermostat/settings", { schedule:{ ...saved, profiles } }), `Saved profile ${profile.name} to Settings`);
  if (!ok) return;
  if (S.sdraft?.schedule) put(S.sdraft.schedule.profiles);
  if (S.draft?.schedule) put(S.draft.schedule.profiles);
  render();
}
// Add a central temperature (made on a custom schedule) to Settings right away.
// Unsaved edits on either screen are kept, and get the temperature too.
async function saveSharedMode(id, mode){
  const saved = settings().schedule; if (!saved) return false;
  const ok = await act(() => api("PATCH", "magnolia_thermostat/settings", { schedule:{ ...saved, modes:{ ...saved.modes, [id]:clone(mode) } } }), `Saved temperature ${mode.name} to Settings`);
  if (!ok) return false;
  if (S.sdraft?.schedule) S.sdraft.schedule.modes[id] = clone(mode);
  if (S.draft?.schedule) S.draft.schedule.modes[id] = clone(mode);
  render();
  return true;
}
function openSettings(){
  // Unsaved settings are kept when coming back from a thermostat.
  if (S.view !== "settings") { S.view = "settings"; S.error = null; if (S.data && !settingsDirty()) S.sdraft = newSettingsDraft(); }
  if (!isWide()) S.screen = "detail";
  render(); toTop();
}
function applyRail(){
  const open = wrap.dataset.rail !== "0", b = $("#railBtn"), label = open ? "Collapse list" : "Expand list";
  b.setAttribute("aria-expanded", String(open)); b.setAttribute("aria-label", label); b.title = label;
  $("#railChev").setAttribute("d", open ? "M16 9.5l-2.5 2.5 2.5 2.5" : "M13.5 9.5l2.5 2.5-2.5 2.5");
}
function setRail(open){
  wrap.dataset.rail = open ? "1" : "0";
  try { localStorage.setItem(RAIL_KEY, open ? "0" : "1"); } catch (_) { /* private mode */ }
  applyRail(); renderRail();
}
try { if (localStorage.getItem(RAIL_KEY) === "1") wrap.dataset.rail = "0"; } catch (_) { /* private mode */ }
applyRail();
function goBack(){ if (S.screen !== "detail" || ifr.up()) return; S.screen = "list"; render(); }

/* ---------- actions ---------- */
const ACT = {
  ...ifr.actions,
  "remotes": () => { S.stab = "remotes"; ifr.openList(); openSettings(); },
  "ifeel-test": async () => {
    const t = cur(), v = num($("#f-ifeel_test").value); let r;
    if (await act(async () => { r = await api("POST", IFEEL_API + "test/" + t.entry_id, { temperature:v }); })) toast(r?.waiting ? `${deg(v)} is sent in a few seconds` : `Sent ${deg(v)}`); else toTop();
  },
  "ifeel-test-stop": async () => { const t = cur(); if (await act(() => api("DELETE", IFEEL_API + "test/" + t.entry_id))) toast("Stopped"); else toTop(); },
  "select": el => selectThermo(el.dataset.id),
  "back": goBack,
  "retry": initialLoad,
  "dismiss": () => { S.error = null; render(); },
  "rail": () => setRail(wrap.dataset.rail === "0"),
  "menu": () => host.dispatchEvent(new Event("hass-toggle-menu", { bubbles:true, composed:true })),
  "settings": openSettings,
  "fold-sec": el => setSectionFold(el, el.getAttribute("aria-expanded") !== "false"),
  "tab": el => showTab(el.dataset.tab),
  "open-integration": () => navigate("/config/integrations/integration/magnolia_thermostat"),
  "discard-settings": () => { S.sdraft = newSettingsDraft(); render(); },
  "s-season": el => {
    if (!S.sdraft) return; S.sdraft.season = el.dataset.mode;
    for (const b of root.querySelectorAll('[data-act="s-season"]')) b.setAttribute("aria-pressed", String(b === el));
    updateSettingsUi();
  },
  "s-stale": el => {
    if (!S.sdraft) return; S.sdraft.sensor_stale_action = el.dataset.mode;
    for (const b of root.querySelectorAll('[data-act="s-stale"]')) b.setAttribute("aria-pressed", String(b === el));
    updateSettingsUi();
  },
  "save-settings": async () => {
    const d = S.sdraft; if (!d || settingsError(d)) return;
    const body = settingsChanges(d); if (!Object.keys(body).length) return;
    const ok = await act(() => api("PATCH", "magnolia_thermostat/settings", body), "Settings saved");
    if (ok) { S.sdraft = newSettingsDraft(); render(); }
  },
  "open-device": () => { const t = cur(); if (t?.device_id) navigate(`/config/devices/device/${t.device_id}`); },
  "target": el => stepTarget(Number(el.dataset.delta)),
  "override": () => {
    const t = cur(), c = climateOf(t), eid = c?.attributes?.override_entity || t?.entities?.override; if (!eid) return;
    hass().callService("switch", c.attributes.override === true ? "turn_off" : "turn_on", { entity_id: eid })
      .catch(e => { S.error = errMsg(e); render(); });
  },
  "away": () => {
    const t = cur(), c = climateOf(t), eid = t?.entities?.away; if (!eid) return;
    hass().callService("switch", c?.attributes?.away === true ? "turn_off" : "turn_on", { entity_id: eid })
      .catch(e => { S.error = errMsg(e); render(); });
  },
  "apply-schedule": () => {
    const t = cur(), eid = t?.entities?.apply_schedule; if (!eid) return;
    hass().callService("button", "press", { entity_id: eid })
      .then(() => toast("Schedule applied"))
      .catch(e => { S.error = errMsg(e); render(); });
  },
  "mode": el => {
    const t = cur(); if (!t?.entities?.climate) return;
    hass().callService("climate", "set_hvac_mode", { entity_id: t.entities.climate, hvac_mode: el.dataset.mode })
      .catch(e => { S.error = errMsg(e); render(); });
  },
  "discard": () => { const t = cur(); if (t) { S.draft = newDraft(t); render(); } },
  "save": async () => {
    const t = cur(), d = S.draft; if (!t || !d) return;
    const body = draftChanges(d, t); if (!Object.keys(body).length) return;
    const ok = await act(() => api("PATCH", "magnolia_thermostat/thermostats/" + t.entry_id, body), "Saved " + (d.name.trim() || t.title));
    if (ok) { const nt = cur(); if (nt) S.draft = newDraft(nt); render(); }
  },
  "new": () => openSheet({ type:"new", draft:{ name:"", area_id:"", text:{}, options:{ deviation:PARAMS.deviation.def, window_grace:PARAMS.window_grace.def, cool_offset:PARAMS.cool_offset.def, ac_restart_delay:PARAMS.ac_restart_delay.def, ac_min_run:PARAMS.ac_min_run.def } } }),
  "do-new": async () => {
    const n = S.sheet.draft; if (!newReady()) return;
    const options = { deviation:num(n.options.deviation), window_grace:num(n.options.window_grace), cool_offset:num(n.options.cool_offset), ac_restart_delay:num(n.options.ac_restart_delay), ac_min_run:num(n.options.ac_min_run) };
    for (const i of INPUTS) { const v = (n.text[i.key] || "").trim(); if (v) options[i.key] = v; }
    { const v = (n.text[TRV.key] || "").trim(); if (v) options[TRV.key] = [v]; }
    let created = null;
    const ok = await act(async () => { created = await api("POST", "magnolia_thermostat/thermostats", { name:n.name.trim(), area_id:n.area_id || null, options }); }, "Thermostat created", true);
    if (ok) {
      S.sheet = null;
      // The new entry loads in the background; reload once more to pick up its entities.
      if (created?.entry_id) { S.sel = created.entry_id; S.view = "thermo"; const t = cur(); S.draft = t ? newDraft(t) : null; }
      if (!isWide()) S.screen = "detail";
      render(); setTimeout(() => refreshStructure(), 1500);
    }
  },
  "delete": () => { const t = cur(); if (t) openSheet({ type:"delete", id:t.entry_id }); },
  "do-delete": async () => {
    const id = S.sheet.id;
    const ok = await act(() => api("DELETE", "magnolia_thermostat/thermostats/" + id), "Thermostat deleted", true);
    if (ok) { S.sheet = null; S.screen = "list"; render(); }
  },
  "sheet-close": closeSheet,
  "away-step": el => {
    const d = S.draft, inp = $("#f-away_delay"); if (!d || !inp) return;
    const v = Math.round(num(d.options.away_delay) ?? 0) + Number(el.dataset.delta);
    d.options.away_delay = inp.value = String(Math.min(AWAY_DELAY.max, Math.max(AWAY_DELAY.min, v)));
    updateDraftUi();
  },
  "spin": el => stepSpin(el),
  "trv-add": () => {
    const d = S.draft; if (!d || d.trvs.length >= TRV.max) return;
    d.trvs.push("");
    keepScroll(() => renderDetail());
    $("#in-trv-" + (d.trvs.length - 1))?.focus({ preventScroll:true });
  },
  "trv-remove": el => {
    const d = S.draft, i = Number(el.dataset.i); if (!d || !(i >= 0 && i < d.trvs.length)) return;
    d.trvs.splice(i, 1);
    keepScroll(() => renderDetail());
    ($("#in-trv-" + Math.min(i, d.trvs.length - 1)) || $('[data-act="trv-add"]'))?.focus({ preventScroll:true });
  },
  "help": el => { const key = el.dataset.help; if (!helpOf(key)) return; markHelpSeen(key); el.classList.remove("new"); openSheet({ type:"help", key }); },
};
async function refreshStructure(){
  if (S.busy) return;
  // Nothing changed elsewhere (the usual case): leave the page alone.
  try { const before = canon(S.data); await load(); if (canon(S.data) !== before) render(); } catch (_) { /* next action retries */ }
}
// Spinners: one step per click, repeating while the button is held.
function stepSpin(btn){
  const inp = btn.closest(".spin")?.querySelector("input"); if (!inp || inp.disabled) return false;
  const step = Number(inp.step) || 1, min = inp.min === "" ? -Infinity : Number(inp.min), max = inp.max === "" ? Infinity : Number(inp.max);
  const dec = (String(inp.step).split(".")[1] || "").length, up = Number(btn.dataset.delta) > 0, v = num(inp.value);
  // From empty, start at the nearest end; otherwise snap to the step grid, then move one step.
  let n = v === null ? (up ? min : max) : (up ? Math.floor(v / step + 1e-9) + 1 : Math.ceil(v / step - 1e-9) - 1) * step;
  if (!inp.value.trim() && inp.dataset.def) n = Number(inp.dataset.def);
  if (!Number.isFinite(n)) n = 0;
  n = Math.min(max, Math.max(min, n));
  const out = n.toFixed(dec);
  if (out === inp.value) return false;
  inp.value = out;
  inp.dispatchEvent(new Event("input", { bubbles:true }));
  syncSpins(btn.closest(".spin"));
  return true;
}
function syncSpins(scope = root){
  for (const g of scope.querySelectorAll(".spin")) {
    const inp = g.querySelector("input"), v = inp && num(inp.value); if (!inp) continue;
    for (const b of g.querySelectorAll('[data-act="spin"]')) {
      const up = Number(b.dataset.delta) > 0, lim = up ? inp.max : inp.min;
      b.disabled = inp.disabled || (v !== null && lim !== "" && (up ? v >= Number(lim) : v <= Number(lim)));
    }
  }
}
{
  let timer = 0, held = false;
  const stop = () => { clearTimeout(timer); timer = 0; };
  root.addEventListener("pointerdown", e => {
    const b = e.target.closest('[data-act="spin"]'); if (!b || b.disabled || e.button) return;
    held = false; stop();
    const tick = delay => { timer = setTimeout(() => { if (!b.disabled && stepSpin(b)) { held = true; tick(70); } else stop(); }, delay); };
    tick(450);
  });
  for (const t of ["pointerup", "pointercancel"]) root.addEventListener(t, stop, true);
  root.addEventListener("pointerleave", e => { if (e.target.matches?.('[data-act="spin"]')) stop(); }, true);
  // A hold already stepped: the click that ends it adds nothing.
  root.addEventListener("click", e => { if (held && e.target.closest('[data-act="spin"]')) { held = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
}
root.addEventListener("click", e => {
  const el = e.target.closest("[data-act]"); if (!el || el.disabled) return;
  const fn = ACT[el.dataset.act]; if (fn) { e.preventDefault(); fn(el); }
});
function bind(el){
  const b = el.dataset.bind, key = el.dataset.key, v = el.value, d = S.draft, n = S.sheet?.draft;
  switch (b) {
    case "q": S.q = v; renderRail(); break;
    case "input": if (d) { d.text[key] = v; updateDraftUi(); } break;
    case "trv": if (d) { d.trvs[Number(el.dataset.i)] = v; updateDraftUi(); } break;
    case "param": if (d) { d.options[key] = v; updateDraftUi(); } break;
    case "device": if (d) { d.options[key] = el.checked; updateDraftUi(); } break;
    case "totals": if (d && d.options.totals_enabled !== el.checked) { d.options.totals_enabled = el.checked; renderDetail(); } break;
    case "acctl": if (d) { d.options.ac_control = v; updateDraftUi(); } break;
    case "opt": if (d) { d.options[key] = v; updateDraftUi(); } break;
    case "ifeel": if (d && d.options.ifeel_enabled !== el.checked) {
      d.options.ifeel_enabled = el.checked;
      // Turned on with nothing chosen yet: fill in what there is only one of. Turned off again: forget it, unless it is saved.
      for (const k of IFEEL_CHOICES) if (!cur().options[k] && (!el.checked || !d.options[k])) { d.options[k] = el.checked ? ifeelGuess(k) : ""; const s = $("#f-" + k); if (s) s.value = d.options[k]; }
      updateDraftUi();
    } break;
    case "ifeeltest": S.ifeelTest = v; break;
    case "r.d": case "r.l": case "r.c": ifr.bind(b[2], key, v); break;
    case "owner": if (d) {
      const eid = el.dataset.eid, has = d.options.room_owners.includes(eid);
      if (el.checked && !has) d.options.room_owners.push(eid);
      if (!el.checked && has) d.options.room_owners = d.options.room_owners.filter(o => o !== eid);
      updateDraftUi();
    } break;
    case "awayflag": if (d) { d.options[key] = el.checked; updateDraftUi(); } break;
    case "awaydelay": if (d) { d.options.away_delay = v; updateDraftUi(); } break;
    case "awaytemp": if (d) { d.options.away_temperature = v === "away" ? "" : v; updateDraftUi(); } break;
    case "name": if (d) { d.name = v; fitName(); updateDraftUi(); } break;
    case "area": if (d) { d.area_id = v; const a = $("#areaTxt"); if (a) a.textContent = areaName(v) || "No area"; updateDraftUi(); } break;
    case "custom": if (d && d.custom !== el.checked) {
      // Start a new custom schedule as a copy of the global one.
      d.custom = el.checked; if (d.custom && !d.schedule && settings().schedule) d.schedule = withShared(settings().schedule);
      // A custom schedule without coming overrides starts with the global ones.
      if (d.custom && d.schedule && !coming(d.schedule.overrides).length) d.schedule.overrides = clone(settings().schedule?.overrides || []);
      render();
    } break;
    case "s.master": if (S.sdraft) { S.sdraft.master = v; updateSettingsUi(); } break;
    case "s.coolmaster": if (S.sdraft) { S.sdraft.coolMaster = v; updateSettingsUi(); } break;
    case "s.outdoor": if (S.sdraft) { S.sdraft.outdoor = v; updateSettingsUi(); } break;
    case "s.outdoorfb": if (S.sdraft) { S.sdraft.outdoorFallback = v; updateSettingsUi(); } break;
    case "s.num": if (S.sdraft) { S.sdraft[key] = v; updateSettingsUi(); } break;
    case "s.remindadmins": if (S.sdraft) { S.sdraft.override_reminder_admins = el.checked; updateSettingsUi(); } break;
    case "s.avg": if (S.sdraft) { S.sdraft.outdoor_average = el.checked; updateSettingsUi(); } break;
    case "n.name": if (n) { n.name = v; updateNewUi(); } break;
    case "n.area": if (n) { n.area_id = v; updateNewUi(); } break;
    case "n.input": if (n) { n.text[key] = v; updateNewUi(); } break;
    case "n.param": if (n) { n.options[key] = v; updateNewUi(); } break;
    case "help.if": if (S.sheet?.type === "help") {
      const x = Number(v), f = $("#hfig"), vals = { ...helpVals(), [key]:x };
      if (f) f.innerHTML = key === "room" ? ifeelTryHtml(vals, x) : ifeelTimeSvg(vals, key);
      const b = $("#help-ifv"); if (b) b.textContent = `${f1(x)} °C`;
    } break;
    case "help.dev": if (S.sheet?.type === "help") {
      S.sheet.try = Number(v); const f = $("#hfig"); if (f) f.innerHTML = hystSvg(S.sheet.try, helpVals().target);
      const b = $("#help-devv"); if (b) b.textContent = `± ${f1(S.sheet.try)} °C`;
    } break;
  }
}
root.addEventListener("input", e => { if (e.target.dataset?.bind) bind(e.target); const g = e.target.closest?.(".spin"); if (g) syncSpins(g); });
$("#dscroll").addEventListener("scroll", sch.onScroll, { passive:true });
root.addEventListener("change", e => { if (e.target.dataset?.bind) bind(e.target); });
/* ---------- entity suggestions ---------- */
const sugg = (() => {
  const MAX = 60;
  let inp = null, list = null, items = [], active = -1, closeTimer = 0, picking = false;
  const tokens = q => q.toLowerCase().split(/\s+/).filter(Boolean);
  const mark = (text, toks) => {
    let h = esc(text);
    for (const t of toks) h = h.replace(new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), m => `<mark>${m}</mark>`);
    return h;
  };
  function close(){
    clearTimeout(closeTimer);
    if (list) list.remove();
    if (inp) { inp.setAttribute("aria-expanded", "false"); inp.removeAttribute("aria-activedescendant"); }
    inp = list = null; items = []; active = -1;
  }
  function show(el){
    clearTimeout(closeTimer);
    if (inp !== el) { close(); inp = el; }
    const all = candidates(el.dataset.cands), v = el.value.trim();
    // A value that is already a valid choice shows the whole list, to pick another.
    const exact = all.some(c => c.entity_id === v), toks = exact ? [] : tokens(v);
    const hits = all.filter(c => { const hay = (c.entity_id + " " + c.name).toLowerCase(); return toks.every(t => hay.includes(t)); });
    items = hits.slice(0, MAX);
    if (!list) {
      list = document.createElement("ul");
      list.className = "sugg"; list.setAttribute("role", "listbox"); list.id = "sugg-list";
      // Keep the focus in the input while choosing.
      list.addEventListener("mousedown", e => e.preventDefault());
      list.addEventListener("click", e => { const li = e.target.closest("li[data-i]"); if (li) pick(+li.dataset.i); });
      el.insertAdjacentElement("afterend", list);
      el.setAttribute("aria-controls", list.id);
    }
    el.setAttribute("aria-expanded", "true");
    active = -1;
    list.innerHTML = items.map((c, i) => `<li role="option" id="sugg-${i}" data-i="${i}" aria-selected="false"${c.entity_id === v ? ' class="cur"' : ""}>
        <span class="sn">${mark(c.name, toks)}</span><span class="se">${mark(c.entity_id, toks)}</span></li>`).join("") +
      (!items.length ? `<li class="none">${all.length ? "No matching entity" : "No entities of this kind"}</li>`
        : hits.length > MAX ? `<li class="more">${hits.length - MAX} more: keep typing to narrow the list</li>` : "");
    keepVisible();
  }
  // Scroll the list above the on-screen keyboard.
  function keepVisible(){
    requestAnimationFrame(() => {
      if (!list) return;
      const vv = window.visualViewport, limit = vv ? vv.offsetTop + vv.height : window.innerHeight;
      const over = list.getBoundingClientRect().bottom - limit + 8;
      const sc = list.closest("#dscroll, .sbody, .scroll");
      if (over > 0 && sc) moveTo(() => { sc.scrollTop += Math.min(over, Math.max(0, inp.getBoundingClientRect().top - 80)); });
    });
  }
  function pick(i){
    const c = items[i]; if (!c || !inp) return;
    const el = inp;
    el.value = c.entity_id;
    close();
    picking = true; // the events below must not open the list again
    el.dispatchEvent(new Event("input", { bubbles:true, composed:true }));
    el.dispatchEvent(new Event("change", { bubbles:true, composed:true }));
    picking = false;
  }
  function move(d){
    if (!items.length) return;
    active = (active + d + items.length) % items.length;
    list.querySelectorAll("li[data-i]").forEach((li, i) => li.setAttribute("aria-selected", i === active ? "true" : "false"));
    const li = list.querySelector(`#sugg-${active}`);
    if (li) { li.scrollIntoView({ block:"nearest" }); inp.setAttribute("aria-activedescendant", li.id); }
  }
  root.addEventListener("focusin", e => { if (e.target.dataset?.cands) show(e.target); });
  root.addEventListener("focusout", e => {
    if (e.target !== inp) return;
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => { if (inp && root.activeElement !== inp) close(); }, 200);
  });
  root.addEventListener("click", e => { if (e.target.dataset?.cands && !list) show(e.target); });
  root.addEventListener("input", e => { if (!picking && e.target.dataset?.cands && e.target === root.activeElement) show(e.target); });
  // Capture: runs before the panel's own Escape handling.
  root.addEventListener("keydown", e => {
    if (!inp || e.target !== inp) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { if (!list) show(inp); move(e.key === "ArrowDown" ? 1 : -1); e.preventDefault(); }
    else if (e.key === "Enter" && active >= 0) { pick(active); e.preventDefault(); }
    else if (e.key === "Escape" && list) { close(); e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  return { close };
})();

// Tab bar: arrow keys, Home and End move between tabs.
root.addEventListener("keydown", e => {
  const t = e.target; if (t?.dataset?.act !== "tab") return;
  // Disabled tabs are skipped.
  const on = pageTabs().filter(tb => !pageTabOff(tb.id)), n = on.length;
  const i = on.findIndex(tb => tb.id === t.dataset.tab);
  const j = { ArrowRight:i + 1, ArrowLeft:i - 1 + n, Home:0, End:n - 1 }[e.key];
  if (j === undefined) return;
  e.preventDefault(); showTab(on[j % n].id, true);
});
root.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  if (sch.closePop()) { e.preventDefault(); return; }
  if (S.sheet) { closeSheet(); e.preventDefault(); }
  else if (!isWide() && S.screen === "detail") goBack();
});

/* ---------- lifecycle ---------- */
let ro = null, started = false, timer = null, pollTimer = null;
// 100dvh is too tall when Home Assistant puts the panel below a top inset (the
// iOS app): its bottom, with the save bar, ends below the screen. Fill only
// the space from the panel's top to the bottom of the visible viewport.
function fitHeight(){
  const h = Math.round(innerHeight - Math.max(0, host.getBoundingClientRect().top));
  if (h > 200) { const v = h + "px"; if (host.style.height !== v) host.style.height = v; }
}
function measure(){
  fitHeight();
  const w = host.clientWidth >= 760 ? "1" : "0", flip = wrap.dataset.wide !== w;
  wrap.dataset.wide = w; applyScreen();
  if (flip && wrap.dataset.rail === "0" && started && !S.loading) renderRail();
  if (flip) fitName();
}
return {
  onHass(){ $("#wrap")?.toggleAttribute("data-dark", !!hass()?.themes?.darkMode); if (!started) { started = true; initialLoad(); } else updateLive(); },
  // Home Assistant sets the route on every navigation to this panel.
  onRoute(){ if (started && !S.loading) openFromUrl(); },
  setNarrow(v){ $("#menuBtn").hidden = !v; },
  start(){
    if (!ro && typeof ResizeObserver !== "undefined") { ro = new ResizeObserver(measure); ro.observe(host); }
    addEventListener("resize", measure); addEventListener("orientationchange", measure);
    measure(); requestAnimationFrame(measure);
    // Pick up thermostats added or changed elsewhere (options dialog, number entities).
    if (!timer) timer = setInterval(() => {
      const typing = root.activeElement && root.activeElement.matches("input,select,textarea");
      if (!S.sheet && !typing && !isDirty() && !sch.busy() && !ifr.busy()) refreshStructure();
    }, 15000);
    // While a remote is learned: what the receiver hears.
    if (!pollTimer) pollTimer = setInterval(ifr.poll, 1000);
  },
  stop(){ removeEventListener("resize", measure); removeEventListener("orientationchange", measure); if (ro) { ro.disconnect(); ro = null; } clearInterval(timer); clearInterval(pollTimer); timer = pollTimer = null; },
};
}

class MagnoliaThermostatPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._hass = null;
    this.shadowRoot.innerHTML = `<style>${PANEL_CSS}</style>${PANEL_HTML}`;
    this._m = mount(this, this.shadowRoot);
  }

  connectedCallback() { this._m.start(); }
  disconnectedCallback() { this._m.stop(); }

  set hass(hass) { this._hass = hass; this._m.onHass(); }
  get hass() { return this._hass; }

  set narrow(value) { this._m.setNarrow(!!value); }

  // Set by Home Assistant on every navigation to this panel: picks up a deep link.
  set route(_value) { this._m.onRoute(); }
  set panel(_value) {}
}

customElements.define("magnolia-thermostat-panel", MagnoliaThermostatPanel);
