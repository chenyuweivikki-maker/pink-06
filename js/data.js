/* 我的老六 · 数据与计算（不依赖任何外部库） */

export const APP_NAME = '我的老六';
export const APP_VERSION = '1.4.0';
export const STORAGE_KEY = 'pink06.state.v1';

export const LOAN_DEFAULTS = Object.freeze({
  principal: 120000,
  annualRate: 3.05,
  months: 36,
  dueDay: 19,
  firstDueDate: '2027-01-19',
  included: Object.freeze({ insurance: 6300, registration: 500 }),
});

export const CATEGORIES = Object.freeze([
  { id: 'decor', label: '装饰', icon: 'tag' },
  { id: 'tools', label: '工具', icon: 'tool' },
  { id: 'fuel', label: '油费', icon: 'fuel' },
  { id: 'parking', label: '停车费', icon: 'parking' },
  { id: 'maintenance', label: '保养', icon: 'wrench' },
  { id: 'wash', label: '洗车', icon: 'droplet' },
  { id: 'violation', label: '违章', icon: 'alert' },
  { id: 'insurance', label: '保险', icon: 'shield' },
  { id: 'etc', label: 'ETC', icon: 'road' },
  { id: 'other', label: '其他', icon: 'more' },
]);

export const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((item) => [item.id, item]));

/* ---------- 基础工具 ---------- */

export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

