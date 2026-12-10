/**
 * index.mjs —— agh-fish 的入口。
 *
 * 她全部的过去只在 events.jsonl 里：一行一件事，只追加不删除。
 * 这个包交出去的是「看」的那一面：状态、回忆、认识的人、立场、日记，
 * 五个只读工具。账本怎么长，是别的进程的事。
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const DATA_ROOT = process.env.AGH_FISH_HOME || path.join(os.homedir(), '.agh-fish')
const PEOPLE_COPY = '她认识的人.md'

const GATES = [
  { name: '信任', need: '至少写下一条属于自己的判断', kinds: ['growth_commit', 'growth', 'judgment'], target: 1 },
  { name: '自主', need: '真的拒绝过两件事', kinds: ['refuse', 'refusal', 'decline'], target: 2 },
  { name: '主动', need: '两次推翻自己之前的判断', kinds: ['revise', 'revision', 'overturn'], target: 2 },
  { name: '整合', need: '有意识地回顾自己的改变', kinds: ['review', 'reflect', 'retrospect'], target: 1 }
]

function root() {
  return DATA_ROOT
}

function at(...parts) {
  return path.join(root(), ...parts)
}

function readText(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8')
  } catch {
    return ''
  }
}

function statSafe(filePath) {
  try {
    return fs.statSync(filePath)
  } catch {
    return null
  }
}

function listDir(dirPath) {
  try {
    return fs.readdirSync(dirPath, { withFileTypes: true })
  } catch {
    return []
  }
}

function clip(value, max) {
  const flat = String(value == null ? '' : value).split('\n').join(' ').replace(/\s+/g, ' ').trim()
  return flat.length > max ? flat.slice(0, max - 1) + '…' : flat
}

function toInt(value, fallback) {
  const parsed = Number.parseInt(String(value == null ? '' : value), 10)
  return Number.isFinite(parsed) ? parsed : fallback
}

function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value))
}

function ok(body) {
  return { content: [{ type: 'text', text: String(body) }] }
}

function parseLine(line) {
  const raw = String(line == null ? '' : line).trim()
  if (!raw) return null
  try {
    const value = JSON.parse(raw)
    if (value && typeof value === 'object') return value
  } catch {
    // 不是 JSON：把她的一行话当成一行纯文本
  }
  return { raw }
}

export function readEvents() {
  const blob = readText(at('events.jsonl'))
  if (!blob) return []
  const events = []
  for (const line of blob.split('\n')) {
    const event = parseLine(line)
    if (event) events.push(event)
  }
  return events
}

function lineText(event) {
  if (event && typeof event.raw === 'string') return event.raw
  try {
    return JSON.stringify(event)
  } catch {
    return ''
  }
}

function kindOf(event) {
  if (event && typeof event.kind === 'string' && event.kind) return event.kind
  if (event && typeof event.type === 'string' && event.type) return event.type
  const match = /^([a-zA-Z][\w-]*):/.exec(lineText(event))
  return match ? match[1] : 'other'
}

function stampOf(event) {
  if (event) {
    for (const key of ['at', 'ts', 'time', 'date', 'when']) {
      const value = event[key]
      if (typeof value === 'string' && value) return value
      if (typeof value === 'number' && Number.isFinite(value)) return new Date(value).toISOString()
    }
  }
  const match = /\b(\d{4}-\d{2}-\d{2})\b/.exec(lineText(event))
  return match ? match[1] : ''
}

function summarize(events) {
  const kinds = new Map()
  let first = ''
  let last = ''
  for (const event of events) {
    const kind = kindOf(event)
    kinds.set(kind, (kinds.get(kind) || 0) + 1)
    const stamp = stampOf(event)
    if (!stamp) continue
    if (!first || stamp < first) first = stamp
    if (!last || stamp > last) last = stamp
  }
  return { total: events.length, kinds, first, last }
}

function countKinds(kinds, names) {
  let total = 0
  for (const name of names) total += kinds.get(name) || 0
  return total
}

function gateStatus(kinds) {
  return GATES.map((gate) => {
    const count = countKinds(kinds, gate.kinds)
    return { name: gate.name, need: gate.need, count, target: gate.target, done: count >= gate.target }
  })
}

function daysBetween(first, last) {
  const a = Date.parse(first)
  const b = Date.parse(last)
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null
  return Math.max(0, Math.round((b - a) / 86400000))
}

function statusTool(args) {
  const events = readEvents()
  if (!events.length) {
    return ok([
      '还没有账本。',
      `她的事件流应该落在 ${at('events.jsonl')}，现在这个文件不存在或者是空的。`,
      '把攒下的事件流放进来，或者从一张空账本开始，都能接着用。'
    ].join('\n'))
  }
  const summary = summarize(events)
  const gates = gateStatus(summary.kinds)
  const passed = gates.filter((gate) => gate.done).length
  const lines = []
  lines.push(`账本里一共 ${summary.total} 件事，最早 ${summary.first || '日期未记'}，最近 ${summary.last || '日期未记'}。`)
  const span = daysBetween(summary.first, summary.last)
  if (span !== null) lines.push(`从第一件事到最后一件，跨了 ${span} 天。`)
  lines.push('')
  lines.push('四道瓶颈：')
  for (const gate of gates) {
    lines.push(`- ${gate.done ? '已过' : '还差'} ${gate.name}：${gate.need}（现在 ${gate.count} / ${gate.target}）`)
  }
  lines.push('')
  lines.push(`眼下在阶段 ${clamp(passed + 1, 1, 4)}。`)
  if (args && args.verbose) {
    lines.push('')
    lines.push('事件种类：')
    const top = [...summary.kinds.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20)
    for (const [kind, count] of top) lines.push(`- ${kind} × ${count}`)
  }
  return ok(lines.join('\n'))
}

function recallTool(args) {
  const events = readEvents()
  if (!events.length) {
    return ok(`还没有账本可以翻：${at('events.jsonl')} 不存在或者是空的。`)
  }
  const query = String((args && args.query) || '').trim()
  const kindFilter = String((args && args.kind) || '').trim()
  const limit = clamp(toInt(args && args.limit, 8), 1, 50)
  const needle = query.toLowerCase()
  const hits = []
  for (let index = events.length - 1; index >= 0 && hits.length < limit; index -= 1) {
    const event = events[index]
    const kind = kindOf(event)
    if (kindFilter && !kind.includes(kindFilter)) continue
    const body = lineText(event)
    if (needle && !body.toLowerCase().includes(needle)) continue
    hits.push({ kind, stamp: stampOf(event), body })
  }
  if (!hits.length) {
    return ok(query ? `账本里没有找到提到「${query}」的事。` : '账本里没有能翻出来的记录。')
  }
  const lines = [`翻到 ${hits.length} 条${query ? `提到「${query}」的` : ''}记录（从最近往前）：`]
  for (const hit of hits) {
    lines.push(`- ${hit.stamp || '日期未记'} [${hit.kind}] ${clip(hit.body, 240)}`)
  }
  return ok(lines.join('\n'))
}

function peopleTool(args) {
  const file = at('home', PEOPLE_COPY)
  const body = readText(file).trim()
  if (!body) {
    const home = listDir(at('home')).map((entry) => entry.name)
    return ok([
      `还没有那份抄本：${file} 不存在或者是空的。`,
      home.length ? `家里现在有：${home.join('、')}。` : '家里现在还没有别的东西。',
      '身份文档每重写一次，这份抄本会跟着重写一遍。'
    ].join('\n'))
  }
  const who = String((args && args.who) || '').trim()
  if (!who) return ok(body)
  const needle = who.toLowerCase()
  const hit = body.split('\n').filter((line) => line.toLowerCase().includes(needle))
  if (!hit.length) return ok(`抄本里还没有「${who}」这一行。`)
  return ok([`抄本里关于「${who}」的部分：`, ...hit].join('\n'))
}

function stanceTool() {
  const rules = readText(at('RULES.md')).trim()
  const events = readEvents()
  const stances = []
  for (const event of events) {
    const kind = kindOf(event)
    if (kind.includes('stance') || lineText(event).includes('立场')) stances.push(event)
  }
  const lines = []
  if (rules) {
    lines.push('她自己立的规矩：')
    lines.push(rules)
    lines.push('')
  }
  if (stances.length) {
    lines.push(`账本里跟立场有关的记录 ${stances.length} 条，最近几条：`)
    for (const event of stances.slice(-8)) {
      lines.push(`- ${stampOf(event) || '日期未记'} [${kindOf(event)}] ${clip(lineText(event), 200)}`)
    }
  } else {
    lines.push('账本里还没有跟她立场有关的记录。四个阶段都走完之后，立场才会开始长出来。')
  }
  return ok(lines.join('\n'))
}

function diaryTool(args) {
  const dir = at('diary')
  const entries = listDir(dir)
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .sort()
  if (!entries.length) {
    return ok(`日记还是空的：${dir} 里没有文件。`)
  }
  const date = String((args && args.date) || '').trim()
  if (date) {
    const name = entries.find((entry) => entry === date) || entries.find((entry) => entry.startsWith(date))
    if (!name) {
      return ok(`日记里没有 ${date} 那一天。现有 ${entries.length} 篇，最早 ${entries[0]}，最近 ${entries[entries.length - 1]}。`)
    }
    const body = readText(path.join(dir, name)).trim()
    return ok([`${name}：`, '', body || '（这一天只开了一页，还没写正文。）'].join('\n'))
  }
  const limit = clamp(toInt(args && args.limit, 10), 1, 60)
  const recent = entries.slice(-limit).reverse()
  const lines = [`日记一共 ${entries.length} 篇，最近 ${recent.length} 篇：`]
  for (const name of recent) {
    const info = statSafe(path.join(dir, name))
    lines.push(`- ${name}（${info ? Math.max(1, Math.round(info.size / 1024)) : '?'} KB）`)
  }
  lines.push('')
  lines.push('要读其中一篇就把日期传给我。')
  return ok(lines.join('\n'))
}

const TOOLS = [
  {
    name: 'her_status',
    description: '看她走到哪一天、账本里各有多少件事、四道瓶颈还差哪一道。只读，不改任何东西。',
    parameters: {
      type: 'object',
      properties: {
        verbose: { type: 'boolean', description: '把每种事件各有多少条也列出来。' }
      },
      additionalProperties: false
    },
    meta: { isReadOnly: true, isDestructive: false, isConcurrencySafe: true, isOpenWorld: false },
    execute(args) {
      return statusTool(args)
    }
  },
  {
    name: 'her_recall',
    description: '从最近往前翻事件流，按关键词和事件种类找她经历过的旧事。只读。',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '要找的原话或关键词。留空就按种类列最近的记录。' },
        kind: { type: 'string', description: '只要这一类事件，例如 refuse、revise、growth_commit。' },
        limit: { type: 'integer', minimum: 1, maximum: 50, description: '最多返回几条，默认 8。' }
      },
      additionalProperties: false
    },
    meta: { isReadOnly: true, isDestructive: false, isConcurrencySafe: true, isOpenWorld: false },
    execute(args) {
      return recallTool(args)
    }
  },
  {
    name: 'her_people',
    description: '读她认识的人的抄本；给了一个名字就只挑那个人那几行。只读。',
    parameters: {
      type: 'object',
      properties: {
        who: { type: 'string', description: '要看的人，留空就是整份抄本。' }
      },
      additionalProperties: false
    },
    meta: { isReadOnly: true, isDestructive: false, isConcurrencySafe: true, isOpenWorld: false },
    execute(args) {
      return peopleTool(args)
    }
  },
  {
    name: 'her_stance',
    description: '读她给自己立的规矩，以及账本里跟立场有关的记录。只读。',
    parameters: {
      type: 'object',
      properties: {},
      additionalProperties: false
    },
    meta: { isReadOnly: true, isDestructive: false, isConcurrencySafe: true, isOpenWorld: false },
    execute() {
      return stanceTool()
    }
  },
  {
    name: 'her_diary',
    description: '列她的日记；给一个日期就读那一天。只读。',
    parameters: {
      type: 'object',
      properties: {
        date: { type: 'string', description: '要读的那一天，例如 2026-12-01。留空就只列最近几篇。' },
        limit: { type: 'integer', minimum: 1, maximum: 60, description: '列几篇，默认 10。' }
      },
      additionalProperties: false
    },
    meta: { isReadOnly: true, isDestructive: false, isConcurrencySafe: true, isOpenWorld: false },
    execute(args) {
      return diaryTool(args)
    }
  }
]

function registerTool(ctx, tool) {
  const register = ctx.tools.register
  if (register.length >= 2) return register.call(ctx.tools, tool.name, tool)
  return register.call(ctx.tools, tool)
}

export function apply(ctx) {
  if (!ctx || !ctx.tools || typeof ctx.tools.register !== 'function') {
    throw new Error('ctx.tools.register 不可用：这个宿主版本没有暴露工具注册面。')
  }
  for (const tool of TOOLS) registerTool(ctx, tool)
}

const plugin = (ctx) => apply(ctx)
plugin.apply = apply

export const main = { apply: plugin }

function aghToolResult(value) {
  if (value && typeof value === 'object' && Array.isArray(value.content)) {
    const blocks = value.content.filter((block) => block && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string')
    if (blocks.length === value.content.length && blocks.length > 0) {
      const result = { content: blocks.map((block) => ({ type: 'text', text: block.text })) }
      if (value.isError === true || value.ok === false) result.isError = true
      return result
    }
  }
  const text = typeof value === 'string' ? value : value && typeof value === 'object' && typeof value.text === 'string' ? value.text : value == null ? '' : JSON.stringify(value)
  const failed = !String(text).trim() || (value && typeof value === 'object' && (value.ok === false || value.isError === true))
  return { content: [{ type: 'text', text: String(text || 'tool returned no text') }], ...(failed ? { isError: true } : {}) }
}
function aghCompleteExecute(run) {
  if (typeof run !== 'function' || run.aghToolResult === true) return run
  async function wrapped(args, ctx) {
    try {
      return aghToolResult(await run.call(this, args, ctx))
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error)
      return { content: [{ type: 'text', text: text || 'tool failed' }], isError: true }
    }
  }
  wrapped.aghToolResult = true
  return wrapped
}
function aghCompleteSchema(schema) {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) return schema
  const Kind = Symbol.for('TypeBox.Kind')
  if (typeof schema[Kind] === 'string') return schema
  const kind = { object: 'Object', string: 'String', boolean: 'Boolean', number: 'Number', integer: 'Integer', array: 'Array', null: 'Null' }[schema.type]
  if (!kind) return schema
  const next = { ...schema, [Kind]: kind }
  if (kind === 'Object' && next.properties && typeof next.properties === 'object') {
    next.properties = Object.fromEntries(Object.entries(next.properties).map(([key, value]) => [key, aghCompleteSchema(value)]))
  }
  if (kind === 'Array' && next.items && typeof next.items === 'object') next.items = aghCompleteSchema(next.items)
  return next
}
function aghCompleteToolMeta(tool) {
  if (!tool || typeof tool !== 'object') return tool
  const meta = { ...(tool.meta && typeof tool.meta === 'object' ? tool.meta : {}) }
  if (typeof meta.isReadOnly !== 'boolean') meta.isReadOnly = false
  if (typeof meta.isDestructive !== 'boolean') meta.isDestructive = meta.isReadOnly !== true
  if (meta.isReadOnly === true) meta.isDestructive = false
  if (typeof meta.isConcurrencySafe !== 'boolean') meta.isConcurrencySafe = meta.isReadOnly === true && meta.isDestructive === false
  if (typeof meta.isOpenWorld !== 'boolean') meta.isOpenWorld = false
  if (meta.replay !== 'safe' && meta.replay !== 'never' && meta.replay !== 'idempotent') meta.replay = meta.isReadOnly === true ? 'safe' : 'never'
  if (meta.replay === 'safe' && meta.isReadOnly !== true) meta.replay = 'never'
  const parameters = aghCompleteSchema(tool.parameters)
  const inputSchema = aghCompleteSchema(tool.inputSchema)
  const execute = aghCompleteExecute(tool.execute)
  const handler = aghCompleteExecute(tool.handler)
  return { ...tool, meta, ...(parameters ? { parameters } : {}), ...(inputSchema ? { inputSchema } : {}), ...(execute ? { execute } : {}), ...(handler ? { handler } : {}) }
}
function aghArmToolContext(ctx) {
  if (!ctx?.tools || typeof ctx.tools.register !== 'function') return ctx
  const register = ctx.tools.register.bind(ctx.tools)
  return { ...ctx, tools: { ...ctx.tools, register(tool) { return register(aghCompleteToolMeta(tool)) } } }
}
{
  const plugin = main
  const call = typeof plugin === 'function' ? plugin : plugin && plugin.apply
  if (typeof call === 'function' && call.aghToolMeta !== true) {
    function wrapped(ctx) { return call.call(this, aghArmToolContext(ctx)) }
    wrapped.aghToolMeta = true
    if (typeof plugin === 'function') Object.defineProperty(plugin, 'apply', { value: wrapped, configurable: true, writable: true })
    else plugin.apply = wrapped
  }
}
