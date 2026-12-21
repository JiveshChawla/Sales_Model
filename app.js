(function () {
  const DATA = window.SALES_MODEL_DATA;
  const C = window.SalesCharts;
  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const LAST_HIST = DATA.meta.lastHistoricalMonth; // 36 (Dec 2026)
  const MAX_FUTURE = 240; // Dec 2043

  const state = {
    category: 'ALL',        // 'ALL' or category name
    preset: '3',            // '3' | '6' | '12' | '24' | 'custom'
    customMode: 'range',    // 'range' | 'specific'
    fromMonth: 37,
    toMonth: 42,
    specificMonths: [39, 42, 48],
    chartView: 'line'       // 'line' | 'bar'
  };

  function toCalendar(m) {
    const base = DATA.meta.baseCalendarYear * 12 + (DATA.meta.baseCalendarMonth - 1);
    const total = base + (m - 1);
    const year = Math.floor(total / 12);
    const mo = total % 12;
    return {
      label: `${MONTH_NAMES[mo]} ${year}`,
      value: `${year}-${String(mo + 1).padStart(2, '0')}`
    };
  }

  function toMonthIndex(ym) {
    if (!ym || !ym.includes('-')) return null;
    const [y, m] = ym.split('-').map(Number);
    if (!y || !m) return null;
    const base = DATA.meta.baseCalendarYear * 12 + (DATA.meta.baseCalendarMonth - 1);
    return (y * 12 + (m - 1)) - base + 1;
  }

  function formatMonthShort(m) {
    return toCalendar(m).label;
  }

  function predict(catName, m) {
    const md = DATA.models.linear[catName];
    return Math.max(0, md.intercept + md.slope * m);
  }

  function getActiveCategories() {
    if (state.category === 'ALL') return DATA.categories;
    return DATA.categories.filter(c => c.name === state.category);
  }

  function getFutureMonths() {
    if (state.preset === 'custom') {
      if (state.customMode === 'specific') {
        return [...new Set(state.specificMonths)].filter(m => m > LAST_HIST && m <= MAX_FUTURE).sort((a, b) => a - b);
      }
      const list = [];
      for (let m = state.fromMonth; m <= state.toMonth; m++) list.push(m);
      return list;
    }
    const count = Number(state.preset);
    const list = [];
    for (let m = LAST_HIST + 1; m <= LAST_HIST + count; m++) list.push(m);
    return list;
  }

  function fmtMoneyShort(v) {
    return '$' + Math.round(v).toLocaleString('en-US');
  }

  function renderCategoryButtons() {
    const wrap = document.getElementById('categoryButtons');
    wrap.innerHTML = '';

    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = `pill ${state.category === 'ALL' ? 'active' : ''}`;
    allBtn.textContent = 'All Categories';
    allBtn.addEventListener('click', () => {
      state.category = 'ALL';
      renderCategoryButtons();
      render();
    });
    wrap.appendChild(allBtn);

    DATA.categories.forEach(cat => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pill ${state.category === cat.name ? 'active' : ''}`;
      btn.style.setProperty('--pill-color', cat.color);
      btn.style.setProperty('--pill-soft', cat.soft);
      btn.innerHTML = `<span class="dot"></span>${cat.name}`;
      btn.addEventListener('click', () => {
        state.category = cat.name;
        renderCategoryButtons();
        render();
      });
      wrap.appendChild(btn);
    });
  }

  function renderCustomChips() {
    const box = document.getElementById('selectedChips');
    if (state.customMode !== 'specific' || !state.specificMonths.length) {
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }
    box.classList.remove('hidden');
    box.innerHTML = '';
    [...state.specificMonths].sort((a, b) => a - b).forEach(m => {
      const chip = document.createElement('span');
      chip.className = 'month-chip';
      chip.innerHTML = `${formatMonthShort(m)} (M${m})`;
      const x = document.createElement('button');
      x.type = 'button';
      x.innerHTML = '&times;';
      x.setAttribute('aria-label', `Remove ${formatMonthShort(m)}`);
      x.addEventListener('click', () => {
        state.specificMonths = state.specificMonths.filter(v => v !== m);
        renderCustomChips();
        render();
      });
      chip.appendChild(x);
      box.appendChild(chip);
    });
  }

  function renderSummary(cats, months) {
    if (!months.length) {
      document.getElementById('statTotal').textContent = '$0';
      document.getElementById('statTotalNote').textContent = 'Pick at least one future month';
      document.getElementById('statTopCat').textContent = '—';
      document.getElementById('statGrowth').textContent = '—';
      return;
    }

    let total = 0;
    const totalsByCat = {};
    cats.forEach(c => { totalsByCat[c.name] = 0; });
    months.forEach(m => {
      cats.forEach(c => {
        const val = predict(c.name, m);
        total += val;
        totalsByCat[c.name] += val;
      });
    });

    const top = cats.reduce((best, c) => (totalsByCat[c.name] > best.val ? { name: c.name, val: totalsByCat[c.name], color: c.color } : best), { name: '', val: -1, color: '' });
    const baseM36 = cats.reduce((s, c) => s + DATA.history[c.name][LAST_HIST - 1], 0);
    const lastM = months[months.length - 1];
    const lastPred = cats.reduce((s, c) => s + predict(c.name, lastM), 0);
    const growth = baseM36 > 0 ? ((lastPred - baseM36) / baseM36) * 100 : 0;

    document.getElementById('statTotal').textContent = fmtMoneyShort(total);
    document.getElementById('statTotalNote').textContent =
      months.length === 1
        ? `Predicted for ${formatMonthShort(months[0])}`
        : `Across ${months.length} months (${formatMonthShort(months[0])} – ${formatMonthShort(lastM)})`;

    const topEl = document.getElementById('statTopCat');
    topEl.textContent = top.name;
    topEl.style.color = top.color;
    document.getElementById('statTopNote').textContent = fmtMoneyShort(top.val) + ' predicted';

    const gEl = document.getElementById('statGrowth');
    gEl.textContent = `${growth >= 0 ? '+' : ''}${growth.toFixed(1)}%`;
    gEl.style.color = growth >= 0 ? 'var(--success)' : '#dc2626';
    document.getElementById('statGrowthNote').textContent = `${formatMonthShort(lastM)} vs Dec 2026`;
  }

  function renderChart(cats, months) {
    const legend = document.getElementById('chartLegend');
    const container = document.getElementById('mainChart');
    const title = document.getElementById('chartTitle');
    const sub = document.getElementById('chartSubtitle');

    legend.innerHTML = cats.map(c =>
      `<span class="legend-item"><span class="legend-dot" style="background:${c.color}"></span>${c.name}</span>`
    ).join('');

    if (state.chartView === 'line') {
      title.textContent = 'Sales Trend & Future Prediction';
      sub.textContent = 'Solid line = past sales (2024–2026) · Dashed line = predicted future sales';
      const seriesList = cats.map(cat => ({
        name: cat.name,
        color: cat.color,
        isTotal: false,
        historyPoints: DATA.months.map((m, i) => ({ x: m, y: DATA.history[cat.name][i] })),
        futurePoints: months.map(m => ({ x: m, y: predict(cat.name, m) }))
      }));

      C.renderProjectionChart(container, {
        seriesList,
        futureMonths: months,
        showHistory: true,
        showConfidence: false,
        showTrendline: false,
        compareAlt: false,
        altSeriesList: [],
        formatMonthShort,
        lastHistMonth: LAST_HIST
      });
    } else {
      title.textContent = 'Predicted Sales Comparison';
      sub.textContent = 'Monthly forecast for each selected category';
      C.renderCategoryBarChart(container, {
        categories: cats,
        months,
        getValue: (catName, m) => predict(catName, m),
        formatMonthShort
      });
    }
  }

  function renderTable(cats, months) {
    const table = document.getElementById('forecastTable');
    if (!months.length) {
      table.innerHTML = '<tbody><tr><td style="text-align:center;color:var(--text-muted);padding:24px">Add a future month to see predictions.</td></tr></tbody>';
      return;
    }

    const head = `<thead><tr>
      <th>Month</th>
      ${cats.map(c => `<th><span class="cat-dot" style="background:${c.color}"></span>${c.name}</th>`).join('')}
      ${cats.length > 1 ? '<th>Total</th>' : ''}
    </tr></thead>`;

    const colSums = cats.map(() => 0);
    let grand = 0;

    const body = months.map(m => {
      const vals = cats.map((c, i) => {
        const v = predict(c.name, m);
        colSums[i] += v;
        return v;
      });
      const rowTotal = vals.reduce((a, b) => a + b, 0);
      grand += rowTotal;
      return `<tr>
        <td><strong>${formatMonthShort(m)}</strong><span class="month-sub">Month ${m}</span></td>
        ${vals.map(v => `<td>${C.fmtMoney(v)}</td>`).join('')}
        ${cats.length > 1 ? `<td><strong>${C.fmtMoney(rowTotal)}</strong></td>` : ''}
      </tr>`;
    }).join('');

    const foot = months.length > 1 ? `<tfoot><tr>
      <td>Total (${months.length} months)</td>
      ${colSums.map(v => `<td>${C.fmtMoney(v)}</td>`).join('')}
      ${cats.length > 1 ? `<td>${C.fmtMoney(grand)}</td>` : ''}
    </tr></tfoot>` : '';

    table.innerHTML = head + `<tbody>${body}</tbody>` + foot;
  }

  function render() {
    const cats = getActiveCategories();
    const months = getFutureMonths();
    renderSummary(cats, months);
    renderChart(cats, months);
    renderTable(cats, months);
  }

  function downloadCsv() {
    const cats = getActiveCategories();
    const months = getFutureMonths();
    if (!months.length) return;
    const header = ['Month', 'Date', ...cats.map(c => c.name), ...(cats.length > 1 ? ['Total'] : [])];
    const rows = [header.join(',')];
    months.forEach(m => {
      const vals = cats.map(c => predict(c.name, m).toFixed(2));
      const total = vals.reduce((s, v) => s + Number(v), 0).toFixed(2);
      rows.push([m, `"${formatMonthShort(m)}"`, ...vals, ...(cats.length > 1 ? [total] : [])].join(','));
    });
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sales_forecast_${months[0]}_to_${months[months.length - 1]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function bindEvents() {
    // Theme toggle
    const saved = localStorage.getItem('sfs-theme');
    if (saved === 'dark' || saved === 'light') {
      document.documentElement.setAttribute('data-theme', saved);
    }
    document.getElementById('themeToggleBtn').addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('sfs-theme', next);
      render();
    });

    // Presets
    document.querySelectorAll('[data-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.preset = btn.dataset.preset;
        document.querySelectorAll('[data-preset]').forEach(b => b.classList.toggle('active', b === btn));
        document.getElementById('customMonthBox').classList.toggle('hidden', state.preset !== 'custom');
        renderCustomChips();
        render();
      });
    });

    // Custom range
    document.getElementById('applyRangeBtn').addEventListener('click', () => {
      const hint = document.getElementById('customHint');
      const s = toMonthIndex(document.getElementById('fromDate').value);
      const e = toMonthIndex(document.getElementById('toDate').value);
      if (!s || !e || s <= LAST_HIST || e <= LAST_HIST) {
        hint.textContent = 'Please select months from Jan 2027 onwards.';
        return;
      }
      state.customMode = 'range';
      state.fromMonth = Math.min(s, e);
      state.toMonth = Math.min(MAX_FUTURE, Math.max(s, e));
      hint.textContent = `Showing ${state.toMonth - state.fromMonth + 1} months`;
      renderCustomChips();
      render();
    });

    // Custom single month add
    document.getElementById('addSingleBtn').addEventListener('click', () => {
      const hint = document.getElementById('customHint');
      const m = toMonthIndex(document.getElementById('singleDate').value);
      if (!m || m <= LAST_HIST || m > MAX_FUTURE) {
        hint.textContent = 'Choose a month between Jan 2027 and Dec 2043.';
        return;
      }
      if (state.customMode !== 'specific') {
        state.customMode = 'specific';
        state.specificMonths = [];
      }
      if (!state.specificMonths.includes(m)) state.specificMonths.push(m);
      hint.textContent = '';
      renderCustomChips();
      render();
    });

    // Line / Bar chart toggle
    document.querySelectorAll('[data-view]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.chartView = btn.dataset.view;
        document.querySelectorAll('[data-view]').forEach(b => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', active);
        });
        render();
      });
    });

    document.getElementById('downloadCsvBtn').addEventListener('click', downloadCsv);

    let timer;
    window.addEventListener('resize', () => {
      clearTimeout(timer);
      timer = setTimeout(render, 120);
    });
  }

  renderCategoryButtons();
  bindEvents();
  render();
})();
