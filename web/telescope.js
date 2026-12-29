// How many nights somebody far away must look before they are sure about each gas in Earth's air.
// The same sums as nights_needed in sky/telescope.py, so the page also works without the program. tests/test_page.py compares them.
const LY_PER_PC = 3.261564, R_SUN = 6.957e8, AU = 1.495979e11, PC = 3.0857e16, R_EARTH = 6.371e6, H = 6.62607e-34, C = 2.99792e8, K = 1.38065e-23;
const THROUGH = .2, LEAK = 1e-10, DUST = 21.6, NIGHT = 36000, SURE = 5;

function steps(x) { // the width of each colour, like numpy's gradient
  const last = x.length - 1;
  return x.map((v, i) => i === 0 ? x[1] - v : i === last ? v - x[last - 1] : (x[i + 1] - x[i - 1]) / 2);
}
export function nightsNeeded(file, ly, size) {
  const waves = file.waves, step = steps(waves), { light, without } = file.worlds.earth, pc = ly / LY_PER_PC, reach = 1 / pc / 206265 * size / 3 * 1e6, sum = {};
  for (const gas in without) sum[gas] = 0;
  waves.forEach((w, i) => {
    if (w >= reach) return;
    const m = w * 1e-6, glow = 2 * H * C ** 2 / m ** 5 / (Math.exp(H * C / (m * K * 5772)) - 1), sun = Math.PI * glow * (R_SUN / (pc * PC)) ** 2 / (H * C / m) * 1e-6;
    const small = (R_EARTH / AU) ** 2, dust = 1e11 * 10 ** (-.4 * DUST) * Math.PI * (.7 * m / size * 206265) ** 2, count = Math.PI * (size / 2) ** 2 * THROUGH * step[i] * NIGHT;
    const noise = Math.sqrt((sun * light[i] * small + 2 * (sun * LEAK + dust)) * count) / (sun * small * count);
    for (const gas in without) sum[gas] += ((without[gas][i] - light[i]) / noise) ** 2;
  });
  return Object.fromEntries(Object.entries(sum).map(([gas, x]) => [gas, Math.sqrt(x) < 1e-3 ? null : SURE ** 2 / x]));
}
