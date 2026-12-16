const TINTS = {
  crimson: "rgba(220,20,60,0.14)",
  crimsonStrong: "rgba(220,20,60,0.16)",
  crimsonSolid: "rgba(220,20,60,0.84)",
  neutral: "rgba(15,15,18,0.06)",
};

const wrap = (body) => `<svg viewBox="0 0 120 96">${body}</svg>`;

const haloText = (x, y, text, opts = {}) => {
  const {
    size = 11.5,
    weight = 800,
    fill = "#111116",
    anchor = "middle",
    baseline = "central",
    strokeW = 3,
  } = opts;
  const baseAttr = baseline ? ` dominant-baseline="${baseline}"` : "";
  return `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${baseAttr} stroke="#ffffff" stroke-width="${strokeW}" paint-order="stroke">${text}</text>`;
};

const poly = (pts, fill = TINTS.crimson, sw = 1.7) =>
  `<polygon points="${pts}" fill="${fill}" stroke="#3f3f46" stroke-width="${sw}" stroke-linejoin="round"/>`;

const rightAngle = (pts, stroke = "#111116", sw = 1.2) =>
  `<polyline points="${pts}" fill="none" stroke="${stroke}" stroke-width="${sw}"/>`;

const polar = (cx, cy, r, deg) => {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [+(cx + r * Math.cos(rad)).toFixed(2), +(cy + r * Math.sin(rad)).toFixed(2)];
};

const vennShell = (inner, labels = ["A", "B"], labelPos = [[35, 11, 10.5], [85, 11, 10.5]], header = "") =>
  `${inner}<circle cx="46" cy="51" r="27" fill="none" stroke="#3f3f46" stroke-width="1.6"/><circle cx="74" cy="51" r="27" fill="none" stroke="#3f3f46" stroke-width="1.6"/>` +
  header +
  haloText(labelPos[0][0], labelPos[0][1], labels[0], { size: labelPos[0][2], fill: "#3f3f46", strokeW: 3.2 }) +
  haloText(labelPos[1][0], labelPos[1][1], labels[1], { size: labelPos[1][2], fill: "#3f3f46", strokeW: 3.2 });

const treeShell = (p1, p2Top, p2Bot, highlightBot = false) => {
  const botStroke = highlightBot ? `stroke="#dc143c" stroke-width="2.6"` : `stroke="#3f3f46" stroke-width="1.5"`;
  const botTopStroke = highlightBot ? `stroke="#dc143c" stroke-width="2.6"` : `stroke="#3f3f46" stroke-width="1.5"`;
  return (
    `<line x1="12" y1="48" x2="54" y2="25" stroke="#dc143c" stroke-width="2.6" stroke-linecap="round"/>` +
    `<line x1="12" y1="48" x2="54" y2="71" ${botStroke} stroke-linecap="round"/>` +
    `<line x1="54" y1="25" x2="106" y2="13" stroke="#dc143c" stroke-width="2.6" stroke-linecap="round"/>` +
    `<line x1="54" y1="25" x2="106" y2="37" stroke="#3f3f46" stroke-width="1.5" stroke-linecap="round"/>` +
    `<line x1="54" y1="71" x2="106" y2="59" ${botTopStroke} stroke-linecap="round"/>` +
    `<line x1="54" y1="71" x2="106" y2="83" stroke="#3f3f46" stroke-width="1.5" stroke-linecap="round"/>` +
    `<circle cx="12" cy="48" r="2.8" fill="#3f3f46"/>` +
    `<circle cx="54" cy="25" r="2.5" fill="#dc143c"/>` +
    `<circle cx="54" cy="71" r="2.5" fill="${highlightBot ? "#dc143c" : "#3f3f46"}"/>` +
    `<circle cx="106" cy="13" r="3.4" fill="#dc143c" stroke="#991b1b" stroke-width="1.5"/>` +
    `<circle cx="106" cy="37" r="3.4" fill="#ffffff" stroke="#3f3f46" stroke-width="1.5"/>` +
    `<circle cx="106" cy="59" r="3.4" fill="${highlightBot ? "#dc143c" : "#ffffff"}" stroke="${highlightBot ? "#991b1b" : "#3f3f46"}" stroke-width="1.5"/>` +
    `<circle cx="106" cy="83" r="3.4" fill="#ffffff" stroke="#3f3f46" stroke-width="1.5"/>` +
    haloText(31, 30, p1[0], { size: 10.2, fill: "#b91c1c", strokeW: 3.2 }) +
    haloText(31, 67, p1[1], { size: 10.2, fill: highlightBot ? "#b91c1c" : "#111116", strokeW: 3.2 }) +
    haloText(81, 13, p2Top[0], { size: 10.2, fill: "#b91c1c", strokeW: 3.2 }) +
    haloText(81, 36, p2Top[1], { size: 10.2, strokeW: 3.2 }) +
    haloText(81, 60, p2Bot[0], { size: 10.2, fill: highlightBot ? "#b91c1c" : "#111116", strokeW: 3.2 }) +
    haloText(81, 83, p2Bot[1], { size: 10.2, strokeW: 3.2 })
  );
};

