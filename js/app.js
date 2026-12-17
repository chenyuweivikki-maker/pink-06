/* 我的老六 · 页面与交互 */

import * as D from './data.js?v=1.4.0';
import * as S from './store.js?v=1.4.0';
import * as AI from './ai.js?v=1.4.0';

const viewEl = document.getElementById('view');
const tabbarEl = document.getElementById('tabbar');
const overlayRoot = document.getElementById('overlay-root');
const toastRoot = document.getElementById('toast-root');

overlayRoot.innerHTML = '<div id="sheet-root"></div><div id="confirm-root"></div>';
const sheetRoot = document.getElementById('sheet-root');
const confirmRoot = document.getElementById('confirm-root');

const loaded = S.loadState();
let state = loaded.state;
let toastTimer = null;
let exporting = false;

const ui = {
  tab: 'home',
  ledgerMonth: D.currentMonthKey(),
  ledgerCategory: 'all',
  trendMode: 'monthly',
  sheet: null,
  confirm: null,
};

const objectUrls = new Set();
const TABS = ['home', 'ledger', 'loan', 'me'];
const TREND_MODES = [
  { id: 'monthly', label: '近6月' },
  { id: 'yearly', label: '近1年' },
  { id: 'all', label: '全部' },
  { id: 'daily', label: '每日' },
];
const MAX_ATTACHMENTS = 4;

/* ============================================================
   启动
   ============================================================ */

init();

function init() {
  bindEvents();
  renderAll();
  registerServiceWorker();

  if (loaded.warning) {
    setTimeout(() => {
      if (!ui.sheet) toast(loaded.warning, 'warn', 5200);
    }, 500);
  } else if (loaded.fresh) {
    setTimeout(() => {
      if (!ui.sheet) toast('账本准备好了，慢慢记就好。', 'info', 2800);
    }, 650);
  }
}

function bindEvents() {
  document.addEventListener('click', handleDocumentClick);
  document.addEventListener('submit', handleDocumentSubmit);
  document.addEventListener('change', handleDocumentChange);
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (ui.confirm) {
      closeConfirm();
    } else if (ui.sheet) {
      closeSheet();
    }
  });
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
  const start = () => {
    navigator.serviceWorker.register('./sw.js').then(() => {
      // 离线壳交给 Service Worker；这里不需要额外初始化。
    }).catch((error) => {
      console.warn('离线缓存注册失败', error);
    });
  };
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}

/* ============================================================
   基础 UI 工具
   ============================================================ */

function esc(value) {
  return D.escapeHTML(value);
}

function icon(name, className = '') {
  return `<svg class="ico ${className}" aria-hidden="true" focusable="false"><use href="#i-${name}"></use></svg>`;
}

function cloneState() {
  return JSON.parse(JSON.stringify(state));
}


function money(value, digits = 2) {
  return D.money(value, digits);
}

function compactMoney(value) {
  return D.compactMoney(value);
}

function syncBodyLock() {
  const locked = Boolean(ui.sheet || ui.confirm);
  document.documentElement.classList.toggle('modal-open', locked);
  document.body.classList.toggle('modal-open', locked);
}

function toast(message, tone = 'ok', duration = 2600) {
  if (!toastRoot) return;
  const iconName = tone === 'warn' ? 'info' : 'check';
  toastRoot.innerHTML = `<div class="toast ${tone}">${icon(iconName)}<span>${esc(message)}</span></div>`;
  const node = toastRoot.firstElementChild;
  requestAnimationFrame(() => node?.classList.add('show'));
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    node?.classList.remove('show');
    window.setTimeout(() => {
      if (toastRoot.firstElementChild === node) toastRoot.innerHTML = '';
    }, 260);
  }, duration);
}

function clearToast() {
  window.clearTimeout(toastTimer);
  if (toastRoot) toastRoot.innerHTML = '';
}

function revokeAllObjectUrls() {
  for (const url of objectUrls) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // 忽略单个失效的 object URL。
    }
  }
  objectUrls.clear();
}

function revokeObjectUrl(url) {
  if (!url) return;
  try {
    URL.revokeObjectURL(url);
  } catch {
    // ignore
  }
  objectUrls.delete(url);
}

function relativeDayLabel(ymd) {
  if (!ymd) return '';
  const diff = D.daysBetween(ymd, D.todayYMD());
  if (diff === 0) return '今天';
  if (diff === 1) return '昨天';
  const date = D.parseYMD(ymd);
  return date ? D.weekdayShort(date) : '';
}

function currentYear() {
  return new Date().getFullYear();
}

function shortDateWithYear(ymd) {
  return D.dateLabel(ymd, { year: String(ymd).slice(0, 4) !== String(currentYear()), weekday: false });
}

/* ============================================================
   导航
   ============================================================ */

