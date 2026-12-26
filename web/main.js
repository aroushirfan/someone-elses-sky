import { Sky, add, cross, dot, fromQuat, len, mul, norm, pole, slerp, toQuat } from "./sky.js";
import { whatHappened } from "./facts.js";

const $ = s => document.querySelector(s), el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
const NOW = new Date().getFullYear() + (new Date().getMonth() + .5) / 12;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const marks = $("#marks"), pen = marks.getContext("2d"), slip = $("#slip");
const WAX = "#c8402c", INK = "#25264a";
let sky, info, inStrip = new Set(), zone = new Map(), mode = "home", here = null, dirty = true, tween = null, over = -1, poll = null, playing = false;
const view = { year: NOW, limit: 6.4, map: false, inStrip };
const cam = { pos: [0, 0, 0], fov: 70, up: [0, 0, 1], base: [1, 0, 0], yaw: 0, pitch: 0, quat: null };

// ---------- looking around ----------
function aim() {
  const side = cross(cam.up, cam.base), c = Math.cos(cam.pitch);
  const f = add(add(mul(cam.base, c * Math.cos(cam.yaw)), mul(side, c * Math.sin(cam.yaw))), mul(cam.up, Math.sin(cam.pitch)));
  cam.quat = toQuat(norm(f), cam.up); cam.axes = fromQuat(cam.quat);
}
function stand(up, towards) { // a ground to stand on: up is up, and we face towards something
  cam.up = norm(up); const s = norm(towards), v = dot(s, cam.up);
  cam.base = norm(add(s, mul(cam.up, -v))); cam.yaw = 0; cam.pitch = Math.asin(v); aim();
}
function shape() {
  const W = innerWidth, H = innerHeight, small = W <= 860;
  sky.resize(W, H); marks.width = W * sky.dpr; marks.height = H * sky.dpr;
  cam.cx = small ? W / 2 : (W - 416) / 2; cam.cy = small ? H * .26 : H / 2; dirty = true;
}

// ---------- names ----------
const nameOf = i => i === 0 ? "the Sun" : info.names[i] || `Star number ${i.toLocaleString("en")}`;
const named = i => !!info.names[i];
const distance = (i, year = NOW) => len(sky.place(i, year));
const say = ly => ly < 100 ? ly.toFixed(1) : ly < 1500 ? Math.round(ly).toLocaleString("en") : "about " + (Math.round(ly / 100) * 100).toLocaleString("en");
const yearText = y => y < 0 ? `${Math.abs(Math.round(y)).toLocaleString("en")} BC` : `${Math.round(y)}`;

let taken = [];
function write(text, x, y, high) { // skips a name when another one is already there
  const w = pen.measureText(text).width, a = pen.textAlign === "center" ? x - w / 2 : x, box = [a - 3, y - high, a + w + 3, y + 4];
  if (taken.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) return; taken.push(box); pen.fillText(text, x, y); }

// ---------- drawing over the stars ----------
function draw() {
  sky.draw(cam, view);
  pen.setTransform(sky.dpr, 0, 0, sky.dpr, 0, 0); pen.clearRect(0, 0, sky.W, sky.H); const top = $("header").getBoundingClientRect(); const paper = slip.getBoundingClientRect(); taken = [[0, 0, top.right, top.bottom], [paper.left, paper.top, paper.right, paper.bottom]];
  if (view.map) return drawStrip();
  pen.lineWidth = 1; pen.strokeStyle = "#5f608259"; pen.beginPath();
  for (const c of info.lines) {
    let sx = 0, sy = 0, n = 0;
    for (const part of c.lines) { let last = null;
      for (const i of part) { const s = sky.screen(sky.place(i, view.year), cam);
        if (s && s.d > .02) { sx += s.x; sy += s.y; n++; if (last) { pen.moveTo(last.x, last.y); pen.lineTo(s.x, s.y); } last = s; } else last = null; } }
    c.at = n > 1 ? [sx / n, sy / n] : null;
  }
  pen.stroke();
  if (mode === "home" && !tween) strip();
  pen.textAlign = "left"; pen.font = "500 13px Schibsted"; pen.fillStyle = INK;
  for (const i of bigNames) { const s = sky.screen(sky.place(i, view.year), cam); if (!s || s.d < .02) continue; const m = sky.magnitude(i, s.d); if (m < 1.6) write(nameOf(i), s.x + 13, s.y + 4, 13); }
  if (!tween || mode === "home") {
    pen.textAlign = "center"; pen.font = "23px Reenie"; pen.fillStyle = "#4b4c74a6";
    for (const c of info.lines) if (c.at && c.at[0] > 0 && c.at[0] < sky.W && c.at[1] > 50 && c.at[1] < sky.H - 20) write(c.name, c.at[0], c.at[1], 18);
  }
  if (here != null) { const s = sky.screen([0, 0, 0], cam); if (s) { pen.fillStyle = "#f2c53d"; pen.strokeStyle = INK; pen.lineWidth = 1.5; pen.beginPath(); pen.arc(s.x, s.y, 5.5, 0, 7); pen.fill(); pen.stroke(); scribble(s.x, s.y, 24, "home"); } if (!tween) ground(); }
  if (over > 0) label(over);
}
function label(i) { const s = sky.screen(sky.place(i, view.year), cam); if (!s) return;
  const t = `${nameOf(i)}, ${say(distance(i))} light years from home`; pen.font = "600 14px Schibsted"; const w = pen.measureText(t).width + 20, x = Math.max(8, Math.min(s.x - w / 2, sky.W - w - 8));
  pen.fillStyle = INK; pen.beginPath(); pen.roundRect(x, s.y - 42, w, 28, 6); pen.fill(); pen.fillStyle = "#fff"; pen.textAlign = "left"; pen.fillText(t, x + 10, s.y - 23); }