// FROZEN V1 ARCHETYPES — NEVER MODIFY EXISTING ENTRIES
const ARCHETYPES_V1 = Object.freeze({
  rect: ({ w, h, topLabel, rightLabel, tint = "crimson" }) => {
    const x = (120 - w) / 2;
    const y = (96 - h) / 2;
    return wrap(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${TINTS[tint]}" stroke="#3f3f46" stroke-width="1.7"/>` +
      haloText(60, y - 9, topLabel) +
      haloText(x + w + 8, 49, rightLabel, { size: rightLabel.length > 1 ? 11.5 : 11, anchor: "start" })
    );
  },

  "right-tri": ({ baseLabel, heightLabel, tint = "crimson" }) =>
    wrap(
      poly("24,74 96,74 24,24", TINTS[tint]) +
      rightAngle("24,67 31,67 31,74", "#3f3f46", 1.3) +
      haloText(60, 84, baseLabel) +
      haloText(14, 50, heightLabel)
    ),

  parallelogram: ({ topY, baseLabel, heightLabel, slantLabel, rightAngle: ra, tint = "crimson" }) => {
    const midY = (topY + 74) / 2;
    return wrap(
      poly(`22,74 78,74 98,${topY} 42,${topY}`, TINTS[tint]) +
      `<line x1="42" y1="${topY}" x2="42" y2="74" stroke="#111116" stroke-width="1.3" stroke-dasharray="3,2"/>` +
      (ra ? rightAngle("42,68 48,68 48,74") : "") +
      haloText(50, 84, baseLabel) +
      haloText(51, midY, heightLabel, { size: 11, anchor: "start" }) +
      haloText(95, midY, slantLabel, { size: 10.5, weight: 700, fill: "#52525b", anchor: "start" })
    );
  },

  "scalene-tri": ({ baseLabel, heightLabel, tint = "crimson" }) =>
    wrap(
      poly("16,74 104,74 68,26", TINTS[tint]) +
      `<line x1="68" y1="26" x2="68" y2="74" stroke="#111116" stroke-width="1.3" stroke-dasharray="3,2"/>` +
      rightAngle("68,68 74,68 74,74") +
      haloText(60, 84, baseLabel) +
      haloText(60, 52, heightLabel, { size: 11, anchor: "end" })
    ),

  "trapezium-basic": ({ topLabel, bottomLabel, heightLabel, tint = "crimson" }) =>
    wrap(
      poly("38,24 82,24 98,74 22,74", TINTS[tint]) +
      `<line x1="38" y1="24" x2="38" y2="74" stroke="#111116" stroke-width="1.3" stroke-dasharray="3,2"/>` +
      rightAngle("38,68 44,68 44,74") +
      haloText(60, 15, topLabel) +
      haloText(60, 84, bottomLabel) +
      haloText(46, 50, heightLabel, { size: 11, anchor: "start" })
    ),

  "l-shape": ({ stepX, stepY, topLabel, leftLabel, bottomLabel, rightLabel, tint = "crimson" }) =>
    wrap(
      poly(`24,20 ${stepX},20 ${stepX},${stepY} 96,${stepY} 96,76 24,76`, TINTS[tint]) +
      haloText((24 + stepX) / 2, 12, topLabel, { size: 11 }) +
      haloText(15, 48, leftLabel, { size: 11 }) +
      haloText(60, 85, bottomLabel, { size: 11 }) +
      haloText(104, (stepY + 76) / 2, rightLabel, { size: 11, anchor: "start" })
    ),

  "isosceles-pythag": ({ baseLeft, baseRight, apexY, sideLabel, baseLabel, tint = "crimson" }) => {
    const lx = (baseLeft + 60) / 2;
    const rx = (baseRight + 60) / 2;
    const my = (74 + apexY) / 2;
    return wrap(
      poly(`${baseLeft},74 ${baseRight},74 60,${apexY}`, TINTS[tint]) +
      `<line x1="${lx - 4}" y1="${my - 2}" x2="${lx + 3}" y2="${my + 2}" stroke="#3f3f46" stroke-width="1.5"/>` +
      `<line x1="${rx + 4}" y1="${my - 2}" x2="${rx - 3}" y2="${my + 2}" stroke="#3f3f46" stroke-width="1.5"/>` +
      haloText(lx - 8, my - 5, sideLabel, { anchor: "end" }) +
      haloText(rx + 8, my - 5, sideLabel, { anchor: "start" }) +
      haloText(60, 84, baseLabel)
    );
  },

  "para-trig": ({ sideLabel, baseLabel, angleLabel, tint = "crimson" }) =>
    wrap(
      poly("18,74 86,74 106,30 38,30", TINTS[tint]) +
      `<path d="M 33 74 A 15 15 0 0 0 24.2 60.4" fill="none" stroke="#dc143c" stroke-width="1.5"/>` +
      haloText(46, 63, angleLabel, { size: 10.5, fill: "#b91c1c" }) +
      haloText(21, 48, sideLabel, { anchor: "end" }) +
      haloText(54, 84, baseLabel)
    ),

  "acute-trig": ({ pts, arc, anglePos, angleLabel, sidePos, sideLabel, basePos, baseLabel, tint = "crimson" }) =>
    wrap(
      poly(pts.map((p) => p.join(",")).join(" "), TINTS[tint]) +
      `<path d="${arc}" fill="none" stroke="#dc143c" stroke-width="1.5"/>` +
      haloText(anglePos[0], anglePos[1], angleLabel, { size: 10.5, fill: "#b91c1c" }) +
      haloText(sidePos[0], sidePos[1], sideLabel, { anchor: "end" }) +
      haloText(basePos[0], basePos[1], baseLabel)
    ),

  "obtuse-trig": ({ pts, arc, anglePos, angleLabel, sidePos, sideLabel, basePos, baseLabel, tint = "crimson" }) =>
    wrap(
      poly(pts.map((p) => p.join(",")).join(" "), TINTS[tint]) +
      `<path d="${arc}" fill="none" stroke="#dc143c" stroke-width="1.5"/>` +
      haloText(anglePos[0], anglePos[1], angleLabel, { size: 10.5, fill: "#b91c1c" }) +
      haloText(sidePos[0], sidePos[1], sideLabel, { anchor: "end" }) +
      haloText(basePos[0], basePos[1], baseLabel)
    ),

  "trapezium-pythag": ({ topY, topRightX, topLabel, bottomLabel, slantLabel, slantX, tint = "crimsonStrong" }) =>
    wrap(
      poly(`28,${topY} ${topRightX},${topY} 94,74 28,74`, TINTS[tint]) +
      rightAngle(`28,${topY + 7} 35,${topY + 7} 35,${topY}`, "#3f3f46", 1.2) +
      rightAngle("28,67 35,67 35,74", "#3f3f46", 1.2) +
      haloText((28 + topRightX) / 2, topY - 10, topLabel) +
      haloText(61, 84, bottomLabel) +
      haloText(slantX, (topY + 74) / 2, slantLabel, { anchor: "start" })
    ),

  "trapezium-trig": ({ topY, topLeftX, topRightX, topLabel, bottomLabel, slantLabel, angleLabel, tint = "crimsonStrong" }) =>
    wrap(
      poly(`${topLeftX},${topY} ${topRightX},${topY} 98,74 16,74`, TINTS[tint]) +
      `<path d="M 32 74 A 16 16 0 0 0 23.6 59.9" fill="none" stroke="#dc143c" stroke-width="1.5"/>` +
      haloText(44, 63, angleLabel, { size: 10.5, fill: "#b91c1c" }) +
      haloText((topLeftX + topRightX) / 2, topY - 10, topLabel) +
      haloText(57, 84, bottomLabel) +
      haloText(22, (topY + 74) / 2, slantLabel, { anchor: "end" })
    ),

  "trapezium-trig-obtuse": ({ topLeftX, topRightX, bottomRightX, topLabel, bottomLabel, slantLabel, angleLabel, tint = "crimsonStrong" }) =>
    wrap(
      poly(`${topLeftX},28 ${topRightX},28 ${bottomRightX},74 14,74`, TINTS[tint]) +
      `<path d="M 36.2 42.1 A 16 16 0 0 0 62 28" fill="none" stroke="#dc143c" stroke-width="1.5"/>` +
      haloText(54, 43, angleLabel, { size: 10.2, fill: "#b91c1c" }) +
      haloText((topLeftX + topRightX) / 2, 17, topLabel) +
      haloText((14 + bottomRightX) / 2, 84, bottomLabel) +
      haloText(24, 48, slantLabel, { anchor: "end" })
    ),

  "grid-line": ({ variant }) => {
    if (variant === "0-1-to-2-5") {
      const xs = [24, 42, 60, 78].map((x) => `<line x1="${x}" y1="12" x2="${x}" y2="82"/>`).join("");
      const ys = [12, 26, 40, 54, 68, 82].map((y) => `<line x1="24" y1="${y}" x2="90" y2="${y}"/>`).join("");
      return wrap(
        `<g stroke="#e4e4e7" stroke-width="1">${xs}${ys}</g>` +
        `<line x1="24" y1="82" x2="90" y2="82" stroke="#3f3f46" stroke-width="1.6"/>` +
        `<line x1="24" y1="12" x2="24" y2="82" stroke="#3f3f46" stroke-width="1.6"/>` +
        `<line x1="24" y1="68" x2="60" y2="12" stroke="#dc143c" stroke-width="2.4" stroke-linecap="round"/>` +
        `<circle cx="24" cy="68" r="3" fill="#dc143c"/><circle cx="60" cy="12" r="3" fill="#dc143c"/>` +
        `<text x="15" y="68" font-size="9.5" font-weight="800" fill="#52525b" text-anchor="middle" dominant-baseline="central">1</text>` +
        `<text x="15" y="14" font-size="9.5" font-weight="800" fill="#52525b" text-anchor="middle" dominant-baseline="central">5</text>` +
        `<text x="60" y="90" font-size="9.5" font-weight="800" fill="#52525b" text-anchor="middle">2</text>`
      );
    }
    const xs = [24, 42, 60, 78, 96].map((x) => `<line x1="${x}" y1="14" x2="${x}" y2="82"/>`).join("");
    const ys = [14, 31, 48, 65, 82].map((y) => `<line x1="24" y1="${y}" x2="96" y2="${y}"/>`).join("");
    const isSteep = variant === "origin-2-4";
    const [x2, y2, xLbl, yLbl] = isSteep ? [60, 14, "2", "4"] : [96, 48, "4", "2"];
    return wrap(
      `<g stroke="#e4e4e7" stroke-width="1">${xs}${ys}</g>` +
      `<line x1="24" y1="82" x2="96" y2="82" stroke="#3f3f46" stroke-width="1.6"/>` +
      `<line x1="24" y1="14" x2="24" y2="82" stroke="#3f3f46" stroke-width="1.6"/>` +
      `<line x1="24" y1="82" x2="${x2}" y2="${y2}" stroke="#dc143c" stroke-width="2.4" stroke-linecap="round"/>` +
      `<circle cx="24" cy="82" r="3" fill="#dc143c"/><circle cx="${x2}" cy="${y2}" r="3" fill="#dc143c"/>` +
      `<text x="${x2}" y="90" font-size="9.5" font-weight="800" fill="#52525b" text-anchor="middle">${xLbl}</text>` +
      `<text x="15" y="${isSteep ? 16 : 48}" font-size="9.5" font-weight="800" fill="#52525b" text-anchor="middle" dominant-baseline="central">${yLbl}</text>`
    );
  },

  "rise-run": ({ x1, y1, x2, y2, runLabel, riseLabel }) =>
    wrap(
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#dc143c" stroke-width="2.6" stroke-linecap="round"/>` +
      `<polyline points="${x1},${y1} ${x2},${y1} ${x2},${y2}" fill="none" stroke="#3f3f46" stroke-width="1.4" stroke-dasharray="3,2"/>` +
      rightAngle(`${x2 - 6},${y1} ${x2 - 6},${y1 - 6} ${x2},${y1 - 6}`, "#3f3f46", 1.2) +
      haloText((x1 + x2) / 2, y1 + 9, runLabel) +
      haloText(x2 + 7, (y1 + y2) / 2, riseLabel, { anchor: "start" })
    ),

  "two-point": ({ p1, p2, slope }) => {
    const wide = slope === "steep-wide";
    const [lx1, ly1, lx2, ly2, cx1, cy1, cx2, cy2] = wide
      ? [22, 78, 98, 18, 34, 68, 86, 28]
      : [24, 76, 96, 20, 36, 67, 84, 29];
    return wrap(
      `<line x1="${lx1}" y1="${ly1}" x2="${lx2}" y2="${ly2}" stroke="#dc143c" stroke-width="2.4" stroke-linecap="round"/>` +
      `<circle cx="${cx1}" cy="${cy1}" r="3.4" fill="#111116"/><circle cx="${cx2}" cy="${cy2}" r="3.4" fill="#111116"/>` +
      haloText(cx1 + 6, cy1 + 9, p1, { size: 10.5, anchor: "start" }) +
      haloText(cx2 - 6, cy2 - 10, p2, { size: 10.8, anchor: "end" })
    );
  },

  intercepts: ({ dir, xLabel, yLabel }) => {
    const up = dir === "up";
    return wrap(
      `<line x1="14" y1="72" x2="106" y2="72" stroke="#3f3f46" stroke-width="1.5"/>` +
      `<line x1="${up ? 74 : 46}" y1="12" x2="${up ? 74 : 46}" y2="86" stroke="#3f3f46" stroke-width="1.5"/>` +
      `<line x1="${up ? 24 : 34}" y1="${up ? 84 : 16}" x2="${up ? 86 : 96}" y2="${up ? 16 : 84}" stroke="#dc143c" stroke-width="2.4" stroke-linecap="round"/>` +
      `<circle cx="${up ? 35 : 85}" cy="72" r="3.3" fill="#111116"/><circle cx="${up ? 74 : 46}" cy="29" r="3.3" fill="#111116"/>` +
      haloText(up ? 33 : 86, 83, xLabel, { size: 10.2, baseline: "" }) +
      haloText(up ? 95 : 25, 29, yLabel, { size: 10.2 })
    );
  },

  parallel: ({ eq }) =>
    wrap(
      `<line x1="24" y1="76" x2="66" y2="16" stroke="#dc143c" stroke-width="2.5" stroke-linecap="round"/>` +
      `<line x1="50" y1="80" x2="92" y2="20" stroke="#52525b" stroke-width="1.6" stroke-dasharray="4,3"/>` +
      `<polyline points="41,45 48,43 50,50" fill="none" stroke="#dc143c" stroke-width="1.5"/>` +
      `<polyline points="67,49 74,47 76,54" fill="none" stroke="#52525b" stroke-width="1.5"/>` +
      haloText(76, 76, eq, { size: 10.2, fill: "#3f3f46", baseline: "" })
    ),

  perp: ({ mode, eq }) => {
    const steepRed = mode === "perp-to-neg-half";
    return wrap(
      `<line x1="${steepRed ? 32 : 16}" y1="${steepRed ? 82 : 28}" x2="${steepRed ? 76 : 104}" y2="${steepRed ? 14 : 68}" stroke="#dc143c" stroke-width="2.5" stroke-linecap="round"/>` +
      `<line x1="${steepRed ? 16 : 32}" y1="${steepRed ? 28 : 82}" x2="${steepRed ? 104 : 76}" y2="${steepRed ? 68 : 14}" stroke="#52525b" stroke-width="1.6" stroke-dasharray="4,3"/>` +
      `<polyline points="53,40 59,44 55,50" fill="none" stroke="#111116" stroke-width="1.3"/>` +
      haloText(82, steepRed ? 32 : 24, eq, { size: 10.5, fill: "#3f3f46" })
    );
  },

  "func-table": ({ xs, ys }) =>
    wrap(
      `<rect x="14" y="22" width="92" height="52" rx="6" fill="rgba(15,15,18,0.04)" stroke="#3f3f46" stroke-width="1.5"/>` +
      `<line x1="14" y1="48" x2="106" y2="48" stroke="#3f3f46" stroke-width="1.4"/>` +
      `<line x1="38" y1="22" x2="38" y2="74" stroke="#3f3f46" stroke-width="1.4"/>` +
      `<line x1="61" y1="22" x2="61" y2="74" stroke="#d4d4d8" stroke-width="1.2"/>` +
      `<line x1="84" y1="22" x2="84" y2="74" stroke="#d4d4d8" stroke-width="1.2"/>` +
      `<text x="26" y="35" font-size="11" font-weight="900" fill="#dc143c" text-anchor="middle" dominant-baseline="central">x</text>` +
      `<text x="26" y="61" font-size="11" font-weight="900" fill="#dc143c" text-anchor="middle" dominant-baseline="central">y</text>` +
      [49.5, 72.5, 95]
        .map(
          (cx, i) =>
            `<text x="${cx}" y="35" font-size="11" font-weight="800" fill="#111116" text-anchor="middle" dominant-baseline="central">${xs[i]}</text>` +
            `<text x="${cx}" y="61" font-size="11" font-weight="800" fill="#111116" text-anchor="middle" dominant-baseline="central">${ys[i]}</text>`
        )
        .join("")
    ),

  "algebraic-coord": ({ p1, p2, shallow }) => {
    const [ly1, ly2, cy1, cy2, ty1, ty2] = shallow ? [66, 30, 60, 36, 72, 23] : [76, 20, 67, 29, 78, 18];
    return wrap(
      `<line x1="22" y1="${ly1}" x2="98" y2="${ly2}" stroke="#dc143c" stroke-width="2.4" stroke-linecap="round"/>` +
      `<circle cx="34" cy="${cy1}" r="3.4" fill="#111116"/><circle cx="86" cy="${cy2}" r="3.4" fill="#111116"/>` +
      haloText(38, ty1, p1, { size: 10.5, anchor: "start" }) +
      haloText(84, ty2, p2, { size: 10.2, anchor: "end" })
    );
  },

  "perp-two-point": ({ mode, p1, p2 }) => {
    const steepRed = mode === "steep-red";
    const dots = steepRed
      ? `<circle cx="26" cy="32.5" r="2.8" fill="#52525b"/><circle cx="94" cy="63.5" r="2.8" fill="#52525b"/>` +
        haloText(28, 21, p1, { size: 9.8, fill: "#3f3f46", baseline: "" }) +
        haloText(92, 76, p2, { size: 9.8, fill: "#3f3f46", baseline: "" })
      : `<circle cx="40" cy="70" r="2.8" fill="#52525b"/><circle cx="70" cy="24" r="2.8" fill="#52525b"/>` +
        haloText(24, 74, p1, { size: 9.8, fill: "#3f3f46", baseline: "" }) +
        haloText(87, 21, p2, { size: 9.8, fill: "#3f3f46", baseline: "" });
    return wrap(
      `<line x1="${steepRed ? 32 : 16}" y1="${steepRed ? 82 : 28}" x2="${steepRed ? 76 : 104}" y2="${steepRed ? 14 : 68}" stroke="#dc143c" stroke-width="2.5" stroke-linecap="round"/>` +
      `<line x1="${steepRed ? 16 : 32}" y1="${steepRed ? 28 : 82}" x2="${steepRed ? 104 : 76}" y2="${steepRed ? 68 : 14}" stroke="#52525b" stroke-width="1.6" stroke-dasharray="4,3"/>` +
      `<polyline points="53,40 59,44 55,50" fill="none" stroke="#111116" stroke-width="1.3"/>` +
      dots
    );
  },

  "midpoint-grad": ({ startLabel, m1, m2, shallow }) =>
    wrap(
      `<line x1="46" y1="22" x2="98" y2="70" stroke="#52525b" stroke-width="1.4" stroke-dasharray="3,2"/>` +
      `<line x1="20" y1="${shallow ? 76 : 80}" x2="92" y2="${shallow ? 32 : 24}" stroke="#dc143c" stroke-width="2.4" stroke-linecap="round"/>` +
      `<circle cx="28" cy="${shallow ? 71 : 74}" r="3.2" fill="#111116"/>` +
      `<circle cx="72" cy="46" r="3.3" fill="#dc143c"/>` +
      `<circle cx="46" cy="22" r="2.7" fill="#52525b"/><circle cx="98" cy="70" r="2.7" fill="#52525b"/>` +
      haloText(32, shallow ? 83 : 84, startLabel, { size: 9.8, anchor: "start", baseline: "" }) +
      haloText(67, 14, m1, { size: 9.5, fill: "#3f3f46", anchor: "start", baseline: "" }) +
      haloText(96, 82, m2, { size: 9.5, fill: "#3f3f46", anchor: "end", baseline: "" })
    ),

  "rect-sym": ({ square, tint }) =>
    wrap(
      square
        ? `<rect x="28" y="16" width="64" height="64" fill="${TINTS[tint]}" stroke="#3f3f46" stroke-width="1.8"/>`
        : `<rect x="22" y="28" width="76" height="40" fill="${TINTS[tint]}" stroke="#3f3f46" stroke-width="1.8"/>`
    ),

  "para-sym": ({ trapezium, tint }) =>
    wrap(
      poly(trapezium ? "36,26 84,26 100,70 20,70" : "22,70 80,70 98,26 40,26", TINTS[tint], 1.8)
    ),

  propeller: ({ blades }) => {
    if (blades === 2) {
      return wrap(
        `<path d="M 60 48 C 44 22 68 12 72 34 C 74 42 66 46 60 48 Z M 60 48 C 76 74 52 84 48 62 C 46 54 54 50 60 48 Z" fill="rgba(220,20,60,0.78)" stroke="#3f3f46" stroke-width="1.6"/>` +
        `<circle cx="60" cy="48" r="3" fill="#111116"/>`
      );
    }
    const blade = `d="M 60 48 C 46 22 68 12 72 34 C 73 42 66 46 60 48 Z" fill="rgba(220,20,60,0.78)" stroke="#3f3f46" stroke-width="1.5"`;
    return wrap(
      `<path ${blade}/><path ${blade} transform="rotate(120 60 48)"/><path ${blade} transform="rotate(240 60 48)"/>` +
      `<circle cx="60" cy="48" r="3" fill="#111116"/>`
    );
  },

  "z-poly": ({ tint = "crimsonStrong" }) =>
    wrap(poly("24,24 68,24 68,48 96,48 96,72 52,72 52,48 24,48", TINTS[tint], 1.8)),

  "hex-sym": ({ shaded }) => {
    const sectors = [
      "60,12 91,30 60,48",
      "91,30 91,66 60,48",
      "91,66 60,84 60,48",
      "60,84 29,66 60,48",
      "29,66 29,30 60,48",
      "29,30 60,12 60,48",
    ];
    return wrap(
      sectors
        .map((pts, i) => `<polygon points="${pts}" fill="${shaded.includes(i) ? "rgba(220,20,60,0.8)" : TINTS.neutral}" stroke="#3f3f46" stroke-width="1.4"/>`)
        .join("")
    );
  },

  grid3: ({ shaded }) => {
    const cells = [];
    for (let idx = 0; idx < 9; idx++) {
      const x = 27 + (idx % 3) * 22;
      const y = 15 + Math.floor(idx / 3) * 22;
      const fill = shaded.includes(idx) ? "rgba(220,20,60,0.8)" : "rgba(15,15,18,0.05)";
      cells.push(`<rect x="${x}" y="${y}" width="22" height="22" fill="${fill}" stroke="#3f3f46" stroke-width="1.4"/>`);
    }
    return wrap(cells.join(""));
  },

  "circle-sym": ({ variant }) => {
    const base = `<circle cx="60" cy="48" r="36" fill="rgba(15,15,18,0.05)" stroke="#3f3f46" stroke-width="1.7"/>`;
    if (variant === "two-sectors") {
      return wrap(
        base +
        `<path d="M 60 48 L 42 16.8 A 36 36 0 0 1 78 16.8 Z" fill="rgba(220,20,60,0.8)" stroke="#3f3f46" stroke-width="1.5"/>` +
        `<path d="M 60 48 L 78 79.2 A 36 36 0 0 1 42 79.2 Z" fill="rgba(220,20,60,0.8)" stroke="#3f3f46" stroke-width="1.5"/>`
      );
    }
    if (variant === "yin-yang") {
      return wrap(
        base +
        `<path d="M 60 12 A 18 18 0 0 1 60 48 A 18 18 0 0 0 60 84 A 36 36 0 0 1 60 12 Z" fill="rgba(220,20,60,0.78)" stroke="#3f3f46" stroke-width="1.5"/>` +
        `<circle cx="60" cy="30" r="4" fill="#ffffff" stroke="#3f3f46" stroke-width="1.3"/>` +
        `<circle cx="60" cy="66" r="4" fill="#dc143c" stroke="#3f3f46" stroke-width="1.3"/>`
      );
    }
    return wrap(
      base +
      `<path d="M 60 48 L 46.2 14.7 A 36 36 0 0 1 73.8 14.7 Z" fill="rgba(220,20,60,0.8)" stroke="#3f3f46" stroke-width="1.4"/>` +
      `<path d="M 60 48 L 93.3 34.2 A 36 36 0 0 1 93.3 61.8 Z" fill="rgba(220,20,60,0.8)" stroke="#3f3f46" stroke-width="1.4"/>` +
      `<path d="M 60 48 L 73.8 81.3 A 36 36 0 0 1 46.2 81.3 Z" fill="rgba(220,20,60,0.8)" stroke="#3f3f46" stroke-width="1.4"/>` +
      `<path d="M 60 48 L 26.7 61.8 A 36 36 0 0 1 26.7 34.2 Z" fill="rgba(220,20,60,0.8)" stroke="#3f3f46" stroke-width="1.4"/>`
    );
  },

  "rhombus-sym": ({ kite, tint }) =>
    wrap(poly(kite ? "60,12 92,38 60,84 28,38" : "60,14 98,48 60,82 22,48", TINTS[tint], 1.8)),

  grid4: ({ shaded }) => {
    const all = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        all.push(`<rect x="${26 + c * 17}" y="${14 + r * 17}" width="17" height="17"/>`);
      }
    }
    const red = shaded.map(([x, y]) => `<rect x="${x}" y="${y}" width="17" height="17"/>`).join("");
    return wrap(
      `<g stroke="#3f3f46" stroke-width="1.2" fill="rgba(15,15,18,0.05)">${all.join("")}</g>` +
      `<g fill="rgba(220,20,60,0.82)" stroke="#3f3f46" stroke-width="1.2">${red}</g>`
    );
  },

  "crossed-ellipses": ({ angle, tint }) =>
    wrap(
      angle === 90
        ? `<ellipse cx="60" cy="48" rx="42" ry="14" fill="${TINTS[tint]}" stroke="#3f3f46" stroke-width="1.7"/>` +
          `<ellipse cx="60" cy="48" rx="14" ry="42" fill="${TINTS[tint]}" stroke="#3f3f46" stroke-width="1.7"/>`
        : `<ellipse cx="60" cy="48" rx="42" ry="15" transform="rotate(-30 60 48)" fill="${TINTS[tint]}" stroke="#3f3f46" stroke-width="1.7"/>` +
          `<ellipse cx="60" cy="48" rx="42" ry="15" transform="rotate(30 60 48)" fill="${TINTS[tint]}" stroke="#3f3f46" stroke-width="1.7"/>`
    ),

  "equal-spinner": ({ sectors, red }) => {
    const step = 360 / sectors;
    const paths = Array.from({ length: sectors }, (_, i) => {
      const [x1, y1] = polar(60, 48, 38, i * step);
      const [x2, y2] = polar(60, 48, 38, (i + 1) * step);
      const fill = red.includes(i) ? TINTS.crimsonSolid : TINTS.neutral;
      return `<path d="M 60 48 L ${x1} ${y1} A 38 38 0 0 1 ${x2} ${y2} Z" fill="${fill}" stroke="#3f3f46" stroke-width="1.6"/>`;
    }).join("");
    return wrap(`${paths}<circle cx="60" cy="48" r="2.6" fill="#111116"/>`);
  },

  bag: ({ total, redCount }) => {
    const layouts = {
      4: { r: 7.2, pts: [[47, 42], [73, 42], [47, 66], [73, 66]] },
      5: { r: 6.4, pts: [[45, 40], [75, 40], [60, 53], [45, 67], [75, 67]] },
      8: { r: 5.6, pts: [[44, 38], [60, 38], [76, 38], [48, 53], [72, 53], [44, 68], [60, 68], [76, 68]] },
    };
    const { r, pts } = layouts[total];
    const balls = pts
      .map(([cx, cy], i) =>
        i < redCount
          ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${TINTS.crimsonSolid}" stroke="#991b1b" stroke-width="1.4"/>`
          : `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#d4d4d8" stroke="#52525b" stroke-width="1.4"/>`
      )
      .join("");
    return wrap(
      `<path d="M 46 14 L 74 14 L 68 24 L 84 31 C 90 34 91 42 91 54 C 91 73 84 82 60 82 C 36 82 29 73 29 54 C 29 42 30 34 36 31 L 52 24 Z" fill="${TINTS.neutral}" stroke="#3f3f46" stroke-width="1.7" stroke-linejoin="round"/>` +
      `<line x1="48" y1="24" x2="72" y2="24" stroke="#3f3f46" stroke-width="1.5"/>` +
      balls
    );
  },

  "angle-spinner-single": ({ angle }) => {
    const startDeg = angle === 90 ? 32 : 26;
    const endDeg = startDeg + angle;
    const [x1, y1] = polar(60, 48, 39, startDeg);
    const [x2, y2] = polar(60, 48, 39, endDeg);
    const [ax1, ay1] = polar(60, 48, 13, startDeg);
    const [ax2, ay2] = polar(60, 48, 13, endDeg);
    const [tx, ty] = polar(60, 48, 23.4, startDeg + angle / 2);
    return wrap(
      `<path d="M 60 48 L ${x1} ${y1} A 39 39 0 0 1 ${x2} ${y2} Z" fill="${TINTS.crimsonSolid}" stroke="#3f3f46" stroke-width="1.6"/>` +
      `<path d="M 60 48 L ${x2} ${y2} A 39 39 0 1 1 ${x1} ${y1} Z" fill="${TINTS.neutral}" stroke="#3f3f46" stroke-width="1.6"/>` +
      `<path d="M ${ax1} ${ay1} A 13 13 0 0 1 ${ax2} ${ay2}" fill="none" stroke="#ffffff" stroke-width="1.3"/>` +
      haloText(tx, ty, `${angle}°`, { size: 11.2, fill: "#b91c1c", strokeW: 3.2 }) +
      `<circle cx="60" cy="48" r="2.5" fill="#111116"/>`
    );
  },

  "midpoint-tri": ({ redCount }) => {
    const tris = ["40,47 80,47 60,82", "60,12 40,47 80,47", "40,47 20,82 60,82", "80,47 60,82 100,82"];
    return wrap(
      tris.map((pts, i) => poly(pts, i < redCount ? TINTS.crimsonSolid : TINTS.neutral, 1.6)).join("")
    );
  },

  "angle-spinner-split": ({ angle }) => {
    const half = angle / 2;
    const [t1x, t1y] = polar(60, 48, 39, -half);
    const [t2x, t2y] = polar(60, 48, 39, half);
    const [b1x, b1y] = polar(60, 48, 39, 180 - half);
    const [b2x, b2y] = polar(60, 48, 39, 180 + half);
    const [at1x, at1y] = polar(60, 48, 15, -half);
    const [at2x, at2y] = polar(60, 48, 15, half);
    const [ab1x, ab1y] = polar(60, 48, 15, 180 - half);
    const [ab2x, ab2y] = polar(60, 48, 15, 180 + half);
    return wrap(
      `<path d="M 60 48 L ${t1x} ${t1y} A 39 39 0 0 1 ${t2x} ${t2y} Z" fill="${TINTS.crimsonSolid}" stroke="#3f3f46" stroke-width="1.6"/>` +
      `<path d="M 60 48 L ${t2x} ${t2y} A 39 39 0 0 1 ${b1x} ${b1y} Z" fill="${TINTS.neutral}" stroke="#3f3f46" stroke-width="1.6"/>` +
      `<path d="M 60 48 L ${b1x} ${b1y} A 39 39 0 0 1 ${b2x} ${b2y} Z" fill="${TINTS.crimsonSolid}" stroke="#3f3f46" stroke-width="1.6"/>` +
      `<path d="M 60 48 L ${b2x} ${b2y} A 39 39 0 0 1 ${t1x} ${t1y} Z" fill="${TINTS.neutral}" stroke="#3f3f46" stroke-width="1.6"/>` +
      `<path d="M ${at1x} ${at1y} A 15 15 0 0 1 ${at2x} ${at2y}" fill="none" stroke="#ffffff" stroke-width="1.3"/>` +
      `<path d="M ${ab1x} ${ab1y} A 15 15 0 0 1 ${ab2x} ${ab2y}" fill="none" stroke="#ffffff" stroke-width="1.3"/>` +
      haloText(60, 21.5, `${angle}°`, { size: 10.5, fill: "#b91c1c", strokeW: 3.2 }) +
      haloText(60, 74.5, `${angle}°`, { size: 10.5, fill: "#b91c1c", strokeW: 3.2 }) +
      `<circle cx="60" cy="48" r="2.5" fill="#111116"/>`
    );
  },

  "venn-basic": ({ vals }) =>
    wrap(
      vennShell(
        `<rect x="8" y="18" width="104" height="68" rx="7" fill="${TINTS.neutral}" stroke="#3f3f46" stroke-width="1.5"/>` +
        `<path d="M 60 27.98 A 27 27 0 0 1 60 74.02 A 27 27 0 0 1 60 27.98 Z" fill="${TINTS.crimsonSolid}"/>`
      ) +
      haloText(36, 51, vals[0], { size: 12, strokeW: 3.2 }) +
      haloText(60, 51, vals[1], { size: 12, fill: "#991b1b", strokeW: 3.2 }) +
      haloText(84, 51, vals[2], { size: 12, strokeW: 3.2 }) +
      haloText(102, 77, vals[3], { size: 11, fill: "#3f3f46", strokeW: 3.2 })
    ),

  "venn-outside": ({ maskId, vals }) =>
    wrap(
      `<defs><mask id="${maskId}"><rect x="8" y="18" width="104" height="68" rx="7" fill="#ffffff"/><circle cx="46" cy="51" r="27" fill="#000000"/><circle cx="74" cy="51" r="27" fill="#000000"/></mask></defs>` +
      vennShell(
        `<rect x="8" y="18" width="104" height="68" rx="7" fill="${TINTS.crimsonSolid}" stroke="#3f3f46" stroke-width="1.5" mask="url(#${maskId})"/>` +
        `<rect x="8" y="18" width="104" height="68" rx="7" fill="none" stroke="#3f3f46" stroke-width="1.5"/>`
      ) +
      haloText(36, 51, vals[0], { size: 12, strokeW: 3.2 }) +
      haloText(60, 51, vals[1], { size: 12, strokeW: 3.2 }) +
      haloText(84, 51, vals[2], { size: 12, strokeW: 3.2 }) +
      haloText(102, 77, vals[3], { size: 11, fill: "#991b1b", strokeW: 3.2 })
    ),

  "venn-given-b": ({ given, vals }) =>
    wrap(
      vennShell(
        `<rect x="8" y="18" width="104" height="68" rx="7" fill="${TINTS.neutral}" stroke="#3f3f46" stroke-width="1.5"/>` +
        `<path d="M 60 27.98 A 27 27 0 0 1 60 74.02 A 27 27 0 0 1 60 27.98 Z" fill="${TINTS.crimsonSolid}"/>`,
        ["A", "B"],
        [[24, 26, 9.5], [96, 26, 9.5]],
        haloText(60, 9.5, given, { size: 10.5, weight: 900, strokeW: 3.2 })
      ) +
      haloText(36, 51, vals[0], { size: 12, strokeW: 3.2 }) +
      haloText(60, 51, vals[1], { size: 12, fill: "#991b1b", strokeW: 3.2 }) +
      haloText(84, 51, vals[2], { size: 12, strokeW: 3.2 }) +
      haloText(102, 77, vals[3], { size: 11, fill: "#3f3f46", strokeW: 3.2 })
    ),

  "tree-single": ({ p1, p2Top, p2Bot }) => wrap(treeShell(p1, p2Top, p2Bot, false)),

  "tree-two-paths": ({ p1, p2Top, p2Bot }) => wrap(treeShell(p1, p2Top, p2Bot, true)),

  "spinner-all": ({ redAngle, a1, a2 }) => {
    const start = 68;
    const endRed = start + redAngle;
    const endA1 = endRed + a1;
    const [r1x, r1y] = polar(60, 48, 39, start);
    const [r2x, r2y] = polar(60, 48, 39, endRed);
    const [r3x, r3y] = polar(60, 48, 39, endA1);
    const [ar1x, ar1y] = polar(60, 48, 13, start);
    const [ar2x, ar2y] = polar(60, 48, 13, endRed);
    const [ar3x, ar3y] = polar(60, 48, 13, endA1);
    const [trX, trY] = polar(60, 48, 23.4, start + redAngle / 2);
    const [t1X, t1Y] = polar(60, 48, 23.4, endRed + a1 / 2);
    const [t2X, t2Y] = polar(60, 48, 23.4, endA1 + a2 / 2);
    return wrap(
      `<path d="M 60 48 L ${r1x} ${r1y} A 39 39 0 0 1 ${r2x} ${r2y} Z" fill="${TINTS.crimsonSolid}" stroke="#3f3f46" stroke-width="1.6"/>` +
      `<path d="M 60 48 L ${r2x} ${r2y} A 39 39 0 0 1 ${r3x} ${r3y} Z" fill="${TINTS.neutral}" stroke="#3f3f46" stroke-width="1.6"/>` +
      `<path d="M 60 48 L ${r3x} ${r3y} A 39 39 0 0 1 ${r1x} ${r1y} Z" fill="${TINTS.neutral}" stroke="#3f3f46" stroke-width="1.6"/>` +
      `<path d="M ${ar1x} ${ar1y} A 13 13 0 0 1 ${ar2x} ${ar2y}" fill="none" stroke="#ffffff" stroke-width="1.3"/>` +
      `<path d="M ${ar2x} ${ar2y} A 13 13 0 0 1 ${ar3x} ${ar3y}" fill="none" stroke="#3f3f46" stroke-width="1.3"/>` +
      `<path d="M ${ar3x} ${ar3y} A 13 13 0 0 1 ${ar1x} ${ar1y}" fill="none" stroke="#3f3f46" stroke-width="1.3"/>` +
      haloText(trX, trY, "?", { size: 11.2, fill: "#b91c1c", strokeW: 3.2 }) +
      haloText(t1X, t1Y, `${a1}°`, { size: 11.2, strokeW: 3.2 }) +
      haloText(t2X, t2Y, `${a2}°`, { size: 11.2, strokeW: 3.2 }) +
      `<circle cx="60" cy="48" r="2.5" fill="#111116"/>`
    );
  },

  "geo-prob-tri": ({ base, height }) => {
    const triPts = base === 8 ? "22,74 108,74 65,32" : height === 2 ? "34,74 96,74 65,48" : "34,74 96,74 65,32";
    const apexY = height === 2 ? 48 : 32;
    const labelY = height === 2 ? 61 : 55;
    return wrap(
      `<rect x="22" y="16" width="86" height="58" fill="${TINTS.neutral}" stroke="#3f3f46" stroke-width="1.6"/>` +
      `<polygon points="${triPts}" fill="${TINTS.crimsonSolid}" stroke="#991b1b" stroke-width="1.5" stroke-linejoin="round"/>` +
      `<line x1="65" y1="${apexY}" x2="65" y2="74" stroke="#111116" stroke-width="1.3" stroke-dasharray="2.5,2"/>` +
      rightAngle("65,69 70,69 70,74", "#111116", 1.1) +
      haloText(65, 8.5, "8", { size: 11.2, strokeW: 3.2 }) +
      haloText(11, 45, "6", { size: 11.2, strokeW: 3.2 }) +
      haloText(65, labelY, `height = ${height}`, { size: 9.8, fill: "#991b1b", strokeW: 3.2 }) +
      haloText(65, 85.5, `base = ${base}`, { size: 10.2, fill: "#991b1b", strokeW: 3.2 })
    );
  },
});

// When you need new/updated visuals for VQ005+, add them to ARCHETYPES_V2 without touching V1
const ARCHETYPES_V2 = Object.freeze({
  ...ARCHETYPES_V1,
});

const REGISTRY_BY_VERSION = Object.freeze({
  1: ARCHETYPES_V1,
  2: ARCHETYPES_V2,
});

/**
 * Resolves the SVG string for a tile.
 * - Uses `tile.svg` directly if explicitly provided (one-off override).
 * - Otherwise renders deterministically using the question's pinned `archetypeVersion`.
 */
export function getTileSvg(tile, archetypeVersion = 1) {
  if (typeof tile?.svg === "string" && tile.svg.trim().length > 0) {
    return tile.svg;
  }
  const version = tile.archetypeVersion ?? archetypeVersion;
  const registry = REGISTRY_BY_VERSION[version];
  if (!registry) {
    throw new Error(`Unsupported archetypeVersion "${version}" on tile "${tile.id}"`);
  }
  const renderer = registry[tile.archetype];
  if (!renderer) {
    throw new Error(`Unknown archetype "${tile.archetype}" (v${version}) on tile "${tile.id}"`);
  }
  return renderer(tile.params ?? {});
}