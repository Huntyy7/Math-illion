/**
 * Obsurd Visual Grid Hunt SVG Renderer (v5.5 Exact Port)
 * Renders all 132 tiles across VQ001–VQ004 at viewBox="0 0 120 96".
 */

const FILL = 'rgba(220, 20, 60, 0.075)';
const FILL_BLUE = 'rgba(37, 99, 235, 0.08)';
const FILL_NEUTRAL = '#eef2f6';
const FILL_STRONG = 'rgba(220, 20, 60, 0.78)';
const STROKE = '#1e293b';
const CRIMSON = '#dc143c';
const HELPER = '#64748b';
const TXT = 'font-family="Inter,sans-serif" font-weight="700" fill="#111116"';

const RED_FILL = 'rgba(220, 20, 60, 0.84)';
const GREY_FILL = 'rgba(15, 15, 18, 0.06)';
const PROB_STROKE = '#3f3f46';

function wrapSvg(inner) {
  return `<svg viewBox="0 0 120 96" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
}

/** From the baseline to the middle of a capital or digit, as a share of the font size. */
const MIDDLE = 0.36;

function haloText(
  x,
  y,
  text,
  { size = 11, weight = 800, fill = '#111116', anchor = 'middle', extra = '' } = {}
) {
  // Letters on their own are curly, like x everywhere else
  const label = String(text).replace(/(?<![a-zA-Z&])[xy](?![a-zA-Z])/g, (letter) =>
    `<tspan font-family="KaTeX_Math,serif" font-style="italic" font-size="${+(size * 1.2).toFixed(1)}">${letter}</tspan>`);
  // Moves the baseline down to centre the text on y. dominant-baseline="central" would do it, but Safari
  // centres each font separately, which lifts the curly letters and makes 3x look like a power.
  const baseline = +(Number(y) + size * MIDDLE).toFixed(2);
  return `<text x="${x}" y="${baseline}" font-family="Inter,sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" stroke="#ffffff" stroke-width="3.2" paint-order="stroke" stroke-linejoin="round" ${extra}>${label}</text>`;
}

function degToRad(deg) {
  return (deg * Math.PI) / 180;
}

function parallelArrow(x, y) {
  return `<polyline points="${x - 3.5},${y - 3} ${x + 1.5},${y} ${x - 3.5},${y + 3}" fill="none" stroke="${STROKE}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`;
}

/* =========================================
   VQ001: Area Archetypes
   ========================================= */
function rectSvg({ x, y, w, h, bottomLabel, bottomX, bottomY, leftLabel, leftX, leftY, fontSize = 13 }) {
  return wrapSvg(`
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${FILL}" stroke="${STROKE}" stroke-width="2.1"/>
    <text x="${bottomX}" y="${bottomY}" font-size="${fontSize}" text-anchor="middle" ${TXT}>${bottomLabel}</text>
    <text x="${leftX}" y="${leftY}" font-size="${fontSize}" text-anchor="middle" ${TXT}>${leftLabel}</text>
  `);
}

function rightTriSvg({ pts, cornerX, cornerY, bottomLabel, bottomX, bottomY, leftLabel, leftX, leftY }) {
  return wrapSvg(`
    <polygon points="${pts}" fill="${FILL}" stroke="${STROKE}" stroke-width="2.1" stroke-linejoin="round"/>
    <polyline points="${cornerX},${cornerY - 9} ${cornerX + 9},${cornerY - 9} ${cornerX + 9},${cornerY}" fill="none" stroke="${STROKE}" stroke-width="1.4"/>
    <text x="${bottomX}" y="${bottomY}" font-size="13" text-anchor="middle" ${TXT}>${bottomLabel}</text>
    <text x="${leftX}" y="${leftY}" font-size="13" text-anchor="middle" ${TXT}>${leftLabel}</text>
  `);
}

function triHeightSvg({ pts, apexX, apexY, baseY, baseLabel, heightLabel, heightX, heightY }) {
  return wrapSvg(`
    <polygon points="${pts}" fill="${FILL}" stroke="${STROKE}" stroke-width="2.1" stroke-linejoin="round"/>
    <line x1="${apexX}" y1="${apexY}" x2="${apexX}" y2="${baseY}" stroke="${CRIMSON}" stroke-width="1.7" stroke-dasharray="3.5 2.5"/>
    <polyline points="${apexX - 8},${baseY} ${apexX - 8},${baseY - 8} ${apexX},${baseY - 8}" fill="none" stroke="${CRIMSON}" stroke-width="1.3"/>
    <text x="60" y="90" font-size="13" text-anchor="middle" ${TXT}>${baseLabel}</text>
    <text x="${heightX}" y="${heightY}" font-size="12.5" text-anchor="end" fill="#be123c" font-family="Inter,sans-serif" font-weight="800">${heightLabel}</text>
  `);
}

function parallelogramSvg({
  pts, hx, topY, baseY, baseLabel, baseX, baseYPos,
  heightLabel, heightX, heightY, slantLabel = null, slantX = 23, slantY = 48
}) {
  const baseSize = slantLabel ? 12.5 : 13;
  const slantHtml = slantLabel
    ? `<text x="${slantX}" y="${slantY}" font-size="12.5" text-anchor="end" ${TXT}>${slantLabel}</text>`
    : '';
  return wrapSvg(`
    <polygon points="${pts}" fill="${FILL_BLUE}" stroke="${STROKE}" stroke-width="2.1" stroke-linejoin="round"/>
    <line x1="${hx}" y1="${topY}" x2="${hx}" y2="${baseY}" stroke="${CRIMSON}" stroke-width="1.7" stroke-dasharray="3.5 2.5"/>
    <polyline points="${hx},${baseY - 8} ${hx + 8},${baseY - 8} ${hx + 8},${baseY}" fill="none" stroke="${CRIMSON}" stroke-width="1.3"/>
    <text x="${baseX}" y="${baseYPos}" font-size="${baseSize}" text-anchor="middle" ${TXT}>${baseLabel}</text>
    <text x="${heightX}" y="${heightY}" font-size="12.5" fill="#be123c" font-family="Inter,sans-serif" font-weight="800">${heightLabel}</text>
    ${slantHtml}
  `);
}

function trapeziumBasicSvg({ pts, hx, topY, baseY, topLabel, topYPos, bottomLabel, heightLabel, heightX, heightY }) {
  return wrapSvg(`
    <polygon points="${pts}" fill="${FILL_BLUE}" stroke="${STROKE}" stroke-width="2.1" stroke-linejoin="round"/>
    <line x1="${hx}" y1="${topY}" x2="${hx}" y2="${baseY}" stroke="${CRIMSON}" stroke-width="1.7" stroke-dasharray="3.5 2.5"/>
    <polyline points="${hx},${baseY - 8} ${hx + 8},${baseY - 8} ${hx + 8},${baseY}" fill="none" stroke="${CRIMSON}" stroke-width="1.3"/>
    <text x="60" y="${topYPos}" font-size="12.5" text-anchor="middle" ${TXT}>${topLabel}</text>
    <text x="60" y="90" font-size="12.5" text-anchor="middle" ${TXT}>${bottomLabel}</text>
    <text x="${heightX}" y="${heightY}" font-size="12.5" fill="#be123c" font-family="Inter,sans-serif" font-weight="800">${heightLabel}</text>
  `);
}

