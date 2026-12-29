import { Sky, add, cross, dot, fromQuat, len, mul, norm, pole, slerp, toQuat } from "./sky.js";
import { whatHappened } from "./facts.js";
import { paint } from "./postcard.js";
import { nightsNeeded } from "./telescope.js";

const $ = s => document.querySelector(s), el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
const ONLINE = !["127.0.0.1", "localhost"].includes(location.hostname); // on the public page the aliens can only show saved answers
const saved = {}, load = name => saved[name] ??= fetch(new URL(`../data/${name}.json`, import.meta.url)).then(r => { if (!r.ok) throw Error(name); return r.json(); }).catch(e => { delete saved[name]; throw e; });
const NOW = new Date().getFullYear() + (new Date().getMonth() + .5) / 12;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const marks = $("#marks"), pen = marks.getContext("2d"), slip = $("#slip");
const WAX = "#c8402c", INK = "#25264a";
let sky, info, inStrip = new Set(), zone = new Map(), mode = "home", here = null, dirty = true, tween = null, over = -1, poll = null, playing = false, rush = null, landed = 0, tick = 0;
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
  pen.lineWidth = 1; const away = Math.min(1, len(cam.pos) / 90); pen.strokeStyle = `rgba(95,96,130,${.36 - .26 * away})`; pen.beginPath();
  for (const c of info.lines) {
    let sx = 0, sy = 0, n = 0;
    for (const part of c.lines) { let last = null;
      for (const i of part) { const s = sky.screen(sky.place(i, view.year), cam);
        if (s && s.d > .02) { sx += s.x; sy += s.y; n++; if (last) { pen.moveTo(last.x, last.y); pen.lineTo(s.x, s.y); } last = s; } else last = null; } }
    c.at = n > 1 ? [sx / n, sy / n] : null;
  }
  pen.stroke();
  streaks(); target();
  pen.textAlign = "left"; pen.font = "500 13px Schibsted"; pen.fillStyle = INK;
  for (const i of bigNames) { const s = sky.screen(sky.place(i, view.year), cam); if (!s || s.d < .02) continue; const m = sky.magnitude(i, s.d); if (m < 1.6) write(nameOf(i), s.x + 13, s.y + 4, 13); }
  if (!tween || mode === "home") {
    pen.textAlign = "center"; pen.font = "23px Reenie"; pen.fillStyle = `rgba(75,76,116,${.65 - .4 * away})`;
    for (const c of info.lines) if (c.at && c.at[0] > 0 && c.at[0] < sky.W && c.at[1] > 50 && c.at[1] < sky.H - 20) write(c.name, c.at[0], c.at[1], 18);
  }
  if (here != null) { const s = sky.screen([0, 0, 0], cam); if (!tween) ground(); if (s) { pen.fillStyle = "#f2c53d"; pen.strokeStyle = INK; pen.lineWidth = 1.5; pen.beginPath(); pen.arc(s.x, s.y, 5.5, 0, 7); pen.fill(); pen.stroke(); scribble(s.x, s.y, 24, "home"); } }
  if (over > 0) label(over);
}
function label(i) { const s = sky.screen(sky.place(i, view.year), cam); if (!s) return;
  const t = `${nameOf(i)}, ${say(distance(i))} light years from home`; pen.font = "600 14px Schibsted"; const w = pen.measureText(t).width + 20, x = Math.max(8, Math.min(s.x - w / 2, sky.W - w - 8));
  pen.fillStyle = INK; pen.beginPath(); pen.roundRect(x, s.y - 42, w, 28, 6); pen.fill(); pen.fillStyle = "#fff"; pen.textAlign = "left"; pen.fillText(t, x + 10, s.y - 23); }
function scribble(x, y, r, text) { // a circle by hand, like the marks on the old glass plates
  pen.strokeStyle = WAX; pen.lineWidth = 2.2; pen.lineCap = "round"; pen.beginPath();
  for (let a = -.4; a < 7.1; a += .1) { const k = r + Math.sin(a * 2.3) * 1.9 + a * .75; pen[a < -.35 ? "moveTo" : "lineTo"](x + Math.cos(a) * k * 1.06, y + Math.sin(a) * k); }
  pen.stroke(); pen.font = "30px Reenie"; pen.fillStyle = WAX; pen.textAlign = "left"; pen.fillText(text, x + r + 14, y - r + 4); }
