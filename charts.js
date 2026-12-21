/**
 * Zero-dependency interactive HiDPI SVG charting module for Sales Forecast Studio.
 * All charts dynamically adapt to container width and current light/dark CSS variables.
 */
(function () {
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function el(tag, attrs = {}, parent = null) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) node.setAttribute(k, String(v));
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function cssVar(name, fallback) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  }

  function niceTicks(minVal, maxVal, targetCount = 5) {
    if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) return [0, 1];
    if (minVal === maxVal) {
      return [0, maxVal || 100];
    }
    const range = maxVal - minVal;
    const roughStep = range / targetCount;
    const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
    const norm = roughStep / mag;
    let step;
    if (norm <= 1) step = 1 * mag;
    else if (norm <= 2) step = 2 * mag;
    else if (norm <= 2.5) step = 2.5 * mag;
    else if (norm <= 5) step = 5 * mag;
    else step = 10 * mag;

    const niceMin = Math.floor(minVal / step) * step;
    const niceMax = Math.ceil(maxVal / step) * step;
    const ticks = [];
    for (let v = niceMin; v <= niceMax + step * 0.001; v += step) {
      ticks.push(Math.abs(v) < 1e-9 ? 0 : +v.toFixed(6));
    }
    return ticks;
  }

  function fmtCompact(v) {
    if (Math.abs(v) >= 1_000_000) return '$' + (v / 1_000_000).toFixed(1) + 'M';
    if (Math.abs(v) >= 1_000) return '$' + (v / 1_000).toFixed(v % 1000 === 0 ? 0 : 1) + 'k';
    return '$' + v.toFixed(0);
  }

  function fmtMoney(v) {
    return '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function getTooltip() {
    return document.getElementById('chartTooltip');
  }

  function showTooltip(evt, html) {
    const tip = getTooltip();
    if (!tip) return;
    tip.innerHTML = html;
    tip.classList.remove('hidden');
    const pad = 14;
    const rect = tip.getBoundingClientRect();
    let left = evt.clientX + pad;
    let top = evt.clientY - rect.height / 2;
    if (left + rect.width > window.innerWidth - 10) left = evt.clientX - rect.width - pad;
    if (top < 10) top = 10;
    if (top + rect.height > window.innerHeight - 10) top = window.innerHeight - rect.height - 10;
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }

  function hideTooltip() {
    const tip = getTooltip();
    if (tip) tip.classList.add('hidden');
  }

  function containerWidth(container, fallback = 700) {
    const w = container.getBoundingClientRect().width;
    return Math.max(300, Math.floor(w || fallback));
  }

  /**
   * 1. Main Hero Projection Line Chart (History vs Future Predictions)
   */
  function renderProjectionChart(container, config) {
    container.innerHTML = '';
    const {
      seriesList,
      futureMonths,
      showHistory,
      showConfidence,
      showTrendline,
      compareAlt,
      altSeriesList,
      formatMonthShort,
      lastHistMonth
    } = config;

    if (!seriesList.length) {
      container.innerHTML = '<div class="chart-empty">Select at least one category above to display predictions.</div>';
      return;
    }

    const W = containerWidth(container, 1000);
    const H = W < 600 ? 320 : 395;
    const margin = { top: 26, right: 28, bottom: 52, left: 68 };
    const iw = W - margin.left - margin.right;
    const ih = H - margin.top - margin.bottom;

    const allX = [];
    if (showHistory) {
      for (let m = 1; m <= lastHistMonth; m++) allX.push(m);
    }
    futureMonths.forEach(m => allX.push(m));
    const uniqueX = [...new Set(allX)].sort((a, b) => a - b);
    if (!uniqueX.length) {
      container.innerHTML = '<div class="chart-empty">Add at least one future month to render projections.</div>';
      return;
    }

    const minX = Math.min(...uniqueX);
    const maxX = Math.max(...uniqueX);
    const xSpan = Math.max(1, maxX - minX);

    let minY = Infinity;
    let maxY = -Infinity;
    const consider = v => {
      if (Number.isFinite(v)) {
        if (v < minY) minY = v;
        if (v > maxY) maxY = v;
      }
    };

    for (const s of seriesList) {
      if (showHistory) s.historyPoints.forEach(p => consider(p.y));
      s.futurePoints.forEach(p => {
        consider(p.y);
        if (showConfidence && p.upper !== undefined) {
          consider(p.upper);
          consider(p.lower);
        }
      });
    }
    if (compareAlt && altSeriesList) {
      altSeriesList.forEach(s => s.futurePoints.forEach(p => consider(p.y)));
    }
    if (!Number.isFinite(minY)) { minY = 0; maxY = 1000; }
    const yPad = (maxY - minY) * 0.08 || 500;
    const yTicks = niceTicks(Math.max(0, minY - yPad), maxY + yPad, 6);
    const yLo = yTicks[0];
    const yHi = yTicks[yTicks.length - 1];

    const sx = x => margin.left + ((x - minX) / xSpan) * iw;
    const sy = y => margin.top + ih - ((y - yLo) / (yHi - yLo)) * ih;

    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Historical and predicted sales chart' }, container);
    const gridColor = cssVar('--chart-grid', '#e2e8f0');
    const axisColor = cssVar('--chart-axis', '#94a3b8');
    const textMuted = cssVar('--text-muted', '#64748b');

    // Forecast zone subtle tint
    if (showHistory && maxX > lastHistMonth + 0.5) {
      const bx = sx(Math.max(minX, lastHistMonth + 0.5));
      el('rect', {
        x: bx, y: margin.top, width: Math.max(0, margin.left + iw - bx), height: ih,
        fill: cssVar('--accent', '#2563eb'), opacity: '0.045', rx: 4
      }, svg);
    }

    // Y gridlines & labels
    yTicks.forEach(t => {
      const y = sy(t);
      el('line', { x1: margin.left, y1: y, x2: margin.left + iw, y2: y, stroke: gridColor, 'stroke-width': 1 }, svg);
      const txt = el('text', {
        x: margin.left - 10, y: y + 4, 'text-anchor': 'end', fill: textMuted, 'font-size': 11.5
      }, svg);
      txt.textContent = fmtCompact(t);
    });

    // X ticks (smart spacing so long horizons stay clean)
    const maxTicks = W < 600 ? 6 : 12;
    const stepX = Math.max(1, Math.ceil(xSpan / maxTicks));
    const xTicks = [];
    for (let x = minX; x <= maxX; x += stepX) xTicks.push(x);
    if (xTicks[xTicks.length - 1] !== maxX) {
      if (maxX - xTicks[xTicks.length - 1] < stepX * 0.45 && xTicks.length > 1) xTicks.pop();
      xTicks.push(maxX);
    }
    xTicks.forEach(x => {
      const px = sx(x);
      el('line', { x1: px, y1: margin.top + ih, x2: px, y2: margin.top + ih + 5, stroke: axisColor }, svg);
      const t1 = el('text', { x: px, y: margin.top + ih + 19, 'text-anchor': 'middle', fill: textMuted, 'font-size': 11 }, svg);
      t1.textContent = `M${x}`;
      const t2 = el('text', { x: px, y: margin.top + ih + 33, 'text-anchor': 'middle', fill: textMuted, 'font-size': 9.5, opacity: 0.8 }, svg);
      t2.textContent = formatMonthShort(x);
    });

    // Axis baseline
    el('line', { x1: margin.left, y1: margin.top + ih, x2: margin.left + iw, y2: margin.top + ih, stroke: axisColor, 'stroke-width': 1.2 }, svg);

    // Forecast boundary line (Month 36.5)
    if (showHistory && maxX > lastHistMonth) {
      const bx = sx(lastHistMonth + 0.5);
      el('line', {
        x1: bx, y1: margin.top, x2: bx, y2: margin.top + ih,
        stroke: '#ef4444', 'stroke-width': 1.6, 'stroke-dasharray': '4 4'
      }, svg);
      const bLabel = el('text', {
        x: Math.min(margin.left + iw - 4, bx + 6), y: margin.top - 8,
        fill: '#ef4444', 'font-size': 10.5, 'font-weight': 700
      }, svg);
      bLabel.textContent = 'Forecast Boundary (M36.5)';
    }

    // Confidence bands (drawn behind lines)
    if (showConfidence) {
      seriesList.forEach(s => {
        if (s.futurePoints.length < 2) return;
        const pts = s.futurePoints.filter(p => p.upper !== undefined);
        if (pts.length < 2) return;
        const topPath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)},${sy(p.upper).toFixed(1)}`).join(' ');
        const botPath = [...pts].reverse().map(p => `L${sx(p.x).toFixed(1)},${sy(p.lower).toFixed(1)}`).join(' ');
        el('path', { d: `${topPath} ${botPath} Z`, fill: s.color, opacity: '0.11' }, svg);
      });
    }

    // Optional historical regression fit line
    if (showTrendline && showHistory) {
      seriesList.forEach(s => {
        if (!s.fitOnHistory || s.fitOnHistory.length < 2) return;
        const d = s.fitOnHistory.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
        el('path', { d, fill: 'none', stroke: s.color, 'stroke-width': 1.5, 'stroke-dasharray': '2 4', opacity: '0.65' }, svg);
      });
    }

    // Optional alternate model comparison line
    if (compareAlt && altSeriesList) {
      altSeriesList.forEach(s => {
        if (s.futurePoints.length < 1) return;
        const pts = s.futurePoints;
        const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
        el('path', { d, fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-dasharray': '2 3', opacity: '0.55' }, svg);
        if (pts.length <= 28) {
          pts.forEach(p => {
            el('circle', { cx: sx(p.x), cy: sy(p.y), r: 3, fill: cssVar('--bg-elevated', '#fff'), stroke: s.color, 'stroke-width': 1.5, opacity: 0.75 }, svg);
          });
        }
      });
    }

    // Main series (History solid + Bridge + Future dashed)
    seriesList.forEach(s => {
      if (showHistory && s.historyPoints.length) {
        const dHist = s.historyPoints.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
        el('path', {
          d: dHist, fill: 'none', stroke: s.color, 'stroke-width': s.isTotal ? 2.8 : 2.3,
          'stroke-linejoin': 'round', 'stroke-linecap': 'round', opacity: s.isTotal ? '0.92' : '0.88'
        }, svg);
        s.historyPoints.forEach(p => {
          el('circle', { cx: sx(p.x), cy: sy(p.y), r: s.isTotal ? 2.6 : 2.8, fill: s.color, opacity: '0.78' }, svg);
        });
      }

      if (s.futurePoints.length) {
        // Subtle bridge from last history point to first forecast point
        if (showHistory && s.historyPoints.length) {
          const lastH = s.historyPoints[s.historyPoints.length - 1];
          const firstF = s.futurePoints[0];
          el('line', {
            x1: sx(lastH.x), y1: sy(lastH.y), x2: sx(firstF.x), y2: sy(firstF.y),
            stroke: s.color, 'stroke-width': 1.6, 'stroke-dasharray': '3 4', opacity: '0.5'
          }, svg);
        }

        const dFut = s.futurePoints.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
        el('path', {
          d: dFut, fill: 'none', stroke: s.color, 'stroke-width': s.isTotal ? 3 : 2.6,
          'stroke-dasharray': '7 5', 'stroke-linecap': 'round'
        }, svg);

        // Forecast markers (diamond/X inspired by notebook's X marker)
        const dense = s.futurePoints.length > 30;
        s.futurePoints.forEach(p => {
          const cx = sx(p.x);
          const cy = sy(p.y);
          const r = dense ? 3 : 5;
          if (!dense) {
            el('polygon', {
              points: `${cx},${cy - r - 1} ${cx + r + 1},${cy} ${cx},${cy + r + 1} ${cx - r - 1},${cy}`,
              fill: s.color, stroke: cssVar('--bg-elevated', '#fff'), 'stroke-width': 1.6
            }, svg);
          } else {
            el('circle', { cx, cy, r, fill: s.color }, svg);
          }
        });
      }
    });

    // Interactive Crosshair & Hover Overlay
    const hoverLine = el('line', {
      x1: 0, y1: margin.top, x2: 0, y2: margin.top + ih,
      stroke: axisColor, 'stroke-width': 1.2, 'stroke-dasharray': '3 3', opacity: 0
    }, svg);
    const hoverDotsG = el('g', {}, svg);

    const hitRect = el('rect', {
      x: margin.left, y: margin.top, width: iw, height: ih, fill: 'transparent', cursor: 'crosshair'
    }, svg);

    hitRect.addEventListener('mousemove', evt => {
      const box = svg.getBoundingClientRect();
      const mouseX = ((evt.clientX - box.left) / box.width) * W;
      // Snap to nearest unique x value
      let bestX = uniqueX[0];
      let bestDist = Infinity;
      for (const x of uniqueX) {
        const d = Math.abs(sx(x) - mouseX);
        if (d < bestDist) { bestDist = d; bestX = x; }
      }
      const px = sx(bestX);
      hoverLine.setAttribute('x1', px);
      hoverLine.setAttribute('x2', px);
      hoverLine.setAttribute('opacity', '0.9');

      hoverDotsG.innerHTML = '';
      const isFuture = bestX > lastHistMonth;
      let rows = '';
      seriesList.forEach(s => {
        const pt = isFuture
          ? s.futurePoints.find(p => p.x === bestX)
          : s.historyPoints.find(p => p.x === bestX);
        if (!pt) return;
        el('circle', {
          cx: px, cy: sy(pt.y), r: 6, fill: s.color, stroke: '#fff', 'stroke-width': 2
        }, hoverDotsG);
        rows += `
          <div class="tooltip-row">
            <span class="tooltip-row-label">
              <span class="tooltip-row-dot" style="background:${s.color}"></span>
              ${s.name}
            </span>
            <strong>${fmtMoney(pt.y)}</strong>
          </div>`;
        if (isFuture && showConfidence && pt.lower !== undefined) {
          rows += `<div class="tooltip-row" style="font-size:10.5px;color:#94a3b8"><span>&nbsp;&nbsp;&nbsp;95% CI</span><span>${fmtCompact(pt.lower)} – ${fmtCompact(pt.upper)}</span></div>`;
        }
        if (isFuture && compareAlt && altSeriesList) {
          const altS = altSeriesList.find(a => a.name === s.name);
          const altP = altS && altS.futurePoints.find(p => p.x === bestX);
          if (altP) {
            rows += `<div class="tooltip-row" style="font-size:10.5px;color:#93c5fd"><span>&nbsp;&nbsp;&nbsp;${altS.modelLabel}</span><span>${fmtMoney(altP.y)}</span></div>`;
          }
        }
      });

      const html = `
        <div class="tooltip-title">
          <span>Month ${bestX} · ${formatMonthShort(bestX)}</span>
          <span class="tooltip-badge ${isFuture ? '' : 'hist'}">${isFuture ? 'Predicted' : 'Historical'}</span>
        </div>
        ${rows}
      `;
      showTooltip(evt, html);
    });

    hitRect.addEventListener('mouseleave', () => {
      hoverLine.setAttribute('opacity', '0');
      hoverDotsG.innerHTML = '';
      hideTooltip();
    });
  }

  /**
   * 2. Grouped Bar Chart — Category-Wise Predicted Sales
   */
  function renderCategoryBarChart(container, config) {
    container.innerHTML = '';
    const { categories, months, getValue, formatMonthShort } = config;
    if (!categories.length || !months.length) {
      container.innerHTML = '<div class="chart-empty">Select categories and future months to compare predictions.</div>';
      return;
    }

    // If too many months selected, sample up to 12 evenly spaced representative months for readable bars
    let displayMonths = months;
    let sampled = false;
    if (months.length > 12) {
      sampled = true;
      displayMonths = [];
      for (let i = 0; i < 12; i++) {
        const idx = Math.round((i / 11) * (months.length - 1));
        if (!displayMonths.includes(months[idx])) displayMonths.push(months[idx]);
      }
    }

    const W = containerWidth(container, 560);
    const H = 300;
    const margin = { top: 20, right: 16, bottom: 48, left: 60 };
    const iw = W - margin.left - margin.right;
    const ih = H - margin.top - margin.bottom;

    let maxY = 0;
    displayMonths.forEach(m => categories.forEach(c => {
      const v = getValue(c.name, m);
      if (v > maxY) maxY = v;
    }));
    const yTicks = niceTicks(0, maxY * 1.1 || 1000, 5);
    const yHi = yTicks[yTicks.length - 1];
    const sy = y => margin.top + ih - (y / yHi) * ih;

    const svg = el('svg', { viewBox: `0 0 ${W} ${H}` }, container);
    const gridColor = cssVar('--chart-grid', '#e2e8f0');
    const textMuted = cssVar('--text-muted', '#64748b');

    yTicks.forEach(t => {
      const y = sy(t);
      el('line', { x1: margin.left, y1: y, x2: margin.left + iw, y2: y, stroke: gridColor }, svg);
      const tx = el('text', { x: margin.left - 8, y: y + 4, 'text-anchor': 'end', fill: textMuted, 'font-size': 11 }, svg);
      tx.textContent = fmtCompact(t);
    });

    const groupW = iw / displayMonths.length;
    const innerGap = Math.max(2, Math.min(8, groupW * 0.08));
    const usableW = Math.max(12, groupW * 0.76);
    const barW = Math.max(4, (usableW - innerGap * (categories.length - 1)) / categories.length);

    displayMonths.forEach((m, gi) => {
      const gx = margin.left + gi * groupW + (groupW - (barW * categories.length + innerGap * (categories.length - 1))) / 2;
      categories.forEach((c, ci) => {
        const val = getValue(c.name, m);
        const bx = gx + ci * (barW + innerGap);
        const by = sy(val);
        const bh = Math.max(0, margin.top + ih - by);
        const rect = el('rect', {
          x: bx, y: by, width: barW, height: bh, rx: Math.min(4, barW / 2),
          fill: c.color, opacity: '0.9', cursor: 'pointer'
        }, svg);
        rect.addEventListener('mousemove', evt => {
          rect.setAttribute('opacity', '1');
          showTooltip(evt, `
            <div class="tooltip-title"><span>Month ${m} · ${formatMonthShort(m)}</span><span class="tooltip-badge">Predicted</span></div>
            <div class="tooltip-row">
              <span class="tooltip-row-label"><span class="tooltip-row-dot" style="background:${c.color}"></span>${c.name}</span>
              <strong>${fmtMoney(val)}</strong>
            </div>
          `);
        });
        rect.addEventListener('mouseleave', () => { rect.setAttribute('opacity', '0.9'); hideTooltip(); });
      });

      const cx = margin.left + gi * groupW + groupW / 2;
      const lx = el('text', { x: cx, y: margin.top + ih + 17, 'text-anchor': 'middle', fill: textMuted, 'font-size': 10.5 }, svg);
      lx.textContent = `M${m}`;
      if (displayMonths.length <= 8) {
        const lx2 = el('text', { x: cx, y: margin.top + ih + 30, 'text-anchor': 'middle', fill: textMuted, 'font-size': 9.2, opacity: 0.78 }, svg);
        lx2.textContent = formatMonthShort(m);
      }
    });

    if (sampled) {
      const note = el('text', { x: margin.left + iw, y: 12, 'text-anchor': 'end', fill: textMuted, 'font-size': 10 }, svg);
      note.textContent = `Showing 12 sampled months of ${months.length}`;
    }
  }

  /**
   * 3. Stacked Area Chart — Cumulative Category Contribution
   */
  function renderStackedAreaChart(container, config) {
    container.innerHTML = '';
    const { categories, timeline, getPointValue, lastHistMonth, formatMonthShort } = config;
    if (!categories.length || !timeline.length) {
      container.innerHTML = '<div class="chart-empty">No data selected.</div>';
      return;
    }

    const W = containerWidth(container, 560);
    const H = 300;
    const margin = { top: 20, right: 18, bottom: 44, left: 60 };
    const iw = W - margin.left - margin.right;
    const ih = H - margin.top - margin.bottom;

    const minX = timeline[0];
    const maxX = timeline[timeline.length - 1];
    const xSpan = Math.max(1, maxX - minX);

    // Build stacked polygons bottom-up
    const cumulative = timeline.map(() => 0);
    const layers = categories.map(c => {
      const low = [...cumulative];
      const high = timeline.map((m, i) => {
        const v = Math.max(0, getPointValue(c.name, m));
        cumulative[i] += v;
        return cumulative[i];
      });
      return { cat: c, low, high };
    });

    const maxY = Math.max(...cumulative, 100);
    const yTicks = niceTicks(0, maxY * 1.06, 5);
    const yHi = yTicks[yTicks.length - 1];
    const sx = x => margin.left + ((x - minX) / xSpan) * iw;
    const sy = y => margin.top + ih - (y / yHi) * ih;

    const svg = el('svg', { viewBox: `0 0 ${W} ${H}` }, container);
    const gridColor = cssVar('--chart-grid', '#e2e8f0');
    const textMuted = cssVar('--text-muted', '#64748b');
    const axisColor = cssVar('--chart-axis', '#94a3b8');

    yTicks.forEach(t => {
      const y = sy(t);
      el('line', { x1: margin.left, y1: y, x2: margin.left + iw, y2: y, stroke: gridColor }, svg);
      const tx = el('text', { x: margin.left - 8, y: y + 4, 'text-anchor': 'end', fill: textMuted, 'font-size': 11 }, svg);
      tx.textContent = fmtCompact(t);
    });

    layers.forEach(layer => {
      const top = timeline.map((m, i) => `${i === 0 ? 'M' : 'L'}${sx(m).toFixed(1)},${sy(layer.high[i]).toFixed(1)}`).join(' ');
      const bot = [...timeline].reverse().map((m, ri) => {
        const i = timeline.length - 1 - ri;
        return `L${sx(m).toFixed(1)},${sy(layer.low[i]).toFixed(1)}`;
      }).join(' ');
      el('path', { d: `${top} ${bot} Z`, fill: layer.cat.color, opacity: '0.68' }, svg);
      el('path', { d: top, fill: 'none', stroke: layer.cat.color, 'stroke-width': 1.7 }, svg);
    });

    // Forecast boundary
    if (maxX > lastHistMonth && minX < lastHistMonth) {
      const bx = sx(lastHistMonth + 0.5);
      el('line', { x1: bx, y1: margin.top, x2: bx, y2: margin.top + ih, stroke: '#ef4444', 'stroke-width': 1.5, 'stroke-dasharray': '4 4' }, svg);
      const bl = el('text', { x: Math.min(margin.left + iw - 4, bx + 5), y: margin.top + 11, fill: '#ef4444', 'font-size': 9.8, 'font-weight': 700 }, svg);
      bl.textContent = 'Forecast →';
    }

    const stepX = Math.max(1, Math.ceil(xSpan / 8));
    for (let x = minX; x <= maxX; x += stepX) {
      const tx = el('text', { x: sx(x), y: margin.top + ih + 18, 'text-anchor': 'middle', fill: textMuted, 'font-size': 10.5 }, svg);
      tx.textContent = `M${x}`;
    }

    // Hover line
    const hLine = el('line', { x1: 0, y1: margin.top, x2: 0, y2: margin.top + ih, stroke: axisColor, 'stroke-dasharray': '3 3', opacity: 0 }, svg);
    const hit = el('rect', { x: margin.left, y: margin.top, width: iw, height: ih, fill: 'transparent', cursor: 'crosshair' }, svg);
    hit.addEventListener('mousemove', evt => {
      const box = svg.getBoundingClientRect();
      const mx = ((evt.clientX - box.left) / box.width) * W;
      let bi = 0, bd = Infinity;
      timeline.forEach((m, i) => {
        const d = Math.abs(sx(m) - mx);
        if (d < bd) { bd = d; bi = i; }
      });
      const m = timeline[bi];
      hLine.setAttribute('x1', sx(m));
      hLine.setAttribute('x2', sx(m));
      hLine.setAttribute('opacity', '0.9');
      const isFut = m > lastHistMonth;
      let total = 0;
      let rows = '';
      [...categories].reverse().forEach(c => {
        const v = getPointValue(c.name, m);
        total += v;
        rows += `<div class="tooltip-row"><span class="tooltip-row-label"><span class="tooltip-row-dot" style="background:${c.color}"></span>${c.name}</span><strong>${fmtMoney(v)}</strong></div>`;
      });
      rows += `<div class="tooltip-ci" style="display:flex;justify-content:space-between;color:#fff;font-weight:700"><span>Combined Total</span><span>${fmtMoney(total)}</span></div>`;
      showTooltip(evt, `<div class="tooltip-title"><span>Month ${m} · ${formatMonthShort(m)}</span><span class="tooltip-badge ${isFut ? '' : 'hist'}">${isFut ? 'Predicted' : 'Historical'}</span></div>${rows}`);
    });
    hit.addEventListener('mouseleave', () => { hLine.setAttribute('opacity', '0'); hideTooltip(); });
  }

  /**
   * 4. Horizontal Revenue Share Bars + Donut
   */
  function renderShareChart(container, config) {
    container.innerHTML = '';
    const { items } = config;
    const total = items.reduce((s, it) => s + it.total, 0);
    if (!items.length || total <= 0) {
      container.innerHTML = '<div class="chart-empty">No forecast data to summarize.</div>';
      return;
    }

    const W = containerWidth(container, 560);
    const H = 250;
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}` }, container);
    const textMain = cssVar('--text', '#0f172a');
    const textMuted = cssVar('--text-muted', '#64748b');
    const track = cssVar('--bg-muted', '#eef2f7');

    // Donut on left
    const cx = Math.min(115, W * 0.24);
    const cy = H / 2;
    const r = Math.min(76, cx - 22);
    const strokeW = 24;
    const circ = 2 * Math.PI * r;
    let offset = 0;

    items.forEach(it => {
      const frac = it.total / total;
      const seg = frac * circ;
      const circle = el('circle', {
        cx, cy, r, fill: 'none', stroke: it.color, 'stroke-width': strokeW,
        'stroke-dasharray': `${seg.toFixed(2)} ${circ.toFixed(2)}`,
        'stroke-dashoffset': (-offset).toFixed(2),
        transform: `rotate(-90 ${cx} ${cy})`,
        cursor: 'pointer'
      }, svg);
      circle.addEventListener('mousemove', evt => {
        showTooltip(evt, `
          <div class="tooltip-title"><span>${it.name}</span><span class="tooltip-badge">${(frac * 100).toFixed(1)}%</span></div>
          <div class="tooltip-row"><span>Predicted Total</span><strong>${fmtMoney(it.total)}</strong></div>
        `);
      });
      circle.addEventListener('mouseleave', hideTooltip);
      offset += seg;
    });

    const centerLbl = el('text', { x: cx, y: cy - 4, 'text-anchor': 'middle', fill: textMuted, 'font-size': 10.5 }, svg);
    centerLbl.textContent = 'Total Forecast';
    const centerVal = el('text', { x: cx, y: cy + 14, 'text-anchor': 'middle', fill: textMain, 'font-size': 14.5, 'font-weight': 700 }, svg);
    centerVal.textContent = fmtCompact(total);

    // Breakdown bars on right
    const rx = cx + r + 42;
    const rw = Math.max(120, W - rx - 18);
    const rowStep = Math.min(54, (H - 32) / items.length);
    const startY = cy - ((items.length - 1) * rowStep) / 2 - 8;

    items.forEach((it, idx) => {
      const pct = (it.total / total) * 100;
      const y = startY + idx * rowStep;
      const label = el('text', { x: rx, y, fill: textMain, 'font-size': 12.5, 'font-weight': 600 }, svg);
      label.textContent = it.name;
      const valTxt = el('text', { x: rx + rw, y, 'text-anchor': 'end', fill: textMain, 'font-size': 12, 'font-weight': 700 }, svg);
      valTxt.textContent = `${fmtMoney(it.total)} (${pct.toFixed(1)}%)`;
      el('rect', { x: rx, y: y + 7, width: rw, height: 10, rx: 5, fill: track }, svg);
      el('rect', { x: rx, y: y + 7, width: Math.max(4, (pct / 100) * rw), height: 10, rx: 5, fill: it.color }, svg);
    });
  }

  /**
   * 5. Box Plot — Historical Distribution & Variability (Cell 6 Subplot 3)
   */
  function renderBoxPlotChart(container, config) {
    container.innerHTML = '';
    const { items } = config;
    if (!items.length) {
      container.innerHTML = '<div class="chart-empty">Select at least one category.</div>';
      return;
    }

    const W = containerWidth(container, 560);
    const H = 250;
    const margin = { top: 20, right: 20, bottom: 38, left: 60 };
    const iw = W - margin.left - margin.right;
    const ih = H - margin.top - margin.bottom;

    let minY = Infinity, maxY = -Infinity;
    items.forEach(it => {
      if (it.stats.min < minY) minY = it.stats.min;
      if (it.stats.max > maxY) maxY = it.stats.max;
    });
    const yTicks = niceTicks(Math.max(0, minY - 600), maxY + 600, 5);
    const yLo = yTicks[0], yHi = yTicks[yTicks.length - 1];
    const sy = y => margin.top + ih - ((y - yLo) / (yHi - yLo)) * ih;

    const svg = el('svg', { viewBox: `0 0 ${W} ${H}` }, container);
    const gridColor = cssVar('--chart-grid', '#e2e8f0');
    const textMuted = cssVar('--text-muted', '#64748b');
    const textMain = cssVar('--text', '#0f172a');

    yTicks.forEach(t => {
      const y = sy(t);
      el('line', { x1: margin.left, y1: y, x2: margin.left + iw, y2: y, stroke: gridColor }, svg);
      const tx = el('text', { x: margin.left - 8, y: y + 4, 'text-anchor': 'end', fill: textMuted, 'font-size': 11 }, svg);
      tx.textContent = fmtCompact(t);
    });

    const slotW = iw / items.length;
    const boxW = Math.min(72, slotW * 0.48);

    items.forEach((it, i) => {
      const cx = margin.left + slotW * i + slotW / 2;
      const st = it.stats;
      const g = el('g', { cursor: 'pointer' }, svg);

      // Whisker vertical line
      el('line', { x1: cx, y1: sy(st.min), x2: cx, y2: sy(st.max), stroke: it.color, 'stroke-width': 2 }, g);
      // Whisker caps
      el('line', { x1: cx - boxW * 0.3, y1: sy(st.min), x2: cx + boxW * 0.3, y2: sy(st.min), stroke: it.color, 'stroke-width': 2 }, g);
      el('line', { x1: cx - boxW * 0.3, y1: sy(st.max), x2: cx + boxW * 0.3, y2: sy(st.max), stroke: it.color, 'stroke-width': 2 }, g);
      // IQR Box
      const yQ3 = sy(st.q3), yQ1 = sy(st.q1);
      el('rect', {
        x: cx - boxW / 2, y: yQ3, width: boxW, height: Math.max(4, yQ1 - yQ3),
        rx: 6, fill: it.soft, stroke: it.color, 'stroke-width': 2
      }, g);
      // Median line
      el('line', { x1: cx - boxW / 2, y1: sy(st.median), x2: cx + boxW / 2, y2: sy(st.median), stroke: it.color, 'stroke-width': 3 }, g);
      // Mean dot
      el('circle', { cx, cy: sy(st.mean), r: 4.5, fill: '#fff', stroke: it.color, 'stroke-width': 2.2 }, g);

      const lbl = el('text', { x: cx, y: margin.top + ih + 22, 'text-anchor': 'middle', fill: textMain, 'font-size': 12, 'font-weight': 600 }, g);
      lbl.textContent = it.name;

      // Hit area for tooltip
      const hit = el('rect', { x: cx - slotW / 2, y: margin.top, width: slotW, height: ih, fill: 'transparent' }, g);
      hit.addEventListener('mousemove', evt => {
        showTooltip(evt, `
          <div class="tooltip-title"><span>${it.name}</span><span class="tooltip-badge hist">M1–M36</span></div>
          <div class="tooltip-row"><span>Max</span><strong>${fmtMoney(st.max)}</strong></div>
          <div class="tooltip-row"><span>Q3 (75%)</span><strong>${fmtMoney(st.q3)}</strong></div>
          <div class="tooltip-row"><span>Median</span><strong>${fmtMoney(st.median)}</strong></div>
          <div class="tooltip-row"><span>Mean</span><strong>${fmtMoney(st.mean)}</strong></div>
          <div class="tooltip-row"><span>Q1 (25%)</span><strong>${fmtMoney(st.q1)}</strong></div>
          <div class="tooltip-row"><span>Min</span><strong>${fmtMoney(st.min)}</strong></div>
          <div class="tooltip-ci">Std Dev: ${fmtMoney(st.std)} · 36M Total: ${fmtMoney(st.total)}</div>
        `);
      });
      hit.addEventListener('mouseleave', hideTooltip);
    });
  }

  /**
   * 6. Baseline Single-Series Chart (Notebook Cells 0–2)
   */
  function renderBaselineChart(container, sales, model, formatMonthShort) {
    container.innerHTML = '';
    const W = containerWidth(container, 560);
    const H = 260;
    const margin = { top: 20, right: 20, bottom: 38, left: 60 };
    const iw = W - margin.left - margin.right;
    const ih = H - margin.top - margin.bottom;
    const future = [37, 38, 39, 40, 41, 42, 48];
    const maxX = 48;
    const ys = [...sales, ...future.map(m => model.intercept + model.slope * m)];
    const yTicks = niceTicks(Math.min(...ys) - 400, Math.max(...ys) + 400, 5);
    const yLo = yTicks[0], yHi = yTicks[yTicks.length - 1];
    const sx = x => margin.left + ((x - 1) / (maxX - 1)) * iw;
    const sy = y => margin.top + ih - ((y - yLo) / (yHi - yLo)) * ih;

    const svg = el('svg', { viewBox: `0 0 ${W} ${H}` }, container);
    const gridColor = cssVar('--chart-grid', '#e2e8f0');
    const textMuted = cssVar('--text-muted', '#64748b');

    yTicks.forEach(t => {
      const y = sy(t);
      el('line', { x1: margin.left, y1: y, x2: margin.left + iw, y2: y, stroke: gridColor }, svg);
      const tx = el('text', { x: margin.left - 8, y: y + 4, 'text-anchor': 'end', fill: textMuted, 'font-size': 11 }, svg);
      tx.textContent = fmtCompact(t);
    });

    const bx = sx(36.5);
    el('line', { x1: bx, y1: margin.top, x2: bx, y2: margin.top + ih, stroke: '#ef4444', 'stroke-dasharray': '4 4' }, svg);

    const dHist = sales.map((v, i) => `${i === 0 ? 'M' : 'L'}${sx(i + 1).toFixed(1)},${sy(v).toFixed(1)}`).join(' ');
    el('path', { d: dHist, fill: 'none', stroke: '#2563eb', 'stroke-width': 2.2 }, svg);

    const dLine = `M${sx(1).toFixed(1)},${sy(model.intercept + model.slope).toFixed(1)} L${sx(48).toFixed(1)},${sy(model.intercept + model.slope * 48).toFixed(1)}`;
    el('path', { d: dLine, fill: 'none', stroke: '#7c3aed', 'stroke-width': 2, 'stroke-dasharray': '6 4' }, svg);

    [39, 42, 48].forEach(m => {
      const val = model.intercept + model.slope * m;
      const c = el('circle', { cx: sx(m), cy: sy(val), r: 5, fill: '#7c3aed', stroke: '#fff', 'stroke-width': 1.5, cursor: 'pointer' }, svg);
      c.addEventListener('mousemove', evt => {
        showTooltip(evt, `<div class="tooltip-title"><span>Month ${m} · ${formatMonthShort(m)}</span><span class="tooltip-badge">Baseline</span></div><div class="tooltip-row"><span>Predicted</span><strong>${fmtMoney(val)}</strong></div>`);
      });
      c.addEventListener('mouseleave', hideTooltip);
    });

    [1, 12, 24, 36, 42, 48].forEach(m => {
      const tx = el('text', { x: sx(m), y: margin.top + ih + 19, 'text-anchor': 'middle', fill: textMuted, 'font-size': 10.5 }, svg);
      tx.textContent = `M${m}`;
    });
  }

  window.SalesCharts = {
    renderProjectionChart,
    renderCategoryBarChart,
    renderStackedAreaChart,
    renderShareChart,
    renderBoxPlotChart,
    renderBaselineChart,
    fmtMoney,
    fmtCompact
  };
})();
