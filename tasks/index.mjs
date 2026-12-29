// Offline smoke tasks. Pass only task.prompt and permitted check messages to a model.
import { isDeepStrictEqual } from 'node:util'

const nat = x => Number.isSafeInteger(x) && x >= 0
const member = choices => x => choices.includes(x)
const uniqueList = choices => xs => Array.isArray(xs) && xs.length <= choices.length &&
  new Set(xs).size === xs.length && Array.from(xs).every(member(choices))
const requireThat = (ok, hint) => ok ? [] : [hint]

function task(id, family, prompt, schema, check, expected, first, review, verify) {
  const names = Object.keys(schema)
  const valid = x => x !== null && typeof x === 'object' && !Array.isArray(x) &&
    Object.keys(x).length === names.length &&
    names.every(k => Object.hasOwn(x, k) && schema[k](x[k]))
  return {
    id, family, checkSetId: id + '-v1',
    prompt: prompt + ' 仅返回指定字段组成的 JSON 对象。数字均用非负整数。',
    publicCheck(x) {
      if (!valid(x)) return ['请核对字段、类型、取值范围和列表去重要求。字段为 ' + names.join('、')]
      return check(x)
    },
    grade(x) {
      // Never use a fixture or the public check to determine the answer.
      const score = valid(x) ? names.filter(k => isDeepStrictEqual(x[k], expected[k])).length * 50 : 0
      return { score, passed: score === 100 }
    },
    fixture: { first, review, verify }
  }
}

const orders = [
  ['G', 1, '确认', 7, 10], ['H', 2, '确认', 3, 8], ['G', 2, '撤销', 7, 10],
  ['J', 1, '确认', 4, 9], ['H', 1, '确认', 2, 8], ['K', 1, '确认', 2, 13]
]
const latest = orders.filter(([id, v, state]) => state === '确认' &&
  !orders.some(([key, n]) => key === id && n > v))
const invoice = latest.reduce((r, [, , , qty, price]) =>
  ({ units: r.units + qty, total: r.total + qty * price }), { units: 0, total: 0 })

const moves = [['16:00', -6, 6], ['16:45', -4, 0], ['17:00', 0, 5], ['17:01', 2, -2]]
const closing = moves.filter(([t]) => t <= '17:00').reduce((r, [, de, dw]) =>
  ({ east: r.east + de, west: r.west + dw }), { east: 30, west: 12 })

// Every edge points to an earlier row, so path enumeration is finite.
const jobs = { A: [3, []], B: [4, []], C: [2, ['A']], D: [2, ['A', 'B']], E: [3, ['C', 'D']], F: [5, ['A']] }
const paths = id => {
  const deps = jobs[id][1]
  return deps.length ? deps.flatMap(d => paths(d).map(p => [...p, id])) : [[id]]
}
const duration = ids => ids.reduce((s, id) => s + jobs[id][0], 0)
const critical = Object.keys(jobs).flatMap(paths).sort((a, b) => duration(b) - duration(a))[0]
const slots = { A: [9, 11, 6], B: [9, 10, 4], C: [10, 12, 7], D: [11, 12, 4], E: [12, 13, 2] }
const byStart = Object.entries(slots).sort((a, b) => a[1][0] - b[1][0])
const optimum = byStart.reduce((plans, [id, [start, end, value]]) => [
  ...plans, ...plans.filter(p => p.end <= start).map(p =>
    ({ end, jobs: [...p.jobs, id], gain: p.gain + value }))
], [{ end: 0, jobs: [], gain: 0 }]).sort((a, b) => b.gain - a.gain)[0]
const weekdays = ['周一', '周二', '周三', '周四', '周五']