const HILLS = [[0, 34, .0031], [30, 24, .0052], [66, 15, .0083]];
const blend = (a, b, k) => "#" + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
function ground() { // an imagined place to stand, lit by this star's own colour
  const foc = sky.focal(cam), h = cam.cy + foc * Math.tan(cam.pitch), off = -cam.yaw * foc, light = tint(here), rise = landed ? calm ? 1 : Math.min(1, (performance.now() - landed) / 1400) : 1, up = (1 - (1 - rise) ** 3 - 1) * -190; if (h > sky.H + 260) return;
  const at = a => Math.abs(a + cam.yaw) < 1.3 ? cam.cx + foc * Math.tan(a + cam.yaw) : null, hill = (x, n) => { const [y, a, k] = HILLS[n], q = x + off * (1 + n * .12); return h + up * (1 + n * .3) + y - Math.sin(q * k + n * 2) * a - Math.sin(q * k * 2.7 + n) * a * .34; };
  const glow = pen.createLinearGradient(0, h - 260, 0, h + 20); glow.addColorStop(0, light + "00"); glow.addColorStop(1, light + "b0"); pen.fillStyle = glow; pen.fillRect(0, h - 260, sky.W, 300);
  const sx = at(sky.W < 861 ? .3 : .27); if (sx != null) { const sy = h - 34 + up * .5, halo = pen.createRadialGradient(sx, sy, 30, sx, sy, 190); halo.addColorStop(0, light + "e0"); halo.addColorStop(1, light + "00"); pen.fillStyle = halo; pen.fillRect(sx - 190, sy - 190, 380, 380); pen.fillStyle = blend(light, "#ffffff", .45); pen.beginPath(); pen.arc(sx, sy, 58, 0, 7); pen.fill(); }
  ["#c9c0e4", "#a99fd0", "#7f7ab3"].forEach((c, n) => { pen.fillStyle = blend(c, light, .34 - n * .12); pen.beginPath(); pen.moveTo(0, sky.H); for (let x = 0; x <= sky.W + 12; x += 12) pen.lineTo(x, hill(x, n)); pen.lineTo(sky.W, sky.H); pen.fill();
    if (n === 1) { const x = at(sky.W < 861 ? -.28 : -.3); if (x != null) friend(x, hill(x, 1)); } });
}
function friend(x, y) { // a small alien with a telescope, looking at home
  const home = sky.screen([0, 0, 0], cam), bob = calm ? 0 : Math.sin(performance.now() / 900) * 1.5, blink = !calm && performance.now() % 4300 < 130; pen.save(); pen.translate(x, y + 5);
  const a = home ? Math.atan2(home.y - y + 34, home.x - x + 30) : -2.2; pen.strokeStyle = INK; pen.lineCap = "round"; pen.lineWidth = 2.5; pen.beginPath(); pen.moveTo(-30, -26); pen.lineTo(-40, 0); pen.moveTo(-30, -26); pen.lineTo(-20, 0); pen.stroke();
  pen.save(); pen.translate(-30, -29); pen.rotate(a); pen.fillStyle = "#f6dd7a"; pen.strokeStyle = INK; pen.lineWidth = 2; pen.beginPath(); pen.roundRect(-16, -5, 24, 10, 3); pen.fill(); pen.stroke(); pen.beginPath(); pen.roundRect(8, -8, 20, 16, 3); pen.fill(); pen.stroke(); pen.restore();
  pen.translate(0, bob); pen.strokeStyle = "#5a9c80"; pen.lineWidth = 2; pen.beginPath(); pen.moveTo(-6, -34); pen.lineTo(-11, -47); pen.moveTo(6, -34); pen.lineTo(11, -47); pen.stroke(); pen.fillStyle = "#f6dd7a"; for (const k of [-11, 11]) { pen.beginPath(); pen.arc(k, -48, 3.2, 0, 7); pen.fill(); }
  pen.fillStyle = "#b5dfca"; pen.beginPath(); pen.ellipse(0, -18, 18, 20, 0, 0, 7); pen.fill(); for (const k of [-8, 6]) { pen.fillStyle = "#fff"; pen.beginPath(); pen.ellipse(k, -23, 5, blink ? .8 : 5.4, 0, 0, 7); pen.fill(); if (!blink) { pen.fillStyle = INK; pen.beginPath(); pen.arc(k - 1.6, -24.6, 2.6, 0, 7); pen.fill(); } }
  pen.strokeStyle = INK; pen.lineWidth = 1.6; pen.beginPath(); pen.arc(-1, -14, 4, .3, 2.8); pen.stroke(); pen.restore();
}
function streaks() { // stars close to the path stretch into lines when we go fast
  if (!rush || rush.speed < .02) return; pen.lineCap = "round"; const back = { ...cam, pos: add(cam.pos, mul(rush.way, -rush.speed * .16)) };
  for (const [p, c] of rush.stars) { const a = sky.screen(p, cam), b = a && sky.screen(p, back); if (!b) continue; const l = Math.hypot(a.x - b.x, a.y - b.y); if (l < 3 || a.x < -400 || a.x > sky.W + 400 || a.y < -400 || a.y > sky.H + 400) continue;
    const g = pen.createLinearGradient(b.x, b.y, a.x, a.y); g.addColorStop(0, c + "00"); g.addColorStop(1, c + "d0"); pen.strokeStyle = g; pen.lineWidth = Math.min(4.5, 1 + 9 / a.d); pen.beginPath(); pen.moveTo(b.x, b.y); pen.lineTo(a.x, a.y); pen.stroke(); }
}
function target() { // the star we fly to grows into a glowing ball
  if (!rush) return; const s = sky.screen(rush.to, cam); if (!s || s.d < 1e-4) return; const r = Math.min(150, 7 + rush.far * .35 / s.d), c = tint(rush.i), g = pen.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 2.4); g.addColorStop(0, "#ffffff"); g.addColorStop(.36, c); g.addColorStop(.42, c + "99"); g.addColorStop(1, c + "00"); pen.fillStyle = g; pen.beginPath(); pen.arc(s.x, s.y, r * 2.4, 0, 7); pen.fill(); }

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
  if (!calm && !tween && mode === "there" && ++tick % 2) dirty = true;
  if (dirty) { dirty = false; draw(); } requestAnimationFrame(frame);
}
function fly(i) {
  if (tween) return; clearInterval(poll); over = -1; const from = [...cam.pos], to = sky.place(i, NOW), way = add(to, mul(from, -1)), far = len(to);
  if (len(way) < .01) return arrive(i);
  mode = "flight"; here = i; tabs("home"); $("#stripbar").hidden = true; view.map = false; view.year = NOW; slip.style.visibility = "hidden"; $("#flight").hidden = false;
  const q0 = cam.quat, up0 = Math.abs(norm(way)[2]) > .95 ? [1, 0, 0] : [0, 0, 1], q1 = toQuat(norm(way), up0), fov0 = cam.fov;
  const home = mul(norm(to), -1), w0 = norm(add(up0, mul(home, -dot(up0, home)))), tilt = 17 * Math.PI / 180, up = add(mul(w0, Math.cos(tilt)), mul(home, Math.sin(tilt))), q2 = toQuat(home, up);
  const dir = norm(way), L = len(way), close = []; for (let j = 1; j < sky.count && close.length < 2600; j++) { const o = j * 8, q = [sky.rows[o] - from[0], sky.rows[o+1] - from[1], sky.rows[o+2] - from[2]], a = dot(q, dir); if (j === i || a < 0 || a > L) continue; const off = len(add(q, mul(dir, -a))); if (off < Math.max(3, Math.min(24, L * .3))) close.push([[sky.rows[o], sky.rows[o+1], sky.rows[o+2]], sky.rows[o+7] < .8 ? "#5673cf" : sky.rows[o+7] < 1.8 ? "#8a63b8" : "#d96f5c"]); }
  rush = { way, to, i, far: L, speed: 0, stars: close };
  move(9000, k => {
    const p = ease(Math.min(1, Math.max(0, (k - .14) / .6)));
    cam.pos = add(from, mul(way, p)); const was = ease(Math.min(1, Math.max(0, (k - .15) / .6))); rush.speed = (p - was) * 22; const d = len(cam.pos);
    cam.quat = k < .14 ? slerp(q0, q1, ease(k / .14)) : slerp(q1, q2, ease(Math.min(1, Math.max(0, (k - .7) / .3)))); cam.axes = fromQuat(cam.quat);
    cam.fov = fov0 + (62 - fov0) * k + Math.sin(Math.min(1, k / .8) * Math.PI) * 24; view.limit = 6.4 + Math.sin(k * Math.PI) * 1.7; $("#f-ly").textContent = d < 100 ? d.toFixed(1) : Math.round(d).toLocaleString("en"); $("#f-year").textContent = `The light passing you now left Earth in ${yearText(NOW - d)}`;
  }, () => { rush = null; landed = performance.now(); cam.pos = to; cam.fov = 62; view.limit = 6.4; stand(up, home); $("#flight").hidden = true; slip.style.visibility = ""; arrive(i); });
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
  $("#year").value = y; $("#yr").textContent = yearText(Math.floor(y)); const n = $("#count"); if (n) n.textContent = inStrip.size.toLocaleString("en"); dirty = true;
}