function lShapeSvg({ pts, bottomLabel, leftLabel, leftY, topLabel, topY, rightLabel, rightY }) {
  return wrapSvg(`
    <polygon points="${pts}" fill="${FILL}" stroke="${STROKE}" stroke-width="2.1" stroke-linejoin="round"/>
    <text x="60" y="92" font-size="12" text-anchor="middle" ${TXT}>${bottomLabel}</text>
    <text x="19" y="${leftY}" font-size="12" text-anchor="middle" ${TXT}>${leftLabel}</text>
    <text x="44" y="${topY}" font-size="11.5" text-anchor="middle" ${TXT}>${topLabel}</text>
    <text x="100" y="${rightY}" font-size="11.5" text-anchor="middle" ${TXT}>${rightLabel}</text>
  `);
}

function isoscelesPythagSvg({ pts, tickL, tickR, baseLabel, sideLabel, sideY }) {
  return wrapSvg(`
    <polygon points="${pts}" fill="${FILL}" stroke="${STROKE}" stroke-width="2.1" stroke-linejoin="round"/>
    <line x1="${tickL[0]}" y1="${tickL[1]}" x2="${tickL[2]}" y2="${tickL[3]}" stroke="${STROKE}" stroke-width="1.7"/>
    <line x1="${tickR[0]}" y1="${tickR[1]}" x2="${tickR[2]}" y2="${tickR[3]}" stroke="${STROKE}" stroke-width="1.7"/>
    <text x="60" y="91" font-size="13" text-anchor="middle" ${TXT}>${baseLabel}</text>
    <text x="33" y="${sideY}" font-size="13" text-anchor="end" ${TXT}>${sideLabel}</text>
    <text x="87" y="${sideY}" font-size="13" text-anchor="start" ${TXT}>${sideLabel}</text>
  `);
}

function trigTriAcuteSvg({ baseLabel, sideLabel, angleLabel = '30°' }) {
  return wrapSvg(`
    <polygon points="16,74 104,74 74,36" fill="${FILL}" stroke="${STROKE}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M 33 74 A 17 17 0 0 0 30 64" fill="none" stroke="${CRIMSON}" stroke-width="1.7"/>
    <text x="60" y="90" font-size="13" text-anchor="middle" ${TXT}>${baseLabel}</text>
    <text x="41" y="50" font-size="13" text-anchor="end" ${TXT}>${sideLabel}</text>
    <text x="38" y="70" font-size="10" fill="#be123c" font-family="Inter,sans-serif" font-weight="800">${angleLabel}</text>
  `);
}

function houseCompoundSvg({ baseLabel, wallLabel, roofLabel }) {
  return wrapSvg(`
    <polygon points="28,76 92,76 92,46 60,18 28,46" fill="${FILL_BLUE}" stroke="${STROKE}" stroke-width="2.1" stroke-linejoin="round"/>
    <line x1="28" y1="46" x2="92" y2="46" stroke="${STROKE}" stroke-width="1.4" stroke-dasharray="3 2.5"/>
    <line x1="60" y1="18" x2="60" y2="46" stroke="${CRIMSON}" stroke-width="1.6" stroke-dasharray="3 2.5"/>
    <polyline points="60,39 67,39 67,46" fill="none" stroke="${CRIMSON}" stroke-width="1.2"/>
    <text x="60" y="91" font-size="12.5" text-anchor="middle" ${TXT}>${baseLabel}</text>
    <text x="19" y="65" font-size="12.5" text-anchor="middle" ${TXT}>${wallLabel}</text>
    <text x="67" y="35" font-size="12" fill="#be123c" font-family="Inter,sans-serif" font-weight="800">${roofLabel}</text>
  `);
}

function rightTrapPythagSvg({ topLabel, bottomLabel, slantLabel }) {
  return wrapSvg(`
    <polygon points="24,22 60,22 96,72 24,72" fill="${FILL}" stroke="${STROKE}" stroke-width="2.1" stroke-linejoin="round"/>
    <polyline points="24,31 33,31 33,22" fill="none" stroke="${STROKE}" stroke-width="1.4"/>
    <polyline points="24,63 33,63 33,72" fill="none" stroke="${STROKE}" stroke-width="1.4"/>
    ${parallelArrow(44, 22)}
    ${parallelArrow(60, 72)}
    <text x="42" y="15" font-size="12.5" text-anchor="middle" ${TXT}>${topLabel}</text>
    <text x="60" y="88" font-size="12.5" text-anchor="middle" ${TXT}>${bottomLabel}</text>
    <text x="86" y="45" font-size="12.5" text-anchor="start" ${TXT}>${slantLabel}</text>
  `);
}

function compoundTShapeSvg({ W, t, L, R, H }) {
  return wrapSvg(`
    <polygon points="18,22 90,22 90,38 58,38 58,82 34,82 34,38 18,38" fill="rgba(37, 99, 235, 0.14)" stroke="${STROKE}" stroke-width="2" stroke-linejoin="round"/>
    <line x1="90" y1="22" x2="97" y2="22" stroke="#94a3b8" stroke-width="1" stroke-dasharray="2.2 2"/>
    <line x1="58" y1="82" x2="97" y2="82" stroke="#94a3b8" stroke-width="1" stroke-dasharray="2.2 2"/>
    <line x1="100" y1="22" x2="100" y2="82" stroke="${STROKE}" stroke-width="1.4"/>
    <line x1="97" y1="22" x2="103" y2="22" stroke="${STROKE}" stroke-width="1.4"/>
    <line x1="97" y1="82" x2="103" y2="82" stroke="${STROKE}" stroke-width="1.4"/>
    <text x="54" y="15" font-size="12" text-anchor="middle" ${TXT}>${W}</text>
    <text x="10" y="34" font-size="12" text-anchor="middle" ${TXT}>${t}</text>
    <text x="25" y="51" font-size="12" text-anchor="middle" ${TXT}>${L}</text>
    <text x="74" y="51" font-size="12" text-anchor="middle" ${TXT}>${R}</text>
    <text x="110" y="55" font-size="12" text-anchor="middle" ${TXT}>${H}</text>
  `);
}

function obtuse150TriSvg({ leftLabel, rightLabel, angleLabel = '150°' }) {
  return wrapSvg(`
    <polygon points="13.4,44.9 54,34 106.2,48.0" fill="${FILL}" stroke="${STROKE}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M 62.7 36.3 A 9 9 0 0 1 45.3 36.3" fill="none" stroke="${CRIMSON}" stroke-width="1.7"/>
    <text x="54" y="64" font-size="10.5" text-anchor="middle" fill="#be123c" font-family="Inter,sans-serif" font-weight="800">${angleLabel}</text>
    <text x="31" y="31" font-size="12.5" text-anchor="middle" ${TXT}>${leftLabel}</text>
    <text x="82" y="33" font-size="12.5" text-anchor="middle" ${TXT}>${rightLabel}</text>
  `);
}

/* =========================================
   VQ002: Gradient Archetypes
   ========================================= */
function graphAxes(ox, oy, { grid = true, step = 12, xLbl = 'x', yLbl = 'y' } = {}) {
  let g = '';
  if (grid) {
    g += '<g stroke="#e6e7ee" stroke-width="0.8">';
    for (let x = ox % step; x <= 114; x += step) {
      if (Math.abs(x - ox) > 1) g += `<line x1="${x.toFixed(1)}" y1="6" x2="${x.toFixed(1)}" y2="90"/>`;
    }
    for (let y = oy % step; y <= 90; y += step) {
      if (Math.abs(y - oy) > 1) g += `<line x1="8" y1="${y.toFixed(1)}" x2="114" y2="${y.toFixed(1)}"/>`;
    }
    g += '</g>';
  }
  g += `<g stroke="#94a3b8" stroke-width="1.35" stroke-linecap="round">
    <line x1="8" y1="${oy}" x2="114" y2="${oy}"/>
    <polyline points="110,${oy - 2.8} 114,${oy} 110,${oy + 2.8}" fill="none"/>
    <line x1="${ox}" y1="90" x2="${ox}" y2="6"/>
    <polyline points="${ox - 2.8},10 ${ox},6 ${ox + 2.8},10" fill="none"/>
  </g>`;
  if (xLbl) g += `<text x="114" y="${oy - 4}" font-family="KaTeX_Math,serif" font-size="10" font-style="italic" font-weight="700" fill="#64748b" text-anchor="end">${xLbl}</text>`;
  if (yLbl) g += `<text x="${ox + 5}" y="12" font-family="KaTeX_Math,serif" font-size="10" font-style="italic" font-weight="700" fill="#64748b">${yLbl}</text>`;
  return g;
}