function scribble(x, y, r, text) { // a circle by hand, like the marks on the old glass plates
  pen.strokeStyle = WAX; pen.lineWidth = 2.2; pen.lineCap = "round"; pen.beginPath();
  for (let a = -.4; a < 7.1; a += .1) { const k = r + Math.sin(a * 2.3) * 1.9 + a * .75; pen[a < -.35 ? "moveTo" : "lineTo"](x + Math.cos(a) * k * 1.06, y + Math.sin(a) * k); }
  pen.stroke(); pen.font = "30px Reenie"; pen.fillStyle = WAX; pen.textAlign = "left"; pen.fillText(text, x + r + 14, y - r + 4); }
function strip() { // the plane of Earth's orbit, seen from Earth
  pen.strokeStyle = "#c8402c8c"; pen.lineWidth = 2; pen.beginPath(); let last = null, best = null;
  for (let a = 0; a <= 360; a += 2) { const s = sky.screen([1e4 * Math.cos(a * Math.PI / 180), 1e4 * Math.sin(a * Math.PI / 180), Math.sin(a * .9) * 6], cam);
    if (s && last) { pen.moveTo(last.x, last.y); pen.lineTo(s.x, s.y); } if (s && s.x > 60 && s.x < cam.cx * 2 - 330 && (!best || s.x < best.x)) best = s; last = s; }
  pen.stroke(); if (best) { pen.font = "25px Reenie"; pen.fillStyle = WAX; pen.textAlign = "left"; const n = best.y > 100 ? -14 : 30; pen.fillText("only stars on this line can see Earth cross the Sun", best.x, best.y + n); } }
function ground() { // imagined hills, so you feel you are standing somewhere
  const foc = sky.focal(cam), h = cam.cy + foc * Math.tan(cam.pitch), off = cam.yaw * foc; if (h > sky.H + 80) return;
  [["#c9c0e4", 0, 34, .0031], ["#aea5d3", 30, 24, .0052], ["#8f8bbd", 66, 15, .0083]].forEach(([c, y, a, k], n) => { pen.fillStyle = c; pen.beginPath(); pen.moveTo(0, sky.H);
    for (let x = 0; x <= sky.W + 12; x += 12) { const q = x + off * (1 + n * .12); pen.lineTo(x, h + y - Math.sin(q * k + n * 2) * a - Math.sin(q * k * 2.7 + n) * a * .34); }
    pen.lineTo(sky.W, sky.H); pen.fill(); }); }
function drawStrip() {
  const n = view.pole, a = norm(cross(n, [0, 1, 0])), b = cross(n, a); pen.beginPath(); let first = true;
  for (let t = 0; t <= 360; t += 4) { const s = sky.screen(add(mul(a, 326 * Math.cos(t * Math.PI / 180)), mul(b, 326 * Math.sin(t * Math.PI / 180))), cam); if (s) { pen[first ? "moveTo" : "lineTo"](s.x, s.y); first = false; } }
  pen.fillStyle = "#f6dd7a38"; pen.fill(); pen.strokeStyle = "#c8402c66"; pen.lineWidth = 1.4; pen.stroke();
  const s = sky.screen([0, 0, 0], cam); if (s) { pen.fillStyle = "#f6dd7a"; pen.beginPath(); pen.arc(s.x, s.y, 7, 0, 7); pen.fill(); pen.strokeStyle = INK; pen.lineWidth = 1.5; pen.stroke(); pen.font = "600 14px Schibsted"; pen.fillStyle = INK; pen.textAlign = "left"; write("You are here", s.x + 13, s.y + 5, 14); }
  pen.font = "500 13px Schibsted"; for (const [i] of zone) if (inStrip.has(i) && famous.has(i)) { const p = sky.screen(sky.place(i, view.year), cam); if (p) { pen.fillStyle = INK; write(nameOf(i), p.x + 7, p.y + 4, 13); } }
  if (over > 0) label(over);
}

