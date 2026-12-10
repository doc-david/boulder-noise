// Boulder noise complaints at licensed rentals: one linked dashboard.
// Every number is computed in the browser from data/site-data.json (built by scripts/build_data.py).
// AI use: Claude (Anthropic) wrote this code with David Doctor, who chose every chart, encoding and interaction.
{
// Orange only ever means sound (the map's peach-to-rust ramp), so the three area groups stay out of it: indigo for
// the Hill, blue for the campus area, warm gray for the rest. Picked by David from three options; all pairs pass the
// dataviz validator (worst CVD ΔE 14.8, normal-vision 17.5). The gray is one shade darker than GP2's #b5b0ac.
const C = {ink: "#282828", ink2: "#646464", hill: "#4b3aa8", campus: "#3d8ee6", rest: "#a39e99", band: "#f6f4f2", axis: "#d6d1cc"};
const RAMP = ["#fece97", "#f6af58", "#f18230", "#d6622a", "#ae4b2a"];   // the original map legend, light to dark
const ZERO = "#ece8e4";
// "Show each property": every licensed rental's parcel in gray, the ones with complaints in the ramp's loudest rust
// (so the map keeps to its own colors), the area colors faded behind them. Gray against that rust passes the dataviz
// validator for color-vision deficiency and for full color vision.
const PARCEL = "#8a8580", MARKED = RAMP[4], FADE = .2;
const GROUP_NAME = {hill: "University Hill", campus: "CU campus area", rest: "Rest of Boulder"};
const GROUP_COLOR = {hill: C.hill, campus: C.campus, rest: C.rest};
const SHAPE = {hill: "circle", campus: "square", rest: "triangle"};   // the building-type chart's symbols, also used in its tooltip
const GROUPS = ["hill", "campus", "rest"];
const TYPE_ORDER = ["Duplex to fourplex", "Single-family house", "Sorority, fraternity or co-op", "Condo", "Apartment building", "Townhome"];
const fmt1 = d3.format(".1f"), fmtInt = d3.format(","), times = d3.format(".1~f");
const pct = v => v > 0 && v < 0.5 ? "under 1%" : `${Math.round(v)}%`;   // a share that rounds to 0 but isn't 0 reads "under 1%"
// each chart's title states its finding for the current filters; the subtitle under it is the neutral chart name (David, Dec 10)
const PLURAL = {"Duplex to fourplex": "Duplexes to fourplexes", "Single-family house": "Single-family houses", "Sorority, fraternity or co-op": "Sororities, fraternities and co-ops",
  "Condo": "Condos", "Apartment building": "Apartment buildings", "Townhome": "Townhomes"};
const WHERE = {hill: "on the Hill", campus: "in the campus area", rest: "in the rest of Boulder"};
const NONE = "No complaints in these weeks";
const fmtDay = d3.timeFormat("%a, %b %-d, %Y"), fmtShort = d3.timeFormat("%b %-d"), fmtMonth = d3.timeFormat("%b"), fmtYear = d3.timeFormat("%Y"), fmtLong = d3.timeFormat("%b %-d, %Y");

const tip = document.getElementById("tip");
// The same symbol the chart draws, so a tooltip row matches its mark: circle, square, triangle, or ring.
function tipSymbol(shape, color) {
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "t-sym"); svg.setAttribute("width", "14"); svg.setAttribute("height", "14"); svg.setAttribute("aria-hidden", "true");
  const el = document.createElementNS(ns, shape === "square" ? "rect" : shape === "triangle" ? "path" : "circle");
  const at = {circle: {cx: 7, cy: 7, r: 5.5, fill: color}, ring: {cx: 7, cy: 7, r: 4.5, fill: "#fff", stroke: color, "stroke-width": 2},
              square: {x: 1.5, y: 1.5, width: 11, height: 11, fill: color}, triangle: {d: "M7 1.5 L12.8 12 L1.2 12 Z", fill: color}}[shape];
  for (const [k, v] of Object.entries(at)) el.setAttribute(k, v);
  svg.append(el);
  return svg;
}
function showTip(event, title, rows) {
  tip.replaceChildren();
  const t = document.createElement("div"); t.className = "t-title"; t.textContent = title; tip.append(t);
  for (const r of rows) {
    const row = document.createElement("div"); row.className = "t-row";
    if (r.shape) row.append(tipSymbol(r.shape, r.color));
    else if (r.color) { const k = document.createElement("span"); k.className = "t-key"; k.style.background = r.color; row.append(k); }
    if (r.value !== undefined) { const b = document.createElement("b"); b.textContent = r.value; row.append(b); }
    const s = document.createElement("span"); s.textContent = r.label; if (r.muted) s.className = "t-muted"; row.append(s);
    tip.append(row);
  }
  tip.hidden = false;
  const pad = 14, w = tip.offsetWidth, h = tip.offsetHeight;
  let x = event.clientX + pad, y = event.clientY + pad;
  if (x + w > innerWidth - 8) x = event.clientX - w - pad;
  if (y + h > innerHeight - 8) y = event.clientY - h - pad;
  tip.style.left = `${Math.max(8, x)}px`; tip.style.top = `${Math.max(8, y)}px`;
}
const hideTip = () => { tip.hidden = true; };

// Screen-reader tables: a caption, column headers and a row header in every row.
function setTable(id, caption, head, rows) {
  const table = document.getElementById(id); table.replaceChildren();
  table.createCaption().textContent = caption;
  const hr = table.createTHead().insertRow();
  for (const h of head) { const th = document.createElement("th"); th.scope = "col"; th.textContent = h; hr.append(th); }
  const tb = table.createTBody();
  for (const r of rows) {
    const tr = tb.insertRow();
    r.forEach((v, i) => {
      if (i) { tr.insertCell().textContent = v; return; }
      const th = document.createElement("th"); th.scope = "row"; th.textContent = v; tr.append(th);
    });
  }
}

fetch("data/site-data.json").then(r => r.json()).then(init).catch(err => {
  document.querySelector(".meta").textContent = "The chart data didn't load. Open the page through a web server (or GitHub Pages), not straight from the disk.";
  console.error(err);
});