export function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function uid(prefix = 'id') {
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${random}`;
}

export function escapeHTML(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function toYMD(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function todayYMD() {
  return toYMD(new Date());
}

export function isValidYMD(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

export function parseYMD(value) {
  if (!isValidYMD(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addMonthsYMD(ymd, months) {
  const date = parseYMD(ymd);
  if (!date) return ymd;
  const day = date.getDate();
  const target = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, lastDay));
  return toYMD(target);
}

export function monthKeyOf(ymd) {
  return String(ymd || '').slice(0, 7);
}

export function currentMonthKey() {
  return currentMonthKeyFrom(new Date());
}

export function currentMonthKeyFrom(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

export function monthLabel(monthKey) {
  const [y, m] = String(monthKey).split('-').map(Number);
  return `${y}年${m}月`;
}

export function monthShortLabel(monthKey) {
  const [, m] = String(monthKey).split('-').map(Number);
  return `${m}月`;
}

export function shiftMonthKey(monthKey, delta) {
  const [y, m] = String(monthKey).split('-').map(Number);
  const date = new Date(y, m - 1 + delta, 1);
  return currentMonthKeyFrom(date);
}

export function daysBetween(fromYMD, toYMDValue) {
  const from = parseYMD(fromYMD);
  const to = parseYMD(toYMDValue);
  if (!from || !to) return 0;
  return Math.round((to.getTime() - from.getTime()) / 86400000);
}

export function dateLabel(ymd, { year = true, weekday = false } = {}) {
  const date = parseYMD(ymd);
  if (!date) return '—';
  const base = year
    ? `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`
    : `${date.getMonth() + 1}月${date.getDate()}日`;
  return weekday ? `${base} ${weekdayShort(date)}` : base;
}

export function weekdayShort(date) {
  return `周${'日一二三四五六'[date.getDay()]}`;
}

export function greetingLabel(date = new Date()) {
  const hour = date.getHours();
  if (hour < 6) return '夜深了';
  if (hour < 9) return '早上好';
  if (hour < 12) return '上午好';
  if (hour < 14) return '中午好';
  if (hour < 18) return '下午好';
  return '晚上好';
}

export function money(value, digits = 2) {
  return `¥${(Number(value) || 0).toLocaleString('zh-CN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

export function compactMoney(value) {
  const number = Number(value) || 0;
  const hasCents = Math.round(number * 100) % 100 !== 0;
  return money(number, hasCents ? 2 : 0);
}

export function splitMoney(value) {
  const number = round2(Number(value) || 0);
  const whole = Math.floor(number);
  const cents = String(Math.round((number - whole) * 100)).padStart(2, '0');
  return {
    integer: whole.toLocaleString('zh-CN'),
    cents,
  };
}

export function percent(part, total) {
  if (!total) return 0;
  return clamp((Number(part) / Number(total)) * 100, 0, 100);
}

export function niceCount(n) {
  return Number(n).toLocaleString('zh-CN');
}

/* ---------- 贷款计算 ---------- */

/**
 * 等额本息月供：P × r × (1 + r)^n / ((1 + r)^n - 1)
 */
export function calcLoan(principal, annualRate, months) {
  const p = Number(principal) || 0;
  const yearly = Number(annualRate) || 0;
  const n = Math.max(1, Math.floor(Number(months) || 1));
  const monthlyRate = yearly / 100 / 12;
  let monthlyPayment;
  if (monthlyRate === 0) {
    monthlyPayment = p / n;
  } else {
    const factor = Math.pow(1 + monthlyRate, n);
    monthlyPayment = p * monthlyRate * factor / (factor - 1);
  }
  const payment = round2(monthlyPayment);
  const totalRepayment = round2(payment * n);
  const totalInterest = round2(totalRepayment - p);
  return { principal: p, annualRate: yearly, months: n, monthlyRate, monthlyPayment: payment, totalRepayment, totalInterest };
}

export function getLoanParams(loan) {
  const merged = { ...LOAN_DEFAULTS, ...(loan || {}) };
  const calc = calcLoan(merged.principal, merged.annualRate, merged.months);
  return { ...merged, ...calc };
}

/**
 * 生成 36 期还款计划。每期月供保持一致，最后一期用 tiny rounding 调整，
 * 使 36 期本金之和刚好等于贷款本金，利息之和等于公式利息。
 */
export function buildSchedule(loan) {
  const params = getLoanParams(loan);
  const rows = [];
  let balance = params.principal;
  for (let period = 1; period <= params.months; period += 1) {
    const dueDate = addMonthsYMD(params.firstDueDate, period - 1);
    let interest;
    let principalPart;
    if (period === params.months) {
      principalPart = round2(balance);
      interest = round2(params.monthlyPayment - principalPart);
    } else {
      interest = round2(balance * params.monthlyRate);
      principalPart = round2(params.monthlyPayment - interest);
    }
    const endingBalance = Math.max(0, round2(balance - principalPart));
    rows.push({
      period,
      dueDate,
      payment: params.monthlyPayment,
      interest: Math.max(0, interest),
      principal: principalPart,
      beginningBalance: balance,
      endingBalance,
    });
    balance = endingBalance;
  }
  return rows;
}

export function getLoanSummary(state) {
  const loan = state.loan;
  const params = getLoanParams(loan);
  const schedule = buildSchedule(loan);
  const payments = loan.payments || {};
  let paidCount = 0;
  let paidTotal = 0;
  for (const row of schedule) {
    const paid = payments[String(row.period)];
    if (paid) {
      paidCount += 1;
      paidTotal = round2(paidTotal + (Number(paid.amount) || 0));
    }
  }
  const unpaid = schedule.filter((row) => !payments[String(row.period)]);
  const remaining = round2(unpaid.reduce((sum, row) => sum + row.payment, 0));
  const next = unpaid[0] || null;
  const finalRow = schedule[schedule.length - 1] || null;
  const totalRepayment = params.totalRepayment;
  const totalInterest = params.totalInterest;
  return {
    ...params,
    schedule,
    payments,
    paidCount,
    paidTotal,
    remaining,
    next,
    finalRow,
    allPaid: paidCount >= params.months,
    progress: percent(paidCount, params.months),
    totalRepayment,
    totalInterest,
  };
}

/* ---------- 用车开销 ---------- */

export function categoryOf(id) {
  return CATEGORY_MAP[id] || CATEGORY_MAP.other;
}

export function normalizeCategory(id) {
  return CATEGORY_MAP[id] ? id : 'other';
}

export function expenseTotal(expenses) {
  return round2((expenses || []).reduce((sum, item) => sum + (Number(item.amount) || 0), 0));
}

export function getMonthlyExpenses(expenses, monthKey) {
  return (expenses || [])
    .filter((item) => monthKeyOf(item.date) === monthKey)
    .sort(sortRecordsDesc);
}

export function sortRecordsDesc(a, b) {
  if (a.date === b.date) {
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  }
  return String(b.date).localeCompare(String(a.date));
}

export function getDaysInMonthKey(monthKey) {
  const [year, month] = String(monthKey).split('-').map(Number);
  return new Date(year, month, 0).getDate();
}

/** 最近 count 个月（截止到 endMonthKey，包含当月）的用车开销。 */
export function getMonthlySeries(expenses, endMonthKey, count = 6) {
  const keys = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    keys.push(shiftMonthKey(endMonthKey, -offset));
  }
  const totals = new Map(keys.map((key) => [key, 0]));
  for (const item of expenses || []) {
    const key = monthKeyOf(item.date);
    if (!totals.has(key)) continue;
    totals.set(key, round2(totals.get(key) + (Number(item.amount) || 0)));
  }
  return keys.map((key) => ({ monthKey: key, label: monthShortLabel(key), amount: totals.get(key) || 0 }));
}

/** 从最早一笔记录所在月份，到 endMonthKey 为止的逐月花费。 */
export function getAllMonthlySeries(expenses, endMonthKey) {
  let firstKey = '';
  for (const item of expenses || []) {
    const key = monthKeyOf(item.date);
    if (!key || key > endMonthKey) continue;
    if (!firstKey || key < firstKey) firstKey = key;
  }
  if (!firstKey) return [];
  const [firstYear, firstMonth] = firstKey.split('-').map(Number);
  const [endYear, endMonth] = String(endMonthKey).split('-').map(Number);
  const count = (endYear - firstYear) * 12 + (endMonth - firstMonth) + 1;
  return getMonthlySeries(expenses, endMonthKey, Math.max(1, count));
}

/** 某个自然月每天的花费；没有记录的日期为 0。 */
export function getDailySeries(expenses, monthKey) {
  const days = getDaysInMonthKey(monthKey);
  const values = Array(days).fill(0);
  for (const item of expenses || []) {
    if (monthKeyOf(item.date) !== monthKey) continue;
    const day = Number(String(item.date).slice(8, 10));
    if (day >= 1 && day <= days) {
      values[day - 1] = round2(values[day - 1] + (Number(item.amount) || 0));
    }
  }
  return { days, values };
}

export function getMonthlyLoanPaid(payments, monthKey) {
  return round2(Object.values(payments || {})
    .filter((item) => monthKeyOf(item.paidAt) === monthKey)
    .reduce((sum, item) => sum + (Number(item.amount) || 0), 0));
}

export function getMonthSummary(state, monthKey) {
  const monthExpenses = getMonthlyExpenses(state.expenses, monthKey);
  const expenseSum = expenseTotal(monthExpenses);
  const loanSum = getMonthlyLoanPaid(state.loan.payments, monthKey);
  return {
    monthKey,
    expenses: monthExpenses,
    expenseTotal: expenseSum,
    loanTotal: loanSum,
    total: round2(expenseSum + loanSum),
    count: monthExpenses.length,
  };
}

export function getCategoryTotals(expenses) {
  const map = new Map();
  for (const item of expenses || []) {
    const id = normalizeCategory(item.category);
    map.set(id, round2((map.get(id) || 0) + (Number(item.amount) || 0)));
  }
  return [...map.entries()]
    .map(([id, amount]) => ({ ...categoryOf(id), amount }))
    .sort((a, b) => b.amount - a.amount);
}

export function groupExpensesByDate(expenses) {
  const groups = new Map();
  for (const item of [...(expenses || [])].sort(sortRecordsDesc)) {
    if (!groups.has(item.date)) groups.set(item.date, []);
    groups.get(item.date).push(item);
  }
  return [...groups.entries()].map(([date, items]) => ({ date, items, total: expenseTotal(items) }));
}

export function getOdometerSummary(state) {
  const totalDistance = Math.max(0, Math.round(Number(state.vehicle.odometer) || 0));
  const initial = Math.max(0, Math.round(Number(state.vehicle.initialOdometer) || 0));
  const distance = Math.max(0, totalDistance - initial);
  /* 首页/我的里的每公里只按用车开销算，不把贷款月供混进来。 */
  const spent = expenseTotal(state.expenses);
  return {
    odometer: totalDistance,
    initial,
    distance,
    costPerKm: distance > 0 ? spent / distance : null,
    totalSpent: spent,
  };
}

export function getTotals(state) {
  const loan = getLoanSummary(state);
  const expenses = expenseTotal(state.expenses);
  const spent = round2(loan.paidTotal + expenses);
  const allIn = round2(loan.paidTotal + loan.remaining + expenses);
  return {
    loan,
    expenses,
    spent,
    allIn,
    loanPaid: loan.paidTotal,
  };
}

/* ---------- 默认状态与清洗 ---------- */

export function defaultState() {
  const now = new Date().toISOString();
  return {
    version: 1,
    vehicle: {
      nickname: '小粉',
      model: '领克 06 Ultra',
      color: '粉色',
      plate: '',
      initialOdometer: 0,
      odometer: 0,
      odometerUpdatedAt: '',
      purchaseDate: '',
    },
    loan: {
      ...LOAN_DEFAULTS,
      included: { ...LOAN_DEFAULTS.included },
      payments: {},
    },
    expenses: [],
    meta: {
      createdAt: now,
      lastBackupAt: '',
      schema: 1,
    },
  };
}

function sanitizeNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function sanitizePayment(raw, period) {
  if (!raw) return null;
  const paidAt = isValidYMD(raw.paidAt) ? raw.paidAt : null;
  const amount = round2(sanitizeNumber(raw.amount, NaN));
  if (!paidAt || !Number.isFinite(amount) || amount <= 0) return null;
  return {
    period: Number(period),
    paidAt,
    amount,
    note: String(raw.note || '').slice(0, 80),
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || raw.createdAt || new Date().toISOString(),
  };
}

function sanitizeAttachment(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '');
  if (!id) return null;
  return {
    id,
    name: String(raw.name || '照片').slice(0, 80),
    type: String(raw.type || 'image/jpeg'),
    size: Math.max(0, sanitizeNumber(raw.size, 0)),
  };
}

function sanitizeExpense(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const amount = round2(sanitizeNumber(raw.amount, NaN));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const date = isValidYMD(raw.date) ? raw.date : todayYMD();
  const hasMileage = raw.mileage !== null && raw.mileage !== undefined && raw.mileage !== '';
  const mileageNumber = hasMileage ? Number(raw.mileage) : NaN;
  const attachments = Array.isArray(raw.attachments)
    ? raw.attachments.map(sanitizeAttachment).filter(Boolean)
    : [];
  return {
    id: String(raw.id || uid('exp')),
    category: normalizeCategory(raw.category),
    amount,
    date,
    note: String(raw.note || '').slice(0, 120),
    mileage: Number.isFinite(mileageNumber) && mileageNumber >= 0 ? Math.round(mileageNumber) : null,
    source: raw.source === 'lynk' ? 'lynk' : 'manual',
    attachments,
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || raw.createdAt || new Date().toISOString(),
  };
}

export function normalizeState(raw) {
  const base = defaultState();
  const source = raw && typeof raw === 'object' ? raw : {};

  const vehicleSource = source.vehicle && typeof source.vehicle === 'object' ? source.vehicle : {};
  const odometer = Math.max(0, Math.round(sanitizeNumber(vehicleSource.odometer, 0)));
  const initialOdometer = Math.max(0, Math.min(odometer, Math.round(sanitizeNumber(vehicleSource.initialOdometer, 0))));

  const loanSource = source.loan && typeof source.loan === 'object' ? source.loan : {};
  const payments = {};
  for (let period = 1; period <= 36; period += 1) {
    const clean = sanitizePayment(loanSource.payments?.[String(period)], period);
    if (clean) payments[String(period)] = clean;
  }
  const included = loanSource.included && typeof loanSource.included === 'object'
    ? loanSource.included
    : {};

  const expenses = Array.isArray(source.expenses)
    ? source.expenses.map(sanitizeExpense).filter(Boolean)
    : [];

  return {
    version: 1,
    vehicle: {
      nickname: String(vehicleSource.nickname || base.vehicle.nickname).slice(0, 16),
      model: String(vehicleSource.model || base.vehicle.model).slice(0, 40),
      color: String(vehicleSource.color || base.vehicle.color).slice(0, 16),
      plate: String(vehicleSource.plate || '').slice(0, 16),
      initialOdometer,
      odometer,
      odometerUpdatedAt: String(vehicleSource.odometerUpdatedAt || ''),
      purchaseDate: isValidYMD(vehicleSource.purchaseDate) ? vehicleSource.purchaseDate : '',
    },
    loan: {
      ...LOAN_DEFAULTS,
      ...loanSource,
      included: {
        insurance: sanitizeNumber(included.insurance, LOAN_DEFAULTS.included.insurance),
        registration: sanitizeNumber(included.registration, LOAN_DEFAULTS.included.registration),
      },
      payments,
      firstDueDate: isValidYMD(loanSource.firstDueDate) ? loanSource.firstDueDate : base.loan.firstDueDate,
      dueDay: 19,
      principal: LOAN_DEFAULTS.principal,
      annualRate: LOAN_DEFAULTS.annualRate,
      months: 36,
    },
    expenses,
    meta: {
      ...base.meta,
      ...(source.meta && typeof source.meta === 'object' ? source.meta : {}),
    },
  };
}

/* ---------- 贷款日期选项 ---------- */

export function getStartMonthOptions(selectedYMD) {
  const selectedMonth = monthKeyOf(selectedYMD || LOAN_DEFAULTS.firstDueDate);
  const base = new Date();
  base.setDate(1);
  const months = [];
  for (let offset = -6; offset <= 18; offset += 1) {
    const date = new Date(base.getFullYear(), base.getMonth() + offset, 1);
    const key = currentMonthKeyFrom(date);
    months.push({ key, label: monthLabel(key) });
  }
  if (!months.some((item) => item.key === selectedMonth)) {
    months.unshift({ key: selectedMonth, label: monthLabel(selectedMonth) });
  }
  return months;
}

export function startDateForMonth(monthKey, dueDay = 19) {
  const [y, m] = String(monthKey).split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return `${y}-${pad2(m)}-${pad2(Math.min(dueDay, lastDay))}`;
}

export function dueHint(nextDueDate) {
  if (!nextDueDate) return '已全部还清';
  const diff = daysBetween(todayYMD(), nextDueDate);
  if (diff === 0) return '就是今天';
  if (diff > 0) return `还有 ${diff} 天`;
  return `已逾期 ${Math.abs(diff)} 天`;
}