// ---------- moving ----------
const ease = t => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
function move(ms, step, done) { tween = { start: performance.now(), ms: calm ? 1 : ms, step, done }; dirty = true; }
function frame(t) {
  if (tween) { const k = Math.min(1, (t - tween.start) / tween.ms); tween.step(Math.max(k, 0)); dirty = true; if (k >= 1) { const d = tween.done; tween = null; d?.(); } }
  if (playing) { let y = view.year + 14; if (y > 7000) y = -3000; setYear(y); }
  if (mode === "strip" && !tween && !drag && !calm) { cam.yaw += .0007; orbit(); }
  if (dirty) { dirty = false; draw(); } requestAnimationFrame(frame);
}
function fly(i) {
  if (tween) return; clearInterval(poll); over = -1; const from = [...cam.pos], to = sky.place(i, NOW), way = add(to, mul(from, -1)), far = len(to);
  if (len(way) < .01) return arrive(i);
  mode = "flight"; here = i; tabs("home"); $("#stripbar").hidden = true; view.map = false; view.year = NOW; slip.style.visibility = "hidden"; $("#flight").hidden = false;
  const q0 = cam.quat, up0 = Math.abs(norm(way)[2]) > .95 ? [1, 0, 0] : [0, 0, 1], q1 = toQuat(norm(way), up0), fov0 = cam.fov;
  const home = mul(norm(to), -1), w0 = norm(add(up0, mul(home, -dot(up0, home)))), tilt = 17 * Math.PI / 180, up = add(mul(w0, Math.cos(tilt)), mul(home, Math.sin(tilt))), q2 = toQuat(home, up);
  move(9000, k => {
    const p = ease(Math.min(1, Math.max(0, (k - .14) / .6)));
    cam.pos = add(from, mul(way, p)); const d = len(cam.pos);
    cam.quat = k < .14 ? slerp(q0, q1, ease(k / .14)) : slerp(q1, q2, ease(Math.min(1, Math.max(0, (k - .7) / .3)))); cam.axes = fromQuat(cam.quat);
    cam.fov = fov0 + (62 - fov0) * k + Math.sin(Math.min(1, k / .8) * Math.PI) * 24; view.limit = 6.4 + Math.sin(k * Math.PI) * 1.7; $("#f-ly").textContent = d < 100 ? d.toFixed(1) : Math.round(d).toLocaleString("en"); $("#f-year").textContent = `The light passing here left Earth in ${yearText(NOW - d)}`;
  }, () => { cam.pos = to; cam.fov = 62; view.limit = 6.4; stand(up, home); $("#flight").hidden = true; slip.style.visibility = ""; arrive(i); });
}
function goHome() {
  if (tween) return; clearInterval(poll); playing = false; const from = cam.pos, q0 = cam.quat, wasMap = view.map, fov0 = cam.fov; here = null; over = -1; mode = "home"; tabs("home"); $("#stripbar").hidden = true; view.year = NOW;
  const look = [.25, .95, -.12], q1 = toQuat(norm(look), [0, 0, 1]); view.map = false; homeSlip();
  move(wasMap ? 1500 : len(from) > .01 ? 3500 : 1, k => { const e = ease(k); cam.pos = mul(from, 1 - e); cam.quat = slerp(q0, q1, e); cam.axes = fromQuat(cam.quat); cam.fov = fov0 + (70 - fov0) * e; }, () => { cam.pos = [0, 0, 0]; stand([0, 0, 1], look); });
}
const orbit = () => { const c = Math.cos(cam.pitch), f = [c * Math.cos(cam.yaw), c * Math.sin(cam.yaw), Math.sin(cam.pitch)]; cam.quat = toQuat(f, [0, 0, 1]); cam.axes = fromQuat(cam.quat); cam.pos = mul(f, -cam.range); dirty = true; };
function goStrip() {
  if (tween) return; clearInterval(poll); here = null; over = -1; mode = "strip"; tabs("strip"); view.map = true; setYear(NOW); $("#stripbar").hidden = false; stripSlip();
  const q0 = cam.quat, p0 = cam.pos, f0 = cam.fov, f = [Math.cos(.32) * Math.cos(.8), Math.cos(.32) * Math.sin(.8), -Math.sin(.32)], q1 = toQuat(f, [0, 0, 1]), p1 = mul(f, -980);
  move(2600, k => { const e = ease(k); cam.pos = add(mul(p0, 1 - e), mul(p1, e)); cam.quat = slerp(q0, q1, Math.min(1, e * 1.6)); cam.axes = fromQuat(cam.quat); cam.fov = f0 + (42 - f0) * e; }, () => { cam.yaw = .8; cam.pitch = -.32; cam.range = 980; orbit(); });
}
function setYear(y) { // who is in line with Earth's orbit in this year
  view.year = y; view.pole = pole(view.still ? 2000 : y); inStrip.clear(); const r = sky.rows, [a, b, c] = view.pole, t = y - 2016;
  for (let i = 1; i < sky.count; i++) { const o = i * 8; if (r[o]*r[o] + r[o+1]*r[o+1] + r[o+2]*r[o+2] > 106378) continue;
    const x = r[o] + r[o+3]*t, u = r[o+1] + r[o+4]*t, z = r[o+2] + r[o+5]*t, h = x*a + u*b + z*c; if (h * h < 2.12309e-5 * (x*x + u*u + z*z)) inStrip.add(i); }
  $("#year").value = y; $("#yr").textContent = yearText(y); const n = $("#count"); if (n) n.textContent = inStrip.size.toLocaleString("en"); dirty = true;
}