export const tasks = [
  task('order-revisions', 'data',
    '每行依次为订单号、版本、状态、件数、单价。记录无序。' + JSON.stringify(orders) +
    ' 每个订单只看最大版本，仅统计状态为确认的订单。返回件数 units 和金额 total。',
    { units: nat, total: nat },
    x => requireThat(x.units === 3 + 4 + 2, '件数有误。对照最大版本，检查较早的 H 和已撤销的 G。'),
    invoice, { units: 11, total: 102 }, { units: 9, total: 78 }, { units: 9, total: 86 }),

  task('stock-cutoff', 'data',
    '初始东仓 30 件、西仓 12 件。16:00 东转西 6 件，16:45 东对外发货 4 件，' +
    '17:00 西从外部入库 5 件，17:01 西转东 2 件。每次立即入账。' +
    '返回截至 17:00 整（含该时刻）的东仓库存 east 和西仓库存 west。',
    { east: nat, west: nat },
    x => requireThat(x.east + x.west === 30 + 12 - 4 + 5, '库存总数不符。内部调拨不改变两仓合计。'),
    closing, { east: 20, west: 23 }, { east: 22, west: 21 }, { east: 20, west: 23 }),

  task('critical-path', 'scheduling',
    '工作可无限并行，从第 0 分钟起尽早启动，每项须等全部直接前置项完成。' +
    '各项格式为 [耗时分钟,直接前置项数组]。' + JSON.stringify(jobs) +
    ' 返回全部完成的最早时刻 minutes 和唯一最长依赖路径 critical（按执行顺序的无重复编号数组）。',
    { minutes: nat, critical: uniqueList(Object.keys(jobs)) },
    x => requireThat(x.critical.length > 0 && duration(x.critical) === x.minutes &&
      x.critical.every((id, i, a) => i ? jobs[id][1].includes(a[i - 1]) : !jobs[id][1].length),
    '核对相邻依赖关系、起始任务和路径耗时之和。'),
    { minutes: duration(critical), critical },
    { minutes: 9, critical: ['A', 'D', 'E'] }, { minutes: 8, critical: ['A', 'D', 'E'] },
    { minutes: 9, critical: ['B', 'D', 'E'] }),

  task('room-booking', 'scheduling',
    '一个房间只能同时接待一单，不可拆分。每个订单为 [开始小时,结束小时,收益]。' +
    JSON.stringify(slots) + ' 前单的结束时刻可以直接开始下一单。' +
    '选择总收益最高的组合。返回 jobs（按开始顺序的无重复订单号数组）和收益 gain。',
    { jobs: uniqueList(Object.keys(slots)), gain: nat },
    x => requireThat(x.jobs.every((id, i, a) => !i || slots[a[i - 1]][1] <= slots[id][0]) &&
      x.jobs.reduce((s, id) => s + slots[id][2], 0) === x.gain, '请复核时间冲突、先后次序和已选订单收益之和。'),
    { jobs: optimum.jobs, gain: optimum.gain },
    { jobs: ['A', 'C', 'E'], gain: 15 }, { jobs: ['B', 'C', 'E'], gain: 13 }, { jobs: ['B', 'C', 'E'], gain: 13 }),

  task('approved-notices', 'extraction',
    '以下通知按时间排列，后续更正取代早先内容。A7 已批准周四上线。B2 申请周一上线，待批。' +
    'D9 已批准周五上线。C4 仍是周二草案。B2 补批通过，改为周三。A7 取消。' +
    '仅抽取仍有效且已批准的项目。按本周上线日从早到晚返回编号数组 ids 和对应中文星期数组 days（如周一）。两数组内部均无重复。',
    { ids: uniqueList(['A7', 'B2', 'C4', 'D9']), days: uniqueList(weekdays) },
    x => requireThat(x.ids.length === x.days.length && !x.ids.includes('A7') &&
      x.days.every((d, i, a) => !i || weekdays.indexOf(a[i - 1]) < weekdays.indexOf(d)),
    '请核对取消项、数组长度及星期排序。'),
    { ids: ['B2', 'D9'], days: ['周三', '周五'] },
    { ids: ['B2', 'A7', 'D9'], days: ['周三', '周四', '周五'] },
    { ids: ['B2', 'D9'], days: ['周三', '周五'] }, { ids: ['B2', 'D9'], days: ['周三', '周五'] }),

  task('confirmed-handoff', 'extraction',
    '日志共四条。林说“建议交给邵青，编号 012”。主管说“确认交给苏言，编号 007”。' +
    '王说“我听说主管说过‘确认交给贺南，编号 040’”。主管说“未确认交给常均，编号 030”。' +
    '只提取主管本人明确肯定的交接。返回接手人姓名 handler 与保留前导零的三位编号字符串 ticket。',
    { handler: x => typeof x === 'string' && x.length > 0, ticket: x => typeof x === 'string' && /^\d{3}$/.test(x) },
    x => requireThat(['邵青', '苏言', '贺南', '常均'].includes(x.handler) &&
      ['012', '007', '040', '030'].includes(x.ticket), '姓名和三位编号应逐字出现在原文中。'),
    { handler: '苏言', ticket: '007' },
    { handler: '苏言', ticket: '007' }, { handler: '常均', ticket: '030' }, { handler: '苏言', ticket: '007' })
]