function unitGridLineSvg({ ox, oy, step = 13, x1, y1, x2, y2, xTicks = [], yTicks = [] }) {
  const px = (x) => (ox + x * step).toFixed(1);
  const py = (y) => (oy - y * step).toFixed(1);
  let ticks = '';
  for (const tx of xTicks) {
    ticks += `<text x="${px(tx)}" y="${(oy + 9.5).toFixed(1)}" font-size="8.2" text-anchor="middle" ${TXT}>${tx < 0 ? '−' + Math.abs(tx) : tx}</text>`;
  }
  for (const ty of yTicks) {
    ticks += `<text x="${(ox - 4).toFixed(1)}" y="${(oy - ty * step + 3).toFixed(1)}" font-size="8.2" text-anchor="end" ${TXT}>${ty < 0 ? '−' + Math.abs(ty) : ty}</text>`;
  }
  return wrapSvg(`
    ${graphAxes(ox, oy, { grid: true, step })}
    ${ticks}
    <line x1="${px(x1)}" y1="${py(y1)}" x2="${px(x2)}" y2="${py(y2)}" stroke="${CRIMSON}" stroke-width="2.5" stroke-linecap="round"/>
  `);
}

function rampTriSvg({ rise, run, uphill = true }) {
  if (uphill) {
    return wrapSvg(`
      <polygon points="22,74 94,74 94,24" fill="${FILL_BLUE}" stroke="${STROKE}" stroke-width="1.8" stroke-linejoin="round"/>
      <polyline points="85,74 85,65 94,65" fill="none" stroke="${STROKE}" stroke-width="1.35"/>
      <line x1="22" y1="74" x2="94" y2="24" stroke="${CRIMSON}" stroke-width="2.8" stroke-linecap="round"/>
      <text x="58" y="89" font-size="12.5" text-anchor="middle" ${TXT}>${run}</text>
      <text x="103" y="53" font-size="12.5" text-anchor="start" ${TXT}>${rise}</text>
    `);
  }
  return wrapSvg(`
    <polygon points="26,24 26,74 98,74" fill="${FILL_BLUE}" stroke="${STROKE}" stroke-width="1.8" stroke-linejoin="round"/>
    <polyline points="26,65 35,65 35,74" fill="none" stroke="${STROKE}" stroke-width="1.35"/>
    <line x1="26" y1="24" x2="98" y2="74" stroke="${CRIMSON}" stroke-width="2.8" stroke-linecap="round"/>
    <text x="62" y="89" font-size="12.5" text-anchor="middle" ${TXT}>${run}</text>
    <text x="18" y="53" font-size="12.5" text-anchor="end" ${TXT}>${rise}</text>
  `);
}

function compoundRampSvg({ base, ledge, rise }) {
  return wrapSvg(`
    <polygon points="18,76 96,76 96,22 48,76" fill="${FILL_BLUE}" stroke="${STROKE}" stroke-width="1.8" stroke-linejoin="round"/>
    <line x1="18" y1="76" x2="48" y2="76" stroke="${STROKE}" stroke-width="2.3" stroke-linecap="round"/>
    <line x1="18" y1="72" x2="18" y2="80" stroke="${STROKE}" stroke-width="1.4"/>
    <line x1="48" y1="72" x2="48" y2="80" stroke="${STROKE}" stroke-width="1.4"/>
    <polyline points="87,76 87,67 96,67" fill="none" stroke="${STROKE}" stroke-width="1.35"/>
    <line x1="48" y1="76" x2="96" y2="22" stroke="${CRIMSON}" stroke-width="2.8" stroke-linecap="round"/>
    <text x="33" y="68" font-size="11.5" text-anchor="middle" ${TXT}>${ledge}</text>
    <line x1="18" y1="84" x2="96" y2="84" stroke="#64748b" stroke-width="1.15"/>
    <line x1="18" y1="81" x2="18" y2="87" stroke="#64748b" stroke-width="1.15"/>
    <line x1="96" y1="81" x2="96" y2="87" stroke="#64748b" stroke-width="1.15"/>
    ${haloText(57, 84, String(base), { size: 11.5 })}
    <text x="104" y="52" font-size="12.5" text-anchor="start" ${TXT}>${rise}</text>
  `);
}

function interceptsSvg({ xInt, yInt }) {
  const ox = 60, oy = 48;
  const sx = 11, sy = 7.5;
  const ix = ox + xInt * sx;
  const iy = oy - yInt * sy;
  const dx = ix - ox, dy = oy - iy;
  const lx1 = (ox - dx * 0.45).toFixed(1), ly1 = (iy - dy * 0.45).toFixed(1);
  const lx2 = (ix + dx * 0.45).toFixed(1), ly2 = (oy + dy * 0.45).toFixed(1);
  const xLbl = xInt < 0 ? `−${Math.abs(xInt)}` : `${xInt}`;
  const yLbl = yInt < 0 ? `−${Math.abs(yInt)}` : `${yInt}`;
  const xLblY = yInt > 0 ? oy + 12 : oy - 7;
  const yLblX = xInt < 0 ? ox + 10 : ox - 10;
  return wrapSvg(`
    ${graphAxes(ox, oy, { grid: false })}
    <line x1="${lx1}" y1="${ly1}" x2="${lx2}" y2="${ly2}" stroke="${CRIMSON}" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="${ix.toFixed(1)}" cy="${oy}" r="3.1" fill="${CRIMSON}"/>
    <circle cx="${ox}" cy="${iy.toFixed(1)}" r="3.1" fill="${CRIMSON}"/>
    ${haloText(ix.toFixed(1), xLblY, xLbl, { size: 10.5 })}
    ${haloText(yLblX, iy.toFixed(1), yLbl, { size: 10.5 })}
  `);
}

function xyTableSvg({ xs, ys }) {
  const n = xs.length;
  const x0 = 10, y0 = 24, w = 100, h = 48;
  const labelW = 22;
  const colW = (w - labelW) / n;
  let lines = '';
  let texts = '';
  for (let i = 0; i < n; i++) {
    const cx = x0 + labelW + i * colW;
    lines += `<line x1="${cx.toFixed(1)}" y1="${y0}" x2="${cx.toFixed(1)}" y2="${y0 + h}" stroke="${STROKE}" stroke-width="1.3"/>`;
    const mid = (cx + colW / 2).toFixed(1);
    texts += `<text x="${mid}" y="${y0 + 16}" font-size="11" text-anchor="middle" ${TXT}>${xs[i]}</text>`;
    texts += `<text x="${mid}" y="${y0 + 40}" font-size="11" text-anchor="middle" ${TXT}>${ys[i]}</text>`;
  }
  return wrapSvg(`
    <rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="7" fill="#ffffff" stroke="${STROKE}" stroke-width="1.9"/>
    <path d="M ${x0 + 7} ${y0} L ${x0 + labelW} ${y0} L ${x0 + labelW} ${y0 + h} L ${x0 + 7} ${y0 + h} Q ${x0} ${y0 + h} ${x0} ${y0 + h - 7} L ${x0} ${y0 + 7} Q ${x0} ${y0} ${x0 + 7} ${y0} Z" fill="rgba(220, 20, 60, 0.14)"/>
    <line x1="${x0}" y1="${y0 + 24}" x2="${x0 + w}" y2="${y0 + 24}" stroke="${STROKE}" stroke-width="1.5"/>
    ${lines}
    <text x="${x0 + labelW / 2}" y="${y0 + 16}" font-family="KaTeX_Math,serif" font-size="14" font-style="italic" font-weight="800" fill="#be123c" text-anchor="middle">x</text>
    <text x="${x0 + labelW / 2}" y="${y0 + 40}" font-family="KaTeX_Math,serif" font-size="14" font-style="italic" font-weight="800" fill="#be123c" text-anchor="middle">y</text>
    ${texts}
  `);
}

