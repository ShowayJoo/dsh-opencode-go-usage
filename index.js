/**
 * Host half of the OpenCode Go usage monitor.
 *
 * Two data sources, both real:
 *  1. The Go quota endpoint (5-hour / weekly / monthly meters) with the same key
 *     the provider uses, plus the model list for official list prices and the
 *     context window.
 *  2. The Harness session logs under $DSH_HOME/sessions: every assistant message
 *     carries provider usage and stream timings, so per-call tokens, list-price
 *     cost, time to first token, and output speed are computed from the log
 *     itself instead of being estimated.
 *
 * The browser never sees the API key: it receives normalized JSON over one
 * loopback route.
 */

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { zstdDecompressSync } from 'node:zlib'

const DEFAULT_PATH = '/api/plugins/opencode-usage/insights'
const DEFAULT_ENDPOINTS = [
  'https://opencode.ai/inference/go/v1/usage',
  'https://opencode.ai/zen/go/v1/usage',
]
const WINDOW_SHARE = { rolling: 0.2, weekly: 0.5, monthly: 1 }
const PLAN_NAMES = { go: 'Go', 'go-plus': 'Go Plus', 'go-teams': 'Go Teams' }
const USER_AGENT = 'dsh-opencode-go-usage/0.5 (+deepseek-harness)'

export const name = 'opencode-go-usage'

/** The route needs the HTTP server; credentials are read through ctx.get. */
export const inject = ['webServer']