// ---------- the paper slip ----------
const P = (t, cls = "") => el("p", { textContent: t, className: cls }), H3 = t => el("h3", { textContent: t }), B = (t, cls, fn) => el("button", { textContent: t, className: cls, onclick: fn });
const fill = (...kids) => { slip.replaceChildren(...kids.filter(Boolean)); slip.scrollTop = 0; };
const find = name => +(Object.entries(info.names).find(([, n]) => n === name)?.[0] ?? 0);
function choices(list) { return el("div", { className: "pick" }, ...list.filter(([i]) => i).map(([i, note]) => { const b = B("", "", () => fly(i)); b.append(el("strong", { textContent: nameOf(i) }), el("span", { textContent: note ?? `${say(distance(i))} light years` })); return b; })); }

function homeSlip() {
  const box = el("input", { type: "text", id: "find", placeholder: "Vega, Sirius, Proxima", autocomplete: "off" }), out = el("div");
  box.oninput = () => { const q = box.value.trim().toLowerCase(); out.replaceChildren(q.length < 2 ? "" : choices(Object.entries(info.names).filter(([, n]) => n.toLowerCase().includes(q)).sort((a, b) => a[1].toLowerCase().indexOf(q) - b[1].toLowerCase().indexOf(q) || a[1].length - b[1].length).slice(0, 5).map(([i]) => [+i]))); if (q.length >= 2 && !out.querySelector("button")) out.replaceChildren(P("No star with that name here.", "quiet")); };
  const day = el("input", { type: "date", id: "day", max: new Date().toISOString().slice(0, 10), min: "1700-01-01" }), dayOut = el("div");
  day.onchange = () => { const d = new Date(day.value), ly = (Date.now() - d) / 31557600000; if (!(ly > 4.2)) return dayOut.replaceChildren(P(ly > 0 ? "That light has not reached any other star yet. The closest one is 4.2 light years away." : "Pick a day in the past.", "quiet"));
    const near = nearestTo(ly); dayOut.replaceChildren(P(`Right now the light from that day is passing ${nameOf(near)}. If someone there has a good enough telescope, that day is happening for them.`), choices([[near, "Go and look back"]])); };
  const all = [...zone].filter(([, [a, b]]) => a <= NOW && b >= NOW).map(([i]) => i);
  fill(el("h2", { textContent: "We look for them. Could they find us?" }),
    P("Pick a star and fly there. Then turn around and look at Earth the way a stranger would."),
    choices([[find("Proxima Centauri"), "the closest"], [find("Wolf 359"), "can see us right now"], [find("Asellus Australis"), "you can see it by eye"], [find("Teegarden's Star"), "its turn comes soon"], [find("TRAPPIST-1"), "seven planets"], [find("Betelgeuse"), "very far"]]),
    B("Surprise me", "go", () => fly(all[Math.random() * all.length | 0])),
    H3("Find a star"), el("label", { htmlFor: "find", textContent: "Name" }), box, out,
    H3("Pick a day that matters to you"), P("Its light is still travelling. The day stays on this page and is not saved.", "quiet"), el("label", { htmlFor: "day", textContent: "Day" }), day, dayOut);
}
function nearestTo(ly) { let best = 0, gap = 1e9; for (const k in info.names) { const g = Math.abs(distance(+k) - ly) - (info.planets[k] ? .15 : 0); if (g < gap) { gap = g; best = +k; } } return best; }