function twoPtsSvg({ ox, oy, p1, p2, lbl1, lbl2, off1 = [0, 12], off2 = [0, -10] }) {
  const dx = p2[0] - p1[0], dy = p2[1] - p1[1];
  const x1 = (p1[0] - dx * 0.28).toFixed(1), y1 = (p1[1] - dy * 0.28).toFixed(1);
  const x2 = (p2[0] + dx * 0.28).toFixed(1), y2 = (p2[1] + dy * 0.28).toFixed(1);
  return wrapSvg(`
    ${graphAxes(ox, oy, { grid: false })}
    <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${CRIMSON}" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="${p1[0]}" cy="${p1[1]}" r="3.1" fill="${CRIMSON}"/>
    <circle cx="${p2[0]}" cy="${p2[1]}" r="3.1" fill="${CRIMSON}"/>
    ${haloText(p1[0] + off1[0], p1[1] + off1[1], lbl1, { size: 9.4 })}
    ${haloText(p2[0] + off2[0], p2[1] + off2[1], lbl2, { size: 9.4 })}
  `);
}

function scaledAxesSvg({ xTicks, yTicks, startGrid = [0, 0], endGrid = [2, 2], step = 20 }) {
  const ox = 28, oy = 76;
  const sx = (gx) => (ox + gx * step).toFixed(1);
  const sy = (gy) => (oy - gy * step).toFixed(1);
  let lbls = '';
  xTicks.forEach((v, i) => {
    lbls += `<text x="${sx(i + 1)}" y="89" font-size="9" text-anchor="middle" ${TXT}>${v}</text>`;
  });
  yTicks.forEach((v, i) => {
    lbls += `<text x="23" y="${(oy - (i + 1) * step + 3.2).toFixed(1)}" font-size="9" text-anchor="end" ${TXT}>${v}</text>`;
  });
  return wrapSvg(`
    ${graphAxes(ox, oy, { grid: true, step })}
    <line x1="${sx(startGrid[0])}" y1="${sy(startGrid[1])}" x2="${sx(endGrid[0])}" y2="${sy(endGrid[1])}" stroke="${CRIMSON}" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="${sx(startGrid[0])}" cy="${sy(startGrid[1])}" r="2.8" fill="${CRIMSON}"/>
    <circle cx="${sx(endGrid[0])}" cy="${sy(endGrid[1])}" r="3" fill="${CRIMSON}"/>
    ${lbls}
  `);
}

function distTimeSvg({ p1, p2 }) {
  const ox = 24, oy = 78;
  const x1 = 42, y1 = 62, x2 = 90, y2 = 24;
  return wrapSvg(`
    ${graphAxes(ox, oy, { grid: false, xLbl: 't', yLbl: 'd' })}
    <g stroke="#94a3b8" stroke-width="1.1" stroke-dasharray="2.5 2">
      <line x1="${x1}" y1="${y1}" x2="${x1}" y2="${oy}"/>
      <line x1="${x1}" y1="${y1}" x2="${ox}" y2="${y1}"/>
      <line x1="${x2}" y1="${y2}" x2="${x2}" y2="${oy}"/>
      <line x1="${x2}" y1="${y2}" x2="${ox}" y2="${y2}"/>
    </g>
    <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${CRIMSON}" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="${x1}" cy="${y1}" r="3" fill="${CRIMSON}"/>
    <circle cx="${x2}" cy="${y2}" r="3" fill="${CRIMSON}"/>
    <text x="${x1}" y="90" font-size="9.5" text-anchor="middle" ${TXT}>${p1[0]}</text>
    <text x="${x2}" y="90" font-size="9.5" text-anchor="middle" ${TXT}>${p2[0]}</text>
    <text x="19" y="${y1 + 3.5}" font-size="9.5" text-anchor="end" ${TXT}>${p1[1]}</text>
    <text x="19" y="${y2 + 3.5}" font-size="9.5" text-anchor="end" ${TXT}>${p2[1]}</text>
  `);
}

function parallelLineSvg({ xInt, yInt }) {
  const ox = 58, oy = 52;
  const sx = 9.5, sy = 5.5;
  const ax = ox + xInt * sx, ay = oy;
  const bx = ox, by = oy - yInt * sy;
  const dx = bx - ax, dy = by - ay;
  const len = Math.hypot(dx, dy);
  const ux = dx / len, uy = dy / len;
  let nx = -uy, ny = ux;
  if (ny < 0) { nx = -nx; ny = -ny; }
  const off = 26;
  const d1x = ax - 12 * ux, d1y = ay - 12 * uy;
  const d2x = bx + 12 * ux, d2y = by + 12 * uy;
  const r1x = d1x + off * nx, r1y = d1y + off * ny;
  const r2x = d2x + off * nx, r2y = d2y + off * ny;

  const chevrons = (mx, my, color) => {
    const ang = (Math.atan2(uy, ux) * 180) / Math.PI;
    return `<g transform="translate(${mx.toFixed(1)},${my.toFixed(1)}) rotate(${ang.toFixed(1)})" fill="none" stroke="${color}" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round">
      <polyline points="-4.5,-3 -1.5,0 -4.5,3"/>
      <polyline points="-0.5,-3 2.5,0 -0.5,3"/>
    </g>`;
  };

  const dmx = (ax + bx) / 2, dmy = (ay + by) / 2;
  const rmx = dmx + off * nx, rmy = dmy + off * ny;
  const fmt = (v) => (v < 0 ? `−${Math.abs(v)}` : `${v}`);
  const xLblY = oy + 12;
  const yLblX = xInt < 0 ? ox + 10 : ox - 10;

  return wrapSvg(`
    ${graphAxes(ox, oy, { grid: false })}
    <line x1="${d1x.toFixed(1)}" y1="${d1y.toFixed(1)}" x2="${d2x.toFixed(1)}" y2="${d2y.toFixed(1)}" stroke="${HELPER}" stroke-width="1.8" stroke-dasharray="4 2.5"/>
    <line x1="${r1x.toFixed(1)}" y1="${r1y.toFixed(1)}" x2="${r2x.toFixed(1)}" y2="${r2y.toFixed(1)}" stroke="${CRIMSON}" stroke-width="2.5" stroke-linecap="round"/>
    ${chevrons(dmx, dmy, HELPER)}
    ${chevrons(rmx, rmy, CRIMSON)}
    <circle cx="${ax.toFixed(1)}" cy="${ay}" r="2.7" fill="${HELPER}"/>
    <circle cx="${bx}" cy="${by.toFixed(1)}" r="2.7" fill="${HELPER}"/>
    ${haloText(ax.toFixed(1), xLblY, fmt(xInt), { size: 9.8, fill: '#334155' })}
    ${haloText(yLblX, by.toFixed(1), fmt(yInt), { size: 9.8, fill: '#334155' })}
  `);
}

