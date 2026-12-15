/* 我的老六 · DeepSeek 花费分析与本地兜底 */

import {
  categoryOf,
  expenseTotal,
  getCategoryTotals,
  getMonthlyExpenses,
  getOdometerSummary,
  money,
  monthKeyOf,
  sortRecordsDesc,
} from './data.js';

const FALLBACK_VERDICT = {
  fuel: '必要开销',
  parking: '必要开销',
  maintenance: '必要开销',
  insurance: '必要开销',
  etc: '必要开销',
  wash: '日常维护',
  violation: '已经发生',
  decor: '可以考虑',
  tools: '可以考虑',
  other: '可以考虑',
};

export function buildAIContext(record, state) {
  const category = categoryOf(record.category);
  const monthKey = monthKeyOf(record.date);
  const monthExpenses = getMonthlyExpenses(state.expenses, monthKey);
  const odometer = getOdometerSummary(state);
  const recent = state.expenses
    .filter((item) => item.id !== record.id)
    .sort(sortRecordsDesc)
    .slice(0, 6)
    .map((item) => ({
      category: categoryOf(item.category).label,
      amount: item.amount,
      date: item.date,
      note: String(item.note || '').slice(0, 30),
    }));

  return {
    app: '我的老六',
    currency: 'CNY',
    record: {
      categoryId: category.id,
      category: category.label,
      amount: record.amount,
      date: record.date,
      note: String(record.note || '').slice(0, 80),
      mileage: record.mileage,
      source: record.source === 'lynk' ? '领克 App' : '随手记',
    },
    car: {
      model: state.vehicle.model,
      odometer: odometer.odometer,
      initialOdometer: odometer.initial,
      purchaseDate: state.vehicle.purchaseDate || '',
    },
    month: {
      key: monthKey,
      count: monthExpenses.length,
      total: expenseTotal(monthExpenses),
      categoryTotals: getCategoryTotals(monthExpenses).map((item) => ({
        category: item.label,
        amount: item.amount,
      })),
      recent,
    },
    allTime: {
      count: state.expenses.length,
      total: expenseTotal(state.expenses),
    },
  };
}

export function localAnalysis(context) {
  const record = context.record;
  const category = categoryOf(record.categoryId);
  const amount = Number(record.amount) || 0;
  const monthTotal = Number(context.month.total) || 0;
  const monthCount = Number(context.month.count) || 0;
  const categoryTotal = Number(
    context.month.categoryTotals.find((item) => item.category === category.label)?.amount || 0,
  );
  const amountText = money(amount);
  const monthText = money(monthTotal);
  const verdict = FALLBACK_VERDICT[category.id] || '可以考虑';
  const base = {
    verdict,
    title: '',
    reason: '',
    suggestions: [],
  };

  if (category.id === 'fuel') {
    return {
      ...base,
      title: '油费是日常刚需',
      reason: `这次油费 ${amountText}，本月用车合计 ${monthText}，共 ${monthCount} 笔。油费很难省掉，重点可以放在加油价格和驾驶习惯上。`,
      suggestions: [
        '加油前顺手对比一下附近油站或优惠日，不用为了小优惠绕远路。',
        '平稳加速、少急刹，能省一点油耗。',
      ],
    };
  }

  if (category.id === 'maintenance') {
    return {
      ...base,
      title: '保养是必要投入',
      reason: `这次保养 ${amountText}，本月用车合计 ${monthText}。按周期保养通常比拖到出问题更省。`,
      suggestions: [
        '先按保养手册做必要项目，增项先问清楚作用。',
        '保养前问清工时和配件价格，方便和下一家对比。',
      ],
    };
  }

  if (category.id === 'insurance') {
    return {
      ...base,
      title: '保险买的是保障',
      reason: `这次保险 ${amountText}，本月用车合计 ${monthText}。保险很难用划不划算来衡量，额度合适、关键时刻能赔更重要。`,
      suggestions: [
        '续保前对比两三家，重点看三者额度和免责条款。',
        '不需要的附加险可以按自己的用车情况取舍。',
      ],
    };
  }

  if (category.id === 'parking') {
    return {
      ...base,
      title: '停车看长期成本',
      reason: `这次停车 ${amountText}，本月用车合计 ${monthText}。偶尔停车很难避免，常去的点可以留意长期方式。`,
      suggestions: [
        '常去的地方看看有没有月卡、错峰价或消费抵扣。',
        '临时停车前先看封顶价，尽量别停到高价时段。',
      ],
    };
  }

  if (category.id === 'etc') {
    return {
      ...base,
      title: '通行费按需控制',
      reason: `这次 ETC ${amountText}，本月用车合计 ${monthText}。高速通行多是刚需，可以从路线和优惠上省一点。`,
      suggestions: [
        '确认 ETC 折扣有生效，常走的路线可以比一比。',
        '能合并的行程尽量合并，少跑空车。',
      ],
    };
  }

  if (category.id === 'wash') {
    return {
      ...base,
      title: '洗车看次数',
      reason: `这次洗车 ${amountText}，本月用车合计 ${monthText}。洗车属于日常维护，频率和单次价格都可以控制。`,
      suggestions: [
        '办卡前先算一下单次价格，确保会常去再办。',
        '不脏的时候不用洗得太勤，雨后及时冲一下更省。',
      ],
    };
  }

  if (category.id === 'violation') {
    return {
      ...base,
      title: '记住这次路况',
      reason: `这次违章 ${amountText}，本月用车合计 ${monthText}。这笔钱已经发生，不评价值不值，记住当时的路况就好。`,
      suggestions: [
        '常走的路线留意限速牌和禁停区域。',
        '不熟的路段出发前看一眼限行和停车规则。',
      ],
    };
  }

  /* 装饰、工具、其他：可选消费，结合金额和本月占比给一个不焦虑的提醒。 */
  const ratio = monthTotal > 0 ? Math.round((categoryTotal / monthTotal) * 100) : 0;
  let title = '先看会不会常用';
  let verdictLocal = '可以考虑';
  if (category.id === 'decor') {
    title = '先看使用频率';
  } else if (category.id === 'tools') {
    title = '看是不是常用工具';
  }
  if (amount >= 300) {
    verdictLocal = '先缓一缓';
    title = '先想两天再买';
  } else if (amount < 100) {
    verdictLocal = '可以买';
    title = category.id === 'tools' ? '小工具按需买' : '小件看使用频率';
  }

  const reason = `这次「${category.label}」花了 ${amountText}，本月用车合计 ${monthText}，共 ${monthCount} 笔${ratio > 0 ? `，这个分类占本月 ${ratio}%` : ''}。这笔属于可选开销，关键看会不会常用，而不是一次买贵或买便宜。`;
  const suggestions = category.id === 'decor'
    ? [
        '同类装饰先列清单，避免买到重复的款式。',
        '下单前等一天，想想拿到手会不会真的用。',
      ]
    : category.id === 'tools'
      ? [
          '先想清楚会用几次；不常用的工具可以借或租。',
          '基础款够用的话，不必为用不上的功能加钱。',
        ]
      : [
          '先分清是“需要”还是“想要”，再决定要不要买。',
          '同类东西对比一下价格，别为包装或品牌溢价买单。',
        ];

  return { ...base, verdict: verdictLocal, title, reason, suggestions };
}