function sunLooks(m) { return m < 2 ? "one of the brighter stars in their night" : m < 4.5 ? "an ordinary star in their night" : m < 6.2 ? "a star so faint that you need a dark night to see it" : m < 10 ? "too faint for eyes, but easy with small binoculars or a telescope" : "invisible without a real telescope"; }
async function arrive(i) {
  mode = "there"; here = i; dirty = true; const ly = distance(i), left = NOW - ly, z = zone.get(i), planets = info.planets[i], sun = sky.magnitude(0, ly);
  const near = nearestShape();
  const parts = [B("Back to Earth", "back", goHome), el("h2", { textContent: `You are at ${nameOf(i)}` }), P(`${say(ly)} light years from home. ${planets ? (planets.length > 1 ? `We know ${planets.length} planets here.` : "We know one planet here.") : "We don't know any planets here, so the hills are imagined."}`),
    H3(`Here it is ${yearText(left)} on Earth`), P(`The light arriving tonight left Earth in ${yearText(left)}. ${whatHappened(left)}.`),
    P(`From here the Sun is ${sunLooks(sun)}${near ? `. Look for it near the constellation ${near}` : ""}.`), H3("Can they see Earth cross the Sun?")];
  if (z) { const [a, b] = z, on = NOW >= a && NOW <= b, x = y => (y + 3000) / 100;
    parts.push(P(on ? `Yes, right now. Once a year Earth crosses the Sun and hides 0.008% of its light. ${b >= 7000 ? "They can keep watching for at least 5,000 more years." : `This lasts until about ${yearText(b)}.`}` : NOW < a ? `Not yet. Their turn starts around ${yearText(a)}.` : `Not any more. They could until about ${yearText(b)}.`));
    const w = el("div", { className: "window" }, el("i"), el("b")); w.children[0].style.cssText = `left:${x(a)}%;width:${Math.max(.8, x(b) - x(a))}%`; w.children[1].style.left = x(NOW) + "%"; parts.push(w, el("div", { className: "ends" }, el("span", { textContent: "3000 BC" }), el("span", { textContent: "7000" })));
    if (on) parts.push(el("canvas", { id: "dip", height: 110 }), P("Real size of the dip, with the Sun's own flicker as noise. Each small dot is one hour.", "quiet"));
  } else parts.push(P(ly < 326.15 ? "No. They never line up with Earth's orbit in the 10,000 years I checked, so Earth never crosses the Sun for them." : "I can't say. This star is outside the 326 light years where star movements are measured well enough."));
  const size = el("input", { type: "range", min: 0, max: 100, value: 24, id: "size" }), sizeText = el("strong"), kind = el("span"), table = el("table"), plate = el("canvas", { id: "plate", height: 74 });
  const metres = () => 2 * 100 ** (size.value / 100);
  let timer; const ask = async () => { const d = metres(); sizeText.textContent = `${d < 10 ? d.toFixed(1) : Math.round(d)} metres wide`; kind.textContent = d < 3.2 ? ", like Hubble" : d < 8 ? ", like Webb" : d < 25 ? ", bigger than anything we have in space" : d < 45 ? ", like the giant one being built in Chile, but in space" : ", nothing like it exists on Earth";
    clearTimeout(timer); timer = setTimeout(async () => { const r = await fetch(`/api/far?ly=${ly}&size=${d}&nights=10`).then(r => r.json()).catch(() => null); if (!r || here !== i) return; drawPlate(plate, r); drawDip(r); $("#platenote").textContent = r.seen.every(v => v == null) ? "All grey. With this telescope the Sun's glare hides Earth completely. Make it bigger below." : "Earth's light after 10 nights. Grey is where the Sun's glare hides us.";
      table.replaceChildren(el("tr", {}, el("th", { textContent: "To be sure about" }), el("th", { textContent: "They must look for" })), ...r.gases.map(g => el("tr", {}, el("td", { textContent: g.gas }), el("td", { textContent: g.nights == null || g.nights > 365000 ? "not possible" : g.nights < 1 ? "less than a night" : g.nights < 365 ? `${Math.ceil(g.nights)} night${g.nights > 1 ? "s" : ""}` : `${Math.round(g.nights / 365).toLocaleString("en")} years` })))); }, 120); };
  size.oninput = ask;
  parts.push(H3("Could they tell that we are alive?"), P("They would split Earth's light into colours. Each gas leaves dark marks. Oxygen together with methane is the best sign of life we know."), plate, el("p", { id: "platenote", className: "quiet" }),
    el("label", { htmlFor: "size" }, "Their telescope is ", sizeText, kind), size, table, H3("Ask the aliens"), P("Three AI astronomers get only this faint light. Nobody tells them which planet it is."), el("div", { id: "crew" }));
  fill(...parts); crewStart(i, ly, metres); ask();
}
function nearestShape() { const s = mul(norm(cam.pos), -1); let best = null, gap = .3; for (const c of info.lines) { let v = [0, 0, 0], n = 0; for (const part of c.lines) for (const j of part) { const d = add(sky.place(j, NOW), mul(cam.pos, -1)); if (len(d) > .1) { v = add(v, norm(d)); n++; } } if (n < 3) continue; const g = Math.acos(Math.min(1, dot(norm(v), s))); if (g < gap) { gap = g; best = c.name; } } return best; }