// ---------- the paper slip ----------
const P = (t, cls = "") => el("p", { textContent: t, className: cls }), H2 = t => el("h2", { textContent: t }), H3 = t => el("h3", { textContent: t }), B = (t, cls, fn) => el("button", { textContent: t, className: cls, onclick: fn });
const fill = (...kids) => { slip.replaceChildren(...kids.filter(Boolean)); slip.scrollTop = 0; };
const more = (title, ...kids) => el("details", { className: "more" }, el("summary", { textContent: title }), ...kids);
const find = name => +(Object.entries(info.names).find(([, n]) => n === name)?.[0] ?? 0);
// the star's own colour, soft enough for this page
function tint(i) { const c = sky.rows[i * 8 + 7]; return c < .4 ? "#a9c4f5" : c < .9 ? "#f7e08a" : c < 1.7 ? "#f6c07c" : "#ee9484"; }
function choices(list) { return el("div", { className: "pick" }, ...list.filter(([i]) => i).map(([i, note]) => { const b = B("", "", () => fly(i)), dot = el("i"); dot.style.background = tint(i); b.append(dot, el("strong", { textContent: nameOf(i) }), el("span", { textContent: note ?? `${say(distance(i))} light years away` })); return b; })); }

function homeSlip() {
  const box = el("input", { type: "text", id: "find", placeholder: "Try Vega or Sirius", autocomplete: "off" }), out = el("div");
  box.oninput = () => { const q = box.value.trim().toLowerCase(); out.replaceChildren(q.length < 2 ? "" : choices(Object.entries(info.names).filter(([, n]) => n.toLowerCase().includes(q)).sort((a, b) => a[1].toLowerCase().indexOf(q) - b[1].toLowerCase().indexOf(q) || a[1].length - b[1].length).slice(0, 5).map(([i]) => [+i]))); if (q.length >= 2 && !out.querySelector("button")) out.replaceChildren(P("No star with that name here.", "quiet")); };
  const day = el("input", { type: "date", id: "day", max: new Date().toISOString().slice(0, 10), min: "1700-01-01" }), dayOut = el("div");
  day.onchange = () => { const ly = (Date.now() - new Date(day.value)) / 31557600000; if (!(ly > 4.2)) return dayOut.replaceChildren(P(ly > 0 ? "That day is too new. Its light has not reached any other star yet." : "Pick a day in the past.", "quiet"));
    const near = nearestTo(ly); dayOut.replaceChildren(P(`The light from that day is reaching ${nameOf(near)} about now. From there, that day is just happening.`), choices([[near, "go and look back"]])); };
  const all = [...zone].filter(([, [a, b]]) => a <= NOW && b >= NOW).map(([i]) => i);
  fill(H2("If aliens exist, could they find us?"), P("Pick a star. You will fly there, turn around, and look at Earth like an alien would."),
    choices([[find("Asellus Australis"), "start with this one"], [find("Proxima Centauri"), "our closest neighbour"], [find("TRAPPIST-1"), "has seven planets"], [find("Vega"), "bright and blue"], [find("Betelgeuse"), "a giant, very far"]]),
    B("Surprise me", "go", () => fly(all[Math.random() * all.length | 0])),
    H3("Go to a star you know"), el("label", { htmlFor: "find", textContent: "Star name" }), box, out,
    H3("Pick a special day"), P("Maybe a birthday. See which star can see that day now. It is not saved anywhere.", "quiet"), el("label", { htmlFor: "day", textContent: "Date" }), day, dayOut);
}
function nearestTo(ly) { let best = 0, gap = 1e9; for (const k in info.names) { const g = Math.abs(distance(+k) - ly) - (info.planets[k] ? .15 : 0); if (g < gap) { gap = g; best = +k; } } return best; }

