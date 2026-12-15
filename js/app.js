/* 粉领 06 · 页面与交互 */

import * as D from './data.js';
import * as S from './store.js';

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
  sheet: null,
  confirm: null,
};

const objectUrls = new Set();
const TABS = ['home', 'ledger', 'loan', 'me'];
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
    setTimeout(() => toast(loaded.warning, 'warn', 5200), 500);
  } else if (loaded.fresh) {
    setTimeout(() => {
      toast('已按 12万 / 3.05% / 36期 算好：每月19日还 ¥3,492.39', 'info', 5000);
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

function carImage(variant = 'pink', className = '') {
  return `<img class="${className}" src="./assets/car-${variant}.svg" alt="" draggable="false" />`;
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
  return `<span class="brand-mark" aria-hidden="true">${carImage('pink')}</span>`;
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

function topAction({ label, action, iconName, attrs = '' }) {
  return `<button class="top-action" type="button" data-action="${action}" ${attrs}>${icon(iconName)}<span>${esc(label)}</span></button>`;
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
  const totals = D.getTotals(state);
  const loan = totals.loan;
  const odometer = D.getOdometerSummary(state);
  const monthKey = D.currentMonthKey();
  const month = D.getMonthSummary(state, monthKey);
  const recent = [...state.expenses].sort(D.sortRecordsDesc).slice(0, 3);
  const nickname = state.vehicle.nickname || '小粉';
  const brandSubtitle = `${state.vehicle.model} · ${state.vehicle.color}`;
  const fuel = D.expenseTotal(state.expenses.filter((item) => item.category === 'fuel'));

  return `
    ${topbarHTML({
      title: '粉领 06',
      subtitle: brandSubtitle,
      brandTag: 'div',
      right: datePill(),
    })}

    <section class="hello">
      <h1>${esc(D.greetingLabel(now))}，${esc(nickname)}</h1>
      <p>今天也要开开心心出门呀。</p>
    </section>

    ${heroHTML(totals, loan)}

    ${homeDueCardHTML(loan)}

    <div class="quick-row">
      <button class="quick-btn primary" type="button" data-action="add-expense">
        ${icon('plus')}<span>记一笔</span>
      </button>
      <button class="quick-btn" type="button" data-action="add-lynk">
        ${icon('camera')}<span>领克抄录</span>
      </button>
    </div>

    ${odometerCardHTML(odometer, fuel)}

    ${homeMonthCardHTML(month)}

    <section class="section-block">
      <div class="section-head">
        <h2>最近记录</h2>
        <button class="text-btn" type="button" data-action="go-ledger">查看账单${icon('chevron-right')}</button>
      </div>
      ${recent.length ? `<div class="card record-list">${recent.map(recordRowHTML).join('')}</div>` : `
        <div class="card empty-state compact">
          ${carImage('pink', 'empty-car')}
          <h3>还没有用车记录</h3>
          <p>装饰、油费、停车费……记下第一笔吧。</p>
        </div>
      `}
    </section>
  `;
}

function heroHTML(totals, loan) {
  const spent = D.splitMoney(totals.spent);
  return `
    <section class="hero" aria-label="已花总支出 ${esc(money(totals.spent))}">
      ${carImage('white', 'hero-car')}
      <div class="hero-label">已花总支出</div>
      <div class="hero-amount" aria-hidden="true">
        <span class="hero-currency">¥</span><span class="hero-integer">${spent.integer}</span><span class="hero-cents">.${spent.cents}</span>
      </div>
      <p class="hero-sub">已还贷 ${compactMoney(totals.loanPaid)} <span>·</span> 用车 ${compactMoney(totals.expenses)}</p>
      <div class="hero-progress">
        <div class="progress-track"><span style="width:${loan.progress}%"></span></div>
        <div class="hero-footline">
          <span>已还 ${loan.paidCount}/${loan.months} 期</span>
          <span>含未还合计 ${compactMoney(totals.allIn)}</span>
        </div>
      </div>
    </section>
  `;
}

function homeDueCardHTML(loan) {
  if (!loan.next) {
    return `
      <div class="due-card done">
        <span class="due-icon">${icon('check')}</span>
        <div class="due-copy">
          <span class="due-kicker">还贷进度</span>
          <b class="due-date">36 期已全部还清</b>
          <span class="due-sub">辛苦啦，小粉彻底属于你啦。</span>
        </div>
      </div>
    `;
  }
  const hint = D.dueHint(loan.next.dueDate);
  const overdue = hint.startsWith('已逾期');
  return `
    <div class="due-card ${overdue ? 'overdue' : ''}">
      <span class="due-icon">${icon('calendar')}</span>
      <div class="due-copy">
        <div class="due-kicker"><span>下一期还贷</span>${overdue ? `<em class="due-warn">${esc(hint)}</em>` : ''}</div>
        <b class="due-date">${D.dateLabel(loan.next.dueDate, { weekday: true })}</b>
        <span class="due-sub">第 ${loan.next.period} 期 · ${money(loan.next.payment)}${overdue ? '' : ` · ${esc(hint)}`}</span>
      </div>
      <button class="btn btn-pink btn-sm" type="button" data-action="checkin" data-period="${loan.next.period}">打卡</button>
    </div>
  `;
}

function odometerCardHTML(odometer, fuelTotal) {
  const km = odometer.distance;
  return `
    <section class="card car-card">
      <div class="card-head">
        <div>
          <p class="eyebrow">我的 06</p>
          <h2 class="card-title">陪我走了多少路</h2>
        </div>
        <button class="text-btn" type="button" data-action="edit-odometer">${icon('edit')}更新公里数</button>
      </div>
      <div class="odometer-wrap">
        <div class="odometer-main">
          <span class="odometer-number">${D.niceCount(odometer.odometer)}</span>
          <span class="odometer-unit">km</span>
        </div>
        ${carImage('pink', 'odometer-car')}
      </div>
      <div class="metric-grid">
        <div class="metric">
          <span class="metric-label">每公里已花</span>
          <b class="metric-value">${odometer.costPerKm == null ? '--' : money(odometer.costPerKm)}</b>
          <small>已花总支出 ÷ 行驶里程</small>
        </div>
        <div class="metric">
          <span class="metric-label">累计油费</span>
          <b class="metric-value">${compactMoney(fuelTotal)}</b>
          <small>油费分类合计</small>
        </div>
      </div>
      ${km === 0 ? '<p class="inline-hint">更新仪表盘上的公里数后，就能算出每公里成本。</p>' : ''}
    </section>
  `;
}

function homeMonthCardHTML(month) {
  const monthName = D.monthShortLabel(month.monthKey);
  const categories = D.getCategoryTotals(month.expenses).slice(0, 3);
  const bars = categoryBarsHTML(month.expenses, 3);
  let meta = '';
  if (month.total === 0) meta = '这个月还没有支出。';
  else if (month.count === 0) meta = `只打卡了还贷 ${compactMoney(month.loanTotal)}，还没有用车开销。`;
  else meta = `用车 ${compactMoney(month.expenseTotal)} · 还贷 ${compactMoney(month.loanTotal)}`;
  return `
    <section class="card month-card">
      <div class="card-head">
        <div>
          <p class="eyebrow">${monthName}总支出</p>
          <div class="month-total">${compactMoney(month.total)}</div>
        </div>
        <button class="text-btn" type="button" data-action="go-ledger-month" data-month="${month.monthKey}">看账单${icon('chevron-right')}</button>
      </div>
      <p class="month-meta">${esc(meta)}</p>
      ${categories.length ? bars : '<p class="empty-note">这个月的用车开销还是空的，下面记一笔就会出现在这里。</p>'}
    </section>
  `;
}

function categoryBarsHTML(expenses, limit = 3) {
  const cats = D.getCategoryTotals(expenses).slice(0, limit);
  if (!cats.length) return '';
  const max = cats[0].amount || 1;
  return `<div class="cat-bars">${cats.map((cat) => `
    <div class="cat-item">
      <div class="cat-row">
        <span class="cat-label"><span class="cat-emoji">${cat.emoji}</span>${esc(cat.label)}</span>
        <span class="cat-value">${compactMoney(cat.amount)}</span>
      </div>
      <div class="bar"><span style="width:${Math.max(8, Math.round((cat.amount / max) * 100))}%;background:${cat.color}"></span></div>
    </div>
  `).join('')}</div>`;
}

function recordRowHTML(record) {
  const cat = D.categoryOf(record.category);
  const note = String(record.note || '').trim();
  const title = note || cat.label;
  const metaParts = [];
  if (note) metaParts.push(cat.label);
  metaParts.push(D.PAYMENT_SOURCES[record.source] || D.PAYMENT_SOURCES.manual);
  if (record.mileage != null) metaParts.push(`${D.niceCount(record.mileage)} km`);
  const attachments = record.attachments?.length || 0;
  return `
    <button class="record" type="button" data-action="edit-expense" data-id="${esc(record.id)}" aria-label="${esc(`${title} ${money(record.amount)}`)}">
      <span class="record-icon" style="background:${cat.tint}">${cat.emoji}</span>
      <span class="record-main">
        <span class="record-title">${esc(title)}</span>
        <span class="record-meta">${esc(metaParts.join(' · '))}${attachments ? `<span class="record-attach">${icon('image')}${attachments}</span>` : ''}</span>
      </span>
      <span class="record-amount">-${money(record.amount)}</span>
    </button>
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
  const amount = D.splitMoney(month.expenseTotal);
  const hasAnyRecords = state.expenses.length > 0;
  const filterActive = ui.ledgerCategory !== 'all';

  return `
    ${topbarHTML({
      title: '账单',
      subtitle: '领克 App 里的花销，也能放进来',
      right: topAction({ label: '领克抄录', action: 'add-lynk', iconName: 'camera' }),
    })}

    <div class="month-switcher">
      <button class="month-nav" type="button" data-action="month-prev" aria-label="上个月">${icon('chevron-left')}</button>
      <button class="month-label" type="button" data-action="month-current" aria-label="${isCurrent ? '回到本月' : '回到本月'}">
        <span>${D.monthLabel(ui.ledgerMonth)}</span>
        ${isCurrent ? '' : '<small>点一下回到本月</small>'}
      </button>
      <button class="month-nav" type="button" data-action="month-next" aria-label="下个月" ${ui.ledgerMonth >= currentMonth ? 'disabled' : ''}>${icon('chevron-right')}</button>
    </div>

    <section class="card ledger-summary">
      <div class="summary-row">
        <div>
          <p class="eyebrow">${isCurrent ? '本月' : '当月'}用车开销</p>
          <div class="ledger-amount" aria-hidden="true"><span class="currency">¥</span><span class="integer">${amount.integer}</span><span class="cents">.${amount.cents}</span></div>
          <p class="ledger-meta">共 ${month.count} 笔 · 不含还贷</p>
        </div>
        ${carImage('pink', 'summary-car')}
      </div>
    </section>

    <div class="chips" role="group" aria-label="按分类筛选">
      <button class="chip ${!filterActive ? 'active' : ''}" type="button" data-action="category-filter" data-category="all">全部</button>
      ${D.CATEGORIES.map((cat) => `
        <button class="chip ${ui.ledgerCategory === cat.id ? 'active' : ''}" type="button" data-action="category-filter" data-category="${cat.id}">
          <span aria-hidden="true">${cat.emoji}</span>${esc(cat.label)}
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
        ${carImage('pink', 'empty-car')}
        <h3>${filterActive ? '这个分类还没有记录' : (hasAnyRecords ? '这个月还没有记录' : '账本还是空空的')}</h3>
        <p>${filterActive ? '换个分类看看，或者记下这一笔。' : (hasAnyRecords ? '可以看看其他月份，或者从领克 App 抄一笔过来。' : '装饰、工具、油费、停车费……从第一笔开始。')}</p>
        <div class="empty-actions">
          ${filterActive ? `<button class="btn btn-soft" type="button" data-action="category-filter" data-category="all">看看全部</button>` : ''}
          <button class="btn btn-primary" type="button" data-action="add-lynk">${icon('camera')}领克抄录</button>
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
  const remaining = D.splitMoney(loan.remaining);
  const included = loan.included || D.LOAN_DEFAULTS.included;
  const paidRows = loan.schedule
    .filter((row) => loan.payments[String(row.period)])
    .sort((a, b) => b.period - a.period);
  const finalDate = loan.finalRow?.dueDate || loan.firstDueDate;

  return `
    ${topbarHTML({
      title: '还贷',
      subtitle: '12万 · 3.05% · 36期',
      right: `<span class="mini-chip">每月${loan.dueDay}日</span>`,
    })}

    <section class="loan-hero">
      <div class="loan-hero-top">
        <span class="loan-label">剩余待还</span>
        <span class="loan-pill">含利息</span>
      </div>
      <div class="loan-amount" aria-label="${esc(money(loan.remaining))}">
        <span class="currency">¥</span><span class="integer">${remaining.integer}</span><span class="cents">.${remaining.cents}</span>
      </div>
      <p class="loan-sub">已还 ${loan.paidCount}/${loan.months} 期 · 已还 ${compactMoney(loan.paidTotal)}</p>
      <div class="progress-track"><span style="width:${loan.progress}%"></span></div>
      <div class="loan-hero-foot">
        <span>${D.dateLabel(loan.firstDueDate, { year: true })} 起</span>
        <span>${D.dateLabel(finalDate, { year: true })} 止</span>
      </div>
    </section>

    ${loanNextHTML(loan)}

    <section class="card loan-facts">
      <div class="fact-grid">
        <div class="fact"><span>月供</span><b>${money(loan.monthlyPayment)}</b></div>
        <div class="fact"><span>年利率</span><b>${loan.annualRate}%</b></div>
        <div class="fact"><span>还款日</span><b>每月 ${loan.dueDay} 日</b></div>
      </div>
      <div class="fact-rows">
        <div><span>贷款本金</span><b>${money(loan.principal)}</b></div>
        <div><span>预计总利息</span><b>${money(loan.totalInterest)}</b></div>
        <div><span>计划总还款</span><b>${money(loan.totalRepayment)}</b></div>
      </div>
      <div class="included-box">
        <span class="included-title">贷款里已经包含</span>
        <div class="included-pills">
          <span>首年保险 ${money(included.insurance, 0)}</span>
          <span>上牌 ${money(included.registration, 0)}</span>
        </div>
        <p>首年保险含全损险、三者、交强等；两项不重复计入用车开销。</p>
      </div>
    </section>

    <button class="card link-card" type="button" data-action="open-schedule">
      <span class="link-icon">${icon('calendar')}</span>
      <span class="link-main">
        <b>全部 ${loan.months} 期还款计划</b>
        <small>等额本息 · 查看每期本金和利息</small>
      </span>
      ${icon('chevron-right', 'link-arrow')}
    </button>

    <section class="section-block">
      <div class="section-head">
        <h2>打卡记录</h2>
        <span class="section-count">${loan.paidCount} 期</span>
      </div>
      ${paidRows.length ? `
        <div class="card record-list paid-list">
          ${paidRows.map((row) => {
            const paid = loan.payments[String(row.period)];
            const tip = paid.note ? ` · ${esc(paid.note)}` : '';
            return `
              <button class="record paid-row" type="button" data-action="edit-payment" data-period="${row.period}" aria-label="编辑第${row.period}期还贷记录">
                <span class="record-icon paid-icon">${icon('check')}</span>
                <span class="record-main">
                  <span class="record-title">第 ${row.period} 期</span>
                  <span class="record-meta">${D.dateLabel(paid.paidAt, { year: false })} 打卡${tip}</span>
                </span>
                <span class="record-amount paid-amount">${money(paid.amount)}</span>
              </button>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="card empty-state compact">
          <span class="empty-icon">${icon('calendar')}</span>
          <h3>还没有打卡记录</h3>
          <p>${loan.next ? `下一期是 ${D.dateLabel(loan.next.dueDate, { year: true, weekday: true })}，提前或当天都可以打卡。` : '每一期还贷都会在这里留下记录。'}</p>
        </div>
      `}
    </section>
  `;
}

function loanNextHTML(loan) {
  if (!loan.next) {
    return `
      <section class="loan-next done">
        <div class="loan-next-head"><span class="loan-pill light">贷款进度</span></div>
        <div class="loan-next-done">${icon('check')}<span>36 期全部还清啦</span></div>
        <p class="loan-next-note">每一期都按时打卡，辛苦啦。</p>
      </section>
    `;
  }
  const hint = D.dueHint(loan.next.dueDate);
  const overdue = hint.startsWith('已逾期');
  return `
    <section class="loan-next ${overdue ? 'overdue' : ''}">
      <div class="loan-next-head">
        <span class="loan-pill light">下一期 · 第 ${loan.next.period} 期</span>
        <span class="loan-next-hint">${esc(hint)}</span>
      </div>
      <div class="loan-next-main">
        <div>
          <div class="loan-next-date">${D.dateLabel(loan.next.dueDate, { weekday: true })}</div>
          <div class="loan-next-note">每月 ${loan.dueDay} 日 · 等额本息</div>
        </div>
        <div class="loan-next-amount">${money(loan.next.payment)}</div>
      </div>
      <button class="btn btn-white btn-block" type="button" data-action="checkin" data-period="${loan.next.period}">
        ${icon('check')}打卡这期
      </button>
    </section>
  `;
}

/* ============================================================
   我的
   ============================================================ */

function meHTML() {
  const totals = D.getTotals(state);
  const vehicle = state.vehicle;
  const lastBackup = state.meta.lastBackupAt
    ? backupTimeLabel(state.meta.lastBackupAt)
    : '还没有备份过';
  const included = state.loan.included || D.LOAN_DEFAULTS.included;

  return `
    ${topbarHTML({
      title: '我的',
      subtitle: '小粉的档案、备份和安装说明',
    })}

    <section class="card vehicle-card">
      <div class="card-head">
        <p class="eyebrow">我的 06</p>
        <button class="text-btn" type="button" data-action="edit-vehicle">${icon('edit')}编辑</button>
      </div>
      <div class="vehicle-hero">
        <div class="vehicle-copy">
          <h2>${esc(vehicle.nickname || '小粉')}</h2>
          <p>${esc(vehicle.model)} · ${esc(vehicle.color)}</p>
        </div>
        ${carImage('pink', 'vehicle-car')}
      </div>
      <div class="mini-chips">
        <span>${vehicle.plate ? `车牌 ${esc(vehicle.plate)}` : '车牌还没填'}</span>
        <span>初始里程 ${D.niceCount(vehicle.initialOdometer)} km</span>
        <span>${vehicle.purchaseDate ? `提车 ${D.dateLabel(vehicle.purchaseDate, { year: true })}` : '提车日期待填'}</span>
      </div>
    </section>

    <section class="card cost-card">
      <div class="card-head">
        <div>
          <p class="eyebrow">买车这笔账</p>
          <h2 class="card-title">小粉的成本总账</h2>
        </div>
        <span class="mini-chip">36 期</span>
      </div>
      <div class="cost-rows">
        <div><span>贷款本金</span><b>${money(totals.loan.principal)}</b></div>
        <div><span>预计总利息</span><b>${money(totals.loan.totalInterest)}</b></div>
        <div><span>已打卡还贷</span><b>${money(totals.loanPaid)}</b></div>
        <div><span>用车开销</span><b>${money(totals.expenses)}</b></div>
      </div>
      <div class="cost-result">
        <span>已花总支出</span>
        <b>${money(totals.spent)}</b>
        <small>已打卡还贷 + 用车开销</small>
      </div>
      <div class="cost-allin">
        <span>含未还总支出</span>
        <b>${money(totals.allIn)}</b>
      </div>
      <p class="included-note">首年保险 ${money(included.insurance, 0)}（含全损险、三者、交强等）和上牌 ${money(included.registration, 0)} 已经含在 12 万贷款里，没有再加一遍。</p>
    </section>

    <details class="card explain-card">
      <summary>
        <span>这些数字怎么算的？</span>
        ${icon('chevron-right', 'summary-arrow')}
      </summary>
      <div class="explain-body">
        <p><b>已花总支出</b> = 已经打卡还掉的贷款（含利息） + 已记的用车开销。</p>
        <p><b>含未还总支出</b> = 已花总支出 + 还没还的月供。</p>
        <p><b>每公里已花</b> = 已花总支出 ÷（当前里程 − 初始里程）。</p>
        <p><b>首年保险、上牌</b> 已包含在 12 万贷款里，不再重复加。</p>
      </div>
    </details>

    <section class="card data-card">
      <div class="card-head">
        <div>
          <p class="eyebrow">数据小抽屉</p>
          <h2 class="card-title">备份与恢复</h2>
        </div>
        <span class="data-size">${S.stateSizeText(state)}</span>
      </div>
      <button class="data-row" type="button" data-action="export">
        <span class="data-icon">${icon('download')}</span>
        <span class="data-copy"><b>导出备份</b><small>记录和截图会一起打包下载</small></span>
        ${icon('chevron-right', 'data-arrow')}
      </button>
      <button class="data-row" type="button" data-action="import">
        <span class="data-icon">${icon('upload')}</span>
        <span class="data-copy"><b>导入备份</b><small>换手机或恢复账本时使用</small></span>
        ${icon('chevron-right', 'data-arrow')}
      </button>
      <p class="data-note">上次备份：${esc(lastBackup)}</p>
      <p class="data-note">数据只保存在这台手机的浏览器里，不会上传到任何地方。换手机前记得先导出。</p>
      <button class="danger-link" type="button" data-action="clear-data">${icon('trash')}清空全部数据</button>
    </section>

    <section class="card install-card">
      <div class="card-head">
        <div>
          <p class="eyebrow">装进手机</p>
          <h2 class="card-title">像 App 一样打开</h2>
        </div>
        <span class="install-phone">iPhone</span>
      </div>
      <ol class="install-steps">
        <li><span>1</span><p>用 Safari 打开这个页面</p></li>
        <li><span>2</span><p>点底部「分享」→「添加到主屏幕」</p></li>
        <li><span>3</span><p>以后从桌面上的「粉领06」打开</p></li>
      </ol>
    </section>

    <footer class="app-footer">
      <p>粉领 06 · v${D.APP_VERSION}</p>
      <p>小粉的每一笔，都算得明明白白。</p>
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
  sheetRoot.innerHTML = sheetHTML(sheet);
  syncBodyLock();
  const dialog = sheetRoot.querySelector('.sheet');
  dialog?.focus({ preventScroll: true });
  if (sheet.type === 'expense' && sheet.attachments.length) hydrateExistingAttachments(sheet);
}

function closeSheet() {
  if (!ui.sheet) return;
  ui.sheet = null;
  revokeAllObjectUrls();
  sheetRoot.innerHTML = '';
  syncBodyLock();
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
    ` : `<div class="sheet-body">${body}</div>`}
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
  if (sheet.type === 'schedule') return scheduleSheetHTML(sheet);
  if (sheet.type === 'vehicle') return vehicleSheetHTML();
  if (sheet.type === 'odometer') return odometerSheetHTML();
  return '';
}

/* ---------- 记一笔 / 领克抄录 ---------- */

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
  const title = editing ? '编辑记录' : (sheet.source === 'lynk' ? '领克 App 抄录' : '记一笔');
  const subtitle = editing
    ? '改完点保存，原记录会更新'
    : (sheet.source === 'lynk' ? '截图传上来，数字照着领克 App 填' : '花了多少，记下来就不糊涂');
  const amountValue = record ? String(record.amount) : '';
  const dateValue = record?.date || D.todayYMD();
  const mileageValue = record?.mileage != null ? String(record.mileage) : '';
  const noteValue = record?.note || '';
  const today = D.todayYMD();

  const sourceBanner = sheet.source === 'lynk' ? `
    <div class="source-banner">
      <span class="source-icon">${icon('image')}</span>
      <div>
        <b>从领克 App 抄过来</b>
        <p>先上传截图，再把金额和日期填进去，之后也好核对。</p>
      </div>
    </div>
  ` : '';

  const body = `
    ${sourceBanner}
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
            <span class="category-emoji" style="background:${cat.tint}">${cat.emoji}</span>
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
      <span class="field-label">领克 App 截图 <small>选填</small></span>
      <label class="upload-drop" for="expense-photos">
        ${icon('camera')}
        <span class="upload-copy"><b>上传截图或照片</b><small>对着截图填数字，最多 ${MAX_ATTACHMENTS} 张</small></span>
        ${icon('chevron-right', 'upload-arrow')}
        <input class="sr-only" id="expense-photos" type="file" accept="image/*" multiple />
      </label>
      <div class="thumbs" id="expense-thumbs">${thumbsHTML(sheet)}</div>
      <p class="field-hint">截图只存在这台手机里，导出备份时会一起打包。</p>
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
        <button class="thumb-remove" type="button" data-action="remove-attachment" data-attachment-id="${esc(attachment.id)}" aria-label="移除这张截图">${icon('close')}</button>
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
    toast(`一笔最多放 ${MAX_ATTACHMENTS} 张截图`, 'warn');
    return;
  }
  const accepted = files.slice(0, available);
  if (files.length > accepted.length) toast(`一笔最多放 ${MAX_ATTACHMENTS} 张截图，多出来的先不传`, 'warn');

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
    toast('截图还在处理，稍等一下下', 'warn');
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
  let message = `${sheet.editing ? '记录已更新' : '已记下'} · ${cat.emoji} ${cat.label} ${money(amount)}`;
  if (mileageUpdated) message += ` · 公里数 ${D.niceCount(mileage)} km`;
  if (failedCount > 0) message += ` · ${failedCount} 张截图没存上`;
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
  const title = paid ? `第 ${row.period} 期还贷记录` : `第 ${row.period} 期还贷`;
  const subtitle = paid ? '可以改实际金额和日期，也可以撤销打卡' : `应还日 ${D.dateLabel(row.dueDate, { year: true, weekday: true })}`;
  const today = D.todayYMD();
  const paidAt = paid?.paidAt || today;
  const amountValue = paid ? String(paid.amount) : String(row.payment);
  const noteValue = paid?.note || '';

  const body = `
    <div class="payment-card">
      <div class="payment-card-top">
        <span class="payment-label">第 ${row.period} 期 · 应还</span>
        <span class="payment-status ${paid ? 'paid' : ''}">${paid ? '已打卡' : '待还'}</span>
      </div>
      <div class="payment-amount">${money(row.payment)}</div>
      <p class="payment-detail">应还日 ${D.dateLabel(row.dueDate, { year: false, weekday: true })} · 其中利息 ${money(row.interest)}</p>
    </div>

    <div class="form-grid">
      <label class="form-field" for="payment-date">
        <span class="field-label">实际支付日期</span>
        <input class="input" type="date" id="payment-date" name="paidAt" value="${paidAt}" max="${today}" />
      </label>
      <label class="form-field" for="payment-amount">
        <span class="field-label">实际支付金额</span>
        <input class="input" type="text" inputmode="decimal" id="payment-amount" name="amount" value="${esc(amountValue)}" maxlength="12" />
      </label>
    </div>

    <label class="form-field" for="payment-note">
      <span class="field-label">备注 <small>选填</small></span>
      <input class="input" type="text" id="payment-note" name="note" maxlength="60" placeholder="例如：提前还 / 银行当天扣款" value="${esc(noteValue)}" />
    </label>
    <p class="field-hint">${paid ? '撤销打卡会把这期恢复成待还。' : '打卡后会算进「已花总支出」，也会更新 36 期进度。'}</p>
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
  const amountRaw = String(form.elements.amount?.value || '').replace(/[,，\s]/g, '');
  const amount = D.round2(Number(amountRaw));
  const note = String(form.elements.note?.value || '').trim();
  const today = D.todayYMD();

  if (!D.isValidYMD(paidAt)) return formError('选一下实际支付日期');
  if (paidAt > today) return formError('实际支付日期不能晚于今天');
  if (!amountRaw) return formError('填一下实际支付金额');
  if (!Number.isFinite(amount) || amount <= 0) return formError('支付金额要大于 0');
  if (amount > 10000000) return formError('这个金额有点大，检查一下');
  if (note.length > 60) return formError('备注最多 60 个字');

  const next = cloneState();
  const nowIso = new Date().toISOString();
  const previous = next.loan.payments[String(sheet.period)];
  next.loan.payments[String(sheet.period)] = {
    period: sheet.period,
    paidAt,
    amount,
    note,
    createdAt: previous?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  if (!S.saveState(next)) return formError('保存失败了，检查一下存储空间后再试');
  state = next;
  closeSheet();
  renderAll();

  const updated = D.getLoanSummary(state);
  if (updated.allPaid) toast('36 期全部打卡完成，小粉彻底属于你啦 🎉', 'ok', 4200);
  else toast(`第 ${sheet.period} 期已打卡，已还 ${updated.paidCount}/${updated.months} 期`, 'ok', 3200);
}

function askUndoPayment() {
  const sheet = ui.sheet;
  if (!sheet || sheet.type !== 'payment') return;
  const paid = sheet.paid;
  if (!paid) return;
  askConfirm({
    title: `撤销第 ${sheet.period} 期打卡？`,
    message: `这期 ${money(paid.amount)} 的还贷记录会移除，「已花总支出」和进度也会跟着变回未还。`,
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
      toast(`第 ${sheet.period} 期已恢复成待还`, 'ok');
    },
  });
}

/* ---------- 还款计划 ---------- */

function openScheduleSheet() {
  openSheet({ type: 'schedule' });
}

function scheduleSheetHTML() {
  const loan = D.getLoanSummary(state);
  const paidCount = loan.paidCount;
  const options = D.getStartMonthOptions(loan.firstDueDate);
  const selectedMonth = D.monthKeyOf(loan.firstDueDate);
  const hasPayments = paidCount > 0;
  const groups = new Map();
  for (const row of loan.schedule) {
    const year = row.dueDate.slice(0, 4);
    if (!groups.has(year)) groups.set(year, []);
    groups.get(year).push(row);
  }
  const today = D.todayYMD();

  const body = `
    <div class="schedule-tools">
      <label class="schedule-select" for="first-month">
        <span class="field-label">首期还款月</span>
        <select class="input input-compact" id="first-month" ${hasPayments ? 'disabled' : ''}>
          ${options.map((option) => `<option value="${option.key}" ${option.key === selectedMonth ? 'selected' : ''}>${option.label}</option>`).join('')}
        </select>
      </label>
      <p class="field-hint">${hasPayments
        ? '已经有打卡记录啦，首期还款月会锁定，免得已还期数错位。'
        : '默认从 2027 年 1 月开始，可以按合同调整；改完后面的日期会一起重排。'}</p>
    </div>

    <div class="schedule-summary">
      <span>${loan.months} 期等额本息</span>
      <span>月供 ${money(loan.monthlyPayment)}</span>
      <span>总利息 ${money(loan.totalInterest)}</span>
    </div>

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
              let label = '待还';
              if (paid) {
                status = 'paid';
                label = '已还';
              } else if (isNext) {
                status = diff < 0 ? 'overdue' : 'next';
                label = diff < 0 ? '已逾期' : '下一期';
              }
              return `
                <div class="schedule-row">
                  <span class="schedule-index ${status}">${paid ? icon('check') : String(row.period).padStart(2, '0')}</span>
                  <span class="schedule-main">
                    <b>${D.dateLabel(row.dueDate, { year: false, weekday: true })}</b>
                    <small>第 ${row.period} 期 · 利息 ${money(row.interest)}</small>
                  </span>
                  <span class="schedule-side">
                    <b>${money(row.payment)}</b>
                    <em class="schedule-status ${status}">${label}</em>
                  </span>
                </div>
              `;
            }).join('')}
          </div>
        </section>
      `).join('')}
    </div>

    <p class="schedule-note">月供按等额本息公式计算，实际扣款以银行账单为准；首期还款月调整后，36 期日期会一起重排。</p>
  `;

  return sheetShell({
    id: 'schedule',
    title: '全部 36 期还款计划',
    subtitle: '等额本息 · 每月 19 日',
    body,
    type: 'schedule',
  });
}

function handleFirstMonthChange(select) {
  if (!ui.sheet || ui.sheet.type !== 'schedule' || !select?.value) return;
  const loan = D.getLoanSummary(state);
  if (loan.paidCount > 0) return;
  const next = cloneState();
  next.loan.firstDueDate = D.startDateForMonth(select.value, 19);
  if (!S.saveState(next)) {
    toast('保存失败了，稍后再试', 'warn');
    return;
  }
  state = next;
  ui.sheet = { type: 'schedule' };
  sheetRoot.innerHTML = scheduleSheetHTML();
  renderAll();
  toast(`首期还款月已改成 ${D.monthLabel(select.value)}，每月 19 日`, 'ok', 3000);
}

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
  return sheetShell({ id: 'odometer', title: '更新公里数', subtitle: '里程越准，每公里成本越有用', body, formId: 'odometer-form', footer, type: 'odometer' });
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
    message: `${cat.emoji} ${esc(record.note || cat.label)} · ${money(record.amount)}<br />删除后就会从账本里消失，不能恢复。`,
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
    message: '还贷打卡、所有用车记录和截图都会被删除，<b>不能恢复</b>。建议先导出一份备份。',
    confirmText: '确认清空',
    tone: 'danger',
    iconName: 'trash',
    onConfirm: async () => {
      await S.clearEverything();
      state = D.defaultState();
      ui.tab = 'home';
      ui.ledgerMonth = D.currentMonthKey();
      ui.ledgerCategory = 'all';
      renderAll();
      window.scrollTo({ top: 0, behavior: 'auto' });
      toast('已清空，账本恢复空白', 'ok', 3000);
    },
  });
}

async function exportBackup() {
  if (exporting) return;
  exporting = true;
  toast('正在把记录和截图打包…', 'info', 2200);
  try {
    const { blob } = await S.backupToBlob(state);
    S.downloadBlob(blob, S.backupFileName());
    const next = cloneState();
    next.meta.lastBackupAt = new Date().toISOString();
    if (S.saveState(next)) state = next;
    renderView();
    toast('备份已导出，截图也一起打包了', 'ok', 3400);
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
        message: `备份时间：${esc(exportedLabel)}<br />包含 ${paymentCount} 期还贷打卡、${expenseCount} 笔用车记录、${fileCount} 张截图。<br /><b>当前的数据会被替换。</b>`,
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
    case 'add-lynk':
      openExpenseSheet(null, {
        source: 'lynk',
        category: ui.tab === 'ledger' && ui.ledgerCategory !== 'all' ? ui.ledgerCategory : null,
      });
      return true;
    case 'edit-expense': {
      const record = state.expenses.find((item) => item.id === el.dataset.id);
      if (record) openExpenseSheet(record, { source: record.source });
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
    case 'open-schedule':
      openScheduleSheet();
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
      renderAll();
      window.scrollTo({ top: 0, behavior: 'auto' });
      return true;
    case 'go-ledger-month':
      ui.tab = 'ledger';
      ui.ledgerMonth = D.currentMonthKey();
      ui.ledgerCategory = 'all';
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
  }
}

function handleDocumentChange(event) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.id === 'expense-photos') {
    handleExpensePhotos(target);
  } else if (target.id === 'first-month') {
    handleFirstMonthChange(target);
  }
}

/* 供调试时查看数据；正常使用不需要。 */
window.__pink06 = {
  get state() { return state; },
  get ui() { return ui; },
};
