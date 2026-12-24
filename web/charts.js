// Charts drawn as lines and marks, sized to the space they are given.
import { esc, num, pc } from "./lib.js";
import { wilson } from "./stats.js";

/** Shares over time with their 95% ranges, a dashed base line and the start of the held-back part. */
export function sharesOverTime(el, series, { base = null, held = Infinity, name = "Share", H = 190 } = {}) {
  const W = Math.max(260, el.clientWidth), L = 34, R = 8, T = 16, F = 22;
  const pts = series.map((s, i) => ({ ...s, i, p: s.n ? s.k / s.n : null, ci: s.n ? wilson(s.k, s.n) : null }));
  const low = Math.max(0, Math.min(0.5, Math.floor(Math.min(...pts.filter((p) => p.n).map((p) => p.ci[0]), base ?? 1) * 10) / 10));
  const step = (W - L - R) / Math.max(1, series.length), x = (i) => L + (i + 0.5) * step, y = (v) => T + (1 - (v - low) / (1 - low)) * (H - T - F);
  const ticks = [];
  for (let v = low; v < 1.001; v += low < 0.45 ? 0.2 : 0.1) ticks.push(Math.min(1, v));
  // The boundary is placed inside the period where the held-back part begins.
  const k = series.findIndex((s) => held < s.to), edge = k < 0 ? null : L + (k + Math.max(0, (held - series[k].from) / Math.max(1, series[k].to - series[k].from))) * step;
  const each = Math.ceil(series.length / Math.max(1, Math.floor((W - L - R) / 46)));
  let path = "", pen = false;
  for (const p of pts) (path += p.n ? `${pen ? "L" : "M"}${x(p.i).toFixed(1)} ${y(p.p).toFixed(1)}` : ""), (pen = !!p.n);
  el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(name)} by period: ${esc(pts.map((p) => `${p.label} ${p.n ? `${pc(p.p)} of ${num(p.n)}` : "none"}`).join("; "))}">
    ${edge === null ? "" : `<rect class="heldbg" x="${edge.toFixed(1)}" y="${T}" width="${(W - R - edge).toFixed(1)}" height="${H - T - F}"/><path class="heldline" d="M${edge.toFixed(1)} ${T - 6}V${H - F}"/><text x="${(edge + 5).toFixed(1)}" y="${T - 5}">Held back</text>`}
    ${ticks.map((v) => `<path class="gridline" d="M${L} ${y(v).toFixed(1)}H${W - R}"/><text class="end" x="${L - 6}" y="${(y(v) + 4).toFixed(1)}">${Math.round(v * 100)}%</text>`).join("")}
    ${base === null ? "" : `<path class="baseline" d="M${L} ${y(base).toFixed(1)}H${W - R}"/>`}
    <path class="trace" d="${path}"/>
    ${pts.map((p) => `<g><title>${esc(p.label)}: ${p.n ? `${pc(p.p)} of ${num(p.n)}, range ${pc(p.ci[0])} to ${pc(p.ci[1])}` : "none"}</title><rect x="${(L + p.i * step).toFixed(1)}" y="${T}" width="${step.toFixed(1)}" height="${H - T - F}" fill="transparent"/>${p.n ? `<path class="range" d="M${x(p.i).toFixed(1)} ${y(p.ci[1]).toFixed(1)}V${y(p.ci[0]).toFixed(1)}"/><circle class="dot" cx="${x(p.i).toFixed(1)}" cy="${y(p.p).toFixed(1)}" r="3.5"/>` : ""}</g>${p.i % each ? "" : `<text class="mid" x="${x(p.i).toFixed(1)}" y="${H - 6}">${esc(p.short)}</text>`}`).join("")}
  </svg>${base === null ? "" : `<p class="hint">Dashed: ${pc(base)}, the same kind of case with any facts.</p>`}`;
}

/** Stated chance across, share that came true up. Each point is a tenth of the scale and can be chosen. */
export function saidAndWas(el, rows, { across, up, units, on = null, choose }) {
  const W = Math.max(260, Math.min(620, el.clientWidth)), side = 34, R = 12, T = 8, axis = 34, bars = 34;
  const w = W - side - R, h = Math.min(260, Math.round(w * 0.62)), H = T + h + bars + axis, most = Math.max(...rows.map((r) => r.n));
  const x = (v) => side + v * w, y = (v) => T + (1 - v) * h, floor = T + h + bars;
  const f = (v) => v.toFixed(1);
  el.innerHTML = `<svg class="saidwas" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(up)}, by ${esc(across.toLowerCase())}">
    ${[0, 0.25, 0.5, 0.75, 1].map((v) => `<path class="gridline" d="M${side} ${f(y(v))}H${W - R}"/><text class="end" x="${side - 6}" y="${f(y(v) + 4)}">${v * 100}%</text><text class="mid" x="${f(x(v))}" y="${floor + 15}">${v * 100}%</text>`).join("")}
    <path class="axisline" d="M${side} ${floor}H${W - R}"/><path class="baseline" d="M${f(x(0))} ${f(y(0))}L${f(x(1))} ${f(y(1))}"/><text class="mid" x="${f(x(0.5))}" y="${floor + 31}">${esc(across)}</text>
    ${rows.map((r) => `<g class="tenth" data-k="${r.k}" tabindex="0" role="button" aria-pressed="${on === r.k}" aria-label="Stated ${r.k * 10} to ${r.k * 10 + 10}%: ${num(r.n)} ${esc(units)}, ${pc(r.was)} came true, range ${pc(r.range[0])} to ${pc(r.range[1])}"><title>Stated ${pc(r.said)} on average, was ${pc(r.was)} of ${num(r.n)}. Range ${pc(r.range[0])} to ${pc(r.range[1])}</title>
      <rect class="col" x="${f(x(r.k / 10))}" y="${T}" width="${f(w / 10)}" height="${floor - T}"/><rect class="count" x="${f(x(r.k / 10) + 3)}" y="${f(floor - Math.max(1, (r.n / most) * (bars - 8)))}" width="${f(w / 10 - 6)}" height="${f(Math.max(1, (r.n / most) * (bars - 8)))}"/>
      <path class="range" d="M${f(x(r.said))} ${f(y(r.range[1]))}V${f(y(r.range[0]))}"/><circle class="dot" cx="${f(x(r.said))}" cy="${f(y(r.was))}" r="4"/></g>`).join("")}</svg>`;
  el.querySelectorAll(".tenth").forEach((g) => {
    g.onclick = () => choose(+g.dataset.k);
    g.onkeydown = (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      choose(+g.dataset.k);
    };
  });
}