// ---------- the story at a star, one thing at a time ----------
let telescope = 6.5;
function arrive(i) { mode = "there"; here = i; dirty = true; step(0); }
function step(n) {
  clearInterval(poll); const i = here, ly = distance(i), pages = [stepHome, stepYear, stepShadow, stepLife, stepCrew];
  const dots = el("div", { className: "dots" }, ...pages.map((_, k) => { const b = B("", k === n ? "on" : "", () => step(k)); b.ariaLabel = `Part ${k + 1} of 5`; return b; }));
  const foot = el("div", { className: "foot" }, n ? B("Back", "soft", () => step(n - 1)) : B("Go home", "soft", goHome), n < 4 ? B("Next", "go", () => step(n + 1)) : B("Go home", "go", goHome));
  fill(dots, el("div", { className: "page" }, ...pages[n](i, ly).filter(Boolean)), foot);
}
function stepHome(i, ly) {
  const m = sky.magnitude(0, ly), n = info.planets[i]?.length;
  return [H2(`Welcome to ${nameOf(i)}`), P(m < 6.2 ? "See the yellow dot in the red circle? That is our Sun. Everyone you know lives next to that dot." : "The yellow dot in the red circle is where our Sun is. Everyone you know lives there."),
    el("div", { className: "fact" }, el("b", { textContent: say(ly) }), el("span", { textContent: "light years from home" })), P("One light year is how far light travels in a year. Nothing is faster than light.", "quiet"),
    P(m < 2 ? "From here, our Sun is one of the bright stars at night." : m < 6.2 ? "From here, our Sun is just a normal small star at night." : m < 10 ? "From here, you would need binoculars to see our Sun." : "From here, you would need a good telescope to see our Sun."),
    P(n ? `${n > 1 ? n + " planets have" : "One planet has"} been found here. Nobody knows what the ground looks like, so the hills are imagined.` : "No planets are in our list for this star, so the hills are imagined.", "quiet"),
    B("Save a postcard from here", "soft card", () => postcard(i, ly))];
}
async function postcard(i, ly) { // the sky is drawn again first, because the browser forgets the last picture
  const b = slip.querySelector(".card"); draw(); b.textContent = "Printing it";
  const c = await paint([$("#gl"), marks], { dpr: sky.dpr, cx: cam.cx, cy: cam.cy, w: sky.W, h: sky.H, name: nameOf(i), away: say(ly), sees: yearText(NOW - ly), color: tint(i) });
  c.toBlob(blob => { const a = el("a", { href: URL.createObjectURL(blob), download: `postcard-from-${nameOf(i).toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); b.textContent = "Saved. Print another one"; }, "image/png");
}
function stepYear(i, ly) {
  const y = NOW - ly;
  return [H2("They see our past"), P("Light from Earth needs time to get here. So if someone looks at Earth tonight, they see it in"), el("div", { className: "year" , textContent: yearText(y) }), P(`${whatHappened(y)}.`),
    P(`If you wave at them now, they will see it in ${yearText(NOW + ly)}.`)];
}
function stepShadow(i, ly) {
  const z = zone.get(i), on = z && NOW >= z[0] && NOW <= z[1], pic = el("canvas", { className: "pic", height: 190 });
  const answer = !z ? ly < 326.15 ? ["No, not from here", "This star is not in the right place, so Earth never passes in front of the Sun for them. They would need another way to find us."] : ["We don't know", "This star is too far away to work it out well."]
    : on ? ["Yes, right now!", z[1] >= 7000 ? "They can keep seeing it for thousands of years." : `They can see it until about the year ${yearText(z[1])}.`]
    : NOW < z[0] ? ["Not yet", `Stars slowly move. This one will be in the right place around the year ${yearText(z[0])}.`] : ["Not any more", `Stars slowly move. This one was in the right place until about ${yearText(z[1])}.`];
  requestAnimationFrame(() => shadow(pic));
  return [H2("Can they notice Earth?"), P("Earth is too small to see from far away. But when it passes in front of the Sun, the Sun gets a tiny bit darker. That is a clue that a planet is there."), pic, P("Earth is drawn much bigger than it really is.", "quiet"),
    el("div", { className: "answer " + (on ? "yes" : z ? "idk" : "no") }, el("b", { textContent: answer[0] }), el("span", { textContent: answer[1] }))];
}
function shadow(c) { // Earth passes the Sun, and the light goes down
  if (!c.isConnected) return; const w = c.clientWidth, h = 190, g = c.getContext("2d"); c.width = w * 2; c.height = h * 2;
  const t = calm ? .5 : performance.now() / 6000 % 1, R = 46, sx = w / 2, x = w * t, line = q => { const d = Math.abs(q * w - sx); return 148 + 22 * Math.max(0, Math.min(1, (R + 5 - d) / 10)); };
  g.scale(2, 2); g.fillStyle = "#e6e3f3"; g.fillRect(0, 0, w, h); const glow = g.createRadialGradient(sx, 66, 30, sx, 66, 95); glow.addColorStop(0, "#f6dd7aaa"); glow.addColorStop(1, "#f6dd7a00"); g.fillStyle = glow; g.fillRect(0, 0, w, 135);
  g.fillStyle = "#f6dd7a"; g.beginPath(); g.arc(sx, 66, R, 0, 7); g.fill(); g.fillStyle = "#4f74b8"; g.beginPath(); g.arc(x, 72, 7, 0, 7); g.fill(); g.fillStyle = "#8fcfae"; g.beginPath(); g.arc(x - 2, 70, 3, 0, 7); g.fill();
  g.font = "500 13px Schibsted"; g.fillStyle = INK; g.fillText("Earth", Math.min(w - 40, Math.max(4, x - 16)), 94); g.fillText("Sunlight", 12, 138);
  g.strokeStyle = WAX; g.lineWidth = 2.5; g.lineJoin = "round"; g.beginPath(); for (let q = 0; q <= t; q += .004) g[q ? "lineTo" : "moveTo"](q * w, line(q)); g.stroke(); g.fillStyle = WAX; g.beginPath(); g.arc(x, line(t), 4, 0, 7); g.fill();
  if (!calm) requestAnimationFrame(() => shadow(c));
}
const DISH = [[2.4, "Small", "we have this"], [6.5, "Big", "our best one"], [15, "Huge", "not built yet"], [100, "Giant", "only a dream"]];
function sizes(then) { return el("div", { className: "sizes" }, ...DISH.map(([d, a, b], k) => { const x = B("", d === telescope ? "on" : "", () => { telescope = d; x.parentNode.querySelectorAll("button").forEach(q => { q.classList.toggle("on", q === x); q.ariaPressed = q === x; }); then(); }), r = 8 + k * 4; x.ariaPressed = d === telescope; const pic = el("span"); pic.innerHTML = `<svg viewBox="0 0 56 56" aria-hidden="true"><path d="M28 34 20 53M28 34l8 19" stroke="#25264a" stroke-width="2.500" stroke-linecap="round"/><circle cx="28" cy="${36 - r / 2}" r="${r}" fill="#f6dd7a" stroke="#25264a" stroke-width="2"/><circle cx="28" cy="${36 - r / 2}" r="${r * .45}" fill="#fff"/></svg>`; x.append(pic, el("strong", { textContent: a }), el("small", { textContent: b })); return x; })); }
function stepLife(i, ly) {
  const out = el("div", { className: "found" }), verdict = el("div"); const wait = n => n == null || n > 365 ? null : n < 1 ? "in one night" : n < 60 ? `in ${Math.ceil(n)} nights` : `in ${Math.round(n / 30)} months`;
  const ask = async () => { const d = telescope, file = await load("worlds").catch(() => null); if (!out.isConnected || d !== telescope) return; if (!file) return out.replaceChildren(P("The numbers did not load. Reload the page."));
    const n = nightsNeeded(file, ly, d), best = Math.min(n.O2 ?? 1e9, n.O3 ?? 1e9), got = [["Oxygen", "plants make it", wait(best)], ["Methane", "cows and tiny living things make it", wait(n.CH4)], ["Water", "all life we know needs it", wait(n.H2O)]];
    out.replaceChildren(...got.map(([a, b, w]) => el("div", { className: w ? "got" : "" }, el("strong", { textContent: a }), el("small", { textContent: b }), el("em", { textContent: w ? "found " + w : "can't see it" }))));
    const [o, m, h2o] = got.map(g => g[2]), v = o && m ? ["yes", "Yes, probably", "Oxygen and methane together is a strong sign that something is alive."] : o ? ["idk", "Maybe", "They would find oxygen. That is a good sign, but a dead planet can have oxygen too."] : m || h2o ? ["idk", "Not sure", "They would learn a little about our air, but not enough."] : ["no", "No", "The Sun is so bright that it hides Earth. Try a bigger telescope."];
    verdict.className = "answer " + v[0]; verdict.replaceChildren(el("b", { textContent: v[1] }), el("span", { textContent: v[2] })); };
  ask();
  return [H2("Could they tell that Earth has life?"), P("With a good telescope, they could find out what is in our air. Living things change the air, so the air is a clue."), H3("Give them a telescope"), sizes(ask), verdict, H3("What they find in our air"), out];
}

// ---------- the three aliens ----------
const FACE = {
  keeper: `<svg viewBox="0 0 46 46"><path d="M7 27C7 13 14 6 23 6s16 7 16 21c0 9-6 14-16 14S7 36 7 27Z" fill="#d5caf3"/><circle cx="23" cy="22" r="10" fill="#fff"/><circle cx="24" cy="23" r="5" fill="#25264a"/><circle cx="26" cy="21" r="1.6" fill="#fff"/><rect class="lid" x="12" y="11" width="22" height="22" rx="11" fill="#c3b4ec"/><path d="M19 36q4 2.500 8 0" stroke="#25264a" stroke-width="1.700" fill="none" stroke-linecap="round"/></svg>`,
  finder: `<svg viewBox="0 0 46 46"><path d="M15 14 9 4M31 14l6-10" stroke="#5a9c80" stroke-width="2"/><circle cx="9" cy="4" r="3" fill="#f6dd7a"/><circle cx="37" cy="4" r="3" fill="#f6dd7a"/><ellipse cx="23" cy="27" rx="17" ry="15" fill="#b5dfca"/><circle cx="16" cy="25" r="5" fill="#fff"/><circle cx="30" cy="25" r="5" fill="#fff"/><circle cx="17" cy="24" r="2.600" fill="#25264a"/><circle cx="31" cy="24" r="2.600" fill="#25264a"/><path d="M17 34q6 5 12 0" stroke="#25264a" stroke-width="1.700" fill="none" stroke-linecap="round"/></svg>`,
  doubter: `<svg viewBox="0 0 46 46"><rect x="7" y="9" width="32" height="32" rx="12" fill="#f4cfcb"/><circle cx="16" cy="24" r="5" fill="#fff"/><circle cx="30" cy="24" r="5" fill="#fff"/><circle cx="15" cy="25" r="2.500" fill="#25264a"/><circle cx="29" cy="25" r="2.500" fill="#25264a"/><path d="M10 18h12v5H10zM24 18h12v5H24z" fill="#e3aaa5"/><path d="M18 35h9" stroke="#25264a" stroke-width="1.700" stroke-linecap="round"/></svg>` };
const NAMES = { keeper: "The Captain", finder: "The Dreamer", doubter: "The Doubter" }, JOB = { keeper: "decides", finder: "hopes for life", doubter: "says prove it" }, GAS = { O2: "oxygen", O3: "ozone", H2O: "water", CO2: "carbon dioxide", CH4: "methane" }, LOOK = { violet: "ozone, a kind of oxygen", red: "oxygen and water", heat: "methane and carbon dioxide" };
const face = k => { const d = el("div"); d.innerHTML = FACE[k]; return d; };
function lines(events) {
  const out = []; let last = null; for (const e of events) {
    if (NAMES[e.who]) out.push(el("div", { className: "say" }, face(e.who), el("div", {}, el("strong", { textContent: NAMES[e.who] }), el("p", { textContent: e.look ? (e.look === last ? "Not sure yet. Let's keep looking." : `Let's look for ${LOOK[e.look]}.`) + ` ${e.nights} night${e.nights > 1 ? "s" : ""}.` : e.who === "keeper" ? "I have seen enough. What do you two think?" : e.say || "Says nothing." }))));
    else if (e.who === "telescope") { last = e.band; out.push(e.blocked ? P("The Sun was too bright. They saw nothing.", "quiet") : el("div", { className: "chips" }, ...Object.entries(e.marks).map(([g, v]) => el("span", { className: v >= 5 ? "yes" : v >= 1.5 ? "maybe" : "", textContent: `${GAS[g]} ${v >= 5 ? "found" : v >= 1.5 ? "maybe" : "not found"}` })))); }
    else if (e.who === "verdict") { const v = e.verdict; out.push(el("div", { className: "say last" }, face("keeper"), el("div", { className: "answer " + (v === "alive" ? "yes" : v === "dead" ? "no" : "idk") }, el("b", { textContent: v === "alive" ? "I think it is alive!" : v === "dead" ? "I think it is dead" : "I can't tell" }), el("span", { textContent: e.why })))); if (e.message) out.push(P(`"${e.message}"`, "hand")); if (e.changed_by_code) out.push(P("They wanted to say alive, but they had no real proof, so it did not count.", "quiet")); if (e.world) out.push(P(`They were really looking at ${e.world === "Earth today" ? "Earth, today" : e.world}. ${e.alive ? "It is alive." : "Nothing lives there."}`)); }
    else if (e.who === "stopped") out.push(P(/allowance/.test(e.say) ? "The aliens are asleep, because the free AI is used up for now. Try again in some hours." : `The aliens had to stop because ${e.say}.`)); }
  return out;
}
const cast = () => el("div", { className: "cast" }, ...Object.keys(FACE).map(k => el("div", {}, face(k), el("strong", { textContent: NAMES[k] }), el("small", { textContent: JOB[k] }))));
function stepSaved() { // the public page has no AI key, so it shows answers that were saved before
  const log = el("div", { className: "log" }); let last = "earth";
  const show = async pick => { const all = await load("exam").catch(() => null); if (!log.isConnected) return; if (!all) return log.replaceChildren(P("Their answer did not load. Reload the page.")); const d = pick(all); last = d.world;
    log.replaceChildren(P(`They looked from ${d.ly} light years away, with a telescope ${d.size} metres wide.`, "quiet"), ...lines([...d.events.slice(0, -1), { ...d.events.at(-1), world: d.name, alive: d.alive }])); log.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" }); };
  return [H2("Now ask the aliens"), P("These three are played by AI. They look at one tiny dot of light and must decide if anything lives there. We don't tell them which planet it is."), cast(),
    el("div", { className: "asks" }, B("Show them Earth", "go", () => show(all => all.find(d => d.world === "earth"))), B("Trick them with a surprise planet", "soft", () => show(all => { const rest = all.filter(d => d.world !== "earth" && d.world !== last); return rest[Math.random() * rest.length | 0]; }))),
    P("These are real answers from the AI, saved on 26 December 2026. They can be wrong.", "quiet"), log];
}
function stepCrew(i, ly) {
  if (ONLINE) return stepSaved();
  const secret = el("input", { type: "checkbox", id: "secret" }), wake = B("Let them look", "go"), log = el("div", { className: "log" }), id0 = i;
  wake.onclick = async () => { wake.disabled = true; const r = await fetch("/api/crew", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ star: nameOf(i).slice(0, 60), ly, size: telescope, mystery: secret.checked }) }).catch(() => null);
    if (!r?.ok) { log.replaceChildren(P(!r ? "The program on this computer is not answering. Start it again." : r.status === 409 ? "The aliens are already busy. Wait a minute." : "This star is too far away for them.")); wake.disabled = false; return; }
    const { id } = await r.json(); let shown = -1; wake.textContent = "They are looking"; clearInterval(poll);
    poll = setInterval(async () => { const j = await fetch("/api/crew").then(r => r.json()).catch(() => null); if (!j || j.id !== id || !log.isConnected || here !== id0) return; if (j.events.length !== shown) { shown = j.events.length; log.replaceChildren(...lines(j.events)); if (shown) log.lastElementChild.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" }); } if (!j.running) { clearInterval(poll); wake.disabled = false; wake.textContent = "Ask again"; } }, 900); };
  return [H2("Now ask the aliens"), P("These three are played by AI. They look at one tiny dot of light and must decide if anything lives there. We don't tell them it is Earth."),
    cast(), H3("Their telescope"), sizes(() => {}), el("div", { className: "row" }, secret, el("label", { htmlFor: "secret", textContent: "Trick them with a surprise planet" })), wake, P("It takes a minute or two, and works about ten times a day.", "quiet"), log];
}

function stripSlip() {
  fill(H2("Which stars can see us?"), P("Think of a TV. If you sit too far to the side, you can't see the picture. It is the same with Earth. Only some stars are in the right place to see it pass in front of the Sun."),
    el("div", { className: "fact tall" }, el("b", { id: "count", textContent: inStrip.size.toLocaleString("en") }), el("span", { textContent: "stars are in the right place" })),
    P("They are the red dots, and the yellow dot is us. Press Play to move through 10,000 years. Click a red dot to fly there."),
    H3("Next to see us"), choices([...zone].filter(([i, [a]]) => a > NOW && a < NOW + 1200 && named(i)).sort((a, b) => a[1][0] - b[1][0]).slice(0, 4).map(([i, [a]]) => [i, `around ${yearText(a)}`])),
    more("For space fans", P("In 2021, scientists made a list of 2,034 stars that can see us at some time in 10,000 years. I followed their steps and got the same 2,034 stars."), P("But Earth's path around the Sun slowly tilts, and their steps don't mention that. With the tilt, I get 3,675 stars."), P("No scientist has checked this yet, so it is a question and not a fact."),
      el("div", { className: "row" }, el("input", { type: "checkbox", id: "still", checked: !!view.still, onchange: e => { view.still = e.target.checked; setYear(view.year); } }), el("label", { htmlFor: "still", textContent: "Show it without the tilt" }))));
}
const PLAIN = { earth: "Earth today", young: "Earth long ago, before oxygen", venus: "A planet like Venus", mars: "A planet like Mars", waterless: "A dead planet with lots of oxygen", titan: "A frozen planet" };
async function examSlip() {
  if (tween) return; clearInterval(poll); if (mode !== "home") goHome(); tabs("exam"); fill(H2("Are the aliens any good?"), P("One moment"));
  const r = await load("exam").catch(() => []), grade = d => d.events.at(-1).grade, n = g => r.filter(d => grade(d) === g).length;
  const row = d => { const g = grade(d), v = d.events.at(-1).verdict; return el("details", { className: "test" }, el("summary", {}, el("div", {}, el("strong", { textContent: PLAIN[d.world] ?? d.name }), el("small", { textContent: `${d.alive ? "Has life" : "No life"}. They said ${v === "cannot tell" ? "we can't tell" : v}.` })), el("span", { className: "tag " + (g === "right" ? "yes" : g === "careful" ? "idk" : "no"), textContent: g === "right" ? "Right" : g === "careful" ? "Not sure" : "Wrong" })), ...lines(d.events)); };
  fill(H2("Are the aliens any good?"), P("To find out, we gave them six planets and hid the names. Two have life and four don't."),
    r.length ? el("div", { className: "score" }, ...[["right", "right", "yes"], ["careful", "not sure", "idk"], ["WRONG", "wrong", "no"]].map(([k, t, c]) => el("div", { className: c }, el("b", { textContent: n(k) }), t))) : P("No test has been run yet."),
    P("Click a planet to read what they said."), ...r.map(row), H3("Why did one trick them?"), P("They think oxygen means life. But sunlight can also make oxygen on a dead planet, by breaking water apart."),
    more("Do we need AI for this?", P("Not really. A few simple rules got 1,191 of 1,200 tries right. But the person who wrote the rules already knew the planets, so it was easier for them.")));
}
function tabs(on) { for (const k of ["home", "strip", "exam"]) { $("#v-" + k).classList.toggle("on", on === k); } if (on !== "strip") { playing = false; $("#play").textContent = "Play"; } }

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
  const [bin, json] = await Promise.all([fetch(new URL("../data/sky.bin", import.meta.url)).then(r => { if (!r.ok) throw Error("sky.bin"); return r.arrayBuffer(); }), load("sky"), document.fonts.load("20px Reenie"), document.fonts.load("500 14px Schibsted")]);
  info = json; for (const [i, a, b] of info.zone) zone.set(i, [a, b]); sky = new Sky($("#gl"), new Float32Array(bin));
  bigNames = Object.keys(info.names).map(Number).filter(i => sky.magnitude(i, distance(i)) < 6 && !/ [A-Z][a-z]{2}$/.test(info.names[i])); famous = new Set([...zone.keys()].filter(i => named(i) && (info.planets[i] || distance(i) < 14)));
  shape(); stand([0, 0, 1], [.25, .95, -.12]); homeSlip(); $("#load").remove(); requestAnimationFrame(frame);
} catch (e) { $("#load").textContent = /webgl/.test(e.message) ? "This browser can't draw the sky. Try Chrome or Edge." : ONLINE ? "The sky did not load. Reload the page." : "The sky did not load. Start the program again and reload the page."; console.error(e); }