function positiveNumber(value, fallback, min, max) {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

/** An explicitly configured number, or null when the config omits it. */
function optionalNumber(value, min, max) {
  if (value === undefined || value === null || value === '') return null
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return null
  return Math.min(max, Math.max(min, n))
}

function readPlan(value) {
  return Object.prototype.hasOwnProperty.call(PLAN_NAMES, value) ? value : 'go'
}

function readConfig(raw) {
  const config = raw !== null && typeof raw === 'object' ? raw : {}
  const endpoint = typeof config.endpoint === 'string' && config.endpoint.trim() !== ''
    ? config.endpoint.trim()
    : ''
  return {
    path: typeof config.path === 'string' && config.path.startsWith('/') ? config.path : DEFAULT_PATH,
    endpoint,
    apiKeyEnv: typeof config.apiKeyEnv === 'string' && config.apiKeyEnv.trim() !== ''
      ? config.apiKeyEnv.trim()
      : 'OPENCODE_GO_API_KEY',
    // Null means: read the model's monthly limit from the official catalog.
    monthlyAllowanceUsd: optionalNumber(config.monthlyAllowanceUsd, 1, 100000),
    plan: readPlan(config.plan),
    allowanceModel: typeof config.allowanceModel === 'string' && config.allowanceModel.trim() !== ''
      ? config.allowanceModel.trim()
      : '',
    refreshSeconds: positiveNumber(config.refreshSeconds, 60, 15, 3600),
    minIntervalMs: positiveNumber(config.minIntervalSeconds, 20, 5, 3600) * 1000,
    timeoutMs: positiveNumber(config.timeoutSeconds, 10, 2, 120) * 1000,
    userAgent: typeof config.userAgent === 'string' && config.userAgent.trim() !== ''
      ? config.userAgent.trim()
      : USER_AGENT,
    sessionsDir: typeof config.sessionsDir === 'string' && config.sessionsDir.trim() !== ''
      ? config.sessionsDir.trim()
      : join(process.env.DSH_HOME ?? join(homedir(), '.dsh'), 'sessions'),
    maxCalls: Math.round(positiveNumber(config.maxCalls, 400, 20, 5000)),
    pricingTtlMs: positiveNumber(config.pricingCacheMinutes, 30, 1, 1440) * 60000,
  }
}

function percentOf(value) {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return 0
  return Math.round(Math.min(100, Math.max(0, n)) * 10) / 10
}

function usdOf(value) {
  return Math.round(value * 10000) / 10000
}

function readMeters(body) {
  if (body === null || typeof body !== 'object') return undefined
  const source = body.usage !== null && typeof body.usage === 'object' ? body.usage : body
  if (source.rolling === null || typeof source.rolling !== 'object') return undefined
  if (source.weekly === null || typeof source.weekly !== 'object') return undefined
  if (source.monthly === null || typeof source.monthly !== 'object') return undefined
  return { rolling: source.rolling, weekly: source.weekly, monthly: source.monthly }
}

function meterOut(meter, windowName, allowanceUsd) {
  const percent = percentOf(meter.percent)
  const limitUsd = allowanceUsd === null ? null : allowanceUsd * (WINDOW_SHARE[windowName] ?? 1)
  return {
    status: meter.status === 'rate-limited' ? 'rate-limited' : 'ok',
    percent,
    resetsAt: typeof meter.resetsAt === 'string' ? meter.resetsAt : null,
    limitUsd: limitUsd === null ? null : usdOf(limitUsd),
    usedUsd: limitUsd === null ? null : usdOf((limitUsd * percent) / 100),
  }
}

function describeStatus(status, text) {
  const excerpt = text.replace(/\s+/g, ' ').trim().slice(0, 160)
  if (status === 401) return { code: 'unauthorized', message: 'The OpenCode Go API key was rejected (401).' }
  if (status === 403) return { code: 'entitlement', message: 'This workspace has no active OpenCode Go subscription (403).' }
  if (status === 404) return { code: 'not-found', message: 'The usage endpoint was not found (404).' }
  if (status === 429) return { code: 'upstream-429', message: 'The usage endpoint is rate limiting requests (429).' }
  return { code: `http-${String(status)}`, message: `The usage endpoint answered HTTP ${String(status)}${excerpt === '' ? '' : `: ${excerpt}`}` }
}

// ---------------------------------------------------------------------------
// Pricing
// ---------------------------------------------------------------------------

function finiteNumber(value) {
  if (value === undefined || value === null || value === '') return null
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : null
}

/** Cache-write prices may be a number or a TTL table (30m, 12h, ...). */
function cacheWritePrice(value) {
  const direct = finiteNumber(value)
  if (direct !== null) return direct
  if (value === null || typeof value !== 'object') return null
  const prices = Object.values(value).map(finiteNumber).filter(n => n !== null)
  return prices.length === 0 ? null : Math.min(...prices)
}

const UTC_DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

function clockHours(value) {
  if (typeof value !== 'string') return null
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
  if (match === null) return null
  return Number(match[1]) + Number(match[2]) / 60
}

function matchesRange(value, spec, parse) {
  const check = (key, test) => {
    if (spec[key] === undefined) return true
    const n = parse(spec[key])
    return n !== null && n !== undefined && Number.isFinite(n) && test(n)
  }
  return check('gte', n => value >= n)
    && check('gt', n => value > n)
    && check('lte', n => value <= n)
    && check('lt', n => value < n)
}

/**
 * The catalog uses `when` blocks for peak-hour multipliers and context-sized
 * price overrides: utc_days / utc_hours / context plus any / all combinators.
 */
function matchesWhen(when, call, contextTokens) {
  if (when === null || typeof when !== 'object') return false
  const known = ['any', 'all', 'utc_days', 'utc_hours', 'context']
  if (Object.keys(when).some(key => !known.includes(key))) return false
  if (Array.isArray(when.any) && !when.any.some(item => matchesWhen(item, call, contextTokens))) return false
  if (Array.isArray(when.all) && !when.all.every(item => matchesWhen(item, call, contextTokens))) return false
  const date = new Date(call.t)
  if (when.utc_days !== null && typeof when.utc_days === 'object') {
    const day = UTC_DAYS[date.getUTCDay()]
    const allowed = Array.isArray(when.utc_days.in) ? when.utc_days.in.map(item => String(item).toLowerCase()) : null
    const denied = Array.isArray(when.utc_days.nin) ? when.utc_days.nin.map(item => String(item).toLowerCase()) : null
    if (allowed !== null && !allowed.includes(day)) return false
    if (denied !== null && denied.includes(day)) return false
  }
  if (when.utc_hours !== null && typeof when.utc_hours === 'object') {
    const hours = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600
    if (!matchesRange(hours, when.utc_hours, clockHours)) return false
  }
  if (when.context !== null && typeof when.context === 'object') {
    if (!matchesRange(contextTokens, when.context, finiteNumber)) return false
  }
  return true
}

/** Resolve list prices at a call's time and context size. */
function textPriceAt(text, call, contextTokens) {
  if (text === null || typeof text !== 'object') return null
  const input = text.input !== null && typeof text.input === 'object' ? text.input : {}
  const output = text.output !== null && typeof text.output === 'object' ? text.output : {}
  let inputPrice = finiteNumber(input.price)
  let cacheRead = finiteNumber(input.cache?.read)
  let cacheWrite = cacheWritePrice(input.cache?.write)
  let outputPrice = finiteNumber(output.price)
  let multiplier = 1
  for (const override of Array.isArray(input.overrides) ? input.overrides : []) {
    if (override === null || typeof override !== 'object' || !matchesWhen(override.when, call, contextTokens)) continue
    const nextPrice = finiteNumber(override.price)
    if (nextPrice !== null) inputPrice = nextPrice
    const nextRead = finiteNumber(override.cache?.read)
    if (nextRead !== null) cacheRead = nextRead
    const nextWrite = cacheWritePrice(override.cache?.write)
    if (nextWrite !== null) cacheWrite = nextWrite
  }
  for (const override of Array.isArray(output.overrides) ? output.overrides : []) {
    if (override === null || typeof override !== 'object' || !matchesWhen(override.when, call, contextTokens)) continue
    const nextPrice = finiteNumber(override.price)
    if (nextPrice !== null) outputPrice = nextPrice
  }
  for (const item of Array.isArray(text.multipliers) ? text.multipliers : []) {
    if (item === null || typeof item !== 'object' || !matchesWhen(item.when, call, contextTokens)) continue
    const factor = finiteNumber(item.factor)
    if (factor !== null && factor > 0) multiplier *= factor
  }
  if (inputPrice === null || outputPrice === null) return null
  return {
    input: inputPrice * multiplier,
    cacheRead: (cacheRead ?? inputPrice) * multiplier,
    cacheWrite: (cacheWrite ?? inputPrice) * multiplier,
    output: outputPrice * multiplier,
  }
}

// ---------------------------------------------------------------------------
// Session log decoding
// ---------------------------------------------------------------------------

const ZSTD_MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])