function buildMessages(context) {
  const system = `你是「我的老六」用车账本里的花费分析助手。用户刚记下一笔用车开销，请判断这笔花费划不划算，并给出后续可执行的节省成本建议。

要求：
1. 只依据用户提供的数据，不要编造金额、里程或历史。
2. 语气平静、具体、不说教，不制造焦虑。不要命令用户“不该花”，这笔钱已经花了。
3. 评价这笔消费，并结合类别、金额、备注、行驶里程、本月用车数据给建议。
4. 建议要可执行、与这笔花费有关，2 到 3 条，不要空话。
5. 不推荐借钱、分期、投资或超前消费。
6. 只返回 JSON，不要 Markdown，不要多余解释。

JSON 结构：
{"verdict":"2-4个字，例如值得/可以考虑/先缓缓/必要开销","title":"不超过12个字的短标题","reason":"2-3句话，引用真实数字","suggestions":["建议1","建议2"]}`;
  const user = JSON.stringify({
    record: context.record,
    car: context.car,
    month: context.month,
    allTime: context.allTime,
  });
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

function parseAIJson(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function normalizeSuggestions(value) {
  let list = [];
  if (Array.isArray(value)) list = value;
  else if (typeof value === 'string') list = value.split(/\n|；|;/);
  return list
    .map((item) => String(item ?? '').trim())
    .filter(Boolean)
    .slice(0, 4)
    .map((item) => item.slice(0, 100));
}

function sanitizeResult(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const verdict = String(raw.verdict || '').trim().slice(0, 16);
  const title = String(raw.title || '').trim().slice(0, 40);
  const reason = String(raw.reason || '').trim().slice(0, 320);
  const suggestions = normalizeSuggestions(raw.suggestions);
  if (!title || !reason || suggestions.length === 0) return null;
  return { verdict: verdict || '分析完成', title, reason, suggestions };
}

function friendlyError(error) {
  if (!error) return 'DeepSeek 暂时不可用';
  if (error.name === 'AbortError') return '分析已取消';
  const status = Number(error.status) || 0;
  if (status === 401) return 'API Key 无效或已过期';
  if (status === 402) return 'DeepSeek 账户余额不足';
  if (status === 429) return '请求有点频繁，稍后再试';
  if (status >= 500) return 'DeepSeek 暂时不可用';
  if (error instanceof TypeError) return '网络没连上 DeepSeek';
  return error.message || 'DeepSeek 暂时不可用';
}

export async function analyzeWithDeepSeek({ config, context, signal }) {
  const key = String(config?.key || '').trim();
  if (!key) throw new Error('还没有设置 DeepSeek API Key');
  const baseUrl = String(config?.baseUrl || 'https://api.deepseek.com/v1').replace(/\/+$/, '');
  const model = String(config?.model || 'deepseek-chat');

  let response;
  try {
    response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        messages: buildMessages(context),
        temperature: 0.45,
        max_tokens: 500,
        stream: false,
      }),
      signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    const wrapped = new TypeError(friendlyError(error));
    wrapped.cause = error;
    throw wrapped;
  }

  if (!response.ok) {
    const error = new Error(`DeepSeek 请求失败（${response.status}）`);
    error.status = response.status;
    throw error;
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('DeepSeek 返回的数据看不懂');
  }
  const content = data?.choices?.[0]?.message?.content || '';
  const result = sanitizeResult(parseAIJson(content));
  if (!result) throw new Error('DeepSeek 返回的内容看不懂');
  return { ...result, model };
}

export function describeAIError(error) {
  return friendlyError(error);
}