function drawPlate(c, r) {
  const w = c.clientWidth, h = 74, g = c.getContext("2d"); c.width = w * 2; c.height = h * 2; g.scale(2, 2); const L = r.waves, a = Math.log(L[0]), b = Math.log(L.at(-1));
  const tint = l => l < .38 ? [203, 190, 240] : l < .45 ? [186, 186, 245] : l < .5 ? [172, 208, 244] : l < .57 ? [178, 228, 200] : l < .6 ? [246, 228, 140] : l < .65 ? [246, 200, 150] : l < .75 ? [240, 170, 165] : [226, 196, 204];
  L.forEach((l, i) => { const x = (Math.log(l) - a) / (b - a) * w, x2 = (Math.log(L[i + 1] ?? l * 1.007) - a) / (b - a) * w, v = r.seen[i]; if (v == null) { g.fillStyle = (i % 6 < 3) ? "#d9d7e2" : "#e2e0ea"; } else { const k = Math.max(.12, Math.min(1.08, v / .075)); g.fillStyle = `rgb(${tint(l).map((c, j) => Math.round([37, 38, 74][j] + (c - [37, 38, 74][j]) * k)).join()})`; } g.fillRect(x, 0, x2 - x + .6, h - 20); });
  g.font = "500 12px Schibsted"; g.textAlign = "center"; [[.3, "ozone"], [.74, "oxygen"], [1.13, "water"]].forEach(([l, t]) => { const x = (Math.log(l) - a) / (b - a) * w; g.fillStyle = l < r.reach ? INK : "#a3a1b8"; g.fillText(t, Math.max(20, x), h - 5); });
}
function drawDip(r) { const c = $("#dip"); if (!c) return; const w = c.clientWidth, h = 110, g = c.getContext("2d"); c.width = w * 2; c.height = h * 2; g.scale(2, 2); g.fillStyle = "#eceaf5"; g.fillRect(0, 0, w, h);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, bell = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(6.283 * rnd()), n = 96, noise = r.dip.noise * Math.sqrt(13), y = v => 34 - v / r.dip.depth * 46, X = i => i / (n - 1) * w; let sum = 0, k = 0;
  const curve = i => { const d = Math.abs(i - 48); return d < 6 ? -r.dip.depth : d < 7 ? -r.dip.depth * (7 - d) : 0; };
  const pts = []; for (let i = 0; i < n; i++) { const v = curve(i) + bell() * noise; g.fillStyle = "#8f8bbd"; g.beginPath(); g.arc(X(i), y(v), 1.9, 0, 7); g.fill(); sum += v; if (++k === 6) { pts.push([X(i - 2.5), y(sum / 6)]); sum = k = 0; } }
  g.strokeStyle = WAX; g.lineWidth = 2; g.beginPath(); for (let i = 0; i < n; i += .5) g[i ? "lineTo" : "moveTo"](X(i), y(curve(i))); g.stroke(); g.fillStyle = INK; pts.forEach(p => { g.beginPath(); g.arc(p[0], p[1], 4, 0, 7); g.fill(); }); }

// ---------- the crew ----------
const FACE = {
  keeper: `<svg viewBox="0 0 46 46"><path d="M7 27C7 13 14 6 23 6s16 7 16 21c0 9-6 14-16 14S7 36 7 27Z" fill="#d5caf3"/><circle cx="23" cy="22" r="10" fill="#fff"/><circle cx="24" cy="23" r="5" fill="#25264a"/><circle cx="26" cy="21" r="1.6" fill="#fff"/><rect class="lid" x="12" y="11" width="22" height="22" rx="11" fill="#c3b4ec"/><path d="M19 36q4 2.500 8 0" stroke="#25264a" stroke-width="1.700" fill="none" stroke-linecap="round"/></svg>`,
  finder: `<svg viewBox="0 0 46 46"><path d="M15 14 9 4M31 14l6-10" stroke="#5a9c80" stroke-width="2"/><circle cx="9" cy="4" r="3" fill="#f6dd7a"/><circle cx="37" cy="4" r="3" fill="#f6dd7a"/><ellipse cx="23" cy="27" rx="17" ry="15" fill="#b5dfca"/><circle cx="16" cy="25" r="5" fill="#fff"/><circle cx="30" cy="25" r="5" fill="#fff"/><circle cx="17" cy="24" r="2.600" fill="#25264a"/><circle cx="31" cy="24" r="2.600" fill="#25264a"/><path d="M17 34q6 5 12 0" stroke="#25264a" stroke-width="1.700" fill="none" stroke-linecap="round"/></svg>`,
  doubter: `<svg viewBox="0 0 46 46"><rect x="7" y="9" width="32" height="32" rx="12" fill="#f4cfcb"/><circle cx="16" cy="24" r="5" fill="#fff"/><circle cx="30" cy="24" r="5" fill="#fff"/><circle cx="15" cy="25" r="2.500" fill="#25264a"/><circle cx="29" cy="25" r="2.500" fill="#25264a"/><path d="M10 18h12v5H10zM24 18h12v5H24z" fill="#e3aaa5"/><path d="M18 35h9" stroke="#25264a" stroke-width="1.700" stroke-linecap="round"/></svg>` };