function circleTangentSvg({ px, py, ptLabel }) {
  const ox = 56, oy = 48, R = 25;
  const len = Math.hypot(px, py);
  const ux = px / len, uy = -py / len;
  const tx = ox + R * ux, ty = oy + R * uy;
  const vx = -uy, vy = ux;
  const t1x = (tx - 30 * vx).toFixed(1), t1y = (ty - 30 * vy).toFixed(1);
  const t2x = (tx + 30 * vx).toFixed(1), t2y = (ty + 30 * vy).toFixed(1);
  const b = 5.5;
  const pA = `${(tx - b * ux).toFixed(1)},${(ty - b * uy).toFixed(1)}`;
  const pB = `${(tx - b * ux + b * vx).toFixed(1)},${(ty - b * uy + b * vy).toFixed(1)}`;
  const pC = `${(tx + b * vx).toFixed(1)},${(ty + b * vy).toFixed(1)}`;
  const lx = (ox + (R + 17) * ux).toFixed(1);
  const ly = (oy + (R + 14) * uy).toFixed(1);

  return wrapSvg(`
    ${graphAxes(ox, oy, { grid: false })}
    <circle cx="${ox}" cy="${oy}" r="${R}" fill="rgba(37, 99, 235, 0.05)" stroke="${STROKE}" stroke-width="1.8"/>
    <line x1="${ox}" y1="${oy}" x2="${tx.toFixed(1)}" y2="${ty.toFixed(1)}" stroke="${HELPER}" stroke-width="1.5" stroke-dasharray="3.2 2.2"/>
    <polyline points="${pA} ${pB} ${pC}" fill="none" stroke="${STROKE}" stroke-width="1.25"/>
    <line x1="${t1x}" y1="${t1y}" x2="${t2x}" y2="${t2y}" stroke="${CRIMSON}" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="3.1" fill="${CRIMSON}"/>
    ${haloText(lx, ly, ptLabel, { size: 9.4 })}
  `);
}

function perpInterceptsSvg({ xInt, yInt }) {
  const ox = 54, oy = 56, s = 10;
  const ax = ox + xInt * s, ay = oy;
  const bx = ox, by = oy - yInt * s;
  const mx = (ax + bx) / 2, my = (ay + by) / 2;
  const dx = ax - bx, dy = ay - by;
  const len = Math.hypot(dx, dy);
  const ux = dx / len, uy = dy / len;
  const vx = -uy, vy = ux;
  const d1x = (bx - 12 * ux).toFixed(1), d1y = (by - 12 * uy).toFixed(1);
  const d2x = (ax + 12 * ux).toFixed(1), d2y = (ay + 12 * uy).toFixed(1);
  const r1x = (mx - 32 * vx).toFixed(1), r1y = (my - 32 * vy).toFixed(1);
  const r2x = (mx + 32 * vx).toFixed(1), r2y = (my + 32 * vy).toFixed(1);
  const b = 6.5;
  const pA = `${(mx + b * ux).toFixed(1)},${(my + b * uy).toFixed(1)}`;
  const pB = `${(mx + b * ux + b * vx).toFixed(1)},${(my + b * uy + b * vy).toFixed(1)}`;
  const pC = `${(mx + b * vx).toFixed(1)},${(my + b * vy).toFixed(1)}`;
  const fmt = (v) => (v < 0 ? `−${Math.abs(v)}` : `${v}`);

  return wrapSvg(`
    ${graphAxes(ox, oy, { grid: false })}
    <line x1="${d1x}" y1="${d1y}" x2="${d2x}" y2="${d2y}" stroke="${HELPER}" stroke-width="1.8" stroke-dasharray="4 2.5"/>
    <polyline points="${pA} ${pB} ${pC}" fill="none" stroke="${STROKE}" stroke-width="1.3"/>
    <line x1="${r1x}" y1="${r1y}" x2="${r2x}" y2="${r2y}" stroke="${CRIMSON}" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="${ax.toFixed(1)}" cy="${ay}" r="2.6" fill="${HELPER}"/>
    <circle cx="${bx}" cy="${by.toFixed(1)}" r="2.6" fill="${HELPER}"/>
    ${haloText(ax.toFixed(1), oy + 11.5, fmt(xInt), { size: 9.8, fill: '#334155' })}
    ${haloText(xInt > 0 ? ox - 10 : ox + 10, by.toFixed(1), fmt(yInt), { size: 9.8, fill: '#334155' })}
  `);
}

/* =========================================
   VQ003: Symmetry Archetypes
   ========================================= */
function symRectSvg({ x, y, w, h }) {
  return wrapSvg(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${FILL_NEUTRAL}" stroke="${STROKE}" stroke-width="2.2"/>`);
}

function symEllipseSvg({ cx, cy, rx, ry }) {
  return wrapSvg(`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${FILL_NEUTRAL}" stroke="${STROKE}" stroke-width="2.2"/>`);
}

function symPolygonSvg({ pts, strokeWidth = 2.2 }) {
  return wrapSvg(`<polygon points="${pts}" fill="${FILL_NEUTRAL}" stroke="${STROKE}" stroke-width="${strokeWidth}" stroke-linejoin="round"/>`);
}

function dominoPipsSvg({ pips }) {
  const circles = pips.map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="5.2" fill="${CRIMSON}"/>`).join('');
  return wrapSvg(`
    <rect x="20" y="24" width="80" height="48" rx="9" fill="#ffffff" stroke="${STROKE}" stroke-width="2.1"/>
    ${circles}
  `);
}

function cardPipsSvg({ pips }) {
  const circles = pips.map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="4.6" fill="${CRIMSON}"/>`).join('');
  return wrapSvg(`
    <rect x="18" y="18" width="84" height="60" rx="9" fill="#ffffff" stroke="${STROKE}" stroke-width="2.1"/>
    ${circles}
  `);
}

function hexHighlightSidesSvg({ sides }) {
  const lines = sides
    .map(([x1, y1, x2, y2]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${CRIMSON}" stroke-width="5" stroke-linecap="round"/>`)
    .join('');
  return wrapSvg(`
    <polygon points="94,48 77,77.4 43,77.4 26,48 43,18.6 77,18.6" fill="${FILL_NEUTRAL}" stroke="${STROKE}" stroke-width="1.8" stroke-linejoin="round"/>
    ${lines}
  `);
}

function interlockLSvg({ second = 'M 96,76 H 42 V 62 H 82 V 34 H 96 Z' } = {}) {
  return wrapSvg(`
    <path d="M 24,20 H 78 V 34 H 38 V 62 H 24 Z" fill="${FILL_STRONG}" stroke="${STROKE}" stroke-width="1.9" stroke-linejoin="round"/>
    <path d="${second}" fill="${FILL_STRONG}" stroke="${STROKE}" stroke-width="1.9" stroke-linejoin="round"/>
  `);
}

function gridNxNSvg({ n, shaded, fillCol = FILL_STRONG }) {
  const resolvedFill = fillCol === 'red' ? RED_FILL : fillCol;
  const size = 66;
  const cell = size / n;
  const x0 = 27;
  const y0 = 15;
  const set = new Set(shaded.map(([r, c]) => `${r},${c}`));
  let out = `<rect x="${x0}" y="${y0}" width="${size}" height="${size}" fill="#ffffff" stroke="${STROKE}" stroke-width="2"/>`;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (set.has(`${r},${c}`)) {
        out += `<rect x="${(x0 + c * cell).toFixed(2)}" y="${(y0 + r * cell).toFixed(2)}" width="${cell.toFixed(2)}" height="${cell.toFixed(2)}" fill="${resolvedFill}"/>`;
      }
    }
  }
  for (let i = 1; i < n; i++) {
    const p = i * cell;
    out += `<line x1="${(x0 + p).toFixed(2)}" y1="${y0}" x2="${(x0 + p).toFixed(2)}" y2="${y0 + size}" stroke="${STROKE}" stroke-width="1.25"/>`;
    out += `<line x1="${x0}" y1="${(y0 + p).toFixed(2)}" x2="${x0 + size}" y2="${(y0 + p).toFixed(2)}" stroke="${STROKE}" stroke-width="1.25"/>`;
  }
  out += `<rect x="${x0}" y="${y0}" width="${size}" height="${size}" fill="none" stroke="${STROKE}" stroke-width="2"/>`;
  return wrapSvg(out);
}

