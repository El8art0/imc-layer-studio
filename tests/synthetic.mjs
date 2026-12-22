// Micrographie de synthèse : aucune image réelle n'est nécessaire (ni admise) dans le dépôt.
// Brasure / IMC / Ni / Cu avec des épaisseurs connues et une barre d'échelle verte en T.
export const PX = 30;            // px/µm
export const BAR_UM = 7.5;
export const TRUE_UM = { imc: 3, ni: 4 };

export function reflowImage({ w = 1200, h = 700, imc = TRUE_UM.imc, ni = TRUE_UM.ni, bar = true } = {}) {
  let seed = 12345; const noise = a => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return Math.round((seed / 0x7fffffff - 0.5) * 2 * a); };
  const px = new Int32Array(w * h), yImc = 300;
  const col = { solder: [215, 215, 210], imc: [165, 165, 162], ni: [195, 192, 178], cu: [205, 135, 95], line: [120, 120, 118] };
  for (let x = 0; x < w; x++) {
    const top = yImc + Math.round(6 * Math.sin(x / 60)), yNi = top + imc * PX, yCu = yNi + ni * PX;
    for (let y = 0; y < h; y++) {
      const c = Math.abs(y - yNi) <= 2 ? col.line : y < top ? col.solder : y < yNi ? col.imc : y < yCu ? col.ni : col.cu, n = noise(4);
      px[y * w + x] = ((c[0] + n) << 16) | ((c[1] + n) << 8) | (c[2] + n);
    }
  }
  if (bar) {
    const x0 = 30, len = Math.round(BAR_UM * PX), y0 = 40;
    for (let x = x0; x < x0 + len; x++) for (let y = y0 - 1; y <= y0 + 1; y++) px[y * w + x] = 0x00ff00;
    for (const xc of [x0, x0 + len - 3]) for (let x = xc; x < xc + 3; x++) for (let y = y0 - 12; y <= y0 + 12; y++) px[y * w + x] = 0x00ff00;
  }
  return { w, h, px };
}