const NAMES = { keeper: "The Keeper", finder: "The Finder", doubter: "The Doubter" }, GAS = { O2: "oxygen", O3: "ozone", H2O: "water", CO2: "carbon dioxide", CH4: "methane" }, COLOR = { violet: "violet light", red: "red light", heat: "heat light" };
function lines(events) {
  const out = []; for (const e of events) {
    if (NAMES[e.who]) { const face = el("div"); face.innerHTML = FACE[e.who]; const d = el("div", {}, el("strong", { textContent: NAMES[e.who] + (e.look ? ` looks at ${COLOR[e.look]} for ${e.nights} night${e.nights > 1 ? "s" : ""}` : "") }), el("p", { textContent: e.say || "Says nothing." })); out.push(el("div", { className: "say" }, face, d)); }
    else if (e.who === "telescope") out.push(e.blocked ? P("The Sun's glare hides Earth in this light. Nothing seen.", "quiet") : el("div", { className: "marks" }, ...Object.entries(e.marks).map(([g, v]) => { const bar = el("i"); bar.style.width = Math.max(0, Math.min(100, v / 10 * 100)) + "%"; return el("div", { className: v >= 5 ? "real" : "", title: "times stronger than the noise, 5 is enough" }, el("span", { textContent: GAS[g] }), el("u", {}, bar), el("em", { textContent: v < 5 ? v.toFixed(1) : v > 99 ? "99+" : v.toFixed(0) })); })));
    else if (e.who === "verdict") { const v = e.verdict, d = el("div", { className: "verdict " + (v === "alive" ? "yes" : v === "dead" ? "no" : "idk") }, el("b", { textContent: v === "alive" ? "They think it is alive" : v === "dead" ? "They think it is dead" : "They can't tell" }), el("span", { textContent: `${e.why} They are ${e.sure}% sure.` })); out.push(d); if (e.message) out.push(P(`"${e.message}"`, "hand")); if (e.changed_by_code) out.push(P("They wanted to say alive, but no mark was strong enough, so the code did not allow it.", "quiet")); if (e.world) out.push(P(`What they were really looking at was ${e.world}. ${e.alive ? "It is alive." : "Nothing lives there."}`)); }
    else if (e.who === "stopped") out.push(P(`The crew stopped because ${e.say}. Try again later. Everything else here works without AI.`)); }
  return out;
}
function crewStart(i, ly, metres) {
  const box = $("#crew"), secret = el("input", { type: "checkbox", id: "secret" }), wake = B("Wake the crew", "go"), log = el("div");
  wake.onclick = async () => { wake.disabled = true; const r = await fetch("/api/crew", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ star: nameOf(i).slice(0, 60), ly, size: metres(), mystery: secret.checked }) }).catch(() => null);
    if (!r?.ok) { log.replaceChildren(P(r ? (await r.json()).detail : "The program on this computer is not answering. Start it again.")); wake.disabled = false; return; }
    const { id } = await r.json(); let shown = -1; wake.textContent = "They are working"; clearInterval(poll);
    poll = setInterval(async () => { const j = await fetch("/api/crew").then(r => r.json()).catch(() => null); if (!j || j.id !== id || !log.isConnected) return; if (j.events.length !== shown) { shown = j.events.length; log.replaceChildren(...lines(j.events)); if (shown) log.lastElementChild.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" }); } if (!j.running) { clearInterval(poll); wake.disabled = false; wake.textContent = "Ask again"; } }, 900); };
  box.append(el("div", { className: "row" }, secret, el("label", { htmlFor: "secret", textContent: "Give them a secret world instead of Earth" })), wake, P("It uses the free AI, which is enough for about ten crews a day. One takes a minute or two.", "quiet"), log); wake.after(el("div", { style: "height:10px" }));
}

function stripSlip() {
  fill(el("h2", { textContent: "Who can see us?" }), P("Planets are often found when they cross their star and hide a little of its light. For Earth, that only works from a thin strip in line with our orbit."),
    el("p", {}, el("strong", { id: "count", textContent: inStrip.size.toLocaleString("en"), style: "font-size:52px;letter-spacing:-.05em;line-height:1;display:block" }), "stars can see Earth cross the Sun in this year"),
    P("Red dots are in the strip. Press play and watch it sweep. Click a red star to fly there."),
    el("div", { className: "row" }, el("input", { type: "checkbox", id: "still", checked: !!view.still, onchange: e => { view.still = e.target.checked; setYear(view.year); } }), el("label", { htmlFor: "still", textContent: "Hold Earth's orbit still, like the 2021 study" })),
    H3("Something the list was missing"), P(`A well known study in 2021 found 2,034 stars that can see us within 5,000 years. I got exactly the same 2,034 with their method. But the study does not mention that Earth's orbit itself slowly tips over.`),
    P("When I add the tipping, the same 10,000 years give 3,675 stars. The tilt was checked against NASA's own numbers."), P("Each year has about the same number of stars, but they are different stars. An astronomer has not checked this yet, so treat it as a good question and not as a fact.", "quiet"),
    H3("Whose turn is next?"), choices([...zone].filter(([i, [a]]) => a > NOW && a < NOW + 1200 && named(i)).sort((a, b) => a[1][0] - b[1][0]).slice(0, 6).map(([i, [a]]) => [i, `from about ${yearText(a)}`])));
}
async function examSlip() {
  if (tween) return; clearInterval(poll); if (mode !== "home") goHome(); tabs("exam"); fill(el("h2", { textContent: "The blind test" }), P("One moment"));
  const r = await fetch("/api/exam").then(r => r.json()).catch(() => []), row = d => { const v = d.events.at(-1), g = v.grade; const det = el("details", {}, el("summary", {}, el("strong", { textContent: d.name }), " ", el("span", { className: "tag " + (g === "right" ? "yes" : g === "careful" ? "idk" : "no"), textContent: v.verdict })), ...lines(d.events)); det.style.cssText = "border-bottom:1px solid #e8e5f0;padding:9px 0"; det.firstChild.style.cursor = "pointer"; return det; };
  const n = g => r.filter(d => d.events.at(-1).grade === g).length;
  fill(B("Back", "back", goHome), el("h2", { textContent: "The blind test" }), P("Saying \"alive\" is easy. The crew must also say \"dead\" when it is dead. So they got six worlds with the same size, the same orbit and the same Sun. Only two are alive."),
    r.length ? P(`Right ${n("right")}, not sure ${n("careful")}, wrong ${n("WRONG")}.`) : P("No test has been run yet."), ...r.map(row), H3("Is AI even needed?"), P("Not for this part. A few fixed rules without AI got 1,191 of 1,200 tries right. That is a bit unfair, because the rules were written by someone who already knew the six worlds. But it is good to know."), H3("Why it is hard"), P("One of the dead worlds is full of oxygen, because sunlight broke its water apart. One is full of methane, like Saturn's moon Titan. A crew that only looks for one gas gets fooled."));
}
function tabs(on) { $("#v-home").classList.toggle("on", on === "home"); $("#v-strip").classList.toggle("on", on === "strip"); $("#v-exam").classList.toggle("on", on === "exam"); if (on !== "strip") { playing = false; $("#play").textContent = "Play"; } }

// ---------- hands ----------
let drag = null;
marks.onpointerdown = e => { if (tween) return; drag = { x: e.clientX, y: e.clientY, far: 0 }; marks.setPointerCapture(e.pointerId); };
let wait = 0;
marks.onpointermove = e => {
  if (drag) { const k = 1 / sky.focal(cam), dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.far += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY; cam.yaw += dx * k * (mode === "strip" ? -2 : 1); cam.pitch = Math.max(-1.45, Math.min(1.45, cam.pitch + dy * k * (mode === "strip" ? -2 : 1))); mode === "strip" ? orbit() : aim(); dirty = true; return; }
  if (tween || e.pointerType === "touch" || performance.now() - wait < 70) return; wait = performance.now(); const h = sky.hit(e.clientX, e.clientY, cam, view); if (h !== over) { over = h; marks.classList.toggle("hit", h > 0); dirty = true; } };
marks.onpointerup = e => { const click = drag && drag.far < 6; drag = null; if (click && !tween) { const h = sky.hit(e.clientX, e.clientY, cam, view); if (h > 0) fly(h); } };
marks.addEventListener("wheel", e => { e.preventDefault(); if (tween) return; if (mode === "strip") { cam.range = Math.max(60, Math.min(2000, cam.range * (1 + e.deltaY * .001))); orbit(); } else { cam.fov = Math.max(8, Math.min(95, cam.fov * (1 + e.deltaY * .001))); view.limit = 6.4 + Math.max(0, Math.log2(70 / cam.fov)) * 1.1; } dirty = true; }, { passive: false });
marks.onkeydown = e => { const s = { ArrowLeft: [.08, 0], ArrowRight: [-.08, 0], ArrowUp: [0, .08], ArrowDown: [0, -.08] }[e.key]; if (!s || tween) return; e.preventDefault(); cam.yaw += s[0]; cam.pitch = Math.max(-1.45, Math.min(1.45, cam.pitch + s[1])); mode === "strip" ? orbit() : aim(); dirty = true; };
$("#v-home").onclick = goHome; $("#v-strip").onclick = goStrip; $("#v-exam").onclick = examSlip; $("#year").oninput = e => { playing = false; $("#play").textContent = "Play"; setYear(+e.target.value); };
$("#play").onclick = () => { playing = !playing; $("#play").textContent = playing ? "Pause" : "Play"; }; addEventListener("resize", () => sky && shape());

// ---------- start ----------
let bigNames = [], famous = new Set();
try {
  const [bin, json] = await Promise.all([fetch("/data/sky.bin").then(r => r.arrayBuffer()), fetch("/data/sky.json").then(r => r.json()), document.fonts.load("20px Reenie"), document.fonts.load("500 14px Schibsted")]);
  info = json; for (const [i, a, b] of info.zone) zone.set(i, [a, b]); sky = new Sky($("#gl"), new Float32Array(bin));
  bigNames = Object.keys(info.names).map(Number).filter(i => sky.magnitude(i, distance(i)) < 6 && !/ [A-Z][a-z]{2}$/.test(info.names[i])); famous = new Set([...zone.keys()].filter(i => named(i) && (info.planets[i] || distance(i) < 14)));
  shape(); stand([0, 0, 1], [.25, .95, -.12]); homeSlip(); $("#load").remove(); requestAnimationFrame(frame);
} catch (e) { $("#load").textContent = /webgl/.test(e.message) ? "This browser can't draw the sky. Try Chrome or Edge." : "The sky did not load. Start the program again and reload the page."; console.error(e); }