function init(D) {
  const parse = d3.timeParse("%Y-%m-%d");
  const start = parse(D.meta.start), end = parse(D.meta.end);
  const dayOf = date => d3.timeDay.count(start, date);
  const dayDate = i => d3.timeDay.offset(start, i);
  const nDays = dayOf(end) + 1;
  const areas = D.areas, nA = areas.length;
  const hillId = areas.findIndex(a => a.group === "hill");
  const totalUnits = d3.sum(areas, a => a.units);
  const calls = D.calls.map(c => ({day: c[0], area: c[1], type: D.types[c[2]], prop: c[3], group: areas[c[1]].group}));
  const colorOf = a => a.group === "rest" ? C.ink : GROUP_COLOR[a.group];

  // Properties: the parcels licensed at a street address (addresses that share a parcel are one property). The few
  // complaint addresses with no current license keep a ring where the city logged the calls. keyOf groups complaints by property.
  const keyOf = p => D.props_site[p] >= 0 ? `s${D.props_site[p]}` : `p${p}`;
  const keyArea = new Map(), keyType = new Map();
  for (const c of calls) {
    const k = keyOf(c.prop); keyArea.set(k, c.area);
    const t = keyType.get(k) || new Map(); t.set(c.type, (t.get(c.type) || 0) + 1); keyType.set(k, t);
  }
  for (const [k, t] of keyType) keyType.set(k, [...t].sort((p, q) => q[1] - p[1])[0][0]);   // the building type most of its calls list
  let PAR = null, parLoad = null;
  function loadParcels() {
    if (!parLoad) parLoad = fetch("data/parcels.json").then(r => r.json()).then(P => {
      const [X0, Y0] = P.origin;
      const ring = flat => { const out = []; let x = X0, y = Y0; for (let i = 0; i < flat.length; i += 2) { x += flat[i]; y += flat[i + 1]; out.push([x, y]); } out.push(out[0]); return out; };
      const shapes = P.shapes.map(rl => rl.map(ring));
      PAR = {shapes, sites: P.sites, xy: P.site_xy, all: {type: "MultiPolygon", coordinates: shapes.flatMap(rl => rl.map(r => [r]))}};
    });
    return parLoad;
  }

  // The headline is computed from the same data as the charts, so the two can't disagree.
  const hillCalls = calls.filter(c => c.area === hillId).length;
  document.querySelector("h1").textContent = `University Hill has ${pct(areas[hillId].units / totalUnits * 100)} of Boulder's rental units and ${pct(hillCalls / calls.length * 100)} of its noise complaints`;
  const fmtMonYr = d3.timeFormat("%B %Y");
  document.querySelector(".meta").textContent = `${fmtInt(calls.length)} noise complaints at licensed rentals, ${fmtMonYr(start)} to ${fmtMonYr(end)}`;
  document.getElementById("park-n").textContent = fmtInt(D.meta.removed.park_complaints);

  const PERIODS = [
    {key: "all", label: "All year", d0: 0, d1: nDays - 1},
    {key: "fall25", label: "Fall 2025", d0: 0, d1: dayOf(parse("2025-12-12"))},
    {key: "winter", label: "Winter break", d0: dayOf(parse("2025-12-13")), d1: dayOf(parse("2026-01-07"))},
    {key: "spring", label: "Spring 2026", d0: dayOf(parse("2026-01-08")), d1: dayOf(parse("2026-05-02"))},
    {key: "summer", label: "Summer", d0: dayOf(parse("2026-05-03")), d1: dayOf(parse("2026-08-19"))},
    {key: "fall26", label: "Fall 2026", d0: dayOf(parse("2026-08-20")), d1: nDays - 1}];
  const BREAKS = [
    {label: "Fall break", s: parse("2025-11-24"), e: parse("2025-11-28")},
    {label: "Winter break", s: parse("2025-12-13"), e: parse("2026-01-07")},
    {label: "Spring break", s: parse("2026-03-16"), e: parse("2026-03-20")},
    {label: "Summer", s: parse("2026-05-03"), e: parse("2026-08-19")}];
  const EVENTS = [
    {label: "Classes start", d: parse("2026-01-08")},
    {label: "Classes start", d: parse("2026-08-20")}];
  const breakOn = d => BREAKS.find(b => d >= b.s && d <= d3.timeDay.offset(b.e, 1) - 1);

  const state = {area: hillId, d0: 0, d1: nDays - 1, period: "all", dots: false};
  const inWin = c => c.day >= state.d0 && c.day <= state.d1;
  const winLabel = () => state.period === "all" ? "all year"
    : state.period !== "custom" ? PERIODS.find(p => p.key === state.period).label.toLowerCase()
    : `${fmtShort(dayDate(state.d0))} to ${fmtShort(dayDate(state.d1))}`;

  // ---------- map zoom: corner buttons, pinch, Ctrl or ⌘ + scroll, drag to pan, and a glide to a picked area
  const ZMAX = 16, reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches, dur = ms => reduceMotion ? 0 : ms;
  let zk = 1, zc = null, zoomTo = null, MZ = null;   // the scale and centre (in map coordinates) survive redraws and resizes
  const zin = document.getElementById("z-in"), zout = document.getElementById("z-out"), zreset = document.getElementById("z-reset");
  const zoomBy = f => { if (MZ) MZ.svg.transition().duration(dur(300)).call(MZ.zoom.scaleBy, f); };
  zin.addEventListener("click", () => zoomBy(2));
  zout.addEventListener("click", () => zoomBy(.5));
  zreset.addEventListener("click", () => { zin.focus(); if (MZ) MZ.svg.transition().duration(dur(500)).call(MZ.zoom.transform, d3.zoomIdentity); });
  function zoomButtons() {
    zin.setAttribute("aria-disabled", String(zk >= ZMAX - 1e-6));
    zout.setAttribute("aria-disabled", String(zk <= 1.001));
    zreset.hidden = zk <= 1.001;
  }
  // plain scrolling keeps scrolling the page, so a short hint says how to zoom
  const hint = document.getElementById("zoom-hint"), mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  let hintT;
  const showHint = text => { hint.textContent = text; hint.classList.add("show"); clearTimeout(hintT); hintT = setTimeout(() => hint.classList.remove("show"), 1400); };
  const mapWrap = document.querySelector(".map-wrap");
  mapWrap.addEventListener("wheel", e => { if (!e.ctrlKey && !e.metaKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) showHint(mac ? "Pinch or ⌘ + scroll to zoom" : "Ctrl + scroll to zoom"); }, {passive: true});
  mapWrap.addEventListener("touchstart", e => { if (e.touches.length === 1 && zk > 1.001 && e.target.closest("svg")) showHint("Use two fingers to move the map"); }, {passive: true});

  // ---------- filters
  const sel = document.getElementById("area");
  for (const a of areas) { const o = document.createElement("option"); o.value = a.id; o.textContent = a.short; sel.append(o); }
  sel.value = state.area;
  sel.addEventListener("change", () => { state.area = +sel.value; zoomTo = state.area; update(); });
  const chipBox = document.getElementById("periods");
  for (const p of PERIODS) {
    const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.textContent = p.label; b.dataset.key = p.key;
    b.title = `${fmtLong(dayDate(p.d0))} to ${fmtLong(dayDate(p.d1))}`;
    b.addEventListener("click", () => setPeriod(p.key, p.d0, p.d1, true));
    chipBox.append(b);
  }
  // a brushed range shows up as one more chip, which clears it
  const custom = document.createElement("button"); custom.type = "button"; custom.className = "chip chip-custom";
  custom.innerHTML = '<span></span><svg aria-hidden="true" width="10" height="10" viewBox="0 0 10 10"><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"></path></svg>';
  custom.addEventListener("click", () => { setPeriod("all", 0, nDays - 1, true); chipBox.firstChild.focus(); });
  chipBox.append(custom);
  document.getElementById("dots").addEventListener("change", e => {
    state.dots = e.target.checked;
    drawMap();
    if (state.dots && !PAR) loadParcels().then(drawMap).catch(err => {
      parLoad = null; console.error(err);
      document.getElementById("prop-legend").textContent = "The property map didn't load. Try the switch again.";
    });
  });
  function setPeriod(key, d0, d1, moveBrush) {
    state.period = key; state.d0 = d0; state.d1 = d1;
    if (moveBrush) syncBrush();
    update(false);
  }
  function selectArea(id) { state.area = id; sel.value = id; zoomTo = id; update(); }

  function areaCounts() { const n = new Array(nA).fill(0); for (const c of calls) if (inWin(c)) n[c.area]++; return n; }

  function frame(id) {
    const el = document.getElementById(id);
    let svg = d3.select(el).select("svg");
    if (svg.empty()) svg = d3.select(el).append("svg").attr("aria-hidden", "true").attr("focusable", "false");
    const w = el.clientWidth, h = el.clientHeight;
    svg.attr("viewBox", `0 0 ${w} ${h}`).attr("width", w).attr("height", h);
    return {svg, w, h};
  }

  // ---------- map: complaints per 100 rental units, with every licensed rental's parcel on demand
  const geo = D.geo;
  const LABEL_NUDGE = {"CU campus area": [10, 2], "Central Boulder": [-6, -10], "Crossroads": [8, 0], "East Boulder": [6, 0]};
  function drawMap() {
    const {svg, w, h} = frame("map");
    svg.interrupt().selectAll("*").remove();
    const small = w < 520 || h < 520, pad = 12;   // a small map gets short names, so the labels fit
    const proj = d3.geoIdentity().reflectY(true).fitExtent([[pad, pad], [w - pad, h - pad]], geo);
    const path = d3.geoPath(proj);
    const n = areaCounts();
    const rate = areas.map(a => a.units ? n[a.id] / a.units * 100 : 0);
    const nTot = d3.sum(n), top = d3.greatestIndex(rate);
    document.getElementById("map-h").textContent = nTot ? `${areas[top].short} leads at ${times(rate[top] / (nTot / totalUnits * 100))} times Boulder's complaint rate` : NONE;
    const step = niceStep((d3.max(rate) || 1) / RAMP.length);
    const scale = d3.scaleQuantize().domain([0, step * RAMP.length]).range(RAMP);
    drawMapLegend(step);
    const per = new Map();   // complaints in the chosen dates, per property
    for (const c of calls) if (inWin(c)) { const k = keyOf(c.prop); per.set(k, (per.get(k) || 0) + 1); }
    const gz = svg.append("g");   // zooms: areas, parcels, the chosen area's outline (strokes keep their width)
    const go = svg.append("g");   // keeps its size and follows the zoom: labels, rings, the park note
    let near = null, onZoom = null;   // with the property layer on, near() shows the marked property under the pointer
    gz.selectAll("path.area").data(geo.features).join("path").attr("class", "area mark-hit")
      .attr("d", path).attr("fill", f => n[f.properties.id] ? scale(rate[f.properties.id]) : ZERO).attr("fill-opacity", state.dots ? FADE : 1)
      .attr("stroke", "#fff").attr("stroke-width", 1.5).attr("vector-effect", "non-scaling-stroke")
      .on("click", (e, f) => selectArea(f.properties.id))
      .on("pointermove", (e, f) => {
        if (near && near(e)) return;
        const a = areas[f.properties.id]; showTip(e, a.short, [
          {value: fmt1(rate[a.id]), label: "complaints per 100 rental units"},
          {value: fmtInt(n[a.id]), label: `complaints, ${winLabel()}`},
          {value: fmtInt(a.units), label: "licensed rental units", muted: true},
          {label: "Click to pick this area and zoom in", muted: true}]); })
      .on("pointerleave", () => { if (near) near(null); hideTip(); });
    // every licensed rental's parcel, with the ones that had complaints in the chosen dates marked
    if (state.dots && PAR) ({near, onZoom} = drawProperties(gz, go, path, proj, per, w));
    drawPropLegend(per);
    // the chosen area gets a dark outline
    const fs = geo.features.find(f => f.properties.id === state.area);
    gz.append("path").attr("d", path(fs)).attr("fill", "none").attr("stroke", "#fff").attr("stroke-width", 6).attr("vector-effect", "non-scaling-stroke").attr("pointer-events", "none");
    gz.append("path").attr("d", path(fs)).attr("fill", "none").attr("stroke", C.ink).attr("stroke-width", 3).attr("vector-effect", "non-scaling-stroke").attr("pointer-events", "none");
    document.getElementById("map").setAttribute("aria-label", state.dots
      ? "Map of Boulder's ten subcommunities with every licensed rental's parcel in gray and the ones with noise complaints in rust, over faded area colors. The numbers are in the map table and the property table."
      : "Map of Boulder's ten subcommunities shaded by noise complaints per 100 rental units. The numbers are in the map table.");
    // area names and rates: the Hill first, then each label takes the nearest spot that clears the ones already placed
    const lab = go.append("g"), placed = [], labs = [];
    const hit = (b, o) => b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.h && o.y < b.y + b.h;
    // the park's ring (drawn below) is an obstacle the area labels must clear
    const pk = D.meta.park, pn = pk.days.filter(d => d >= state.d0 && d <= state.d1).length, prr = 7;
    const [pkx, pky] = proj([pk.x, pk.y]);
    if (pn) placed.push({x: pkx - prr - 3, y: pky - prr - 3, w: 2 * prr + 6, h: 2 * prr + 6});
    const order = geo.features.slice().sort((p, q) => (areas[q.properties.id].group === "hill") - (areas[p.properties.id].group === "hill"));
    for (const f of order) {
      const a = areas[f.properties.id];
      const [x, y] = proj([f.properties.lx, f.properties.ly]);
      const [dx, dy] = small ? [0, 0] : (LABEL_NUDGE[a.short] || [0, 0]);
      const name = small ? a.short.replace("University Hill", "Hill").replace("CU campus area", "Campus").replace(" Boulder", "") : a.short;
      const L = lab.append("g");
      L.append("text").attr("class", "area-label").attr("text-anchor", "middle").attr("font-size", small ? 11 : 13).attr("fill", C.ink).text(name);
      L.append("text").attr("class", "area-rate").attr("y", small ? 13 : 15).attr("text-anchor", "middle").attr("font-size", small ? 11 : 12).attr("fill", C.ink).text(fmt1(rate[a.id]));
      const bb = L.node().getBBox();
      let box = null;
      for (const [ox, oy] of [[0, 0], [0, 10], [0, -10], [0, 20], [0, -20], [16, 0], [-16, 0], [0, 30], [0, -30]]) {
        box = {x: x + dx + ox + bb.x, y: y + dy + oy + bb.y, w: bb.width, h: bb.height, ox, oy};
        if (!placed.some(o => hit(box, o))) break;
      }
      L.attr("transform", `translate(${x + dx + box.ox},${y + dy + box.oy})`);
      labs.push({L, x, y, ox: dx + box.ox, oy: dy + box.oy});
      placed.push(box);
    }
    // the manufactured-home park is not counted anywhere: the city logs all its calls to one street address
    let pkG = null;
    document.getElementById("map-note").hidden = !pn;   // the note explains the park's *, so it shows only when the park does
    if (pn) {
      const x = pkx, y = pky, rr = prr;
      pkG = go.append("g");
      const tipPark = e => showTip(e, "Not counted: one mobile home park", [
        {value: fmtInt(pn), label: `noise complaints, ${winLabel()}`},
        {label: "The city logs every call from the park to one street address, so there's no way to tell which home a complaint came from.", muted: true}]);
      pkG.append("circle").attr("class", "mark-hit").attr("cx", x).attr("cy", y).attr("r", rr).attr("fill", "#fff").attr("stroke", C.ink)
        .attr("stroke-width", 1.5).attr("stroke-dasharray", "2.5 2").on("pointermove", tipPark).on("pointerleave", hideTip);
      const ann = pkG.append("g").attr("pointer-events", "none");
      const lead = ann.append("line").attr("stroke", C.ink).attr("stroke-width", 1);
      const t1 = ann.append("text").attr("class", "area-label").attr("font-size", small ? 11 : 12).attr("fill", C.ink).text(small ? `${fmtInt(pn)} not counted*` : `Not counted: ${fmtInt(pn)} complaints*`);   // the * points to the note under the map
      const t2 = ann.append("text").attr("class", "area-rate").attr("font-size", 12).attr("fill", C.ink).text(small ? "" : "from one mobile home park");
      const spots = [[1, -1], [1, 1], [-1, -1], [-1, 1], [1, 0], [-1, 0]];
      let pick = spots[0];
      const put = ([sx, sy]) => {
        const tx = x + sx * (rr + (sy ? 22 : 8)), ty = sy < 0 ? y - rr - 26 : sy > 0 ? y + rr + 16 : y - 3;
        const anchor = sx > 0 ? "start" : "end";
        t1.attr("x", tx).attr("y", ty).attr("text-anchor", anchor); t2.attr("x", tx).attr("y", ty + 15).attr("text-anchor", anchor);
        return {tx, ty};
      };
      for (const sp of spots) {
        put(sp);
        const b1 = t1.node().getBBox(), b2 = small ? b1 : t2.node().getBBox();
        const bx = {x: Math.min(b1.x, b2.x) - 3, y: b1.y - 3, x1: Math.max(b1.x + b1.width, b2.x + b2.width) + 3, y1: b2.y + b2.height + 3};
        const inside = bx.x >= 2 && bx.y >= 2 && bx.x1 <= w - 2 && bx.y1 <= h - 2;
        const clear = !placed.some(o => hit({x: bx.x, y: bx.y, w: bx.x1 - bx.x, h: bx.y1 - bx.y}, o));
        if (inside && clear) { pick = sp; break; }
      }
      const {tx, ty} = put(pick), [sx, sy] = pick;
      if (sy) lead.attr("x1", x + sx * rr * .72).attr("y1", y + sy * rr * .72).attr("x2", tx - sx * 4).attr("y2", sy < 0 ? ty + 10 : ty - 10);
      else lead.remove();
    }
    go.selectAll(".hover-ring").raise();
    // zoom: the areas scale, while labels, rings and the park note move with them at their own size
    const ext = [[0, 0], [w, h]];
    const zoom = d3.zoom().scaleExtent([1, ZMAX]).extent(ext).translateExtent(ext).clickDistance(4)
      .filter(e => e.type === "wheel" ? e.ctrlKey || e.metaKey : e.type === "touchstart" ? e.touches.length > 1 : !e.button && !e.ctrlKey)
      .wheelDelta(e => -e.deltaY * (e.deltaMode === 1 ? .05 : e.deltaMode ? 1 : .002) * (e.ctrlKey && Math.abs(e.deltaY) < 50 ? 10 : 2))
      .on("zoom", e => {
        const t = e.transform;
        gz.attr("transform", t);
        for (const l of labs) l.L.attr("transform", `translate(${t.applyX(l.x) + l.ox},${t.applyY(l.y) + l.oy})`);
        if (pkG) pkG.attr("transform", `translate(${t.applyX(pkx) - pkx},${t.applyY(pky) - pky})`);
        if (onZoom) onZoom(t);
        zk = t.k; zc = t.k > 1.001 ? proj.invert(t.invert([w / 2, h / 2])) : null;
        zoomButtons();
      })
      .on("start", () => svg.classed("zooming", true)).on("end", () => svg.classed("zooming", false));   // parcel edges rest while the map moves
    svg.call(zoom).on("dblclick.zoom", null);
    svg.call(zoom.transform, zc ? zoom.constrain()(d3.zoomIdentity.translate(w / 2 - zk * proj(zc)[0], h / 2 - zk * proj(zc)[1]).scale(zk), ext, ext) : d3.zoomIdentity);
    MZ = {svg, zoom};
    if (zoomTo !== null) {   // glide in to the area someone just picked
      const [[x0, y0], [x1, y1]] = path.bounds(geo.features.find(f => f.properties.id === zoomTo));
      const k = Math.max(1, Math.min(ZMAX, .86 / Math.max((x1 - x0) / w, (y1 - y0) / h)));
      zoomTo = null;
      svg.transition().duration(dur(750)).call(zoom.transform, zoom.constrain()(d3.zoomIdentity.translate(w / 2 - k * (x0 + x1) / 2, h / 2 - k * (y0 + y1) / 2).scale(k), ext, ext));
    }
    setTable("map-table", `Noise complaints by area, ${winLabel()} (one mobile home park not counted)`, ["Area", "Complaints", "Rental units", "Per 100 units"],
      areas.map(a => [a.short, fmtInt(n[a.id]), fmtInt(a.units), fmt1(rate[a.id])]));
    const withC = new Array(nA).fill(0), loneC = new Array(nA).fill(0);
    for (const [k, v] of per) { const a = keyArea.get(k); if (k[0] === "s") withC[a]++; else loneC[a] += v; }
    setTable("prop-table", `Licensed rental properties with noise complaints, by area, ${winLabel()}`,
      ["Area", "Licensed rental properties", "With noise complaints", "Complaints at addresses with no current license"],
      areas.map(a => [a.short, fmtInt(a.properties), fmtInt(withC[a.id]), fmtInt(loneC[a.id])]));
  }
  // the property layer: parcels have no pointer events, so the area under the pointer asks near() for a marked property
  function drawProperties(gz, go, path, proj, per, w) {
    const marked = [], lone = [];
    for (const [k, v] of per) (k[0] === "s" ? marked : lone).push({k, v, i: +k.slice(1)});
    const L = gz.append("g").attr("pointer-events", "none");
    L.append("path").attr("class", "parcels").attr("d", path(PAR.all)).attr("fill", PARCEL).attr("stroke", PARCEL).attr("stroke-width", .6).attr("stroke-linejoin", "round").attr("vector-effect", "non-scaling-stroke");
    // a 1 px edge in the same rust keeps the smallest marked parcels visible at city scale
    L.append("path").attr("class", "parcels").attr("d", path({type: "MultiPolygon", coordinates: marked.flatMap(d => PAR.sites[d.i].flatMap(s => PAR.shapes[s].map(r => [r])))}))
      .attr("fill", MARKED).attr("stroke", MARKED).attr("stroke-width", 1.2).attr("stroke-linejoin", "round").attr("vector-effect", "non-scaling-stroke");
    const pts = lone.map(d => ({...d, xy: proj(D.props[d.i])}));
    // small rings, so these few addresses don't outweigh the parcels on a phone-sized map
    const rings = go.append("g").attr("pointer-events", "none").selectAll("circle").data(pts).join("circle")
      .attr("cx", d => d.xy[0]).attr("cy", d => d.xy[1]).attr("r", Math.max(2, Math.min(2.75, w / 240)))
      .attr("fill", "#fff").attr("stroke", MARKED).attr("stroke-width", w < 520 ? 1.2 : 1.5);
    const targets = marked.map(d => ({...d, xy: proj(PAR.xy[d.i])})).concat(pts);
    const del = d3.Delaunay.from(targets, d => d.xy[0], d => d.xy[1]);
    const ring = go.append("circle").attr("class", "hover-ring").attr("r", 8).attr("fill", "none").attr("stroke", C.ink).attr("stroke-width", 2)
      .attr("pointer-events", "none").attr("opacity", 0);
    let tz = d3.zoomIdentity, cur = null;
    const onZoom = t => {
      tz = t;
      rings.attr("cx", d => t.applyX(d.xy[0])).attr("cy", d => t.applyY(d.xy[1]));
      if (cur) ring.attr("cx", t.applyX(cur.xy[0])).attr("cy", t.applyY(cur.xy[1]));
    };
    const near = e => {
      if (!e || !targets.length) { ring.attr("opacity", 0); cur = null; return false; }
      const [x, y] = d3.pointer(e, gz.node()), d = targets[del.find(x, y)];   // in map coordinates, so the reach is 12 px at any zoom
      if (Math.hypot(d.xy[0] - x, d.xy[1] - y) * tz.k > 12) { ring.attr("opacity", 0); cur = null; return false; }
      cur = d; ring.attr("cx", tz.applyX(d.xy[0])).attr("cy", tz.applyY(d.xy[1])).attr("opacity", 1);
      const onLicense = d.k[0] === "s";
      showTip(e, onLicense ? "One rental property" : "Address with no current license", [
        {value: fmtInt(d.v), label: `noise complaint${d.v === 1 ? "" : "s"}, ${winLabel()}`, color: MARKED, shape: onLicense ? "square" : "ring"},
        onLicense ? {label: keyType.get(d.k)} : {label: "Shown where the city logged the calls", muted: true},
        {label: areas[keyArea.get(d.k)].short, muted: true}]);
      return true;
    };
    return {near, onZoom};
  }
  function drawPropLegend(per) {
    const box = document.getElementById("prop-legend");
    box.hidden = !state.dots;
    if (!state.dots) return;
    box.replaceChildren();
    if (!PAR) { box.textContent = "Loading every rental property…"; return; }
    const key = (svg, text) => { const k = document.createElement("span"); k.className = "key"; k.innerHTML = svg; const t = document.createElement("span"); t.textContent = text; k.append(t); box.append(k); };
    key(`<svg width="14" height="14"><rect x="1.5" y="1.5" width="11" height="11" fill="${PARCEL}"></rect></svg>`, "Licensed rental");
    key(`<svg width="14" height="14"><rect x="1.5" y="1.5" width="11" height="11" fill="${MARKED}"></rect></svg>`, "Had noise complaints");
    if ([...per.keys()].some(k => k[0] === "p")) key(`<svg width="14" height="14"><circle cx="7" cy="7" r="4.5" fill="#fff" stroke="${MARKED}" stroke-width="2"></circle></svg>`, "Address with no current license");
  }
  function niceStep(raw) {
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    for (const m of [1, 2, 2.5, 4, 5, 10]) if (m * p >= raw) return m * p;
    return 10 * p;
  }
  function drawMapLegend(step) {
    const box = document.getElementById("map-legend"); box.replaceChildren();
    const dec = step < 1 ? (step < .1 ? 2 : 1) : (Number.isInteger(step) ? 0 : 1);
    RAMP.forEach((c, i) => {
      const k = document.createElement("span"); k.className = "key";
      k.innerHTML = `<svg width="22" height="12"><rect width="22" height="12" fill="${c}" fill-opacity="${state.dots ? FADE : 1}"></rect></svg>`;   // matches the map, faded or not
      const t = document.createElement("span"); t.textContent = `${(i * step).toFixed(dec)}–${((i + 1) * step).toFixed(dec)}`; k.append(t); box.append(k);
    });
  }

  // ---------- share of complaints against share of rental units
  function drawShare() {
    const {svg, w, h} = frame("share");
    svg.selectAll("*").remove();
    const n = areaCounts(), tot = d3.sum(n) || 1, narrow = w < 560;
    const rows = areas.map(a => ({a, c: n[a.id] / tot * 100, u: a.units / totalUnits * 100}));
    const m = {t: 6, r: 46, b: 26, l: w < 420 ? 124 : 138};
    const iw = w - m.l - m.r, ih = h - m.t - m.b;
    const y = d3.scaleBand().domain(areas.map(a => a.id)).range([0, ih]).padding(.18);
    const x = d3.scaleLinear().domain([0, Math.max(10, d3.max(rows, r => Math.max(r.c, r.u)) * (narrow ? 1.05 : 1.3))]).nice().range([0, iw]);
    const g = svg.append("g").attr("transform", `translate(${m.l},${m.t})`);
    g.append("g").attr("class", "grid-lines").attr("transform", `translate(0,${ih})`).call(d3.axisBottom(x).ticks(w < 420 ? 4 : 6).tickSize(-ih).tickFormat("")).select(".domain").remove();
    g.append("g").attr("class", "axis").attr("transform", `translate(0,${ih})`).call(d3.axisBottom(x).ticks(w < 420 ? 4 : 6).tickFormat(d => `${d}%`)).select(".domain").remove();
    const cy = y.bandwidth() / 2;
    const row = g.selectAll("g.row").data(rows).join("g").attr("class", "row mark-hit").attr("transform", r => `translate(0,${y(r.a.id)})`)
      .on("click", (e, r) => selectArea(r.a.id))
      .on("pointermove", (e, r) => showTip(e, r.a.short, [
        {value: `${fmt1(r.c)}%`, label: `of Boulder's complaints, ${winLabel()}`, color: GROUP_COLOR[r.a.group], shape: "circle"},
        {value: `${fmt1(r.u)}%`, label: "of its licensed rental units", color: C.ink2, shape: "ring"},
        {value: fmtInt(n[r.a.id]), label: "complaints", muted: true},
        {label: "Click to pick this area and zoom the map to it", muted: true}]))
      .on("pointerleave", hideTip);
    row.append("rect").attr("x", -m.l).attr("width", w).attr("height", y.bandwidth()).attr("fill", r => r.a.id === state.area ? C.band : "transparent");
    row.append("text").attr("x", -10).attr("y", cy).attr("dy", "0.35em").attr("text-anchor", "end")
      .attr("font-size", w < 420 ? 12 : 13).attr("font-weight", r => r.a.id === state.area ? 700 : 500).attr("fill", C.ink).text(r => r.a.short);
    row.append("line").attr("x1", r => x(r.u)).attr("x2", r => x(r.c)).attr("y1", cy).attr("y2", cy).attr("stroke", C.axis).attr("stroke-width", 2);
    row.append("circle").attr("cx", r => x(r.u)).attr("cy", cy).attr("r", 5).attr("fill", "#fff").attr("stroke", C.ink2).attr("stroke-width", 2);
    row.append("circle").attr("cx", r => x(r.c)).attr("cy", cy).attr("r", 6).attr("fill", r => GROUP_COLOR[r.a.group]).attr("stroke", "#fff").attr("stroke-width", 2);
    // label the chosen row: the bigger share to the right of its dot, the smaller one to the left
    const s = rows.find(r => r.a.id === state.area), yy = y(s.a.id) + cy;
    document.getElementById("share-h").textContent = d3.sum(n) ? `${s.a.short} gets ${pct(s.c)} of the complaints with ${pct(s.u)} of the rental units` : NONE;
    const tc = narrow ? pct(s.c) : `${pct(s.c)} of complaints`, tu = narrow ? pct(s.u) : `${pct(s.u)} of units`;
    const [hi, lo] = s.c >= s.u ? [[s.c, tc], [s.u, tu]] : [[s.u, tu], [s.c, tc]];
    const say = (xx, anchor, text) => g.append("text").attr("x", xx).attr("y", yy).attr("dy", "0.35em").attr("text-anchor", anchor)
      .attr("font-size", 12).attr("font-weight", 600).attr("fill", C.ink).attr("paint-order", "stroke").attr("stroke", C.band).attr("stroke-width", 4).text(text);
    const right = say(x(hi[0]) + 11, "start", hi[1]), left = say(x(lo[0]) - 11, "end", lo[1]);
    if (left.node().getBBox().x < 2) { left.remove(); right.text(`${hi[1]} · ${lo[1]}`); }
    setTable("share-table", `Share of complaints and share of rental units by area, ${winLabel()}`, ["Area", "Share of complaints", "Share of rental units", "Complaints"],
      rows.map(r => [r.a.short, `${fmt1(r.c)}%`, `${fmt1(r.u)}%`, fmtInt(n[r.a.id])]));
  }

  // ---------- the year: weekly rate on top, every day below, one shared week axis
  const calStart = d3.timeMonday.floor(start), calOff = d3.timeDay.count(calStart, start);
  const nW = Math.ceil((nDays + calOff) / 7);                                          // week columns, Monday to Sunday
  const weeks = d3.timeMonday.range(d3.timeMonday.ceil(start), d3.timeDay.offset(end, -5)); // complete weeks only
  const T = {};
  let brush = null, brushG = null, brushing = false;
  function weeklySeries() {
    const a = areas[state.area], wA = new Array(weeks.length).fill(0), wO = new Array(weeks.length).fill(0);
    const off = dayOf(weeks[0]);
    for (const c of calls) { const wi = Math.floor((c.day - off) / 7); if (wi < 0 || wi >= weeks.length) continue; (c.area === a.id ? wA : wO)[wi]++; }
    const uA = a.units, uO = totalUnits - a.units;
    return weeks.map((d, k) => ({d, i: dayOf(d), a: wA[k], o: wO[k], ra: wA[k] / uA * 1000, ro: wO[k] / uO * 1000}));
  }
  function drawTime() {
    const el = document.getElementById("time");
    const w = el.clientWidth, narrow = w < 560, wide = w >= 900;
    const a = areas[state.area], col = colorOf(a);
    const m = {t: narrow ? 10 : 30, r: wide ? 124 : 12, b: 2, l: 40};
    const iw = w - m.l - m.r, cw = iw / nW;
    const lineH = narrow ? 150 : 220, axisH = 40;   // two lines under the chart: the month, then its year
    el.style.height = `${m.t + lineH + axisH + m.b}px`;
    const {svg} = frame("time");
    svg.selectAll("*").remove();
    const xd = i => (i + calOff) / 7 * cw;   // left edge of data day i
    const S = weeklySeries(), col0 = (S[0].i + calOff) / 7;
    Object.assign(T, {cw, iw, xd});
    const y = d3.scaleLinear().domain([0, (d3.max(S, s => Math.max(s.ra, s.ro)) || 1) * 1.08]).nice().range([lineH, 0]);
    const g = svg.append("g").attr("transform", `translate(${m.l},${m.t})`);

    // CU breaks
    const bands = BREAKS.map(b => ({b, x0: xd(dayOf(b.s)), x1: xd(dayOf(b.e) + 1)}));
    for (const B of bands) g.append("rect").attr("x", B.x0).attr("width", Math.max(2, B.x1 - B.x0)).attr("y", 0).attr("height", lineH).attr("fill", C.band);
    g.append("g").attr("class", "grid-lines").call(d3.axisLeft(y).ticks(narrow ? 3 : 4).tickSize(-iw).tickFormat("")).select(".domain").remove();
    g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(narrow ? 3 : 4)).select(".domain").remove();
    if (!narrow) {
      const used = [];
      for (const B of bands.slice().sort((p, q) => (q.x1 - q.x0) - (p.x1 - p.x0))) {
        const a0 = B.x0 + 4, a1 = a0 + B.b.label.length * 6.6 + 8;
        if (a1 > iw || (B.x1 - B.x0 < 64 && !wide) || used.some(([p0, p1]) => a0 < p1 && p0 < a1)) continue;
        used.push([a0, a1]);
        g.append("text").attr("class", "band-label").attr("x", a0).attr("y", 14).text(B.b.label);
      }
    }

    // month axis
    const ax = g.append("g").attr("class", "axis").attr("transform", `translate(0,${lineH})`);
    ax.append("line").attr("x2", iw).attr("stroke", C.axis);
    d3.timeMonth.range(d3.timeMonth.floor(start), d3.timeDay.offset(end, 1)).forEach((mo, k) => {
      if (narrow && k % 2) return;
      const x = Math.max(0, xd(dayOf(mo)));
      ax.append("line").attr("x1", x).attr("x2", x).attr("y2", 5).attr("stroke", C.axis);
      ax.append("text").attr("x", x + 3).attr("y", 18).text(fmtMonth(mo));
      ax.append("text").attr("x", x + 3).attr("y", 33).text(fmtYear(mo));
    });

    for (const ev of EVENTS) {
      const x = xd(dayOf(ev.d));
      g.append("line").attr("x1", x).attr("x2", x).attr("y1", narrow ? 0 : -6).attr("y2", lineH).attr("stroke", C.rest).attr("stroke-width", 1);
      if (!narrow) g.append("text").attr("class", "event-label").attr("x", x + 4).attr("y", -10).text(ev.label);
    }

    const cx = s => xd(s.i + 3.5);
    const line = k => d3.line().x(cx).y(s => y(s[k])).curve(d3.curveMonotoneX);
    g.append("path").datum(S).attr("d", line("ro")).attr("fill", "none").attr("stroke", C.rest).attr("stroke-width", 2);
    g.append("path").datum(S).attr("d", line("ra")).attr("fill", "none").attr("stroke", col).attr("stroke-width", 2.5);
    if (wide) {
      const last = S[S.length - 1];
      let ya = y(last.ra), yo = y(last.ro);
      if (Math.abs(ya - yo) < 16) { const mid = (ya + yo) / 2; [ya, yo] = ya <= yo ? [mid - 8, mid + 8] : [mid + 8, mid - 8]; }
      const over = Math.max(ya, yo) - (lineH - 2); if (over > 0) { ya -= over; yo -= over; }
      g.append("text").attr("x", iw + 8).attr("y", ya).attr("dy", "0.35em").attr("font-size", 13).attr("font-weight", 700).attr("fill", C.ink).text(a.short);
      g.append("text").attr("x", iw + 8).attr("y", yo).attr("dy", "0.35em").attr("font-size", 13).attr("fill", C.ink2).text("All other areas");
    }

    // hover layer: a crosshair and a dot on each line
    const hair = g.append("line").attr("y1", 0).attr("y2", lineH).attr("stroke", C.ink).attr("stroke-width", 1).attr("opacity", 0).attr("pointer-events", "none");
    const dotA = g.append("circle").attr("r", 4.5).attr("fill", col).attr("stroke", "#fff").attr("stroke-width", 2).attr("opacity", 0).attr("pointer-events", "none");
    const dotO = g.append("circle").attr("r", 4).attr("fill", C.rest).attr("stroke", "#fff").attr("stroke-width", 2).attr("opacity", 0).attr("pointer-events", "none");
    const clear = () => { hair.attr("opacity", 0); dotA.attr("opacity", 0); dotO.attr("opacity", 0); hideTip(); };
    function hover(e) {
      if (e.buttons && !narrow) { clear(); return; }
      const [px] = d3.pointer(e, g.node()), c = Math.max(0, Math.min(nW - 1, Math.floor(px / cw)));
      const s = S[Math.max(0, Math.min(S.length - 1, c - col0))], x = cx(s), b = breakOn(dayDate(s.i + 3));
      hair.attr("x1", x).attr("x2", x).attr("opacity", .35);
      dotA.attr("cx", x).attr("cy", y(s.ra)).attr("opacity", 1); dotO.attr("cx", x).attr("cy", y(s.ro)).attr("opacity", 1);
      showTip(e, `Week of ${fmtShort(s.d)}${b ? ` · ${b.label}` : ""}`, [
        {value: fmt1(s.ra), label: `${a.short} (${s.a} complaint${s.a === 1 ? "" : "s"})`, color: col},
        {value: fmt1(s.ro), label: `All other areas (${fmtInt(s.o)})`, color: C.rest},
        {label: "per 1,000 rental units", muted: true}]);
    }

    // brush: drag across the weeks to set the dates for every chart (wide screens; phones use the buttons)
    let hit;
    if (narrow) {
      brush = brushG = null;
      hit = g.append("rect").attr("width", iw).attr("height", lineH).attr("fill", "transparent").on("pointerdown.tip", hover);
    } else {
      brush = d3.brushX().extent([[0, 0], [iw, lineH]]).on("end", brushEnd);
      hit = brushG = g.append("g").attr("class", "brush").call(brush);
      brushG.on("dblclick", () => { brushing = true; brushG.call(brush.move, null); brushing = false; setPeriod("all", 0, nDays - 1, false); });
      syncBrush();
    }
    hit.on("pointermove.tip", hover).on("pointerleave.tip", clear);

    // legend and text
    const legend = document.getElementById("week-legend"); legend.replaceChildren();
    const key = (html, text, cls) => { const k = document.createElement("span"); k.className = cls || "key"; k.innerHTML = html; const t = document.createElement("span"); t.textContent = text; k.append(t); legend.append(k); };
    key(`<svg width="22" height="10"><line x1="1" x2="21" y1="5" y2="5" stroke="${col}" stroke-width="3" stroke-linecap="round"></line></svg>`, a.short);
    key(`<svg width="22" height="10"><line x1="1" x2="21" y1="5" y2="5" stroke="${C.rest}" stroke-width="2" stroke-linecap="round"></line></svg>`, "All other areas");
    const off = s => d3.range(7).filter(j => breakOn(d3.timeDay.offset(s.d, j))).length >= 4;
    const rOn = d3.mean(S.filter(s => !off(s)), s => s.a) || 0, rOff = d3.mean(S.filter(off), s => s.a) || 0;
    document.getElementById("week-title").textContent = !rOn && !rOff ? `${a.short} had no complaints this year`
      : !rOff ? `${a.short} gets complaints only during classes`
      : rOn / rOff >= 1.25 ? `${a.short} gets ${times(rOn / rOff)} times as many complaints during classes as on breaks`
      : rOn / rOff <= 0.8 ? `${a.short} gets fewer complaints during classes than on breaks`
      : `${a.short} gets about as many complaints during classes as on breaks`;
    document.getElementById("week-sub").textContent = `Weekly complaints per 1,000 rental units, ${a.short} and all other areas. Shaded weeks have no classes.`;
    document.getElementById("time-hint").hidden = narrow;
    setTable("week-table", `Weekly noise complaints, ${a.short} and all other areas`, ["Week of", a.short, "All other areas", `${a.short} per 1,000 units`, "All other areas per 1,000 units"],
      S.map(s => [fmtShort(s.d), fmtInt(s.a), fmtInt(s.o), fmt1(s.ra), fmt1(s.ro)]));
  }
  function snap([p0, p1]) {
    const c0 = Math.max(0, Math.min(nW - 1, Math.floor(p0 / T.cw + 1e-6)));
    const c1 = Math.max(c0 + 1, Math.min(nW, Math.ceil(p1 / T.cw - 1e-6)));
    return {c0, c1, d0: Math.max(0, c0 * 7 - calOff), d1: Math.min(nDays - 1, c1 * 7 - calOff - 1)};
  }
  function brushEnd(e) {
    if (!e.sourceEvent || brushing) return;
    if (!e.selection) { setPeriod("all", 0, nDays - 1, false); return; }
    const s = snap(e.selection);
    if (s.d0 === 0 && s.d1 === nDays - 1) { brushing = true; brushG.call(brush.move, null); brushing = false; setPeriod("all", 0, nDays - 1, false); return; }
    brushing = true; brushG.call(brush.move, [s.c0 * T.cw, s.c1 * T.cw]); brushing = false;
    setPeriod("custom", s.d0, s.d1, false);
  }
  function syncBrush() {
    if (!brush || !brushG) return;
    brushing = true;
    if (state.period === "all") brushG.call(brush.move, null);
    else brushG.call(brush.move, [Math.max(0, T.xd(state.d0)), Math.min(T.iw, T.xd(state.d1 + 1))]);
    brushing = false;
  }

  // ---------- building types
  const UNITS_GT = {};
  areas.forEach((a, ai) => D.types.forEach((t, ti) => { const k = `${a.group}|${t}`; UNITS_GT[k] = (UNITS_GT[k] || 0) + D.units_by_area_type[ai][ti]; }));
  function drawType() {
    const {svg, w, h} = frame("type");
    svg.selectAll("*").remove();
    const cnt = {};
    for (const c of calls) if (inWin(c)) { const k = `${c.group}|${c.type}`; cnt[k] = (cnt[k] || 0) + 1; }
    const pts = [];
    for (const t of TYPE_ORDER) for (const grp of ["hill", "campus", "rest"]) {
      const u = UNITS_GT[`${grp}|${t}`] || 0; if (u < 40) continue;
      const k = cnt[`${grp}|${t}`] || 0; pts.push({t, grp, u, k, r: k / u * 100});
    }
    const best = d3.greatest(pts, p => p.r);
    document.getElementById("type-h").textContent = best && best.k ? `${PLURAL[best.t]} ${WHERE[best.grp]} have the highest complaint rate` : NONE;
    const narrow = w < 460, short = t => narrow ? t.replace("Sorority, fraternity or co-op", "Greek or co-op").replace("Single-family house", "Single-family").replace("Duplex to fourplex", "Duplex to 4-plex").replace("Apartment building", "Apartments") : t;
    const m = {t: 6, r: 24, b: 28, l: narrow ? 112 : 210};
    const iw = w - m.l - m.r, ih = h - m.t - m.b;
    const y = d3.scaleBand().domain(TYPE_ORDER).range([0, ih]).padding(.25);
    const x = d3.scaleLinear().domain([0, Math.max(1, d3.max(pts, p => p.r) * 1.1)]).nice().range([0, iw]);
    const g = svg.append("g").attr("transform", `translate(${m.l},${m.t})`);
    g.append("g").attr("class", "grid-lines").attr("transform", `translate(0,${ih})`).call(d3.axisBottom(x).ticks(6).tickSize(-ih).tickFormat("")).select(".domain").remove();
    g.append("g").attr("class", "axis").attr("transform", `translate(0,${ih})`).call(d3.axisBottom(x).ticks(narrow ? 4 : 6)).select(".domain").remove();
    for (const t of TYPE_ORDER) {
      const row = pts.filter(p => p.t === t), cy = y(t) + y.bandwidth() / 2;
      g.append("text").attr("x", -12).attr("y", cy).attr("dy", "0.35em").attr("text-anchor", "end").attr("font-size", 13).attr("fill", C.ink).text(short(t));
      if (row.length > 1) g.append("line").attr("x1", x(d3.min(row, p => p.r))).attr("x2", x(d3.max(row, p => p.r))).attr("y1", cy).attr("y2", cy).attr("stroke", ZERO).attr("stroke-width", 8).attr("stroke-linecap", "round");
    }
    const selGroup = areas[state.area].group;
    const sym = {hill: d3.symbolCircle, campus: d3.symbolSquare, rest: d3.symbolTriangle};
    g.selectAll("path.pt").data(pts.sort((p, q) => (p.grp === selGroup) - (q.grp === selGroup))).join("path").attr("class", "pt mark-hit")
      .attr("transform", p => `translate(${x(p.r)},${y(p.t) + y.bandwidth() / 2})`)
      .attr("d", p => d3.symbol(sym[p.grp], p.grp === selGroup ? 150 : 110)())
      .attr("fill", p => GROUP_COLOR[p.grp]).attr("stroke", p => p.grp === selGroup ? C.ink : "#fff").attr("stroke-width", p => p.grp === selGroup ? 1.5 : 2)
      .on("pointermove", (e, p) => showTip(e, `${p.t} · ${GROUP_NAME[p.grp]}`, [
        {value: fmt1(p.r), label: "complaints per 100 rental units", color: GROUP_COLOR[p.grp], shape: SHAPE[p.grp]},
        {value: fmtInt(p.k), label: `complaints, ${winLabel()}`},
        {value: fmtInt(p.u), label: "licensed rental units", muted: true}]))
      .on("pointerleave", hideTip);
    setTable("type-table", `Noise complaints per 100 rental units by building type, ${winLabel()}`, ["Building type", "Group", "Complaints", "Rental units", "Per 100 units"],
      pts.slice().sort((p, q) => TYPE_ORDER.indexOf(p.t) - TYPE_ORDER.indexOf(q.t) || GROUPS.indexOf(p.grp) - GROUPS.indexOf(q.grp)).map(p => [p.t, GROUP_NAME[p.grp], fmtInt(p.k), fmtInt(p.u), fmt1(p.r)]));
  }

  // ---------- update + resize
  function update(redrawTime = true) {
    for (const b of chipBox.children) if (b !== custom) b.setAttribute("aria-pressed", String(b.dataset.key === state.period));
    // the clear chip keeps its space while hidden, so brushing never reflows the header
    const on = state.period === "custom";
    custom.style.visibility = on ? "visible" : "hidden";
    if (on) { custom.firstChild.textContent = `${fmtShort(dayDate(state.d0))}–${fmtShort(dayDate(state.d1))}`; custom.setAttribute("aria-label", `Clear the dates ${winLabel()}`); }
    drawMap(); drawShare(); drawType();
    if (redrawTime) drawTime();
  }
  update();
  if (document.fonts) document.fonts.ready.then(() => update());
  const main = document.querySelector("main"), mapEl = document.getElementById("map");
  let lastW = main.clientWidth, lastMap = `${mapEl.clientWidth}x${mapEl.clientHeight}`, rT;
  new ResizeObserver(() => {
    clearTimeout(rT);
    rT = setTimeout(() => {
      const mw = main.clientWidth, ms = `${mapEl.clientWidth}x${mapEl.clientHeight}`;
      if (mw !== lastW) { lastW = mw; update(); lastMap = `${mapEl.clientWidth}x${mapEl.clientHeight}`; }
      else if (ms !== lastMap) { lastMap = ms; drawMap(); }
    }, 120);
  }).observe(main);
}
}
