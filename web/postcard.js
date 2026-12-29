// Turns the sky on the screen into a postcard that can be saved.
const INK = "#25264a", PAPER = "#fbf6ea", WAX = "#c8402c", W = 1500, H = 1050;

function fit(g, text, font, size, most) { // makes long star names smaller until they fit
  do { g.font = `${size}px ${font}`; size -= 4; } while (g.measureText(text).width > most && size > 24);
}
export async function paint(layers, at) {
  await Promise.all(["40px Reenie", "600 30px Schibsted"].map(f => document.fonts.load(f)));
  const c = document.createElement("canvas"), g = c.getContext("2d"); c.width = W; c.height = H;
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  const pw = W - 90, ph = 760, k = Math.max(pw / Math.min(at.w, 2 * Math.min(at.cx, at.w - at.cx)), ph / at.h), sw = pw / k, sh = ph / k;
  const sx = Math.max(0, Math.min(at.w - sw, at.cx - sw / 2)), sy = Math.max(0, Math.min(at.h - sh, at.cy - sh * .16));
  g.fillStyle = "#dcd8ee"; g.fillRect(45, 45, pw, ph);
  for (const l of layers) g.drawImage(l, sx * at.dpr, sy * at.dpr, sw * at.dpr, sh * at.dpr, 45, 45, pw, ph);
  g.fillStyle = INK; fit(g, `Greetings from ${at.name}`, "Reenie", 104, 1010); g.fillText(`Greetings from ${at.name}`, 48, 912);
  g.font = "500 29px Schibsted"; g.fillText(`${at.away} light years from home. If they look at Earth tonight, they see it in ${at.sees}.`, 50, 972, 1090);
  // a stamp with our Sun on it, and a postmark
  const x = 1268, y = 824, s = 186; g.save(); g.translate(x + s / 2, y + s / 2); g.rotate(.05); g.translate(-s / 2, -s / 2);
  g.fillStyle = "#fff"; g.shadowColor = "#25264a55"; g.shadowBlur = 8; g.fillRect(0, 0, s, s); g.shadowBlur = 0; g.fillStyle = PAPER;
  for (let q = 0; q <= s; q += s / 9) for (const [a, b] of [[q, 0], [q, s], [0, q], [s, q]]) { g.beginPath(); g.arc(a, b, 6, 0, 7); g.fill(); }
  g.fillStyle = at.color; g.fillRect(17, 17, s - 34, s - 34); g.fillStyle = "#fff"; g.beginPath(); g.arc(s / 2, 82, 34, 0, 7); g.fill(); g.fillStyle = "#4f74b8"; g.beginPath(); g.arc(s / 2 + 24, 90, 9, 0, 7); g.fill();
  g.fillStyle = INK; g.textAlign = "center"; g.font = "600 20px Schibsted"; g.fillText("SKY POST", s / 2, 151); g.restore();
  g.strokeStyle = WAX; g.lineWidth = 3; g.beginPath(); g.arc(1240, 905, 58, 0, 7); g.stroke(); g.beginPath(); g.arc(1240, 905, 44, 0, 7); g.stroke();
  g.fillStyle = WAX; g.textAlign = "center"; g.font = "600 24px Schibsted"; g.fillText(String(new Date().getFullYear()), 1240, 913); g.textAlign = "left";
  return c;
}