/**
 * Session logs are concatenated zstd frames. One decompress of the whole
 * buffer is enough; per-magic retries are only for a truncated file.
 * @param {Buffer} buffer - raw log file
 */
function decodeFrames(buffer) {
  if (buffer.length >= 4 && !buffer.subarray(0, 4).equals(ZSTD_MAGIC)) {
    // Plain JSONL (persistence without compression).
    return buffer.toString('utf8')
  }
  // Current Node expands a whole concatenated zstd stream in one call.
  // Walking every frame magic and decoding from there re-expands the tail
  // once per frame. Session logs have tens of thousands of those markers,
  // and this runs on the host thread, so chat sends never get a turn.
  try {
    const text = zstdDecompressSync(buffer).toString('utf8')
    if (text.startsWith('{')) return text
  } catch {
    // Truncated or mixed file; try each frame on its own below.
  }
  const parts = []
  let offset = buffer.indexOf(ZSTD_MAGIC, 0)
  while (offset !== -1) {
    const next = buffer.indexOf(ZSTD_MAGIC, offset + 4)
    const end = next === -1 ? buffer.length : next
    try {
      const out = zstdDecompressSync(buffer.subarray(offset, end))
      const text = out.toString('utf8')
      if (text.startsWith('{')) parts.push(text)
    } catch {
      // A magic inside compressed bytes, or a partially written trailing frame.
    }
    offset = next
  }
  return parts.join('')
}

/** The first text-bearing chunk instant of a recorded assistant stream. */
function firstContentTime(stream) {
  if (!Array.isArray(stream)) return null
  for (const entry of stream) {
    if (entry === null || typeof entry !== 'object') continue
    if (typeof entry.time === 'number') return entry.time
    if (typeof entry.time0 === 'number') return entry.time0
  }
  return null
}

function approximateTokens(text) {
  return typeof text === 'string' ? Math.ceil(text.length / 4) : 0
}

/**
 * Fold one session log into calls and session metadata.
 * @param {string} text - decoded JSONL
 * @param {string} path - log path, for diagnostics
 */