function hexTri12Svg({ shaded }) {
  const cx = 60, cy = 48, R = 36;
  const set = new Set(shaded);
  let out = '';
  for (let i = 0; i < 6; i++) {
    const a0 = degToRad(-90 + i * 60);
    const a1 = degToRad(-90 + (i + 1) * 60);
    const v0 = [cx + R * Math.cos(a0), cy + R * Math.sin(a0)];
    const v1 = [cx + R * Math.cos(a1), cy + R * Math.sin(a1)];
    const mid = [(v0[0] + v1[0]) / 2, (v0[1] + v1[1]) / 2];
    const tA = `${cx},${cy} ${v0[0].toFixed(1)},${v0[1].toFixed(1)} ${mid[0].toFixed(1)},${mid[1].toFixed(1)}`;
    const tB = `${cx},${cy} ${mid[0].toFixed(1)},${mid[1].toFixed(1)} ${v1[0].toFixed(1)},${v1[1].toFixed(1)}`;
    out += `<polygon points="${tA}" fill="${set.has(2 * i) ? FILL_STRONG : '#ffffff'}" stroke="${STROKE}" stroke-width="1.4" stroke-linejoin="round"/>`;
    out += `<polygon points="${tB}" fill="${set.has(2 * i + 1) ? FILL_STRONG : '#ffffff'}" stroke="${STROKE}" stroke-width="1.4" stroke-linejoin="round"/>`;
  }
  return wrapSvg(out);
}

function hexMosaic7Svg({ shaded }) {
  const cx = 60, cy = 48, R = 14.5;
  const dist = R * Math.sqrt(3);
  const set = new Set(shaded);

  const hexPts = (hx, hy) => {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = degToRad(i * 60);
      pts.push(`${(hx + R * Math.cos(a)).toFixed(1)},${(hy + R * Math.sin(a)).toFixed(1)}`);
    }
    return pts.join(' ');
  };

  let out = `<polygon points="${hexPts(cx, cy)}" fill="#ffffff" stroke="${STROKE}" stroke-width="1.65" stroke-linejoin="round"/>`;
  for (let i = 0; i < 6; i++) {
    const a = degToRad(-90 + i * 60);
    const hx = cx + dist * Math.cos(a);
    const hy = cy + dist * Math.sin(a);
    out += `<polygon points="${hexPts(hx, hy)}" fill="${set.has(i) ? FILL_STRONG : '#ffffff'}" stroke="${STROKE}" stroke-width="1.65" stroke-linejoin="round"/>`;
  }
  return wrapSvg(out);
}

function chiralClasp3Svg() {
  const arm = `<path d="M 60,48 L 60,18 L 78,18 L 78,28 L 68,28 L 68,48 Z" fill="${FILL_NEUTRAL}" stroke="${STROKE}" stroke-width="1.9" stroke-linejoin="round"/>`;
  return wrapSvg(`
    <g>${arm}</g>
    <g transform="rotate(120 60 48)">${arm}</g>
    <g transform="rotate(240 60 48)">${arm}</g>
    <circle cx="60" cy="48" r="6" fill="${FILL_NEUTRAL}" stroke="${STROKE}" stroke-width="1.9"/>
  `);
}

/* =========================================
   VQ004: Probability Archetypes
   ========================================= */
function sectorPath(cx, cy, r, startDeg, endDeg) {
  const s = degToRad(startDeg);
  const e = degToRad(endDeg);
  const x1 = (cx + r * Math.cos(s)).toFixed(2);
  const y1 = (cy + r * Math.sin(s)).toFixed(2);
  const x2 = (cx + r * Math.cos(e)).toFixed(2);
  const y2 = (cy + r * Math.sin(e)).toFixed(2);
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
}