function renderTabbar() {
  tabbarEl.querySelectorAll('.tab-btn').forEach((button) => {
    const active = button.dataset.tab === ui.tab;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
}

function renderAll() {
  renderTabbar();
  renderView();
  syncBodyLock();
}

function renderView() {
  let html = '';
  if (ui.tab === 'home') html = homeHTML();
  else if (ui.tab === 'ledger') html = ledgerHTML();
  else if (ui.tab === 'loan') html = loanHTML();
  else if (ui.tab === 'me') html = meHTML();
  if (viewEl) viewEl.innerHTML = html;
}

function switchTab(tab) {
  if (!TABS.includes(tab)) return;
  if (ui.sheet || ui.confirm) return;
  ui.tab = tab;
  renderAll();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

/* ============================================================
   通用顶部栏
   ============================================================ */

function brandMark() {
  return `<span class="brand-mark" aria-hidden="true">${icon('car')}</span>`;
}

function topbarHTML({ title, subtitle, right = '', brandTag = 'h1' }) {
  return `
    <header class="topbar">
      <div class="brand">
        ${brandMark()}
        <div class="brand-copy">
          <${brandTag} class="brand-name">${esc(title)}</${brandTag}>
          <p class="brand-sub">${esc(subtitle)}</p>
        </div>
      </div>
      ${right}
    </header>
  `;
}


function datePill() {
  const now = new Date();
  return `<div class="date-pill"><b>${now.getMonth() + 1}月${now.getDate()}日</b><span>${D.weekdayShort(now)}</span></div>`;
}

/* ============================================================
   首页
   ============================================================ */

function homeHTML() {
  const now = new Date();
  const odometer = D.getOdometerSummary(state);
  const monthKey = D.currentMonthKey();
  const monthExpenses = D.getMonthlyExpenses(state.expenses, monthKey);
  const monthTotal = D.expenseTotal(monthExpenses);
  const recent = [...state.expenses].sort(D.sortRecordsDesc).slice(0, 3);
  const nickname = state.vehicle.nickname || '小粉';
  const brandSubtitle = `${state.vehicle.model} · ${state.vehicle.color}`;
  let monthMeta = '还没有记录';
  if (monthExpenses.length) monthMeta = `已记 ${monthExpenses.length} 笔`;
  else if (state.expenses.length) monthMeta = '这个月还没有记录';

  return `
    ${topbarHTML({
      title: D.APP_NAME,
      subtitle: brandSubtitle,
      brandTag: 'div',
      right: datePill(),
    })}

    <section class="hello">
      <h1>${esc(D.greetingLabel(now))}，${esc(nickname)}</h1>
      <p>慢慢开，不着急。</p>
    </section>

    <section class="home-summary">
      <div class="home-summary-head">
        <span class="eyebrow">本月用车</span>
        <button class="text-btn" type="button" data-action="go-ledger">账单${icon('chevron-right')}</button>
      </div>
      <div class="home-summary-amount">${money(monthTotal)}</div>
      <p class="home-summary-meta">${esc(monthMeta)}</p>
    </section>

    <div class="quick-row">
      <button class="quick-btn primary" type="button" data-action="add-expense">
        ${icon('plus')}<span>记一笔</span>
      </button>
    </div>

    <section class="card odometer-card">
      <div class="card-head">
        <p class="eyebrow">当前里程</p>
        <button class="text-btn" type="button" data-action="edit-odometer">${icon('edit')}更新</button>
      </div>
      <div class="odometer-number">${D.niceCount(odometer.odometer)}<span class="odometer-unit">km</span></div>
    </section>

    <section class="section-block">
      <div class="section-head">
        <h2>最近记录</h2>
        <button class="text-btn" type="button" data-action="go-ledger">全部${icon('chevron-right')}</button>
      </div>
      ${recent.length ? `<div class="card record-list">${recent.map(recordRowHTML).join('')}</div>` : `
        <div class="card empty-state compact">
          <span class="empty-icon">${icon('car')}</span>
          <h3>还没有用车记录</h3>
          <p>从第一笔装饰、油费或停车费开始。</p>
        </div>
      `}
    </section>
  `;
}

function recordRowHTML(record) {
  const cat = D.categoryOf(record.category);
  const note = String(record.note || '').trim();
  const title = note || cat.label;
  const metaParts = [];
  if (note) metaParts.push(cat.label);
  if (record.mileage != null) metaParts.push(`${D.niceCount(record.mileage)} km`);
  const attachments = record.attachments?.length || 0;
  return `
    <button class="record" type="button" data-action="edit-expense" data-id="${esc(record.id)}" aria-label="${esc(`${title} ${money(record.amount)}`)}">
      <span class="record-icon">${icon(cat.icon)}</span>
      <span class="record-main">
        <span class="record-title">${esc(title)}</span>
        <span class="record-meta">${esc(metaParts.join(' · '))}${attachments ? `<span class="record-attach">${icon('image')}${attachments}</span>` : ''}</span>
      </span>
      <span class="record-amount">${money(record.amount)}</span>
    </button>
  `;
}

/* ---------- 花费趋势图 ---------- */

function niceCeil(value) {
  if (!Number.isFinite(value) || value <= 0) return 100;
  const exponent = Math.floor(Math.log10(value));
  const base = 10 ** exponent;
  const fraction = value / base;
  const steps = [1, 2, 2.5, 5, 8, 10];
  const nice = steps.find((step) => fraction <= step) || 10;
  return Math.max(1, Math.ceil(nice * base));
}

function pickTickIndices(count, maxTicks = 5) {
  if (count <= 1) return [0];
  if (count <= maxTicks) return Array.from({ length: count }, (_, index) => index);
  const indices = new Set();
  for (let i = 0; i < maxTicks; i += 1) {
    indices.add(Math.round((i * (count - 1)) / (maxTicks - 1)));
  }
  return [...indices].sort((a, b) => a - b);
}

function trendPath(points, top, baseline) {
  if (points.length < 2) return '';
  const tension = 0.16;
  let d = `M${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] || points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;
    const c1x = p1.x + (p2.x - p0.x) * tension;
    const c1y = Math.max(top, Math.min(baseline, p1.y + (p2.y - p0.y) * tension));
    const c2x = p2.x - (p3.x - p1.x) * tension;
    const c2y = Math.max(top, Math.min(baseline, p2.y - (p3.y - p1.y) * tension));
    d += ` C${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

function trendChartHTML(values, tickLabels, ariaLabel) {
  const width = 320;
  const height = 154;
  const left = 38;
  const right = 8;
  const top = 16;
  const bottom = 24;
  const plotWidth = width - left - right;
  const baseline = height - bottom;
  const plotHeight = baseline - top;
  const yMax = niceCeil(Math.max(...values, 0));
  const n = values.length;
  const xAt = (index) => left + (n <= 1 ? plotWidth / 2 : (index / (n - 1)) * plotWidth);
  const yAt = (amount) => baseline - (amount / yMax) * plotHeight;
  const points = values.map((amount, index) => ({ x: xAt(index), y: yAt(amount) }));
  const line = n > 1 ? trendPath(points, top + 2, baseline) : '';
  const first = points[0] || { x: left, y: baseline };
  const last = points[points.length - 1] || { x: left, y: baseline };
  const area = line ? `${line} L${last.x.toFixed(1)} ${baseline} L${first.x.toFixed(1)} ${baseline} Z` : '';
  const grid = `
    <line class="trend-grid" x1="${left}" y1="${baseline}" x2="${width - right}" y2="${baseline}" />
    <line class="trend-grid" x1="${left}" y1="${(top + baseline) / 2}" x2="${width - right}" y2="${(top + baseline) / 2}" />
    <line class="trend-grid" x1="${left}" y1="${top}" x2="${width - right}" y2="${top}" />
  `;
  const yLabels = [
    { y: baseline, value: 0 },
    { y: (top + baseline) / 2, value: yMax / 2 },
    { y: top, value: yMax },
  ].map((item) => `<text class="trend-axis" x="${left - 6}" y="${(item.y + 3.5).toFixed(1)}" text-anchor="end">${compactMoney(item.value)}</text>`).join('');
  const xLabels = (tickLabels || []).map((tick) => `<text class="trend-axis" x="${xAt(tick.index).toFixed(1)}" y="${height - 6}" text-anchor="middle">${esc(tick.label)}</text>`).join('');
  const dots = values.map((amount, index) => (amount > 0
    ? `<circle class="trend-dot" cx="${xAt(index).toFixed(1)}" cy="${yAt(amount).toFixed(1)}" r="2.1" />`
    : '')).join('');

  return `
    <svg class="trend-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(ariaLabel)}">
      <defs>
        <linearGradient id="trend-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#a45c73" stop-opacity="0.18" />
          <stop offset="1" stop-color="#a45c73" stop-opacity="0" />
        </linearGradient>
      </defs>
      ${grid}
      ${yLabels}
      ${area ? `<path d="${area}" fill="url(#trend-area)" />` : ''}
      ${line ? `<path class="trend-line" d="${line}" />` : ''}
      ${dots}
      ${xLabels}
    </svg>
  `;
}

function trendMonthTickLabel(monthKey) {
  const [year, month] = String(monthKey).split('-');
  return `${year.slice(2)}/${Number(month)}`;
}

function trendMonthRangeLabel(series) {
  if (!series.length) return '';
  const first = series[0].monthKey;
  const last = series[series.length - 1].monthKey;
  const [firstYear, firstMonth] = first.split('-').map(Number);
  const [lastYear, lastMonth] = last.split('-').map(Number);
  if (first === last) return `${firstYear}年${firstMonth}月`;
  if (firstYear === lastYear) return `${firstYear}年${firstMonth}月—${lastMonth}月`;
  return `${firstYear}年${firstMonth}月—${lastYear}年${lastMonth}月`;
}

function trendCardHTML() {
  const currentMonth = D.currentMonthKey();
  const mode = TREND_MODES.some((item) => item.id === ui.trendMode) ? ui.trendMode : 'monthly';
  let values = [];
  let tickLabels = [];
  let ariaLabel = '';
  let summaryText = '';
  let rangeText = '';
  let emptyHint = '';

  if (mode === 'daily') {
    const daily = D.getDailySeries(state.expenses, ui.ledgerMonth);
    let limit = daily.days;
    if (ui.ledgerMonth === currentMonth) {
      limit = Math.max(1, Math.min(daily.days, Number(D.todayYMD().slice(8, 10)) || 1));
    }
    values = daily.values.slice(0, limit);
    tickLabels = pickTickIndices(values.length, 5).map((index) => ({ index, label: `${index + 1}日` }));
    ariaLabel = `${D.monthLabel(ui.ledgerMonth)}每日用车开销趋势`;
    summaryText = `日均 ${money((values.reduce((sum, value) => sum + value, 0)) / Math.max(1, values.length))}`;
    rangeText = `${D.monthLabel(ui.ledgerMonth)} 1日—${limit}日`;
    emptyHint = '记下这个月的花销后，这里会出现每日曲线。';
  } else {
    let series = [];
    if (mode === 'monthly') {
      series = D.getMonthlySeries(state.expenses, ui.ledgerMonth, 6);
      ariaLabel = '近6个月用车开销趋势';
      emptyHint = '有记录后，这里会出现近6个月趋势。';
    } else if (mode === 'yearly') {
      series = D.getMonthlySeries(state.expenses, ui.ledgerMonth, 12);
      ariaLabel = '近1年用车开销趋势';
      emptyHint = '有记录后，这里会出现近1年趋势。';
    } else {
      series = D.getAllMonthlySeries(state.expenses, ui.ledgerMonth);
      if (!series.length) series = D.getMonthlySeries(state.expenses, ui.ledgerMonth, 1);
      ariaLabel = '全部用车开销趋势';
      emptyHint = '有记录后，这里会出现全部趋势。';
    }
    values = series.map((item) => item.amount);
    const showYear = series.length > 1
      && series[0].monthKey.slice(0, 4) !== series[series.length - 1].monthKey.slice(0, 4);
    tickLabels = pickTickIndices(series.length, 6).map((index) => ({
      index,
      label: showYear ? trendMonthTickLabel(series[index].monthKey) : series[index].label,
    }));
    rangeText = trendMonthRangeLabel(series);
    summaryText = `合计 ${money(values.reduce((sum, value) => sum + value, 0))}`;
  }

  const hasData = values.some((value) => Number(value) > 0);
  const chart = hasData
    ? `<div class="trend-chart">${trendChartHTML(values, tickLabels, ariaLabel)}</div>`
    : `<div class="trend-empty"><span></span><p>${esc(emptyHint)}</p></div>`;
  const tabs = TREND_MODES.map((item) => `
    <button class="trend-tab ${mode === item.id ? 'active' : ''}" type="button" data-action="trend-mode" data-mode="${item.id}" aria-pressed="${mode === item.id}">${item.label}</button>
  `).join('');

  return `
    <section class="card trend-card">
      <div class="trend-head">
        <div>
          <p class="eyebrow">花费趋势</p>
          <p class="trend-scope">全部用车</p>
        </div>
      </div>
      <div class="trend-switch" role="group" aria-label="趋势范围">${tabs}</div>
      ${chart}
      ${hasData ? `<div class="trend-foot"><span>${esc(rangeText)}</span><b>${esc(summaryText)}</b></div>` : ''}
    </section>
  `;
}

/* ============================================================
   账单页
   ============================================================ */

function ledgerHTML() {
  const currentMonth = D.currentMonthKey();
  if (ui.ledgerMonth > currentMonth) ui.ledgerMonth = currentMonth;
  if (ui.ledgerCategory !== 'all' && !D.CATEGORY_MAP[ui.ledgerCategory]) ui.ledgerCategory = 'all';
  const isCurrent = ui.ledgerMonth === currentMonth;
  const month = D.getMonthSummary(state, ui.ledgerMonth);
  const selectedExpenses = month.expenses
    .filter((item) => ui.ledgerCategory === 'all' || item.category === ui.ledgerCategory)
    .sort(D.sortRecordsDesc);
  const groups = D.groupExpensesByDate(selectedExpenses);
  const hasAnyRecords = state.expenses.length > 0;
  const filterActive = ui.ledgerCategory !== 'all';

  return `
    ${topbarHTML({
      title: '账单',
      subtitle: '按月看看',
    })}

    <div class="month-switcher">
      <button class="month-nav" type="button" data-action="month-prev" aria-label="上个月">${icon('chevron-left')}</button>
      <button class="month-label" type="button" data-action="month-current">
        <span>${D.monthLabel(ui.ledgerMonth)}</span>
        ${isCurrent ? '' : '<small>点一下回到本月</small>'}
      </button>
      <button class="month-nav" type="button" data-action="month-next" aria-label="下个月" ${ui.ledgerMonth >= currentMonth ? 'disabled' : ''}>${icon('chevron-right')}</button>
    </div>

    <section class="card ledger-summary">
      <div class="summary-row">
        <div>
          <p class="eyebrow">${isCurrent ? '本月' : '当月'}用车</p>
          <div class="ledger-amount">${money(month.expenseTotal)}</div>
          <p class="ledger-meta">共 ${month.count} 笔</p>
        </div>
      </div>
    </section>

    ${trendCardHTML()}

    <div class="chips" role="group" aria-label="按分类筛选">
      <button class="chip ${!filterActive ? 'active' : ''}" type="button" data-action="category-filter" data-category="all">全部</button>
      ${D.CATEGORIES.map((cat) => `
        <button class="chip ${ui.ledgerCategory === cat.id ? 'active' : ''}" type="button" data-action="category-filter" data-category="${cat.id}">
          ${esc(cat.label)}
        </button>
      `).join('')}
    </div>

    ${groups.length ? `
      <div class="day-groups">
        ${groups.map((group) => `
          <section class="day-group">
            <div class="day-head">
              <div class="day-title">
                <span class="day-date">${shortDateWithYear(group.date)}</span>
                <span class="day-tag">${esc(relativeDayLabel(group.date))}</span>
              </div>
              <span class="day-total">${compactMoney(group.total)}</span>
            </div>
            <div class="card record-list">
              ${group.items.map(recordRowHTML).join('')}
            </div>
          </section>
        `).join('')}
      </div>
    ` : `
      <div class="card empty-state">
        <span class="empty-icon">${icon('book')}</span>
        <h3>${filterActive ? '这个分类还没有记录' : (hasAnyRecords ? '这个月还没有记录' : '账本还是空的')}</h3>
        <p>${filterActive ? '换个分类看看，或者记下这一笔。' : (hasAnyRecords ? '可以看看其他月份，或者记下这一笔。' : '装饰、工具、油费、停车费……从第一笔开始。')}</p>
        <div class="empty-actions">
          ${filterActive ? `<button class="btn btn-soft" type="button" data-action="category-filter" data-category="all">看看全部</button>` : ''}
          <button class="btn btn-primary" type="button" data-action="add-expense">${icon('plus')}记一笔</button>
        </div>
      </div>
    `}
  `;
}

/* ============================================================
   还贷页
   ============================================================ */

function loanHTML() {
  const loan = D.getLoanSummary(state);

  return `
    ${topbarHTML({
      title: '还贷',
      subtitle: `每月 ${loan.dueDay} 日`,
    })}

    ${loanNextHTML(loan)}

    <section class="section-block loan-dates-block">
      <div class="section-head">
        <h2>还款日期</h2>
      </div>
      ${loanDatesHTML(loan)}
      <p class="schedule-note">从 ${D.dateLabel(loan.firstDueDate, { year: true })} 开始，每月 ${loan.dueDay} 日。点已打卡的日期可以改日期或撤销。</p>
    </section>
  `;
}

function loanNextHTML(loan) {
  if (!loan.next) {
    return `
      <section class="card next-card done">
        <div class="next-head"><span class="eyebrow">还贷</span><span class="next-hint">已完成</span></div>
        <div class="done-line">${icon('check')}<span>全部还清了</span></div>
        <p class="next-note">不用再打卡了。</p>
      </section>
    `;
  }
  const diff = D.daysBetween(D.todayYMD(), loan.next.dueDate);
  const overdue = diff < 0;
  const hint = overdue ? '已逾期' : (diff === 0 ? '就是今天' : '还没到');
  return `
    <section class="card next-card ${overdue ? 'overdue' : ''}">
      <div class="next-head">
        <span class="eyebrow">下一期</span>
        <span class="next-hint">${hint}</span>
      </div>
      <div class="next-date">${D.dateLabel(loan.next.dueDate, { weekday: true })}</div>
      <button class="btn btn-primary btn-block" type="button" data-action="checkin" data-period="${loan.next.period}">
        ${icon('check')}打卡
      </button>
    </section>
  `;
}

function loanDatesHTML(loan) {
  const groups = new Map();
  for (const row of loan.schedule) {
    const year = row.dueDate.slice(0, 4);
    if (!groups.has(year)) groups.set(year, []);
    groups.get(year).push(row);
  }
  const today = D.todayYMD();

  return `
    <div class="schedule-groups">
      ${[...groups.entries()].map(([year, rows]) => `
        <section class="schedule-group">
          <h3 class="schedule-year">${year} 年</h3>
          <div class="card schedule-list">
            ${rows.map((row) => {
              const paid = loan.payments[String(row.period)];
              const diff = D.daysBetween(today, row.dueDate);
              const isNext = loan.next?.period === row.period;
              let status = 'upcoming';
              let label = '待打卡';
              if (paid) {
                status = 'paid';
                label = '已打卡';
              } else if (isNext) {
                status = diff < 0 ? 'overdue' : 'next';
                label = diff < 0 ? '已逾期' : '下一期';
              }
              if (paid) {
                const tip = paid.note ? ` · ${esc(paid.note)}` : '';
                return `
                  <button class="schedule-row schedule-row-button" type="button" data-action="edit-payment" data-period="${row.period}" aria-label="查看这次打卡记录">
                    <span class="schedule-check paid">${icon('check')}</span>
                    <span class="schedule-main">
                      <b>${D.dateLabel(row.dueDate, { year: false, weekday: true })}</b>
                      <small>实际 ${D.dateLabel(paid.paidAt, { year: false })} 打卡${tip}</small>
                    </span>
                    <em class="schedule-status paid">${label}</em>
                  </button>
                `;
              }
              return `
                <div class="schedule-row">
                  <span class="schedule-check ${status}"></span>
                  <span class="schedule-main">
                    <b>${D.dateLabel(row.dueDate, { year: false, weekday: true })}</b>
                  </span>
                  <em class="schedule-status ${status}">${label}</em>
                </div>
              `;
            }).join('')}
          </div>
        </section>
      `).join('')}
    </div>
  `;
}

/* ============================================================
   我的
   ============================================================ */

function meHTML() {
  const vehicle = state.vehicle;
  const odometer = D.getOdometerSummary(state);
  const totalUsage = D.expenseTotal(state.expenses);
  const costTotals = D.getCategoryTotals(state.expenses).filter((item) => item.amount > 0);
  const lastBackup = state.meta.lastBackupAt
    ? backupTimeLabel(state.meta.lastBackupAt)
    : '还没有备份过';
  const aiConfig = S.loadAIConfig();
  const hasAI = Boolean(aiConfig.key);

  return `
    ${topbarHTML({
      title: '我的',
      subtitle: '车辆与数据',
    })}

    <section class="card vehicle-card">
      <div class="card-head">
        <p class="eyebrow">车辆</p>
        <button class="text-btn" type="button" data-action="edit-vehicle">${icon('edit')}编辑</button>
      </div>
      <div class="vehicle-copy">
        <h2>${esc(vehicle.nickname || '小粉')}</h2>
        <p>${esc(vehicle.model)} · ${esc(vehicle.color)}</p>
      </div>
      <div class="mini-chips">
        <span>${vehicle.plate ? `车牌 ${esc(vehicle.plate)}` : '车牌还没填'}</span>
        <span>初始里程 ${D.niceCount(vehicle.initialOdometer)} km</span>
        <span>${vehicle.purchaseDate ? `提车 ${D.dateLabel(vehicle.purchaseDate, { year: true })}` : '提车日期待填'}</span>
      </div>
    </section>

    <section class="card usage-card">
      <div class="card-head">
        <div>
          <p class="eyebrow">累计成本</p>
          <div class="usage-amount">${money(totalUsage)}</div>
        </div>
        <span class="usage-count">${state.expenses.length} 笔</span>
      </div>
      <div class="stat-grid cost-summary-grid">
        <div class="stat">
          <span>每公里成本</span>
          <b>${odometer.costPerKm == null ? '--' : money(odometer.costPerKm)}</b>
        </div>
        <div class="stat">
          <span>行驶里程</span>
          <b>${D.niceCount(odometer.distance)} km</b>
        </div>
      </div>
      <div class="cost-breakdown">
        <div class="cost-breakdown-head">
          <span>分类明细</span>
          <span>金额</span>
        </div>
        ${costTotals.length ? costTotals.map((item) => {
          const width = totalUsage > 0 ? Math.max(3, Math.round((item.amount / totalUsage) * 100)) : 0;
          return `
            <div class="cost-row">
              <span class="cost-icon">${icon(item.icon)}</span>
              <div class="cost-main">
                <div class="cost-line">
                  <span class="cost-name">${esc(item.label)}</span>
                  <b class="cost-amount">${money(item.amount)}</b>
                </div>
                <div class="cost-bar" aria-hidden="true"><span style="width:${width}%"></span></div>
              </div>
            </div>
          `;
        }).join('') : '<p class="cost-empty">记下第一笔用车成本后，这里会按分类显示。</p>'}
      </div>
      <p class="card-note">只统计你记下的用车成本，不含还贷。</p>
    </section>

    <section class="card ai-card">
      <div class="card-head">
        <div>
          <p class="eyebrow">AI 分析</p>
          <h2 class="card-title">DeepSeek 花费建议</h2>
        </div>
        <span class="ai-state ${hasAI ? 'is-on' : ''}"><span class="ai-dot"></span>${hasAI ? '已设置' : '未设置'}</span>
      </div>
      <p class="ai-card-note">新增账单时自动分析这笔是否划算，并给出后续节省建议。${hasAI ? '' : '未设置 Key 时先用本地判断。'}</p>
      <p class="ai-card-key">API Key 只保存在本机，不随备份导出。</p>
      <button class="btn btn-soft ai-config-btn" type="button" data-action="open-ai-settings">${hasAI ? '更换 API Key' : '设置 DeepSeek API Key'}</button>
    </section>

    <section class="card data-card">
      <div class="card-head">
        <div>
          <p class="eyebrow">数据</p>
          <h2 class="card-title">备份与恢复</h2>
        </div>
        <span class="data-size">${S.stateSizeText(state)}</span>
      </div>
      <button class="data-row" type="button" data-action="export">
        <span class="data-icon">${icon('download')}</span>
        <span class="data-copy"><b>导出备份</b><small>记录和照片会一起打包下载</small></span>
        ${icon('chevron-right', 'data-arrow')}
      </button>
      <button class="data-row" type="button" data-action="import">
        <span class="data-icon">${icon('upload')}</span>
        <span class="data-copy"><b>导入备份</b><small>换手机或恢复账本时使用</small></span>
        ${icon('chevron-right', 'data-arrow')}
      </button>
      <p class="data-note">上次备份：${esc(lastBackup)}</p>
      <p class="data-note">数据只保存在这台手机的浏览器里，不会上传。换手机前记得先导出。</p>
      <button class="danger-link" type="button" data-action="clear-data">${icon('trash')}清空全部数据</button>
    </section>

    <footer class="app-footer">
      <p>我的老六 · v${D.APP_VERSION}</p>
      <p>记录清楚，心里有数。</p>
    </footer>
  `;
}

function backupTimeLabel(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '还没有备份过';
  const now = new Date();
  const sameYear = date.getFullYear() === now.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');
  return `${sameYear ? '' : `${date.getFullYear()}年`}${month}月${day}日 ${hour}:${minute}`;
}

/* ============================================================
   弹层框架
   ============================================================ */

function openSheet(sheet) {
  if (ui.sheet) closeSheet();
  clearToast();
  ui.sheet = sheet;
  renderSheet();
  syncBodyLock();
  const dialog = sheetRoot.querySelector('.sheet');
  dialog?.focus({ preventScroll: true });
  if (sheet.type === 'expense' && sheet.attachments.length) hydrateExistingAttachments(sheet);
}

function closeSheet() {
  if (!ui.sheet) return;
  const closing = ui.sheet;
  if (closing.abortController) {
    try {
      closing.abortController.abort();
    } catch {
      // ignore
    }
  }
  ui.sheet = null;
  revokeAllObjectUrls();
  sheetRoot.innerHTML = '';
  syncBodyLock();
}

function renderSheet() {
  if (!ui.sheet) {
    sheetRoot.innerHTML = '';
    return;
  }
  sheetRoot.innerHTML = sheetHTML(ui.sheet);
}

function sheetShell({ id, title, subtitle, body, formId = '', footer = '', type = '' }) {
  const inner = `
    <div class="sheet-handle" aria-hidden="true"></div>
    <header class="sheet-head">
      <div class="sheet-heading">
        <h2 class="sheet-title" id="sheet-title">${esc(title)}</h2>
        <p class="sheet-sub">${esc(subtitle)}</p>
      </div>
      <button class="sheet-close" type="button" data-action="close-sheet" aria-label="关闭弹层">${icon('close')}</button>
    </header>
    ${formId ? `
      <form id="${formId}" class="sheet-form" novalidate>
        <div class="sheet-body">${body}</div>
        <footer class="sheet-foot">${footer}</footer>
      </form>
    ` : `<div class="sheet-body">${body}</div>${footer ? `<footer class="sheet-foot">${footer}</footer>` : ''}`}
  `;
  return `
    <div class="sheet-layer" data-sheet-type="${type || id}">
      <div class="sheet-backdrop" data-action="close-sheet"></div>
      <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" tabindex="-1">
        ${inner}
      </section>
    </div>
  `;
}

function sheetHTML(sheet) {
  if (sheet.type === 'expense') return expenseSheetHTML(sheet);
  if (sheet.type === 'payment') return paymentSheetHTML(sheet);
  if (sheet.type === 'vehicle') return vehicleSheetHTML();
  if (sheet.type === 'odometer') return odometerSheetHTML();
  if (sheet.type === 'ai') return aiSheetHTML(sheet);
  if (sheet.type === 'ai-settings') return aiSettingsSheetHTML();
  return '';
}

/* ---------- 记一笔 ---------- */

function openExpenseSheet(record = null, options = {}) {
  const editing = Boolean(record);
  const source = record?.source || options.source || 'manual';
  const category = record?.category || options.category || null;
  const attachments = (record?.attachments || []).map((item) => ({ ...item, existing: true }));
  openSheet({
    type: 'expense',
    recordId: record?.id || null,
    editing,
    source,
    category,
    attachments,
    removedIds: [],
    pendingUploads: 0,
    record,
  });
}

function expenseSheetHTML(sheet) {
  const record = sheet.record;
  const editing = sheet.editing;
  const title = editing ? '编辑记录' : '记一笔';
  const subtitle = editing
    ? '改完点保存，原记录会更新'
    : '花了多少，记下来就不糊涂';
  const amountValue = record ? String(record.amount) : '';
  const dateValue = record?.date || D.todayYMD();
  const mileageValue = record?.mileage != null ? String(record.mileage) : '';
  const noteValue = record?.note || '';
  const today = D.todayYMD();

  const body = `
    <label class="form-field amount-field" for="expense-amount">
      <span class="field-label">金额</span>
      <span class="amount-input-wrap">
        <span class="amount-symbol">¥</span>
        <input class="amount-input" id="expense-amount" name="amount" type="text" inputmode="decimal" autocomplete="off" placeholder="0.00" maxlength="12" value="${esc(amountValue)}" />
      </span>
    </label>

    <div class="form-field">
      <span class="field-label">花在哪了</span>
      <div class="category-picker" role="group" aria-label="选择开销分类">
        ${D.CATEGORIES.map((cat) => `
          <button class="category-option ${sheet.category === cat.id ? 'selected' : ''}" type="button" data-action="pick-category" data-category="${cat.id}" aria-pressed="${sheet.category === cat.id ? 'true' : 'false'}">
            <span class="category-icon">${icon(cat.icon)}</span>
            <span class="category-name">${esc(cat.label)}</span>
          </button>
        `).join('')}
      </div>
      <input type="hidden" name="category" id="expense-category" value="${esc(sheet.category || '')}" />
    </div>

    <div class="form-grid">
      <label class="form-field" for="expense-date">
        <span class="field-label">日期</span>
        <input class="input" type="date" id="expense-date" name="date" value="${dateValue}" max="${today}" />
      </label>
      <label class="form-field" for="expense-mileage">
        <span class="field-label">当时里程 <small>选填</small></span>
        <input class="input" type="text" inputmode="numeric" id="expense-mileage" name="mileage" placeholder="例如 1280" maxlength="7" value="${esc(mileageValue)}" />
      </label>
    </div>

    <label class="form-field" for="expense-note">
      <span class="field-label">备注 <small>选填</small></span>
      <input class="input" type="text" id="expense-note" name="note" placeholder="例如：第一次加油 / 4S 店上牌" maxlength="60" value="${esc(noteValue)}" />
    </label>

    <div class="form-field upload-field">
      <span class="field-label">照片凭证 <small>选填</small></span>
      <label class="upload-drop" for="expense-photos">
        ${icon('camera')}
        <span class="upload-copy"><b>上传照片或凭证</b><small>加油小票、停车单都可以，最多 ${MAX_ATTACHMENTS} 张</small></span>
        ${icon('chevron-right', 'upload-arrow')}
        <input class="sr-only" id="expense-photos" type="file" accept="image/*" multiple />
      </label>
      <div class="thumbs" id="expense-thumbs">${thumbsHTML(sheet)}</div>
      <p class="field-hint">照片只存在这台手机里，导出备份时会一起打包。</p>
    </div>
  `;

  const footer = `
    <div class="sheet-actions">
      ${editing ? `<button class="btn btn-soft btn-delete" type="button" data-action="delete-expense">${icon('trash')}<span>删除</span></button>` : ''}
      <button class="btn btn-primary" type="submit">${editing ? '保存修改' : '保存这一笔'}</button>
    </div>
  `;

  return sheetShell({
    id: 'expense',
    title,
    subtitle,
    body,
    formId: 'expense-form',
    footer,
    type: 'expense',
  });
}

function thumbsHTML(sheet) {
  const items = [];
  for (const attachment of sheet.attachments) {
    let media = '';
    if (attachment.url) {
      media = `<img src="${attachment.url}" alt="${esc(attachment.name)}" />`;
    } else if (attachment.missing) {
      media = '<span class="thumb-missing">图片丢失</span>';
    } else {
      media = '<span class="thumb-loading">载入中</span>';
    }
    items.push(`
      <span class="thumb ${attachment.missing ? 'is-missing' : ''}">
        ${media}
        <button class="thumb-remove" type="button" data-action="remove-attachment" data-attachment-id="${esc(attachment.id)}" aria-label="移除这张照片">${icon('close')}</button>
      </span>
    `);
  }
  for (let i = 0; i < (sheet.pendingUploads || 0); i += 1) {
    items.push('<span class="thumb is-loading"><span class="thumb-loading">处理中…</span></span>');
  }
  return items.join('');
}

function renderExpenseThumbs() {
  const sheet = ui.sheet;
  if (!sheet || sheet.type !== 'expense') return;
  const holder = document.getElementById('expense-thumbs');
  if (!holder) return;
  holder.innerHTML = thumbsHTML(sheet);
}

async function hydrateExistingAttachments(sheet) {
  for (const attachment of sheet.attachments) {
    if (attachment.url || attachment.missing) continue;
    try {
      const stored = await S.getFile(attachment.id);
      if (ui.sheet !== sheet) return;
      if (stored?.blob) {
        const url = URL.createObjectURL(stored.blob);
        objectUrls.add(url);
        attachment.url = url;
      } else {
        attachment.missing = true;
      }
    } catch (error) {
      if (ui.sheet !== sheet) return;
      attachment.missing = true;
    }
    if (ui.sheet !== sheet) return;
    renderExpenseThumbs();
  }
}

async function handleExpensePhotos(input) {
  const sheet = ui.sheet;
  if (!sheet || sheet.type !== 'expense' || !input.files?.length) return;
  const files = [...input.files];
  input.value = '';

  const available = Math.max(0, MAX_ATTACHMENTS - sheet.attachments.length - sheet.pendingUploads);
  if (available === 0) {
    toast(`一笔最多放 ${MAX_ATTACHMENTS} 张照片`, 'warn');
    return;
  }
  const accepted = files.slice(0, available);
  if (files.length > accepted.length) toast(`一笔最多放 ${MAX_ATTACHMENTS} 张照片，多出来的先不传`, 'warn');

  sheet.pendingUploads += accepted.length;
  renderExpenseThumbs();

  let failed = 0;
  for (const file of accepted) {
    try {
      const compressed = await S.compressImage(file);
      if (ui.sheet !== sheet) return;
      const id = D.uid('file');
      const url = URL.createObjectURL(compressed.blob);
      objectUrls.add(url);
      sheet.attachments.push({
        id,
        name: compressed.name,
        type: 'image/jpeg',
        size: compressed.blob.size,
        blob: compressed.blob,
        url,
        existing: false,
      });
    } catch (error) {
      console.warn('截图处理失败', error);
      failed += 1;
    } finally {
      sheet.pendingUploads = Math.max(0, sheet.pendingUploads - 1);
      if (ui.sheet === sheet) renderExpenseThumbs();
    }
  }
  if (failed) toast(`有 ${failed} 张图片没处理成功，换一张试试`, 'warn', 3600);
}

function removeAttachment(attachmentId) {
  const sheet = ui.sheet;
  if (!sheet || sheet.type !== 'expense') return;
  const attachment = sheet.attachments.find((item) => item.id === attachmentId);
  if (!attachment) return;
  if (attachment.url) revokeObjectUrl(attachment.url);
  if (attachment.existing) sheet.removedIds.push(attachment.id);
  sheet.attachments = sheet.attachments.filter((item) => item.id !== attachmentId);
  renderExpenseThumbs();
}

function pickExpenseCategory(button) {
  const sheet = ui.sheet;
  if (!sheet || sheet.type !== 'expense') return;
  const category = button.dataset.category;
  if (!D.CATEGORY_MAP[category]) return;
  const picker = button.closest('.category-picker');
  picker?.querySelectorAll('.category-option').forEach((option) => {
    const selected = option === button;
    option.classList.toggle('selected', selected);
    option.setAttribute('aria-pressed', selected ? 'true' : 'false');
  });
  sheet.category = category;
  const hidden = document.getElementById('expense-category');
  if (hidden) hidden.value = category;
}

async function saveExpenseFromForm(form) {
  const sheet = ui.sheet;
  if (!sheet || sheet.type !== 'expense') return;
  if (sheet.pendingUploads > 0) {
    toast('照片还在处理，稍等一下下', 'warn');
    return;
  }

  const amountRaw = String(form.elements.amount?.value || '').replace(/[,，\s]/g, '');
  const amount = D.round2(Number(amountRaw));
  const category = form.elements.category?.value || '';
  const date = form.elements.date?.value || '';
  const mileageRaw = String(form.elements.mileage?.value || '').trim();
  const note = String(form.elements.note?.value || '').trim();
  const today = D.todayYMD();

  if (!amountRaw) return formError('先填一下金额');
  if (!Number.isFinite(amount) || amount <= 0) return formError('金额要大于 0 哦');
  if (amount > 10000000) return formError('这个金额有点大，检查一下是不是多输了一位');
  if (!D.CATEGORY_MAP[category]) return formError('先选一下花在哪了');
  if (!D.isValidYMD(date)) return formError('选一下这笔的日期');
  if (date > today) return formError('日期的未来版本还没到呢，选今天或之前的日期');
  let mileage = null;
  if (mileageRaw) {
    if (!/^\d+$/.test(mileageRaw)) return formError('里程填整数，比如 1280');
    mileage = Number(mileageRaw);
    if (mileage > 9999999) return formError('这个里程数太大了，检查一下');
  }
  if (note.length > 60) return formError('备注最多 60 个字');

  const storedNow = [];
  const readyAttachments = [];
  let failedCount = 0;

  for (const attachment of sheet.attachments) {
    if (attachment.blob) {
      try {
        await S.putFile({
          id: attachment.id,
          name: attachment.name,
          type: attachment.type || 'image/jpeg',
          size: attachment.blob.size,
          blob: attachment.blob,
          createdAt: new Date().toISOString(),
        });
        storedNow.push(attachment.id);
        readyAttachments.push({
          id: attachment.id,
          name: attachment.name,
          type: attachment.type || 'image/jpeg',
          size: attachment.blob.size,
        });
      } catch (error) {
        console.warn('保存截图失败', error);
        failedCount += 1;
      }
    } else {
      readyAttachments.push({
        id: attachment.id,
        name: attachment.name,
        type: attachment.type,
        size: attachment.size || 0,
      });
    }
  }

  const next = cloneState();
  const nowIso = new Date().toISOString();
  let savedRecord;

  if (sheet.editing) {
    const target = next.expenses.find((item) => item.id === sheet.recordId);
    if (!target) {
      await cleanupStoredNow(storedNow);
      return formError('这条记录找不到了，先关掉再打开一次');
    }
    savedRecord = {
      ...target,
      category,
      amount,
      date,
      mileage,
      note,
      source: sheet.source,
      attachments: readyAttachments,
      updatedAt: nowIso,
    };
    next.expenses = next.expenses.map((item) => (item.id === target.id ? savedRecord : item));
  } else {
    savedRecord = {
      id: D.uid('exp'),
      category,
      amount,
      date,
      mileage,
      note,
      source: sheet.source,
      attachments: readyAttachments,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    next.expenses.push(savedRecord);
  }

  let mileageUpdated = false;
  if (mileage != null && mileage > Number(next.vehicle.odometer || 0)) {
    next.vehicle.odometer = mileage;
    next.vehicle.odometerUpdatedAt = today;
    mileageUpdated = true;
  }

  if (!S.saveState(next)) {
    await cleanupStoredNow(storedNow);
    return formError('保存失败了，检查一下浏览器存储空间后再试');
  }

  state = next;
  for (const id of sheet.removedIds || []) {
    S.deleteFile(id).catch((error) => console.warn('清理截图失败', error));
  }

  ui.ledgerMonth = D.monthKeyOf(savedRecord.date);
  ui.ledgerCategory = 'all';
  closeSheet();
  renderAll();

  const cat = D.categoryOf(category);
  if (!sheet.editing) {
    openAIAnalysisSheet(savedRecord);
    return;
  }
  let message = `记录已更新 · ${cat.label} ${money(amount)}`;
  if (mileageUpdated) message += ` · 公里数 ${D.niceCount(mileage)} km`;
  if (failedCount > 0) message += ` · ${failedCount} 张照片没存上`;
  toast(message, failedCount > 0 ? 'warn' : 'ok', 3400);
}

async function cleanupStoredNow(ids) {
  for (const id of ids || []) {
    try {
      await S.deleteFile(id);
    } catch {
      // ignore
    }
  }
}

function formError(message) {
  toast(message, 'warn', 3000);
  return false;
}

/* ---------- 还贷打卡 ---------- */

function openPaymentSheet(period) {
  const loan = D.getLoanSummary(state);
  const row = loan.schedule.find((item) => item.period === Number(period));
  if (!row) return;
  const paid = loan.payments[String(period)] || null;
  openSheet({ type: 'payment', period: Number(period), row, paid });
}

function paymentSheetHTML(sheet) {
  const { row, paid } = sheet;
  const title = paid ? '打卡记录' : '还款打卡';
  const subtitle = paid ? '可以修改打卡日期，也可以撤销这次打卡' : '记下实际支付日期';
  const today = D.todayYMD();
  const paidAt = paid?.paidAt || today;
  const noteValue = paid?.note || '';

  const body = `
    <div class="payment-card">
      <div class="payment-card-top">
        <span class="payment-label">应还日</span>
        <span class="payment-status ${paid ? 'paid' : ''}">${paid ? '已打卡' : '待打卡'}</span>
      </div>
      <div class="payment-date-big">${D.dateLabel(row.dueDate, { year: true, weekday: true })}</div>
    </div>

    <label class="form-field" for="payment-date">
      <span class="field-label">实际支付日期</span>
      <input class="input" type="date" id="payment-date" name="paidAt" value="${paidAt}" max="${today}" />
    </label>

    <label class="form-field" for="payment-note">
      <span class="field-label">备注 <small>选填</small></span>
      <input class="input" type="text" id="payment-note" name="note" maxlength="60" placeholder="例如：银行当天扣款" value="${esc(noteValue)}" />
    </label>
    <p class="field-hint">${paid ? '撤销打卡会把它恢复成待打卡。' : '打卡后会记下日期，下一次会顺延。'}</p>
  `;

  const footer = `
    <div class="sheet-actions">
      ${paid ? `<button class="btn btn-soft btn-delete" type="button" data-action="undo-payment">${icon('trash')}<span>撤销打卡</span></button>` : ''}
      <button class="btn btn-primary" type="submit">${paid ? '保存修改' : '打卡完成'}</button>
    </div>
  `;

  return sheetShell({
    id: 'payment',
    title,
    subtitle,
    body,
    formId: 'payment-form',
    footer,
    type: 'payment',
  });
}

function savePaymentFromForm(form) {
  const sheet = ui.sheet;
  if (!sheet || sheet.type !== 'payment') return;
  const loan = D.getLoanSummary(state);
  const row = loan.schedule.find((item) => item.period === sheet.period);
  if (!row) return formError('找不到这一期，关掉再试一次');

  const paidAt = form.elements.paidAt?.value || '';
  const note = String(form.elements.note?.value || '').trim();
  const today = D.todayYMD();

  if (!D.isValidYMD(paidAt)) return formError('选一下实际支付日期');
  if (paidAt > today) return formError('实际支付日期不能晚于今天');
  if (note.length > 60) return formError('备注最多 60 个字');

  const wasPaid = Boolean(state.loan.payments[String(sheet.period)]);
  const next = cloneState();
  const nowIso = new Date().toISOString();
  const previous = next.loan.payments[String(sheet.period)];
  next.loan.payments[String(sheet.period)] = {
    period: sheet.period,
    paidAt,
    amount: previous?.amount || row.payment,
    note,
    createdAt: previous?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  if (!S.saveState(next)) return formError('保存失败了，检查一下存储空间后再试');
  state = next;
  closeSheet();
  renderAll();

  const updated = D.getLoanSummary(state);
  if (updated.allPaid) toast('已打卡，全部还清了', 'ok', 3600);
  else if (wasPaid) toast('打卡记录已更新', 'ok', 3000);
  else toast(`已打卡，下一次是 ${D.dateLabel(updated.next.dueDate, { year: true, weekday: true })}`, 'ok', 3200);
}

function askUndoPayment() {
  const sheet = ui.sheet;
  if (!sheet || sheet.type !== 'payment') return;
  const paid = sheet.paid;
  if (!paid) return;
  askConfirm({
    title: '撤销这次打卡？',
    message: '这次打卡会移除，恢复成待打卡。',
    confirmText: '撤销打卡',
    tone: 'danger',
    iconName: 'trash',
    onConfirm: async () => {
      const next = cloneState();
      delete next.loan.payments[String(sheet.period)];
      if (!S.saveState(next)) {
        toast('撤销失败，稍后再试', 'warn');
        return;
      }
      state = next;
      closeSheet();
      renderAll();
      toast('已恢复成待打卡', 'ok');
    },
  });
}

/* ---------- 还款计划 ---------- */

/* ---------- 车辆档案 / 公里数 ---------- */

function openVehicleSheet() {
  openSheet({ type: 'vehicle' });
}

function vehicleSheetHTML() {
  const vehicle = state.vehicle;
  const body = `
    <div class="form-grid">
      <label class="form-field" for="vehicle-nickname">
        <span class="field-label">昵称</span>
        <input class="input" type="text" id="vehicle-nickname" name="nickname" maxlength="16" value="${esc(vehicle.nickname)}" placeholder="小粉" />
      </label>
      <label class="form-field" for="vehicle-color">
        <span class="field-label">颜色</span>
        <input class="input" type="text" id="vehicle-color" name="color" maxlength="16" value="${esc(vehicle.color)}" placeholder="粉色" />
      </label>
    </div>
    <label class="form-field" for="vehicle-model">
      <span class="field-label">车型</span>
      <input class="input" type="text" id="vehicle-model" name="model" maxlength="40" value="${esc(vehicle.model)}" placeholder="领克 06 Ultra" />
    </label>
    <div class="form-grid">
      <label class="form-field" for="vehicle-plate">
        <span class="field-label">车牌 <small>选填</small></span>
        <input class="input" type="text" id="vehicle-plate" name="plate" maxlength="16" value="${esc(vehicle.plate)}" placeholder="还没上牌就不填" />
      </label>
      <label class="form-field" for="vehicle-initial">
        <span class="field-label">初始里程</span>
        <input class="input" type="text" inputmode="numeric" id="vehicle-initial" name="initialOdometer" maxlength="7" value="${esc(String(vehicle.initialOdometer ?? 0))}" />
      </label>
    </div>
    <label class="form-field" for="vehicle-purchase">
      <span class="field-label">提车日期 <small>选填</small></span>
      <input class="input" type="date" id="vehicle-purchase" name="purchaseDate" value="${vehicle.purchaseDate || ''}" />
    </label>
    <p class="field-hint">初始里程填提车时仪表上的数字，之后用「更新公里数」记录当前里程。</p>
  `;
  const footer = '<div class="sheet-actions"><button class="btn btn-primary" type="submit">保存档案</button></div>';
  return sheetShell({ id: 'vehicle', title: '编辑车辆档案', subtitle: '这些信息只用于展示和计算', body, formId: 'vehicle-form', footer, type: 'vehicle' });
}

function saveVehicleFromForm(form) {
  const nickname = String(form.elements.nickname?.value || '').trim();
  const model = String(form.elements.model?.value || '').trim();
  const color = String(form.elements.color?.value || '').trim();
  const plate = String(form.elements.plate?.value || '').trim();
  const initialRaw = String(form.elements.initialOdometer?.value || '').trim();
  const purchaseDate = String(form.elements.purchaseDate?.value || '').trim();
  const today = D.todayYMD();

  if (!nickname) return formError('给小车起个昵称吧');
  if (!model) return formError('车型也填一下');
  if (!color) return formError('颜色填一下');
  if (!/^\d+$/.test(initialRaw)) return formError('初始里程填整数，比如 20');
  const initialOdometer = Number(initialRaw);
  if (initialOdometer > 999999) return formError('初始里程有点大，检查一下');
  if (purchaseDate && !D.isValidYMD(purchaseDate)) return formError('提车日期格式不对，重新选一下');

  const next = cloneState();
  next.vehicle.nickname = nickname.slice(0, 16);
  next.vehicle.model = model.slice(0, 40);
  next.vehicle.color = color.slice(0, 16);
  next.vehicle.plate = plate.slice(0, 16);
  next.vehicle.initialOdometer = initialOdometer;
  next.vehicle.purchaseDate = purchaseDate || '';
  if (Number(next.vehicle.odometer || 0) < initialOdometer) {
    next.vehicle.odometer = initialOdometer;
    next.vehicle.odometerUpdatedAt = today;
  }

  if (!S.saveState(next)) return formError('保存失败了，稍后再试');
  state = next;
  closeSheet();
  renderAll();
  toast('车辆档案已更新', 'ok');
}

function openOdometerSheet() {
  openSheet({ type: 'odometer' });
}

function odometerSheetHTML() {
  const vehicle = state.vehicle;
  const body = `
    <label class="form-field" for="odometer-value">
      <span class="field-label">当前总里程（km）</span>
      <input class="amount-input input-odometer" type="text" inputmode="numeric" id="odometer-value" name="odometer" maxlength="7" value="${esc(String(vehicle.odometer ?? 0))}" />
    </label>
    <p class="field-hint">填仪表盘上的总里程，不是这一趟的里程。初始里程是 ${D.niceCount(vehicle.initialOdometer)} km。</p>
    <p class="field-hint">可以改小来修正录错的数字；每公里成本会按「当前里程 − 初始里程」自动重算。</p>
  `;
  const footer = '<div class="sheet-actions"><button class="btn btn-primary" type="submit">保存公里数</button></div>';
  return sheetShell({ id: 'odometer', title: '更新公里数', subtitle: '里程越准，每公里成本越准', body, formId: 'odometer-form', footer, type: 'odometer' });
}

function saveOdometerFromForm(form) {
  const raw = String(form.elements.odometer?.value || '').trim();
  const vehicle = state.vehicle;
  if (!/^\d+$/.test(raw)) return formError('公里数填整数，比如 1280');
  const odometer = Number(raw);
  if (odometer > 9999999) return formError('这个公里数太大了，检查一下');
  if (odometer < Number(vehicle.initialOdometer || 0)) return formError(`当前里程不能小于初始里程 ${D.niceCount(vehicle.initialOdometer)} km`);
  const next = cloneState();
  next.vehicle.odometer = odometer;
  next.vehicle.odometerUpdatedAt = D.todayYMD();
  if (!S.saveState(next)) return formError('保存失败了，稍后再试');
  state = next;
  closeSheet();
  renderAll();
  toast(`公里数已更新为 ${D.niceCount(odometer)} km`, 'ok');
}

/* ---------- AI 花费分析 ---------- */

function maskKey(key) {
  const value = String(key || '');
  if (!value) return '';
  return `•••• ${value.slice(-4)}`;
}

function openAISettingsSheet(options = {}) {
  openSheet({ type: 'ai-settings', resumeRecordId: options.resumeRecordId || null });
}

function aiSettingsSheetHTML() {
  const config = S.loadAIConfig();
  const hasKey = Boolean(config.key);
  const body = `
    <div class="ai-config-status">
      <span class="ai-dot ${hasKey ? 'is-on' : ''}"></span>
      <div>
        <b>${hasKey ? 'DeepSeek API Key 已保存' : '还没有保存 API Key'}</b>
        <small>${hasKey ? maskKey(config.key) : '没有 Key 时会自动使用本地判断'}</small>
      </div>
    </div>
    <label class="form-field" for="ai-key">
      <span class="field-label">DeepSeek API Key</span>
      <input class="input" type="password" id="ai-key" name="apiKey" value="" placeholder="${hasKey ? '输入新的 Key 可替换' : 'sk-...'}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" />
    </label>
    <p class="field-hint">Key 只保存在这台手机里，不会写进账本备份。分析时会把金额、类别、备注、里程和本月汇总发给 DeepSeek，不发送车牌或还贷信息。</p>
    <p class="field-hint">模型 deepseek-chat · 接口 api.deepseek.com</p>
  `;
  const footer = `
    <div class="sheet-actions">
      ${hasKey ? `<button class="btn btn-soft btn-delete" type="button" data-action="remove-ai-key">${icon('trash')}<span>移除 Key</span></button>` : ''}
      <button class="btn btn-primary" type="submit">${hasKey ? '保存新 Key' : '保存 Key'}</button>
    </div>
  `;
  return sheetShell({
    id: 'ai-settings',
    title: 'DeepSeek 设置',
    subtitle: '用于新增账单后的花费分析',
    body,
    formId: 'ai-settings-form',
    footer,
    type: 'ai-settings',
  });
}

function saveAISettingsFromForm(form) {
  const config = S.loadAIConfig();
  let key = String(form.elements.apiKey?.value || '').trim();
  if (/^Bearer\s+/i.test(key)) key = key.replace(/^Bearer\s+/i, '').trim();
  if (!key) return formError(config.key ? '输入新的 Key，或者直接关闭设置' : '填入 DeepSeek API Key');
  if (/\s/.test(key)) return formError('API Key 中间不应该有空格，再检查一下');
  const saved = S.saveAIConfig({ key });
  if (!saved) return formError('保存失败了，检查一下浏览器存储');
  const resumeRecordId = ui.sheet?.resumeRecordId || null;
  closeSheet();
  renderAll();
  const resumeRecord = resumeRecordId
    ? state.expenses.find((item) => item.id === resumeRecordId)
    : null;
  if (resumeRecord) {
    openAIAnalysisSheet(resumeRecord);
  } else {
    toast('DeepSeek 已设置，新增账单会自动分析', 'ok', 3400);
  }
}

function askRemoveAIKey() {
  askConfirm({
    title: '移除 DeepSeek API Key？',
    message: '移除后，新增账单会改用本地判断。Key 会从这台设备删除，账本记录不受影响。',
    confirmText: '移除',
    tone: 'danger',
    iconName: 'trash',
    onConfirm: async () => {
      S.clearAIConfig();
      closeSheet();
      renderAll();
      toast('已移除 API Key', 'ok', 2600);
    },
  });
}

function openAIAnalysisSheet(record) {
  const config = S.loadAIConfig();
  const context = AI.buildAIContext(record, state);
  const hasKey = Boolean(config.key);
  const sheet = {
    type: 'ai',
    record,
    context,
    status: hasKey ? 'loading' : 'done',
    source: hasKey ? '' : 'local',
    result: hasKey ? null : AI.localAnalysis(context),
    noKey: !hasKey,
    fallback: false,
    errorMessage: '',
    model: config.model || 'deepseek-chat',
    abortController: null,
    runId: 0,
  };
  openSheet(sheet);
  if (hasKey) runAIAnalysis(sheet);
}

async function runAIAnalysis(sheet) {
  if (!ui.sheet || ui.sheet !== sheet) return;
  const config = S.loadAIConfig();
  if (!config.key) {
    sheet.status = 'done';
    sheet.source = 'local';
    sheet.result = AI.localAnalysis(sheet.context);
    sheet.noKey = true;
    sheet.fallback = false;
    sheet.errorMessage = '';
    if (ui.sheet === sheet) renderSheet();
    return;
  }

  const runId = (sheet.runId || 0) + 1;
  sheet.runId = runId;
  if (sheet.abortController) sheet.abortController.abort();
  const controller = new AbortController();
  sheet.abortController = controller;
  sheet.status = 'loading';
  sheet.source = '';
  sheet.result = null;
  sheet.fallback = false;
  sheet.noKey = false;
  sheet.errorMessage = '';
  sheet.model = config.model || 'deepseek-chat';
  if (ui.sheet === sheet) renderSheet();

  let timedOut = false;
  const timeoutId = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 30000);

  try {
    const result = await AI.analyzeWithDeepSeek({ config, context: sheet.context, signal: controller.signal });
    if (ui.sheet !== sheet || sheet.runId !== runId) return;
    sheet.status = 'done';
    sheet.result = result;
    sheet.source = 'deepseek';
    sheet.fallback = false;
    sheet.noKey = false;
    sheet.model = result.model || config.model;
    renderSheet();
  } catch (error) {
    if (ui.sheet !== sheet || sheet.runId !== runId) return;
    if (error?.name === 'AbortError' && !timedOut) return;
    sheet.status = 'done';
    sheet.result = AI.localAnalysis(sheet.context);
    sheet.source = 'local';
    sheet.fallback = true;
    sheet.noKey = false;
    sheet.errorMessage = timedOut ? 'DeepSeek 响应超时' : AI.describeAIError(error);
    renderSheet();
  } finally {
    window.clearTimeout(timeoutId);
  }
}

function aiSheetHTML(sheet) {
  const record = sheet.record;
  const cat = D.categoryOf(record.category);
  const title = String(record.note || '').trim() || cat.label;
  const loading = sheet.status === 'loading';
  const subtitle = loading
    ? 'DeepSeek 正在看这笔花费'
    : (sheet.noKey ? '未配置 DeepSeek，本次为本地判断' : (sheet.fallback ? 'DeepSeek 暂时不可用，先用本地判断' : 'AI 建议仅供参考'));
  const sourceLabel = sheet.source === 'deepseek'
    ? `DeepSeek · ${sheet.model || 'deepseek-chat'}`
    : '本地判断 · 未联网';

  const recordSummary = `
    <div class="ai-record">
      <span class="record-icon">${icon(cat.icon)}</span>
      <span class="record-main">
        <span class="record-title">${esc(title)}</span>
        <span class="record-meta">${esc(cat.label)} · ${D.dateLabel(record.date, { year: true })}</span>
      </span>
      <span class="record-amount">${money(record.amount)}</span>
    </div>
  `;

  let content = '';
  if (loading) {
    content = `
      <div class="ai-loading" aria-live="polite">
        <span class="ai-loading-bar" aria-hidden="true"></span>
        <p>正在分析这笔花费…</p>
      </div>
    `;
  } else if (sheet.result) {
    content = `
      <div class="ai-result" aria-live="polite">
        <div class="ai-result-top">
          <span class="ai-source ${sheet.source === 'deepseek' ? 'is-ai' : ''}">${esc(sourceLabel)}</span>
          ${sheet.result.verdict ? `<span class="ai-verdict">${esc(sheet.result.verdict)}</span>` : ''}
        </div>
        <h3 class="ai-result-title">${esc(sheet.result.title)}</h3>
        <p class="ai-reason">${esc(sheet.result.reason)}</p>
        <ul class="ai-suggestions">
          ${(sheet.result.suggestions || []).map((item) => `<li>${esc(item)}</li>`).join('')}
        </ul>
        ${sheet.noKey ? '<p class="ai-fallback-note">还没有设置 DeepSeek API Key，这次先用本地判断。</p>' : ''}
        ${sheet.fallback ? `<p class="ai-fallback-note">DeepSeek 暂时不可用${sheet.errorMessage ? `（${esc(sheet.errorMessage)}）` : ''}，先用本地判断。</p>` : ''}
        ${sheet.fallback ? `<button class="ai-inline-link" type="button" data-action="open-ai-settings">检查 DeepSeek 设置</button>` : ''}
        <p class="ai-disclaimer">只针对这笔记录给建议，仅供参考。</p>
      </div>
    `;
  }

  let footer = '';
  if (!loading) {
    footer = `
      <div class="sheet-actions">
        ${sheet.noKey ? `<button class="btn btn-soft" type="button" data-action="open-ai-settings">设置 DeepSeek</button>` : ''}
        ${sheet.fallback ? `<button class="btn btn-soft" type="button" data-action="retry-ai">重试</button>` : ''}
        <button class="btn btn-primary" type="button" data-action="close-sheet">知道了</button>
      </div>
    `;
  }

  return sheetShell({
    id: 'ai',
    title: '花费分析',
    subtitle,
    body: recordSummary + content,
    footer,
    type: 'ai',
  });
}

/* ---------- 确认弹层 ---------- */

function askConfirm(config) {
  clearToast();
  ui.confirm = {
    title: config.title || '确认操作',
    message: config.message || '',
    confirmText: config.confirmText || '确认',
    cancelText: config.cancelText || '先不',
    tone: config.tone || 'primary',
    iconName: config.iconName || 'info',
    onConfirm: config.onConfirm || null,
    busy: false,
  };
  renderConfirm();
  syncBodyLock();
}

function renderConfirm() {
  const confirm = ui.confirm;
  if (!confirm) {
    confirmRoot.innerHTML = '';
    return;
  }
  const danger = confirm.tone === 'danger';
  confirmRoot.innerHTML = `
    <div class="confirm-layer">
      <div class="confirm-backdrop" data-action="close-confirm"></div>
      <section class="confirm-card" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" tabindex="-1">
        <span class="confirm-icon ${danger ? 'danger' : ''}">${icon(confirm.iconName)}</span>
        <h2 class="confirm-title" id="confirm-title">${esc(confirm.title)}</h2>
        <div class="confirm-message">${confirm.message}</div>
        <div class="confirm-actions">
          <button class="btn btn-soft" type="button" data-action="close-confirm" ${confirm.busy ? 'disabled' : ''}>${esc(confirm.cancelText)}</button>
          <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" data-action="confirm-yes" ${confirm.busy ? 'disabled' : ''}>${confirm.busy ? '处理中…' : esc(confirm.confirmText)}</button>
        </div>
      </section>
    </div>
  `;
  confirmRoot.querySelector('.confirm-card')?.focus({ preventScroll: true });
}

function closeConfirm() {
  if (!ui.confirm || ui.confirm.busy) return;
  ui.confirm = null;
  confirmRoot.innerHTML = '';
  syncBodyLock();
}

async function runConfirm() {
  const confirm = ui.confirm;
  if (!confirm || confirm.busy) return;
  confirm.busy = true;
  renderConfirm();
  try {
    await confirm.onConfirm?.();
  } catch (error) {
    console.error('确认操作失败', error);
    toast(error?.message || '操作没成功，再试一次', 'warn', 4200);
  } finally {
    if (ui.confirm === confirm) {
      ui.confirm = null;
      renderConfirm();
      syncBodyLock();
    }
  }
}

/* ============================================================
   删除记录 / 清空 / 备份导入导出
   ============================================================ */

function askDeleteExpense() {
  const sheet = ui.sheet;
  if (!sheet || sheet.type !== 'expense' || !sheet.editing) return;
  const record = state.expenses.find((item) => item.id === sheet.recordId);
  if (!record) {
    closeSheet();
    return;
  }
  const cat = D.categoryOf(record.category);
  askConfirm({
    title: '删除这笔记录？',
    message: `${esc(record.note || cat.label)} · ${money(record.amount)}<br />删除后就会从账本里消失，不能恢复。`,
    confirmText: '删除',
    tone: 'danger',
    iconName: 'trash',
    onConfirm: async () => {
      const next = cloneState();
      next.expenses = next.expenses.filter((item) => item.id !== record.id);
      if (!S.saveState(next)) {
        toast('删除失败，稍后再试', 'warn');
        return;
      }
      state = next;
      for (const attachment of record.attachments || []) {
        S.deleteFile(attachment.id).catch((error) => console.warn('清理截图失败', error));
      }
      closeSheet();
      renderAll();
      toast('已删除这笔记录', 'ok');
    },
  });
}

function askClearData() {
  askConfirm({
    title: '清空全部数据？',
    message: '还贷打卡、所有用车记录、照片凭证和 AI 设置都会被删除，<b>不能恢复</b>。建议先导出一份备份。',
    confirmText: '确认清空',
    tone: 'danger',
    iconName: 'trash',
    onConfirm: async () => {
      await S.clearEverything();
      state = D.defaultState();
      ui.tab = 'home';
      ui.ledgerMonth = D.currentMonthKey();
      ui.ledgerCategory = 'all';
      ui.trendMode = 'monthly';
      renderAll();
      window.scrollTo({ top: 0, behavior: 'auto' });
      toast('已清空，账本恢复空白', 'ok', 3000);
    },
  });
}

async function exportBackup() {
  if (exporting) return;
  exporting = true;
  toast('正在把记录和照片打包…', 'info', 2200);
  try {
    const { blob } = await S.backupToBlob(state);
    S.downloadBlob(blob, S.backupFileName());
    const next = cloneState();
    next.meta.lastBackupAt = new Date().toISOString();
    if (S.saveState(next)) state = next;
    renderView();
    toast('备份已导出，照片也一起打包了', 'ok', 3400);
  } catch (error) {
    console.error('导出备份失败', error);
    toast(error?.message || '导出失败，稍后再试', 'warn', 4200);
  } finally {
    exporting = false;
  }
}

function pickBackupFile() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.style.position = 'fixed';
  input.style.left = '-9999px';
  document.body.appendChild(input);

  const removeInput = () => input.remove();
  input.addEventListener('cancel', removeInput, { once: true });
  input.addEventListener('change', async () => {
    const file = input.files?.[0] || null;
    removeInput();
    if (!file) return;
    try {
      const text = await S.readPickedFile(file);
      const parsed = await S.parseBackupText(text);
      const paymentCount = Object.keys(parsed.state.loan.payments || {}).length;
      const expenseCount = parsed.state.expenses.length;
      const fileCount = parsed.files.length;
      const exportedLabel = parsed.exportedAt ? backupTimeLabel(parsed.exportedAt) : '未知时间';
      askConfirm({
        title: '用这份备份替换当前账本？',
        message: `备份时间：${esc(exportedLabel)}<br />包含 ${paymentCount} 期还贷打卡、${expenseCount} 笔用车记录、${fileCount} 张照片。<br /><b>当前的数据会被替换。</b>`,
        confirmText: '导入并替换',
        tone: 'danger',
        iconName: 'upload',
        onConfirm: async () => {
          await S.clearFiles();
          const restored = await S.restoreFiles(parsed.files);
          if (!S.saveState(parsed.state)) {
            throw new Error('导入后的数据保存失败，可能是浏览器存储空间不足');
          }
          state = parsed.state;
          ui.tab = 'home';
          ui.ledgerMonth = D.currentMonthKey();
          ui.ledgerCategory = 'all';
          closeSheet();
          renderAll();
          window.scrollTo({ top: 0, behavior: 'auto' });
          if (restored.failed > 0) {
            toast(`账本已导入，但有 ${restored.failed} 张截图没恢复成功`, 'warn', 4500);
          } else {
            toast(`导入成功，账本回来了`, 'ok', 3400);
          }
        },
      });
    } catch (error) {
      console.error('导入备份失败', error);
      toast(error?.message || '读取备份失败', 'warn', 4200);
    }
  });
  input.click();
}

/* ============================================================
   事件分发
   ============================================================ */

function handleDocumentClick(event) {
  const actionEl = event.target.closest('[data-action]');
  if (actionEl) {
    if (actionEl.disabled) return;
    if (!handleAction(actionEl)) event.preventDefault();
    return;
  }
  const tabEl = event.target.closest('[data-tab]');
  if (tabEl) {
    if (!tabEl.disabled) switchTab(tabEl.dataset.tab);
  }
}

function handleAction(el) {
  const action = el.dataset.action;
  const period = Number(el.dataset.period);

  if (ui.confirm && action !== 'confirm-yes' && action !== 'close-confirm') return true;

  switch (action) {
    case 'add-expense':
      openExpenseSheet(null, {
        source: 'manual',
        category: ui.tab === 'ledger' && ui.ledgerCategory !== 'all' ? ui.ledgerCategory : null,
      });
      return true;
    case 'edit-expense': {
      const record = state.expenses.find((item) => item.id === el.dataset.id);
      if (record) openExpenseSheet(record);
      return true;
    }
    case 'delete-expense':
      askDeleteExpense();
      return true;
    case 'checkin':
    case 'edit-payment':
      if (Number.isFinite(period) && period > 0) openPaymentSheet(period);
      return true;
    case 'undo-payment':
      askUndoPayment();
      return true;
    case 'open-ai-settings': {
      const resumeRecordId = ui.sheet?.type === 'ai' ? ui.sheet.record.id : null;
      openAISettingsSheet({ resumeRecordId });
      return true;
    }
    case 'retry-ai':
      if (ui.sheet?.type === 'ai') runAIAnalysis(ui.sheet);
      return true;
    case 'remove-ai-key':
      askRemoveAIKey();
      return true;
    case 'edit-vehicle':
      openVehicleSheet();
      return true;
    case 'edit-odometer':
      openOdometerSheet();
      return true;
    case 'close-sheet':
      closeSheet();
      return true;
    case 'close-confirm':
      closeConfirm();
      return true;
    case 'confirm-yes':
      runConfirm();
      return true;
    case 'pick-category':
      pickExpenseCategory(el);
      return true;
    case 'remove-attachment':
      removeAttachment(el.dataset.attachmentId);
      return true;
    case 'trend-mode':
      ui.trendMode = TREND_MODES.some((item) => item.id === el.dataset.mode) ? el.dataset.mode : 'monthly';
      renderView();
      return true;
    case 'category-filter':
      ui.ledgerCategory = el.dataset.category || 'all';
      renderView();
      return true;
    case 'month-prev':
      ui.ledgerMonth = D.shiftMonthKey(ui.ledgerMonth, -1);
      renderView();
      window.scrollTo({ top: 0, behavior: 'auto' });
      return true;
    case 'month-next': {
      const currentMonth = D.currentMonthKey();
      if (ui.ledgerMonth < currentMonth) ui.ledgerMonth = D.shiftMonthKey(ui.ledgerMonth, 1);
      if (ui.ledgerMonth > currentMonth) ui.ledgerMonth = currentMonth;
      renderView();
      window.scrollTo({ top: 0, behavior: 'auto' });
      return true;
    }
    case 'month-current':
      ui.ledgerMonth = D.currentMonthKey();
      renderView();
      window.scrollTo({ top: 0, behavior: 'auto' });
      return true;
    case 'go-ledger':
      ui.tab = 'ledger';
      ui.ledgerMonth = D.currentMonthKey();
      ui.ledgerCategory = 'all';
      ui.trendMode = 'monthly';
      renderAll();
      window.scrollTo({ top: 0, behavior: 'auto' });
      return true;
    case 'go-ledger-month':
      ui.tab = 'ledger';
      ui.ledgerMonth = D.currentMonthKey();
      ui.ledgerCategory = 'all';
      ui.trendMode = 'monthly';
      renderAll();
      window.scrollTo({ top: 0, behavior: 'auto' });
      return true;
    case 'export':
      exportBackup();
      return true;
    case 'import':
      pickBackupFile();
      return true;
    case 'clear-data':
      askClearData();
      return true;
    default:
      return true;
  }
}

function handleDocumentSubmit(event) {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  if (form.id === 'expense-form') {
    event.preventDefault();
    saveExpenseFromForm(form);
  } else if (form.id === 'payment-form') {
    event.preventDefault();
    savePaymentFromForm(form);
  } else if (form.id === 'vehicle-form') {
    event.preventDefault();
    saveVehicleFromForm(form);
  } else if (form.id === 'odometer-form') {
    event.preventDefault();
    saveOdometerFromForm(form);
  } else if (form.id === 'ai-settings-form') {
    event.preventDefault();
    saveAISettingsFromForm(form);
  }
}

function handleDocumentChange(event) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.id === 'expense-photos') {
    handleExpensePhotos(target);
  }
}

/* 供调试时查看数据；正常使用不需要。 */
window.__pink06 = {
  get state() { return state; },
  get ui() { return ui; },
};