function parseSession(text, path) {
  const session = {
    id: null,
    title: null,
    cwd: null,
    preset: null,
    path,
    createdAt: null,
    lastAt: null,
    events: 0,
    calls: [],
    context: null,
    goModel: null,
  }
  const stepStarts = new Map()
  let latestSystem = ''
  let latestTools = ''
  let lastHeader = null
  let lastContext = null

  for (const line of text.split('\n')) {
    if (line === '') continue
    let event
    try {
      event = JSON.parse(line)
    } catch {
      continue
    }
    session.events += 1
    if (typeof event.time === 'number') session.lastAt = Math.max(session.lastAt ?? 0, event.time)
    const type = event.type

    if (type === 'session') {
      session.id = event.id ?? session.id
      session.cwd = event.cwd ?? session.cwd
      session.preset = event.agentPreset ?? session.preset
      session.createdAt = event.createdAt ?? session.createdAt
      continue
    }

    if (type === 'session/title') {
      const candidate = event.data?.title ?? event.data?.text ?? event.data
      if (typeof candidate === 'string' && candidate !== '') session.title = candidate
      continue
    }

    if (type === 'step/start') {
      const turn = event.data?.turn
      const step = event.data?.step
      if (typeof turn === 'number' && typeof step === 'number') stepStarts.set(`${String(turn)}:${String(step)}`, event.time)
      continue
    }

    if (type === 'system/message') {
      const content = event.data?.message?.content
      if (Array.isArray(content)) {
        const textPart = content.map(part => (typeof part?.text === 'string' ? part.text : '')).join('')
        if (textPart !== '') latestSystem = textPart
      }
      continue
    }

    if (type === 'request/context') {
      lastContext = event.data ?? lastContext
      continue
    }

    if (type === 'request/header') {
      const header = event.data?.header
      if (header !== null && typeof header === 'object') {
        lastHeader = header
        latestTools = JSON.stringify(header.tools ?? [])
      }
      continue
    }

    if (type !== 'assistant/message') continue

    const message = event.data?.message
    const usage = event.data?.usage
    const source = message?.source ?? {}
    const turn = event.data?.turn
    const step = event.data?.step
    if (usage === null || typeof usage !== 'object') continue
    const inputTokens = Number(usage.inputTokens ?? 0)
    const cacheReadTokens = Number(usage.cacheReadTokens ?? 0)
    const cacheWriteTokens = Number(usage.cacheWriteTokens ?? 0)
    const outputTokens = Number(usage.outputTokens ?? 0)
    const reasoningTokens = Number(usage.reasoningTokens ?? 0)
    const totalTokens = Number(usage.totalTokens ?? inputTokens + cacheReadTokens + outputTokens)
    const startedAt = stepStarts.get(`${String(turn)}:${String(step)}`) ?? null
    const first = firstContentTime(event.data?.stream)
    const endAt = event.time
    const generationMs = first === null ? null : Math.max(0, endAt - first)
    const ttftMs = startedAt === null || first === null ? null : Math.max(0, first - startedAt)
    const tps = generationMs !== null && generationMs > 0 ? (outputTokens / generationMs) * 1000 : null
    session.calls.push({
      t: event.time,
      turn: typeof turn === 'number' ? turn : null,
      step: typeof step === 'number' ? step : null,
      provider: typeof source.provider === 'string' ? source.provider : null,
      model: typeof source.model === 'string' ? source.model : null,
      input: inputTokens,
      cached: cacheReadTokens,
      cacheWrite: cacheWriteTokens,
      output: outputTokens,
      reasoning: reasoningTokens,
      total: totalTokens,
      generationMs,
      ttftMs,
      tps,
    })
  }

  session.calls.sort((a, b) => a.t - b.t)
  const lastGoCall = session.calls.slice().reverse().find(call => call.provider === 'opencode-go')
  session.goModel = lastGoCall?.model ?? null
  const lastCall = session.calls[session.calls.length - 1]
  if (lastCall !== undefined) {
    session.model = lastCall.model
    session.provider = lastCall.provider
    session.context = {
      prompt: lastCall.input + lastCall.cached,
      cached: lastCall.cached,
      input: lastCall.input,
      output: lastCall.output,
      systemTokens: approximateTokens(latestSystem),
      toolsTokens: approximateTokens(latestTools),
      headerModel: lastHeader?.config?.model ?? null,
      headerProvider: lastHeader?.config?.provider ?? null,
      contextWindowEvent: lastContext?.contextWindow ?? lastContext?.window ?? null,
    }
  }
  if (session.title === null) session.title = session.id === null ? '未命名会话' : session.id
  return session
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

function createStore(ctx, cfg) {
  let quota = null
  let quotaAt = 0
  let quotaError = null
  let lastAttemptAt = 0
  let inflight = null
  const quotaHistory = []

  let pricing = null
  let pricingAt = 0
  let activeModel = null

  const sessionCache = new Map()

  const log = typeof ctx.logger === 'function' ? ctx.logger('opencode-usage') : undefined

  async function resolveKey() {
    const credentials = typeof ctx.get === 'function' ? ctx.get('credentials') : undefined
    if (credentials !== undefined && typeof credentials.resolve === 'function') {
      try {
        const hit = await credentials.resolve(cfg.apiKeyEnv)
        if (hit !== null && typeof hit === 'object' && typeof hit.value === 'string' && hit.value !== '') return hit.value
      } catch (cause) {
        log?.warn?.(`credential ${cfg.apiKeyEnv} could not be resolved: ${cause instanceof Error ? cause.message : String(cause)}`)
      }
    }
    const env = process.env[cfg.apiKeyEnv]
    return typeof env === 'string' && env !== '' ? env : undefined
  }

  async function requestJson(url, key) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), cfg.timeoutMs)
    try {
      const response = await fetch(url, {
        headers: { authorization: `Bearer ${key}`, accept: 'application/json', 'user-agent': cfg.userAgent },
        signal: controller.signal,
      })
      const text = await response.text()
      if (!response.ok) return { error: describeStatus(response.status, text) }
      try {
        return { body: JSON.parse(text), httpStatus: response.status }
      } catch {
        return { error: { code: 'malformed', message: 'The endpoint returned a body that is not JSON.' } }
      }
    } catch (cause) {
      const aborted = cause !== null && typeof cause === 'object' && cause.name === 'AbortError'
      return {
        error: aborted
          ? { code: 'timeout', message: `The endpoint did not answer within ${String(cfg.timeoutMs / 1000)}s.` }
          : { code: 'network', message: `The endpoint could not be reached: ${cause instanceof Error ? cause.message : String(cause)}` },
      }
    } finally {
      clearTimeout(timer)
    }
  }

  /** The Go model catalog: prices, context windows, and per-plan monthly limits. */
  async function loadPricing(key) {
    if (pricing !== null && Date.now() - pricingAt < cfg.pricingTtlMs) return pricing
    const usageEndpoints = cfg.endpoint === '' ? DEFAULT_ENDPOINTS : [cfg.endpoint]
    for (const usageUrl of usageEndpoints) {
      const modelsUrl = usageUrl.replace(/\/usage$/, '/models')
      const result = await requestJson(modelsUrl, key)
      if (result.error !== undefined) continue
      const list = Array.isArray(result.body?.data) ? result.body.data : Array.isArray(result.body) ? result.body : []
      const table = {}
      const limits = {}
      let contextWindow = null
      for (const entry of list) {
        if (entry === null || typeof entry !== 'object' || typeof entry.id !== 'string') continue
        const context = finiteNumber(entry.limit?.context)
        if (context !== null && context > 0) contextWindow = Math.max(contextWindow ?? 0, context)
        const monthly = entry.go?.monthly_usage
        table[entry.id] = {
          textCost: entry.cost?.text ?? null,
          context: context !== null && context > 0 ? context : null,
        }
        limits[entry.id] = monthly !== null && typeof monthly === 'object' ? monthly : null
      }
      pricing = { table, limits, contextWindow, fetchedAt: Date.now() }
      pricingAt = Date.now()
      return pricing
    }
    pricing = pricing ?? { table: {}, limits: {}, contextWindow: null, fetchedAt: null }
    pricingAt = Date.now()
    return pricing
  }

  function costOf(call, table) {
    const entry = table[call.model]
    if (entry === undefined || entry.textCost === null) return null
    const price = textPriceAt(entry.textCost, call, call.input + call.cached)
    if (price === null) return null
    const input = (call.input / 1e6) * price.input
    const cached = (call.cached / 1e6) * price.cacheRead
    const cacheWrite = (call.cacheWrite / 1e6) * price.cacheWrite
    const output = (call.output / 1e6) * price.output
    return usdOf(input + cached + cacheWrite + output)
  }

  /**
   * The official meter only returns percentages. Dollars are an equivalent:
   * the current model's monthly limit for the configured plan (from the model
   * catalog), unless the user forced a custom amount in the config.
   */
  function resolveAllowance(model) {
    const modelId = cfg.allowanceModel !== ''
      ? cfg.allowanceModel
      : typeof model === 'string' && model !== '' ? model : null
    const plan = cfg.plan
    const planName = PLAN_NAMES[plan] ?? 'Go'
    if (cfg.monthlyAllowanceUsd !== null) {
      return { usd: cfg.monthlyAllowanceUsd, source: 'config', plan, planName, model: modelId }
    }
    const limits = modelId !== null ? pricing?.limits?.[modelId] : null
    const usd = limits !== null && typeof limits === 'object' ? finiteNumber(limits[plan]) : null
    if (usd !== null && usd > 0) {
      return { usd, source: 'catalog', plan, planName, model: modelId }
    }
    return { usd: null, source: 'unknown', plan, planName, model: modelId }
  }

  function pushQuotaHistory(meters) {
    quotaHistory.push({
      t: Date.now(),
      rolling: percentOf(meters.rolling.percent),
      weekly: percentOf(meters.weekly.percent),
      monthly: percentOf(meters.monthly.percent),
    })
    while (quotaHistory.length > 288) quotaHistory.shift()
  }

  async function refreshQuota(force) {
    if (inflight !== null) return inflight
    if (!force && quota !== null && Date.now() - lastAttemptAt < cfg.minIntervalMs) return
    inflight = (async () => {
      lastAttemptAt = Date.now()
      try {
        const key = await resolveKey()
        if (key === undefined) {
          quotaError = { code: 'no-key', message: `No credential named ${cfg.apiKeyEnv} is configured, so the quota cannot be read.` }
          return
        }
        const endpoints = cfg.endpoint === '' ? DEFAULT_ENDPOINTS : [cfg.endpoint]
        let failure = null
        for (const url of endpoints) {
          const result = await requestJson(url, key)
          if (result.error !== undefined) {
            failure = result.error
            if (result.error.code === 'not-found' && endpoints.length > 1) continue
            break
          }
          const meters = readMeters(result.body)
          if (meters === undefined) {
            failure = { code: 'malformed', message: 'The usage endpoint answered without rolling, weekly, and monthly meters.' }
            break
          }
          quota = { meters, endpoint: url, httpStatus: result.httpStatus }
          quotaAt = Date.now()
          quotaError = null
          pushQuotaHistory(meters)
          await loadPricing(key)
          return
        }
        quotaError = failure ?? { code: 'network', message: 'No usage endpoint answered.' }
      } catch (cause) {
        quotaError = { code: 'internal', message: `The quota refresh failed: ${cause instanceof Error ? cause.message : String(cause)}` }
      } finally {
        inflight = null
      }
    })()
    return inflight
  }

  /** Rescan the session directory, reusing parsed logs whose size and mtime match. */
  function scanSessions() {
    const sessions = []
    let files = 0
    let bytes = 0
    const walk = (dir, depth) => {
      if (depth > 4) return
      let entries
      try {
        entries = readdirSync(dir, { withFileTypes: true })
      } catch {
        return
      }
      for (const entry of entries) {
        const path = join(dir, entry.name)
        if (entry.isDirectory()) {
          walk(path, depth + 1)
          continue
        }
        if (!/session\..*\.jsonl(\.zstd)?$/.test(entry.name)) continue
        files += 1
        let stat
        try {
          stat = statSync(path)
        } catch {
          continue
        }
        bytes += stat.size
        const cached = sessionCache.get(path)
        if (cached !== undefined && cached.size === stat.size && cached.mtimeMs === stat.mtimeMs) {
          sessions.push(cached.session)
          continue
        }
        try {
          const raw = readFileSync(path)
          const text = decodeFrames(raw)
          const session = parseSession(text, path)
          sessionCache.set(path, { size: stat.size, mtimeMs: stat.mtimeMs, session })
          sessions.push(session)
        } catch (cause) {
          log?.warn?.(`session log ${path} could not be read: ${cause instanceof Error ? cause.message : String(cause)}`)
        }
      }
    }
    walk(cfg.sessionsDir, 0)
    return { sessions, files, bytes }
  }

  function rangeStart(range, now) {
    if (range === 'today') {
      const date = new Date(now)
      date.setHours(0, 0, 0, 0)
      return date.getTime()
    }
    const map = { '24h': 86400000, '7d': 7 * 86400000, '14d': 14 * 86400000, '30d': 30 * 86400000 }
    return map[range] === undefined ? null : now - map[range]
  }

  function buildInsights(range, sessionId) {
    const now = Date.now()
    const from = rangeStart(range, now)
    const { sessions, files, bytes } = scanSessions()
    const table = pricing?.table ?? {}

    const calls = []
    for (const session of sessions) {
      for (const call of session.calls) {
        if (from !== null && call.t < from) continue
        calls.push({
          t: call.t,
          sessionId: session.id,
          sessionTitle: session.title,
          cwd: session.cwd,
          turn: call.turn,
          step: call.step,
          model: call.model,
          provider: call.provider,
          input: call.input,
          cached: call.cached,
          output: call.output,
          reasoning: call.reasoning,
          total: call.total,
          generationMs: call.generationMs,
          ttftMs: call.ttftMs,
          tps: call.tps,
          cost: costOf(call, table),
        })
      }
    }
    calls.sort((a, b) => a.t - b.t)

    const totals = { calls: calls.length, input: 0, cached: 0, output: 0, tokens: 0, cost: 0, costed: 0 }
    const byModel = new Map()
    const byProject = new Map()
    const bySession = new Map()
    for (const call of calls) {
      totals.input += call.input
      totals.cached += call.cached
      totals.output += call.output
      totals.tokens += call.input + call.cached + call.output
      if (typeof call.cost === 'number') {
        totals.cost += call.cost
        totals.costed += 1
      }
      const modelKey = `${call.provider ?? '?'}/${call.model ?? '?'}`
      const model = byModel.get(modelKey) ?? { key: modelKey, model: call.model, provider: call.provider, calls: 0, tokens: 0, input: 0, cached: 0, output: 0, cost: 0, costed: 0 }
      model.calls += 1
      model.tokens += call.input + call.cached + call.output
      model.input += call.input
      model.cached += call.cached
      model.output += call.output
      if (typeof call.cost === 'number') {
        model.cost += call.cost
        model.costed += 1
      }
      byModel.set(modelKey, model)

      const projectKey = call.cwd ?? '未知工作目录'
      const project = byProject.get(projectKey) ?? { key: projectKey, calls: 0, tokens: 0, cost: 0 }
      project.calls += 1
      project.tokens += call.input + call.cached + call.output
      project.cost += call.cost ?? 0
      byProject.set(projectKey, project)

      const sessionKey = call.sessionId ?? '未知会话'
      const entry = bySession.get(sessionKey) ?? { key: sessionKey, title: call.sessionTitle, cwd: call.cwd, calls: 0, tokens: 0, cost: 0, lastAt: 0 }
      entry.title = call.sessionTitle ?? entry.title
      entry.calls += 1
      entry.tokens += call.input + call.cached + call.output
      entry.cost += call.cost ?? 0
      entry.lastAt = Math.max(entry.lastAt, call.t)
      bySession.set(sessionKey, entry)
    }

    const currentId = typeof sessionId === 'string' && sessionId !== ''
      ? sessionId
      : sessions.slice().sort((a, b) => (b.lastAt ?? 0) - (a.lastAt ?? 0))[0]?.id ?? null
    const currentSession = sessions.find(session => session.id === currentId) ?? null
    const currentCalls = currentSession === null ? [] : currentSession.calls
    const currentCost = currentCalls.reduce((sum, call) => sum + (costOf(call, table) ?? 0), 0)
    const lastCall = currentCalls[currentCalls.length - 1] ?? null
    const generationTotal = currentCalls.reduce((sum, call) => sum + (call.generationMs ?? 0), 0)
    const outputTotal = currentCalls.reduce((sum, call) => sum + call.output, 0)
    const priced = currentSession === null ? null : pricing
    // Prefer the window the session log recorded for the request (the number the
    // Harness' own context card uses); the model catalog is only a fallback.
    const declaredWindow = currentSession?.context?.contextWindowEvent
    const modelWindow = typeof currentSession?.model === 'string' && currentSession.model !== ''
      ? table[currentSession.model]?.context ?? null
      : null
    const contextWindow = typeof declaredWindow === 'number' && declaredWindow > 0
      ? declaredWindow
      : modelWindow ?? priced?.contextWindow ?? 1000000

    const bucket = range === 'today' || range === '24h' ? 3600000 : 86400000
    const bucketStart = ms => {
      const date = new Date(ms)
      if (bucket === 3600000) {
        date.setMinutes(0, 0, 0)
        return date.getTime()
      }
      date.setHours(0, 0, 0, 0)
      return date.getTime()
    }
    const series = []
    if (calls.length > 0) {
      const first = from ?? calls[0].t
      const start = bucketStart(first)
      const end = bucketStart(now)
      for (let at = start; at <= end; at += bucket) series.push({ t: at, tokens: 0, calls: 0, cost: 0 })
      const index = new Map(series.map(point => [point.t, point]))
      for (const call of calls) {
        const point = index.get(bucketStart(call.t))
        if (point === undefined) continue
        point.tokens += call.input + call.cached + call.output
        point.calls += 1
        point.cost += call.cost ?? 0
      }
    }

    return {
      range,
      from,
      generatedAt: new Date(now).toISOString(),
      scan: { files, bytes, sessions: sessions.length, events: sessions.reduce((sum, session) => sum + session.events, 0) },
      totals,
      byModel: [...byModel.values()].sort((a, b) => b.tokens - a.tokens),
      byProject: [...byProject.values()].sort((a, b) => b.tokens - a.tokens),
      bySession: [...bySession.values()].sort((a, b) => b.tokens - a.tokens),
      series,
      bucketMs: bucket,
      calls: calls.slice(-cfg.maxCalls).reverse(),
      current: currentSession === null ? null : {
        id: currentSession.id,
        title: currentSession.title,
        cwd: currentSession.cwd,
        preset: currentSession.preset,
        model: currentSession.model ?? null,
        goModel: currentSession.goModel ?? null,
        provider: currentSession.provider ?? null,
        calls: currentCalls.length,
        cost: usdOf(currentCost),
        lastAt: currentSession.lastAt,
        last: lastCall === null ? null : {
          t: lastCall.t,
          tps: lastCall.tps,
          ttftMs: lastCall.ttftMs,
          output: lastCall.output,
          input: lastCall.input,
          cached: lastCall.cached,
          generationMs: lastCall.generationMs,
        },
        averageTps: generationTotal > 0 ? (outputTotal / generationTotal) * 1000 : null,
        context: currentSession.context === null ? null : {
          ...currentSession.context,
          window: contextWindow,
          percent: percentOf(((currentSession.context.prompt) / contextWindow) * 100),
        },
      },
      sessions: sessions
        .slice()
        .sort((a, b) => (b.lastAt ?? 0) - (a.lastAt ?? 0))
        .slice(0, 20)
        .map(session => ({
          id: session.id,
          title: session.title,
          cwd: session.cwd,
          model: session.model ?? null,
          lastAt: session.lastAt,
          calls: session.calls.length,
        })),
    }
  }

  /** Quota block shared with the older /usage route. */
  function quotaSnapshot(allowance) {
    const resolved = allowance ?? {
      usd: null,
      source: 'unknown',
      plan: cfg.plan,
      planName: PLAN_NAMES[cfg.plan] ?? 'Go',
      model: null,
    }
    const meters = quota === null ? null : {
      rolling: meterOut(quota.meters.rolling, 'rolling', resolved.usd),
      weekly: meterOut(quota.meters.weekly, 'weekly', resolved.usd),
      monthly: meterOut(quota.meters.monthly, 'monthly', resolved.usd),
    }
    return {
      ok: meters !== null,
      stale: quotaError !== null || (quotaAt !== 0 && Date.now() - quotaAt > cfg.refreshSeconds * 3000),
      fetchedAt: quotaAt === 0 ? null : new Date(quotaAt).toISOString(),
      monthlyAllowanceUsd: resolved.usd,
      allowance: resolved,
      refreshSeconds: cfg.refreshSeconds,
      meters,
      history: quotaHistory.slice(-120),
      upstream: quota === null ? null : { endpoint: quota.endpoint, httpStatus: quota.httpStatus },
      error: quotaError,
      pricing: pricing === null ? null : {
        fetchedAt: pricing.fetchedAt,
        models: Object.keys(pricing.table).length,
        limits: Object.values(pricing.limits).filter(item => item !== null).length,
        contextWindow: pricing.contextWindow,
      },
    }
  }

  function burnFor(windowName) {
    const last = quotaHistory[quotaHistory.length - 1]
    if (last === undefined) return null
    let oldest
    for (const sample of quotaHistory) {
      if (last.t - sample.t <= 3600000) oldest = sample
      else break
    }
    if (oldest === undefined || oldest === last) return null
    const hours = (last.t - oldest.t) / 3600000
    if (hours < 1 / 120) return null
    const perHour = (last[windowName] - oldest[windowName]) / hours
    const value = percentOf(last[windowName])
    return {
      percentPerHour: Math.round(perHour * 10) / 10,
      etaMinutes: perHour > 0 && value < 100 ? Math.round(((100 - value) / perHour) * 60) : null,
    }
  }

  return {
    async insights(range, sessionId, force, includeCalls) {
      await refreshQuota(force)
      const insights = buildInsights(range, sessionId)
      if (typeof insights.current?.goModel === 'string' && insights.current.goModel !== '') {
        activeModel = insights.current.goModel
      }
      const quotaData = quotaSnapshot(resolveAllowance(insights.current?.goModel ?? activeModel))
      if (!includeCalls) insights.calls = []
      return {
        ok: true,
        generatedAt: new Date().toISOString(),
        refreshSeconds: cfg.refreshSeconds,
        quota: {
          ...quotaData,
          burn: {
            rolling: burnFor('rolling'),
            weekly: burnFor('weekly'),
            monthly: burnFor('monthly'),
          },
        },
        insights,
      }
    },
    async usage(force) {
      await refreshQuota(force)
      return quotaSnapshot(resolveAllowance(activeModel))
    },
  }
}

export function apply(ctx, config) {
  const cfg = readConfig(config)
  const store = createStore(ctx, cfg)
  const json = body => new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: cfg.path,
    async resource(request) {
      const url = new URL(request.url)
      const range = url.searchParams.get('range') ?? 'today'
      const sessionId = url.searchParams.get('session') ?? ''
      const force = url.searchParams.get('force') === '1'
      const includeCalls = url.searchParams.get('calls') !== '0'
      try {
        return json(await store.insights(range, sessionId, force, includeCalls))
      } catch (cause) {
        return json({ ok: false, error: { code: 'internal', message: String(cause) } })
      }
    },
  }), 'opencode-usage: insights route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/api/plugins/opencode-usage/usage',
    async resource(request) {
      const force = new URL(request.url).searchParams.get('force') === '1'
      try {
        return json(await store.usage(force))
      } catch (cause) {
        return json({ ok: false, error: { code: 'internal', message: String(cause) } })
      }
    },
  }), 'opencode-usage: quota route')
}