function arcPath(cx, cy, r, startDeg, endDeg) {
  const s = degToRad(startDeg);
  const e = degToRad(endDeg);
  const x1 = (cx + r * Math.cos(s)).toFixed(2);
  const y1 = (cy + r * Math.sin(s)).toFixed(2);
  const x2 = (cx + r * Math.cos(e)).toFixed(2);
  const y2 = (cy + r * Math.sin(e)).toFixed(2);
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2}`;
}

function equalSpinnerSvg({ total, red }) {
  const cx = 60, cy = 48, r = 38;
  const step = 360 / total;
  const redSet = new Set(red);
  let paths = '';
  for (let i = 0; i < total; i++) {
    const a0 = -90 + i * step;
    const a1 = a0 + step;
    const fill = redSet.has(i) ? RED_FILL : GREY_FILL;
    paths += `<path d="${sectorPath(cx, cy, r, a0, a1)}" fill="${fill}" stroke="${PROB_STROKE}" stroke-width="${total >= 12 ? 1.3 : 1.6}"/>`;
  }
  return wrapSvg(`${paths}<circle cx="${cx}" cy="${cy}" r="2.6" fill="#111116"/>`);
}

function angleSpinnerSvg({ sectors }) {
  const cx = 60, cy = 48, r = 39;
  let cur = sectors[0]?.startDeg ?? -90;
  let slices = '';
  let arcs = '';
  let labels = '';

  for (const sec of sectors) {
    const next = cur + sec.deg;
    const mid = (cur + next) / 2;
    const fill = sec.isRed ? RED_FILL : GREY_FILL;
    slices += `<path d="${sectorPath(cx, cy, r, cur, next)}" fill="${fill}" stroke="${PROB_STROKE}" stroke-width="1.6"/>`;

    if (sec.label) {
      const arcR = sec.deg <= 55 ? 15 : 13;
      arcs += `<path d="${arcPath(cx, cy, arcR, cur + 3, next - 3)}" fill="none" stroke="${sec.isRed ? '#ffffff' : '#3f3f46'}" stroke-width="1.3"/>`;
      const lblR = sec.deg <= 55 ? 26.5 : 23.5;
      const lx = (cx + lblR * Math.cos(degToRad(mid))).toFixed(1);
      const ly = (cy + lblR * Math.sin(degToRad(mid))).toFixed(1);
      labels += haloText(lx, ly, sec.label, {
        size: sec.deg <= 55 ? 10.5 : 11.2,
        fill: sec.isRed ? '#b91c1c' : '#111116'
      });
    }
    cur = next;
  }

  return wrapSvg(`${slices}${arcs}${labels}<circle cx="${cx}" cy="${cy}" r="2.5" fill="#111116"/>`);
}

function counterBagSvg({ redCount, greyCount }) {
  const total = redCount + greyCount;
  const coords = {
    4: [[47, 42], [73, 42], [47, 66], [73, 66]],
    5: [[45, 40], [75, 40], [60, 53], [45, 67], [75, 67]],
    8: [[44, 38], [60, 38], [76, 38], [48, 53], [72, 53], [44, 68], [60, 68], [76, 68]],
    9: [[44, 38], [60, 38], [76, 38], [44, 53], [60, 53], [76, 53], [44, 68], [60, 68], [76, 68]]
  }[total] || [];

  const r = total >= 8 ? 5.6 : 7.2;
  let dots = '';
  coords.forEach(([x, y], idx) => {
    const isRed = idx < redCount;
    dots += `<circle cx="${x}" cy="${y}" r="${r}" fill="${isRed ? RED_FILL : '#d4d4d8'}" stroke="${isRed ? '#991b1b' : '#52525b'}" stroke-width="1.4"/>`;
  });

  return wrapSvg(`
    <path d="M 46 14 L 74 14 L 68 24 L 84 31 C 90 34 91 42 91 54 C 91 73 84 82 60 82 C 36 82 29 73 29 54 C 29 42 30 34 36 31 L 52 24 Z"
          fill="${GREY_FILL}" stroke="${PROB_STROKE}" stroke-width="1.7" stroke-linejoin="round"/>
    <line x1="48" y1="24" x2="72" y2="24" stroke="${PROB_STROKE}" stroke-width="1.5"/>
    ${dots}
  `);
}

function midpointTriSvg({ redCount }) {
  const tris = [
    { pts: '40,47 80,47 60,82', isRed: redCount >= 1 },
    { pts: '60,12 40,47 80,47', isRed: redCount >= 2 },
    { pts: '40,47 20,82 60,82', isRed: redCount >= 3 },
    { pts: '80,47 60,82 100,82', isRed: false }
  ];
  const polyHtml = tris
    .map((t) => `<polygon points="${t.pts}" fill="${t.isRed ? RED_FILL : GREY_FILL}" stroke="${PROB_STROKE}" stroke-width="1.6" stroke-linejoin="round"/>`)
    .join('');
  return wrapSvg(polyHtml);
}

function vennDiagramSvg({ aOnly, inter, bOnly, outside, redZone, header = '' }) {
  const lensPath = 'M 60 27.98 A 27 27 0 0 1 60 74.02 A 27 27 0 0 1 60 27.98 Z';
  const aOnlyPath = 'M 60 27.98 A 27 27 0 1 0 60 74.02 A 27 27 0 0 1 60 27.98 Z';
  const bOnlyPath = 'M 60 27.98 A 27 27 0 1 1 60 74.02 A 27 27 0 0 0 60 27.98 Z';
  const outsidePath =
    'M 15 18 H 105 A 7 7 0 0 1 112 25 V 79 A 7 7 0 0 1 105 86 H 15 A 7 7 0 0 1 8 79 V 25 A 7 7 0 0 1 15 18 Z ' +
    'M 60 27.98 A 27 27 0 1 1 60 74.02 A 27 27 0 1 1 60 27.98 Z';

  let redLayer = '';
  if (redZone === 'inter') {
    redLayer = `<path d="${lensPath}" fill="${RED_FILL}"/>`;
  } else if (redZone === 'aOnly') {
    redLayer = `<path d="${aOnlyPath}" fill="${RED_FILL}"/>`;
  } else if (redZone === 'bOnly') {
    redLayer = `<path d="${bOnlyPath}" fill="${RED_FILL}"/>`;
  } else if (redZone === 'outside') {
    redLayer = `<path d="${outsidePath}" fill="${RED_FILL}" fill-rule="evenodd"/>`;
  }

  const headerHtml = header
    ? haloText(60, 9.5, header, { size: 10.5, weight: 900, fill: '#111116' })
    : `${haloText(35, 11, 'A', { size: 10.5, fill: '#3f3f46' })}${haloText(85, 11, 'B', { size: 10.5, fill: '#3f3f46' })}`;

  const subLabels = header
    ? `${haloText(24, 26, 'A', { size: 9.5, fill: '#52525b' })}${haloText(96, 26, 'B', { size: 9.5, fill: '#52525b' })}`
    : '';

  return wrapSvg(`
    <rect x="8" y="18" width="104" height="68" rx="7" fill="${GREY_FILL}" stroke="${PROB_STROKE}" stroke-width="1.5"/>
    ${redLayer}
    <circle cx="46" cy="51" r="27" fill="none" stroke="${PROB_STROKE}" stroke-width="1.6"/>
    <circle cx="74" cy="51" r="27" fill="none" stroke="${PROB_STROKE}" stroke-width="1.6"/>
    ${headerHtml}
    ${subLabels}
    ${haloText(36, 51, aOnly, { size: 12, fill: redZone === 'aOnly' ? '#991b1b' : '#111116' })}
    ${haloText(60, 51, inter, { size: 12, fill: redZone === 'inter' ? '#991b1b' : '#111116' })}
    ${haloText(84, 51, bOnly, { size: 12, fill: redZone === 'bOnly' ? '#991b1b' : '#111116' })}
    ${haloText(102, 77, outside, { size: 11, fill: redZone === 'outside' ? '#991b1b' : '#3f3f46' })}
  `);
}

function probTreeSvg({ top1, bot1, tt, tb, bt, bb, redPaths }) {
  const active = new Set(redPaths);
  const top1Red = active.has('tt') || active.has('tb');
  const bot1Red = active.has('bt') || active.has('bb');

  const branch = (x1, y1, x2, y2, isRed) =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${isRed ? CRIMSON : PROB_STROKE}" stroke-width="${isRed ? 2.6 : 1.5}" stroke-linecap="round"/>`;

  const dot = (x, y, isRed) =>
    `<circle cx="${x}" cy="${y}" r="3.4" fill="${isRed ? CRIMSON : '#ffffff'}" stroke="${isRed ? '#991b1b' : PROB_STROKE}" stroke-width="1.5"/>`;

  return wrapSvg(`
    ${branch(12, 48, 54, 25, top1Red)}
    ${branch(12, 48, 54, 71, bot1Red)}
    ${branch(54, 25, 106, 13, active.has('tt'))}
    ${branch(54, 25, 106, 37, active.has('tb'))}
    ${branch(54, 71, 106, 59, active.has('bt'))}
    ${branch(54, 71, 106, 83, active.has('bb'))}

    <circle cx="12" cy="48" r="2.8" fill="${PROB_STROKE}"/>
    <circle cx="54" cy="25" r="2.5" fill="${top1Red ? CRIMSON : PROB_STROKE}"/>
    <circle cx="54" cy="71" r="2.5" fill="${bot1Red ? CRIMSON : PROB_STROKE}"/>

    ${dot(106, 13, active.has('tt'))}
    ${dot(106, 37, active.has('tb'))}
    ${dot(106, 59, active.has('bt'))}
    ${dot(106, 83, active.has('bb'))}

    ${haloText(31, 30, top1, { size: 10.2, fill: top1Red ? '#b91c1c' : '#111116' })}
    ${haloText(31, 67, bot1, { size: 10.2, fill: bot1Red ? '#b91c1c' : '#111116' })}

    ${haloText(81, 13, tt, { size: 10.2, fill: active.has('tt') ? '#b91c1c' : '#111116' })}
    ${haloText(81, 36, tb, { size: 10.2, fill: active.has('tb') ? '#b91c1c' : '#111116' })}
    ${haloText(81, 60, bt, { size: 10.2, fill: active.has('bt') ? '#b91c1c' : '#111116' })}
    ${haloText(81, 83, bb, { size: 10.2, fill: active.has('bb') ? '#b91c1c' : '#111116' })}
  `);
}

function geoProbTriSvg({ rectW, rectH, triBase, triHeight }) {
  const rx = 18, ry = 20, rw = 64, rh = 46;
  const cx = rx + rw / 2;
  const by = ry + rh;
  const triW = (triBase / rectW) * rw;
  const triH = (triHeight / rectH) * rh;
  const bx1 = (cx - triW / 2).toFixed(1);
  const bx2 = (cx + triW / 2).toFixed(1);
  const ay = +(by - triH).toFixed(1);
  const midY = ((ay + by) / 2).toFixed(1);

  return wrapSvg(`
    <rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" fill="${GREY_FILL}" stroke="${PROB_STROKE}" stroke-width="1.6"/>
    <polygon points="${bx1},${by} ${bx2},${by} ${cx},${ay}" fill="${RED_FILL}" stroke="#991b1b" stroke-width="1.5" stroke-linejoin="round"/>
    <line x1="${cx}" y1="${ay}" x2="${cx}" y2="${by}" stroke="#111116" stroke-width="1.15" stroke-dasharray="2.4 2"/>
    <polyline points="${cx},${by - 4} ${cx + 4},${by - 4} ${cx + 4},${by}" fill="none" stroke="#111116" stroke-width="1"/>
    <line x1="${cx}" y1="${ay}" x2="88" y2="${ay}" stroke="#94a3b8" stroke-width="1" stroke-dasharray="2.2 2"/>
    <line x1="${rx + rw}" y1="${by}" x2="88" y2="${by}" stroke="#94a3b8" stroke-width="1" stroke-dasharray="2.2 2"/>
    <line x1="87" y1="${ay}" x2="87" y2="${by}" stroke="#991b1b" stroke-width="1.35"/>
    <line x1="84.5" y1="${ay}" x2="89.5" y2="${ay}" stroke="#991b1b" stroke-width="1.35"/>
    <line x1="84.5" y1="${by}" x2="89.5" y2="${by}" stroke="#991b1b" stroke-width="1.35"/>
    ${haloText(50, 11, rectW, { size: 11, fill: '#111116' })}
    ${haloText(9.5, 43, rectH, { size: 11, fill: '#111116' })}
    ${haloText(91.5, midY, `h = ${triHeight}`, { size: 10.5, fill: '#991b1b', anchor: 'start' })}
    ${haloText(50, 81, `base = ${triBase}`, { size: 9.8, fill: '#991b1b' })}
  `);
}

/* =========================================
   Archetype Registry & Public Dispatcher
   ========================================= */
/* =========================================
   General drawing: a tile described as a list of simple parts
   ['poly', points, fill] · ['rect', x, y, w, h, fill] · ['circle', cx, cy, r, fill]
   ['sector', cx, cy, r, from, to, fill] · ['arc', cx, cy, r, from, to, style]
   ['line', x1, y1, x2, y2, style] · ['path', d, style] · ['text', x, y, text, size, colour]
   ========================================= */
const DRAW_FILLS = { red: RED_FILL, grey: '#d4d4d8', pale: GREY_FILL, tint: FILL, blue: FILL_BLUE, white: '#ffffff', none: 'none' };
const DRAW_STROKES = {
  thin: `stroke="${HELPER}" stroke-width="0.6" stroke-opacity="0.45"`,
  axis: `stroke="${STROKE}" stroke-width="1.6"`,
  dash: `stroke="${CRIMSON}" stroke-width="1.6" stroke-dasharray="3.5 2.5"`,
  red: `stroke="${CRIMSON}" stroke-width="2.4"`,
  tick: `stroke="${STROKE}" stroke-width="1.5"`
};
const DRAW_TEXT = { red: '#be123c', grey: '#52525b' };

const escapeDrawText = (text) =>
  String(text).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);

function drawingSvg({ parts = [] }) {
  const fillOf = (key) => DRAW_FILLS[key] ?? DRAW_FILLS.tint;
  const strokeOf = (key) => DRAW_STROKES[key] ?? `stroke="${STROKE}" stroke-width="2"`;
  const edge = `stroke="${STROKE}" stroke-width="1.7" stroke-linejoin="round"`;
  const draw = {
    poly: (pts, fill) => `<polygon points="${pts}" fill="${fillOf(fill)}" ${edge}/>`,
    rect: (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fillOf(fill)}" ${edge}/>`,
    circle: (cx, cy, r, fill) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fillOf(fill)}" ${edge}/>`,
    dot: (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="2.6" fill="${CRIMSON}"/>`,
    sector: (cx, cy, r, from, to, fill) => `<path d="${sectorPath(cx, cy, r, from, to)}" fill="${fillOf(fill)}" ${edge}/>`,
    arc: (cx, cy, r, from, to, style) => `<path d="${arcPath(cx, cy, r, from, to)}" fill="none" ${strokeOf(style)}/>`,
    line: (x1, y1, x2, y2, style) =>
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${strokeOf(style)} stroke-linecap="round"/>`,
    path: (d, style) => `<path d="${d}" fill="none" ${strokeOf(style)}/>`,
    text: (x, y, text, size = 13, colour = '') =>
      haloText(x, y, escapeDrawText(text), { size, fill: DRAW_TEXT[colour] ?? '#111116' })
  };
  return wrapSvg(parts.map(([kind, ...args]) => (draw[kind] ? draw[kind](...args) : '')).join(''));
}

const ARCHETYPES = {
  'drawing': drawingSvg,
  // VQ001 Area
  'rect': rectSvg,
  'right-tri': rightTriSvg,
  'tri-height': triHeightSvg,
  'parallelogram': parallelogramSvg,
  'trapezium-basic': trapeziumBasicSvg,
  'l-shape': lShapeSvg,
  'isosceles-pythag': isoscelesPythagSvg,
  'trig-tri-acute': trigTriAcuteSvg,
  'house-compound': houseCompoundSvg,
  'trapezium-pythag': rightTrapPythagSvg,
  'compound-t': compoundTShapeSvg,
  'trig-tri-obtuse': obtuse150TriSvg,

  // VQ002 Gradient
  'unit-grid-line': unitGridLineSvg,
  'ramp-tri': rampTriSvg,
  'compound-ramp': compoundRampSvg,
  'intercepts': interceptsSvg,
  'xy-table': xyTableSvg,
  'two-pts': twoPtsSvg,
  'scaled-axes': scaledAxesSvg,
  'dist-time': distTimeSvg,
  'parallel-line': parallelLineSvg,
  'circle-tangent': circleTangentSvg,
  'perp-intercepts': perpInterceptsSvg,

  // VQ003 Symmetry
  'sym-rect': symRectSvg,
  'sym-ellipse': symEllipseSvg,
  'sym-polygon': symPolygonSvg,
  'domino-pips': dominoPipsSvg,
  'card-pips': cardPipsSvg,
  'hex-highlight-sides': hexHighlightSidesSvg,
  'interlock-l': interlockLSvg,
  'grid-nxn': gridNxNSvg,
  'hex-tri12': hexTri12Svg,
  'hex-mosaic7': hexMosaic7Svg,
  'chiral-clasp3': chiralClasp3Svg,

  // VQ004 Probability
  'equal-spinner': equalSpinnerSvg,
  'angle-spinner': angleSpinnerSvg,
  'counter-bag': counterBagSvg,
  'midpoint-tri': midpointTriSvg,
  'venn-diagram': vennDiagramSvg,
  'prob-tree': probTreeSvg,
  'geo-prob-tri': geoProbTriSvg
};

export function getTileSvg(tile = {}, version = 0) {
  const fn = ARCHETYPES[tile.archetype];
  if (!fn) {
    console.warn(`[tileSvgRenderer] Unknown archetype: "${tile.archetype}"`);
    return wrapSvg('');
  }
  return fn(tile.params || {}, version);
}

export default getTileSvg;