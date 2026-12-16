/**
 * Client half of the OpenCode Go usage monitor.
 *
 * Mirrors the monitor layout this was modelled on: a labelled quota capsule in
 * the session header, and a four-tab panel (live, usage, calls, controls) in the
 * right sidebar. Every number comes from the Host route: the Go quota endpoint
 * and the Harness session logs.
 */

window.__ModuleLoader__.load({
  id: '@local/opencode-go-usage',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'opencodeUsage'
    const ROUTE = '/api/plugins/opencode-usage/insights'
    const PANEL_KIND = 'opencode-usage'
    const PREFS_KEY = 'dsh.opencode-go-usage.prefs.v3'

    const WINDOWS = [
      { id: 'rolling', short: '5h', labelKey: 'wRolling', share: 0.2 },
      { id: 'weekly', short: '周限', labelKey: 'wWeekly', share: 0.5 },
      { id: 'monthly', short: '月额度', labelKey: 'wMonthly', share: 1 },
    ]

    const RANGES = [
      { id: 'today', labelKey: 'rangeToday' },
      { id: '24h', labelKey: 'range24h' },
      { id: '7d', labelKey: 'range7d' },
      { id: '14d', labelKey: 'range14d' },
      { id: '30d', labelKey: 'range30d' },
      { id: 'all', labelKey: 'rangeAll' },
    ]

    const DICT = {
      zh: {
        title: 'OpenCode Go',
        plan: '{plan} · 月额度 {usd}',
        planPlain: '{plan}',
        capsule: 'OpenCode Go 额度',
        close: '关闭',
        live: '监控中',
        stale: '数据过期',
        failed: '读取失败',
        loading: '读取中',
        never: '尚未读取',
        updated: '更新于 {time}',
        currentWindow: '当前窗口（{title}）',
        windowLabel: '当前窗口',
        selectWindow: '切换会话',
        noSessions: '暂无会话',
        tabOverview: '实时监控',
        tabStats: '用量统计',
        tabCalls: '调用明细',
        tabControl: '控制中心',
        wRolling: '5 小时',
        wWeekly: '周限',
        wMonthly: '月额度',
        speed: '输出速度',
        ttft: '首字延迟',
        avgSpeed: '平均速度',
        cost: '本次费用',
        context: '上下文窗口',
        mainAgent: '主代理',
        cached: '缓存读取',
        newInput: '新输入',
        output: '输出用量',
        systemPrompt: '系统提示词',
        tools: '工具定义',
        messages: '对话消息',
        window: '上下文上限',
        cacheHit: '缓存命中率',
        quota: '可用额度',
        quotaHint: '订阅额度按窗口计，百分比为已用量',
        quotaEquivalent: '百分比来自官方接口，始终以它为准。美元金额是按当前模型和套餐的官方月额度折算的等效值，混用模型时不能直接换算。',
        used: '已用 {p}%',
        resets: '{time}后重置',
        remaining: '剩余 {p}%',
        rateLimited: '已限流',
        totalTokens: '总 Token',
        estimatedCost: '预估费用',
        newInputLabel: '新输入',
        cachedLabel: '缓存读取',
        outputLabel: '输出用量',
        trend: '用量趋势',
        hourly: '按小时',
        daily: '按天',
        peakAt: '峰值 {time} · {value}',
        noData: '暂无数据',
        rangeToday: '今天',
        range24h: '24 小时',
        range7d: '7 天',
        range14d: '14 天',
        range30d: '30 天',
        rangeAll: '全部',
        modelRank: '模型排行',
        projectRank: '项目排行',
        sessionRank: '会话排行',
        byTokens: 'Token',
        byCost: '费用',
        bySpeed: '均速',
        byCalls: '调用',
        colTime: '时间',
        colSession: '会话',
        colModel: '模型',
        colInput: '输入',
        colCached: '缓存读',
        colOutput: '输出',
        colDuration: '耗时',
        colSpeed: '速度',
        colCost: '费用',
        sortHint: '点表头排序',
        callsUnit: '次',
        display: '显示',
        capsuleSection: '胶囊',
        dataSection: '数据源',
        actions: '操作',
        warnAt: '警告阈值',
        dangerAt: '危险阈值',
        refreshEvery: '刷新间隔',
        seconds: '{n} 秒',
        showUsd: '显示美元额度',
        compactCapsule: '紧凑胶囊（只显示剩余最少的窗口）',
        capsuleMeters: '胶囊显示',
        resetPrefs: '恢复默认',
        refreshNow: '立即刷新',
        endpoint: '额度接口',
        http: 'HTTP',
        lastSuccess: '上次成功',
        keyName: '凭据名',
        keyHint: '在 profile 的 opencode-usage 行配置 apiKeyEnv',
        logDir: '会话日志',
        scanned: '已扫描',
        pricingInfo: '官方单价',
        pricingHint: '按模型接口返回的每百万 token 单价估算，非账单',
        errorNoKey: '未找到 API key',
        errorUnauthorized: 'API key 无效',
        errorEntitlement: '没有 Go 订阅',
        errorNetwork: '网络不可达',
        errorTimeout: '请求超时',
        errorMalformed: '返回格式异常',
        errorInternal: '插件内部错误',
        errorGeneric: '读取失败',
        clickHint: '点击查看详情 · 右键刷新',
        footer: '额度来自 opencode.ai 官方接口；费用按官方单价估算，不是账单。',
      },
      en: {
        title: 'OpenCode Go',
        plan: '{plan} · {usd}/mo',
        planPlain: '{plan}',
        capsule: 'OpenCode Go quota',
        close: 'Close',
        live: 'Monitoring',
        stale: 'Stale',
        failed: 'Read failed',
        loading: 'Loading',
        never: 'Not read yet',
        updated: 'Updated {time}',
        currentWindow: 'Window ({title})',
        windowLabel: 'Window',
        selectWindow: 'Switch session',
        noSessions: 'No sessions',
        tabOverview: 'Live',
        tabStats: 'Usage',
        tabCalls: 'Calls',
        tabControl: 'Controls',
        wRolling: '5-hour',
        wWeekly: 'Weekly',
        wMonthly: 'Monthly',
        speed: 'Output speed',
        ttft: 'First token',
        avgSpeed: 'Average speed',
        cost: 'Session cost',
        context: 'Context window',
        mainAgent: 'main',
        cached: 'Cache read',
        newInput: 'New input',
        output: 'Output',
        systemPrompt: 'System prompt',
        tools: 'Tool schemas',
        messages: 'Conversation',
        window: 'Context limit',
        cacheHit: 'Cache hit rate',
        quota: 'Allowance',
        quotaHint: 'The subscription is metered per window; percentages are used',
        quotaEquivalent: 'Percentages come from the official endpoint and are authoritative. Dollar figures are equivalents based on the current model and plan, and do not convert exactly when you mix models.',
        used: '{p}% used',
        resets: 'Resets in {time}',
        remaining: '{p}% left',
        rateLimited: 'Rate limited',
        totalTokens: 'Total tokens',
        estimatedCost: 'Est. cost',
        newInputLabel: 'New input',
        cachedLabel: 'Cache read',
        outputLabel: 'Output',
        trend: 'Usage trend',
        hourly: 'Hourly',
        daily: 'Daily',
        peakAt: 'Peak {time} · {value}',
        noData: 'No data yet',
        rangeToday: 'Today',
        range24h: '24h',
        range7d: '7d',
        range14d: '14d',
        range30d: '30d',
        rangeAll: 'All',
        modelRank: 'Models',
        projectRank: 'Projects',
        sessionRank: 'Sessions',
        byTokens: 'Tokens',
        byCost: 'Cost',
        bySpeed: 'Speed',
        byCalls: 'Calls',
        colTime: 'Time',
        colSession: 'Session',
        colModel: 'Model',
        colInput: 'Input',
        colCached: 'Cache',
        colOutput: 'Output',
        colDuration: 'Time',
        colSpeed: 'Speed',
        colCost: 'Cost',
        sortHint: 'Click a header to sort',
        callsUnit: 'calls',
        display: 'Display',
        capsuleSection: 'Capsule',
        dataSection: 'Data source',
        actions: 'Actions',
        warnAt: 'Warn at',
        dangerAt: 'Danger at',
        refreshEvery: 'Refresh every',
        seconds: '{n}s',
        showUsd: 'Show dollar allowance',
        compactCapsule: 'Compact capsule (tightest window only)',
        capsuleMeters: 'Capsule shows',
        resetPrefs: 'Reset',
        refreshNow: 'Refresh now',
        endpoint: 'Usage endpoint',
        http: 'HTTP',
        lastSuccess: 'Last success',
        keyName: 'Credential',
        keyHint: 'Set apiKeyEnv on the opencode-usage row in your profile',
        logDir: 'Session logs',
        scanned: 'Scanned',
        pricingInfo: 'List prices',
        pricingHint: 'Estimated from the model catalog per 1M tokens; not a bill',
        errorNoKey: 'No API key found',
        errorUnauthorized: 'API key rejected',
        errorEntitlement: 'No Go subscription',
        errorNetwork: 'Endpoint unreachable',
        errorTimeout: 'Request timed out',
        errorMalformed: 'Unexpected response',
        errorInternal: 'Plugin error',
        errorGeneric: 'Read failed',
        clickHint: 'Click for details · right-click to refresh',
        footer: 'Quota comes from the official opencode.ai endpoint; cost is estimated from list prices, not a bill.',
      },
    }

    const ERROR_KEYS = {
      'no-key': 'errorNoKey',
      unauthorized: 'errorUnauthorized',
      entitlement: 'errorEntitlement',
      network: 'errorNetwork',
      timeout: 'errorTimeout',
      malformed: 'errorMalformed',
      internal: 'errorInternal',
      'not-found': 'errorMalformed',
    }

    const T = {
      accent: 'var(--dsw-alias-state-business-primary, #4176e6)',
      accentSoft: 'color-mix(in srgb, var(--dsw-alias-state-business-primary, #4176e6) 16%, transparent)',
      warn: 'var(--dsw-alias-state-warn-primary, #f59e0b)',
      warnSoft: 'color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 14%, transparent)',
      danger: 'var(--dsw-alias-state-error-primary, #ef4444)',
      dangerSoft: 'color-mix(in srgb, var(--dsw-alias-state-error-primary, #ef4444) 14%, transparent)',
      ok: 'var(--dsw-alias-state-success-primary, #22c55e)',
      okSoft: 'color-mix(in srgb, var(--dsw-alias-state-success-primary, #22c55e) 14%, transparent)',
      text: 'var(--dsw-alias-label-primary, #111827)',
      sub: 'var(--dsw-alias-label-secondary, #4b5563)',
      faint: 'var(--dsw-alias-label-tertiary, #6b7280)',
      caption: 'var(--dsw-alias-label-caption, #9ca3af)',
      border: 'var(--dsw-alias-border-l2, rgba(0,0,0,0.10))',
      hair: 'var(--dsw-alias-border-l1, rgba(0,0,0,0.06))',
      card: 'var(--dsw-alias-card-fill, rgba(0,0,0,0.035))',
      tile: 'var(--dsw-alias-card-tile-fill, rgba(0,0,0,0.02))',
      track: 'color-mix(in srgb, var(--dsw-alias-label-primary, #111827) 8%, transparent)',
      hover: 'var(--dsw-alias-interactive-bg-hover, rgba(0,0,0,0.06))',
      active: 'var(--dsw-alias-interactive-bg-active, rgba(0,0,0,0.10))',
      tipBg: 'var(--dsw-alias-tooltip-bg, #27272a)',
      tipText: 'var(--dsw-alias-tooltip-label, #ffffff)',
    }

    /** Category colors shared by the context bar, ratio bar, and rankings. */
    const C = {
      cached: 'var(--dsw-alias-chart-messages, #4d93f8)',
      input: 'var(--dsw-alias-state-warn-primary, #f59e0b)',
      output: 'var(--dsw-alias-state-success-primary, #22c55e)',
      system: 'var(--dsw-alias-chart-system, #9ca3af)',
      tools: 'var(--dsw-alias-chart-tools, #a78bfa)',
      messages: 'var(--dsw-alias-state-business-primary, #4176e6)',
    }

    const STYLE = `
.ocu-root, .ocu-root * { box-sizing:border-box; }
.ocu-root { container-type:inline-size; display:flex; flex-direction:column; gap:12px; flex:1; min-height:0;
  padding:16px 18px 20px; overflow-y:auto; color:${T.text}; font-size:13px; line-height:1.45; }

.ocu-scrim { position:fixed; inset:0; z-index:2147482000; background:rgba(0,0,0,0.42); }
.ocu-win { position:fixed; z-index:2147482001; top:52px; left:50%; transform:translateX(-50%);
  display:flex; flex-direction:column; width:min(1040px, 94vw); height:auto;
  max-height:calc(100vh - 96px); border-radius:14px; border:1px solid ${T.border};
  background:var(--dsw-alias-bg-base, #151517); box-shadow:0 24px 80px rgba(0,0,0,0.45); overflow:hidden; }
.ocu-win-head { display:flex; align-items:center; gap:8px; padding:10px 12px; border-bottom:1px solid ${T.hair}; flex:none; }
.ocu-close { display:inline-flex; align-items:center; justify-content:center; width:26px; height:26px;
  border:0; border-radius:7px; background:transparent; color:${T.faint}; cursor:pointer; padding:0; }
.ocu-close:hover { background:${T.hover}; color:${T.text}; }

.ocu-top { display:flex; align-items:center; gap:8px; }
.ocu-window { display:inline-flex; align-items:center; gap:6px; min-width:0; max-width:100%; height:30px;
  padding:0 10px; border:1px solid ${T.hair}; border-radius:9px; background:${T.card}; color:${T.text};
  font:inherit; font-size:12px; cursor:pointer; }
.ocu-window:hover { background:${T.hover}; }
.ocu-window-label { color:${T.faint}; font-size:11px; flex:none; }
.ocu-window-title { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-weight:500; }
.ocu-top-right { margin-left:auto; display:flex; align-items:center; gap:6px; flex:none; }
.ocu-menu { position:absolute; z-index:40; top:34px; left:0; width:min(280px, 100%); padding:4px;
  border:1px solid ${T.border}; border-radius:10px; background:${T.tipBg}; color:${T.tipText};
  box-shadow:0 12px 32px rgba(0,0,0,0.28); max-height:260px; overflow:auto; }
.ocu-menu-item { display:block; width:100%; text-align:left; padding:6px 8px; border:0; border-radius:6px;
  background:transparent; color:inherit; font:inherit; font-size:11.5px; cursor:pointer; }
.ocu-menu-item:hover { background:rgba(255,255,255,0.1); }
.ocu-menu-meta { display:block; font-size:10px; opacity:0.6; margin-top:1px; }

.ocu-state { display:inline-flex; align-items:center; gap:5px; height:26px; padding:0 8px; border-radius:8px;
  font-size:11px; font-weight:550; white-space:nowrap; }
.ocu-state[data-tone="ok"] { color:${T.ok}; background:${T.okSoft}; }
.ocu-state[data-tone="warn"] { color:${T.warn}; background:${T.warnSoft}; }
.ocu-state[data-tone="danger"] { color:${T.danger}; background:${T.dangerSoft}; }
.ocu-state[data-tone="idle"] { color:${T.faint}; background:${T.tile}; }
.ocu-dot { width:6px; height:6px; border-radius:50%; background:currentColor; }
.ocu-icon-btn { display:inline-flex; align-items:center; justify-content:center; width:28px; height:28px;
  border:1px solid ${T.hair}; border-radius:8px; background:transparent; color:${T.sub}; cursor:pointer; padding:0; }
.ocu-icon-btn:hover { background:${T.hover}; }
.ocu-icon-btn:disabled { opacity:0.55; cursor:default; }
.ocu-icon-btn[data-spin="1"] svg { animation:ocu-spin 900ms linear infinite; }
@keyframes ocu-spin { to { transform:rotate(360deg); } }

.ocu-tabs { display:flex; gap:2px; align-items:center; }
.ocu-tab { display:inline-flex; align-items:center; justify-content:center; gap:5px; height:30px;
  padding:0 12px; border:0; border-radius:8px; background:transparent; color:${T.sub}; font:inherit; font-size:12px;
  cursor:pointer; white-space:nowrap; flex:0 0 auto; }
.ocu-tab svg { flex:none; }
.ocu-tab span { overflow:hidden; text-overflow:ellipsis; }
.ocu-tab:hover { background:${T.hover}; }
.ocu-tab[data-active="1"] { background:${T.accentSoft}; color:${T.accent}; font-weight:600; }
.ocu-tab[data-active="1"]:hover { background:${T.accentSoft}; }
.ocu-tab-count { font-size:10px; opacity:0.75; font-variant-numeric:tabular-nums; }

.ocu-kpis { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:8px; }
@container (min-width: 540px) { .ocu-kpis { grid-template-columns:repeat(4, minmax(0, 1fr)); } }
.ocu-kpis6 { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:8px; }
@container (min-width: 660px) { .ocu-kpis6 { grid-template-columns:repeat(3, minmax(0, 1fr)); } }
.ocu-kpi { padding:9px 10px; border-radius:10px; background:${T.card}; border:1px solid ${T.hair}; min-width:0; }
.ocu-kpi-label { font-size:10.5px; color:${T.faint}; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.ocu-kpi-value { margin-top:3px; font-size:20px; font-weight:650; letter-spacing:-0.6px; line-height:1.15;
  font-variant-numeric:tabular-nums; white-space:nowrap; }
.ocu-kpi-unit { font-size:10.5px; font-weight:500; color:${T.faint}; margin-left:2px; letter-spacing:0; }
.ocu-kpi-sub { margin-top:2px; font-size:10px; color:${T.caption}; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }

.ocu-card { border-radius:11px; background:${T.card}; border:1px solid ${T.hair}; padding:11px 12px; }
.ocu-sec-head { display:flex; align-items:center; gap:6px; margin-bottom:8px; }
.ocu-sec-title { display:inline-flex; align-items:center; gap:5px; font-size:12.5px; font-weight:600; }
.ocu-sec-tag { font-size:10px; color:${T.accent}; background:${T.accentSoft}; padding:1px 5px; border-radius:5px; }
.ocu-sec-right { margin-left:auto; font-size:11px; color:${T.faint}; font-variant-numeric:tabular-nums; white-space:nowrap; }
.ocu-hint { color:${T.caption}; font-size:10px; }

.ocu-bar { position:relative; height:6px; border-radius:999px; background:${T.track}; overflow:hidden; display:flex; }
.ocu-bar-seg { height:100%; transition:width 400ms ease; }
.ocu-bar-seg:first-child { border-radius:999px 0 0 999px; }
.ocu-bar-seg:last-child { border-radius:0 999px 999px 0; }

.ocu-chips { display:flex; flex-wrap:wrap; gap:5px; margin-bottom:8px; }
.ocu-chip { display:inline-flex; align-items:center; gap:4px; height:22px; padding:0 7px; border-radius:6px;
  background:${T.tile}; border:1px solid ${T.hair}; color:${T.sub}; font-size:10.5px;
  font-variant-numeric:tabular-nums; }
.ocu-chip-dot { width:6px; height:6px; border-radius:2px; }

.ocu-grid2 { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:4px 16px; }
.ocu-token-row { display:flex; align-items:center; gap:6px; font-size:11px; color:${T.sub}; min-width:0; }
.ocu-token-swatch { width:8px; height:8px; border-radius:2px; flex:none; }
.ocu-token-value { margin-left:auto; color:${T.text}; font-variant-numeric:tabular-nums; white-space:nowrap; }

.ocu-q-row { padding:7px 0; }
.ocu-q-row + .ocu-q-row { border-top:1px solid ${T.hair}; }
.ocu-q-line { display:flex; align-items:baseline; gap:8px; margin-bottom:5px; font-size:11.5px; }
.ocu-q-name { color:${T.text}; font-weight:550; white-space:nowrap; }
.ocu-q-name em { font-style:normal; font-weight:400; color:${T.faint}; margin-left:5px; font-variant-numeric:tabular-nums; }
.ocu-q-meta { margin-left:auto; color:${T.faint}; font-size:10.5px; text-align:right; white-space:nowrap;
  font-variant-numeric:tabular-nums; }
.ocu-q-pct { font-weight:600; }
.ocu-q-flag { display:inline-flex; align-items:center; margin-left:6px; padding:0 5px; height:15px; border-radius:4px;
  font-size:9.5px; font-weight:600; color:${T.danger}; background:${T.dangerSoft}; }

.ocu-range { display:inline-flex; align-self:flex-start; gap:2px; padding:2px; border-radius:8px;
  background:${T.tile}; border:1px solid ${T.hair}; }
.ocu-range button { flex:0 0 auto; height:24px; border:0; border-radius:6px; background:transparent; color:${T.sub};
  font:inherit; font-size:10.5px; cursor:pointer; white-space:nowrap; padding:0 11px; }
.ocu-range button:hover { background:${T.hover}; }
.ocu-range button[data-active="1"] { background:${T.card}; color:${T.text}; box-shadow:0 1px 2px rgba(0,0,0,0.08); }

.ocu-chart-wrap { position:relative; }
.ocu-chart { display:block; width:100%; height:150px; }
.ocu-chart-overlay { position:absolute; inset:0; }
.ocu-peak-dot { position:absolute; width:7px; height:7px; border-radius:50%; transform:translate(-50%, -50%);
  border:2px solid ${T.text}; background:${T.accent}; }
.ocu-peak-tag { position:absolute; transform:translate(-50%, -135%); padding:2px 6px; border-radius:5px;
  background:${T.tile}; border:1px solid ${T.border}; color:${T.sub}; font-size:10px; white-space:nowrap;
  font-variant-numeric:tabular-nums; }
.ocu-chart-tip { position:absolute; transform:translate(-50%, -120%); padding:4px 7px; border-radius:6px;
  background:${T.tipBg}; color:${T.tipText}; font-size:10px; white-space:nowrap; pointer-events:none;
  font-variant-numeric:tabular-nums; box-shadow:0 6px 18px rgba(0,0,0,0.25); }
.ocu-axis { display:flex; justify-content:space-between; margin-top:4px; font-size:9.5px; color:${T.caption};
  font-variant-numeric:tabular-nums; }
.ocu-empty { padding:22px 10px; text-align:center; color:${T.caption}; font-size:11px;
  border:1px dashed ${T.border}; border-radius:9px; }

.ocu-rank-tabs { display:flex; align-items:center; gap:4px; margin-bottom:6px; }
.ocu-rank-tab { height:24px; padding:0 8px; border:0; border-radius:6px; background:transparent; color:${T.sub};
  font:inherit; font-size:11px; cursor:pointer; }
.ocu-rank-tab[data-active="1"] { background:${T.tile}; color:${T.text}; font-weight:600; }
.ocu-rank-metric { margin-left:auto; display:flex; gap:2px; }
.ocu-rank-metric button { height:22px; padding:0 6px; border:0; border-radius:5px; background:transparent;
  color:${T.caption}; font:inherit; font-size:10px; cursor:pointer; }
.ocu-rank-metric button[data-active="1"] { background:${T.tile}; color:${T.text}; }
.ocu-rank-row { display:flex; align-items:center; gap:8px; padding:4px 0; font-size:11px; }
.ocu-rank-index { width:14px; color:${T.caption}; font-variant-numeric:tabular-nums; flex:none; }
.ocu-rank-main { flex:1; min-width:0; }
.ocu-rank-name { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:${T.sub}; }
.ocu-rank-bar { height:3px; border-radius:2px; background:${T.track}; margin-top:3px; overflow:hidden; }
.ocu-rank-fill { height:100%; border-radius:2px; background:${T.accent}; opacity:0.75; }
.ocu-rank-value { flex:none; color:${T.text}; font-variant-numeric:tabular-nums; font-size:10.5px; }

.ocu-table-wrap { position:relative; max-height:420px; overflow:auto; border-radius:9px; border:1px solid ${T.hair}; }
.ocu-table { width:100%; border-collapse:collapse; font-size:10.5px; font-variant-numeric:tabular-nums; }
.ocu-table th { position:sticky; top:0; z-index:1; background:${T.card}; text-align:right; font-weight:500;
  color:${T.faint}; padding:6px 7px; border-bottom:1px solid ${T.hair}; white-space:nowrap; }
.ocu-table th:first-child, .ocu-table td:first-child { text-align:left; }
.ocu-table th[data-sort="1"] { color:${T.text}; }
.ocu-table th button { border:0; background:none; padding:0; color:inherit; font:inherit; cursor:pointer; }
.ocu-table td { text-align:right; padding:4px 7px; color:${T.sub}; border-bottom:1px solid ${T.hair}; }
.ocu-table td:first-child { color:${T.faint}; }
.ocu-table td.ocu-cell-name { max-width:150px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; text-align:left; }
.ocu-cell-sub { font-size:9px; color:${T.caption}; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.ocu-table tbody tr:last-child td { border-bottom:0; }
.ocu-table tbody tr:hover td { background:${T.hover}; }

.ocu-group { display:flex; flex-direction:column; gap:2px; }
.ocu-group-title { font-size:10px; font-weight:600; letter-spacing:0.06em; text-transform:uppercase;
  color:${T.caption}; padding:0 2px 4px; }
.ocu-row { display:flex; align-items:center; gap:10px; min-height:30px; padding:3px 2px; font-size:11.5px; color:${T.sub}; }
.ocu-row + .ocu-row { border-top:1px solid ${T.hair}; }
.ocu-row-label { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.ocu-row-value { color:${T.text}; font-variant-numeric:tabular-nums; white-space:nowrap;
  max-width:62%; overflow:hidden; text-overflow:ellipsis; }
.ocu-input { width:58px; height:25px; padding:0 6px; border-radius:6px; border:1px solid ${T.border};
  background:transparent; color:${T.text}; font:inherit; font-size:11.5px; text-align:right; }
.ocu-input:focus-visible { outline:2px solid ${T.accent}; outline-offset:1px; }
.ocu-select { width:92px; text-align:left; }
.ocu-switch { position:relative; width:30px; height:17px; border-radius:999px; background:${T.track}; cursor:pointer;
  border:0; padding:0; flex:none; transition:background 160ms ease; }
.ocu-switch[data-on="1"] { background:${T.accent}; }
.ocu-switch::after { content:''; position:absolute; top:2px; left:2px; width:13px; height:13px; border-radius:50%;
  background:#fff; transition:transform 160ms ease; }
.ocu-switch[data-on="1"]::after { transform:translateX(13px); }
.ocu-btn { display:inline-flex; align-items:center; justify-content:center; gap:5px; height:27px; padding:0 11px;
  border-radius:7px; border:1px solid ${T.border}; background:transparent; color:${T.sub}; font:inherit;
  font-size:11.5px; cursor:pointer; }
.ocu-btn:hover { background:${T.hover}; }
.ocu-btn[data-primary="1"] { background:${T.accentSoft}; border-color:transparent; color:${T.accent}; font-weight:600; }
.ocu-footer { margin-top:auto; padding-top:4px; font-size:10px; color:${T.caption}; line-height:1.5; }

.ocu-banner { padding:8px 10px; border-radius:9px; font-size:11px; line-height:1.45; color:${T.text};
  background:${T.warnSoft}; border:1px solid color-mix(in srgb, ${T.warn} 26%, transparent); }
.ocu-banner[data-tone="danger"] { background:${T.dangerSoft}; border-color:color-mix(in srgb, ${T.danger} 26%, transparent); }
.ocu-banner-title { font-weight:600; margin-bottom:1px; }
.ocu-banner-detail { color:${T.sub}; opacity:0.9; }

.ocu-capsule { display:inline-flex; align-items:center; gap:2px; height:34px; padding:0 8px; border:0;
  border-radius:9px; background:transparent; color:${T.sub}; cursor:pointer; font:inherit; }
.ocu-capsule:hover { background:${T.hover}; }
.ocu-capsule:active { background:${T.active}; }
.ocu-capsule:focus-visible { outline:2px solid ${T.accent}; outline-offset:1px; }
.ocu-cap-grp { display:inline-flex; align-items:center; gap:6px; padding:0 8px; }
.ocu-cap-div { width:1px; height:17px; background:${T.border}; }
.ocu-cap-label { font-size:13px; color:${T.faint}; }
.ocu-cap-pct { font-size:15.5px; font-weight:650; font-variant-numeric:tabular-nums; letter-spacing:-0.3px; }
.ocu-tip { position:fixed; z-index:2147483000; width:250px; padding:10px 11px; border-radius:10px;
  background:${T.tipBg}; color:${T.tipText}; font-size:11px; line-height:1.5; box-shadow:0 10px 30px rgba(0,0,0,0.32); }
.ocu-tip-head { display:flex; align-items:center; gap:6px; font-weight:600; font-size:11.5px; margin-bottom:6px; }
.ocu-tip-state { margin-left:auto; font-size:9.5px; font-weight:500; opacity:0.75; }
.ocu-tip-row { display:flex; align-items:baseline; gap:6px; }
.ocu-tip-row > span:first-child { opacity:0.7; }
.ocu-tip-row > span:last-child { margin-left:auto; font-variant-numeric:tabular-nums; }
.ocu-tip-foot { margin-top:6px; padding-top:5px; border-top:1px solid rgba(255,255,255,0.12); font-size:10px; opacity:0.7; }

@container (max-width: 520px) {
  .ocu-table .ocu-wide { display:none; }
  .ocu-table { font-size:10px; }
  .ocu-table th, .ocu-table td { padding:4px 3px; }
  .ocu-table td.ocu-cell-name { max-width:92px; }
  .ocu-cell-sub { font-size:8.5px; }
}
@container (max-width: 430px) {
  .ocu-tab { font-size:10.5px; gap:3px; padding:0 3px; }
  .ocu-tab svg { display:none; }
  .ocu-kpi-value { font-size:19px; }
  .ocu-q-line { flex-wrap:wrap; row-gap:1px; }
  .ocu-q-meta { margin-left:0; width:100%; text-align:left; }
}
`

    // ---------------------------------------------------------------------
    // helpers
    // ---------------------------------------------------------------------

    function browserLanguage() {
      const lang = (typeof document !== 'undefined' && document.documentElement.lang)
        || (typeof navigator !== 'undefined' && navigator.language)
        || 'en'
      return String(lang).toLowerCase().startsWith('zh') ? 'zh' : 'en'
    }

    function fallbackText(key, vars) {
      let text = DICT[browserLanguage()][key] ?? DICT.en[key] ?? key
      if (vars !== null && typeof vars === 'object') {
        for (const [name, value] of Object.entries(vars)) text = text.split(`{${name}}`).join(String(value))
      }
      return text
    }

    function seatProps(props) {
      const source = props !== null && typeof props === 'object' ? props : {}
      const extra = source.inject !== null && typeof source.inject === 'object' ? source.inject : {}
      const translate = typeof source.t === 'function' ? source.t : typeof extra.t === 'function' ? extra.t : fallbackText
      const open = typeof source.open === 'function' ? source.open : typeof extra.open === 'function' ? extra.open : undefined
      return { t: translate, open }
    }

    function clampInt(value, min, max, fallback) {
      const n = typeof value === 'number' ? value : Number(value)
      if (!Number.isFinite(n)) return fallback
      return Math.min(max, Math.max(min, Math.round(n)))
    }

    function num(value) {
      const n = typeof value === 'number' ? value : Number(value)
      return Number.isFinite(n) ? n : 0
    }

    /** 1.2k / 34.6k / 24.9M. */
    function compact(value) {
      const n = num(value)
      if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`
      if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`
      if (n >= 1e4) return `${(n / 1e3).toFixed(1)}k`
      if (n >= 1e3) return `${(n / 1e3).toFixed(2)}k`
      return String(Math.round(n))
    }

    function usd(value, digits) {
      const n = num(value)
      const fixed = digits ?? (n >= 1 ? 2 : n >= 0.01 ? 3 : 4)
      return `$${n.toFixed(fixed)}`
    }

    /** "~1.6K": the estimate marker the Harness' own context card uses. */
    function approx(value) {
      return `~${compact(value)}`
    }

    function duration(ms) {
      if (!Number.isFinite(ms) || ms <= 0) return '—'
      const total = Math.round(ms / 1000)
      const days = Math.floor(total / 86400)
      const hours = Math.floor((total % 86400) / 3600)
      const minutes = Math.floor((total % 3600) / 60)
      if (days > 0) return `${String(days)}d ${String(hours)}h`
      if (hours > 0) return `${String(hours)}h ${String(minutes)}m`
      if (minutes > 0) return `${String(minutes)}m`
      return `${String(total)}s`
    }

    function latency(ms) {
      if (!Number.isFinite(ms)) return '—'
      return `${(ms / 1000).toFixed(1)}s`
    }

    function clockOf(value) {
      if (!value) return '—'
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return '—'
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }

    function clockSeconds(value) {
      if (!value) return '—'
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return '—'
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    }

    /** Axis label for a bucket: a clock for hourly buckets, a date for daily ones. */
    function bucketLabel(value, bucketMs) {
      if (!value) return '—'
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return '—'
      if (bucketMs === 86400000) {
        return `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
      }
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }

    function untilReset(iso, now) {
      if (typeof iso !== 'string') return null
      const at = Date.parse(iso)
      return Number.isFinite(at) ? at - now : null
    }

    function toneOf(percent, status, prefs) {
      if (status === 'rate-limited' || percent >= prefs.danger) return 'danger'
      if (percent >= prefs.warn) return 'warn'
      return 'ok'
    }

    const TONE_COLOR = { ok: T.accent, warn: T.warn, danger: T.danger }

    function readPrefs() {
      const fallback = {
        warn: 70,
        danger: 90,
        refreshSeconds: 60,
        showUsd: true,
        capsuleMeters: ['rolling', 'weekly', 'monthly'],
        compactCapsule: false,
        tab: 'overview',
        range: 'today',
        rank: 'model',
        rankMetric: 'tokens',
        sessionId: null,
      }
      let parsed = null
      try {
        const raw = window.localStorage.getItem(PREFS_KEY)
        parsed = raw === null ? null : JSON.parse(raw)
      } catch {
        parsed = null
      }
      if (parsed === null || typeof parsed !== 'object') return fallback
      const warn = clampInt(parsed.warn, 10, 99, fallback.warn)
      const danger = clampInt(parsed.danger, warn + 1, 100, Math.max(fallback.danger, warn + 1))
      const meters = Array.isArray(parsed.capsuleMeters)
        ? parsed.capsuleMeters.filter(id => WINDOWS.some(w => w.id === id))
        : fallback.capsuleMeters
      return {
        warn,
        danger,
        refreshSeconds: clampInt(parsed.refreshSeconds, 15, 3600, fallback.refreshSeconds),
        showUsd: parsed.showUsd !== false,
        capsuleMeters: meters.length === 0 ? fallback.capsuleMeters : meters,
        compactCapsule: parsed.compactCapsule === true,
        tab: ['overview', 'stats', 'calls', 'control'].includes(parsed.tab) ? parsed.tab : fallback.tab,
        range: RANGES.some(item => item.id === parsed.range) ? parsed.range : fallback.range,
        rank: ['model', 'project', 'session'].includes(parsed.rank) ? parsed.rank : fallback.rank,
        rankMetric: ['tokens', 'cost', 'speed', 'calls'].includes(parsed.rankMetric) ? parsed.rankMetric : fallback.rankMetric,
        sessionId: typeof parsed.sessionId === 'string' && parsed.sessionId !== '' ? parsed.sessionId : null,
      }
    }

    const prefsStore = (() => {
      let current = readPrefs()
      const listeners = new Set()
      return {
        get: () => current,
        set(patch) {
          current = { ...current, ...patch, danger: Math.max((patch.danger ?? current.danger), (patch.warn ?? current.warn) + 1) }
          try {
            window.localStorage.setItem(PREFS_KEY, JSON.stringify(current))
          } catch {
            // Keep the in-memory value when storage is blocked.
          }
          for (const listener of listeners) listener()
        },
        subscribe(listener) {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
      }
    })()

    function usePrefs() {
      const [prefs, setPrefs] = useState(prefsStore.get)
      useEffect(() => prefsStore.subscribe(() => setPrefs(prefsStore.get())), [])
      const update = useCallback(patch => prefsStore.set(patch), [])
      return [prefs, update]
    }

    /**
     * Whether the floating window is open. The capsule (session scope) and the
     * overlay seat (root scope) are separate slot entries, so the state lives in
     * one module store both can read.
     */
    const windowStore = (() => {
      let open = typeof window !== 'undefined' && window.__OCU_FORCE_OPEN__ === true
      const listeners = new Set()
      return {
        get: () => open,
        set(next) {
          if (open === next) return
          open = next
          for (const listener of listeners) listener()
        },
        subscribe(listener) {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
      }
    })()

    function useWindowOpen() {
      const [open, setOpen] = useState(windowStore.get)
      useEffect(() => windowStore.subscribe(() => setOpen(windowStore.get())), [])
      return [open, next => windowStore.set(next)]
    }

    function useNow(active) {
      const [now, setNow] = useState(() => Date.now())
      useEffect(() => {
        if (!active) return undefined
        const timer = window.setInterval(() => {
          if (document.visibilityState !== 'hidden') setNow(Date.now())
        }, 1000)
        return () => window.clearInterval(timer)
      }, [active])
      return now
    }

    function useInsights(prefs, options) {
      const range = options?.range ?? 'today'
      const sessionId = prefs.sessionId
      const withCalls = options?.calls !== false
      const [data, setData] = useState(null)
      const [failure, setFailure] = useState(null)
      const [busy, setBusy] = useState(false)
      const controller = useRef(null)

      const load = useCallback(async force => {
        if (controller.current !== null) controller.current.abort()
        const next = new AbortController()
        controller.current = next
        setBusy(true)
        try {
          const params = new URLSearchParams({ range })
          if (sessionId !== null) params.set('session', sessionId)
          if (!withCalls) params.set('calls', '0')
          if (force) params.set('force', '1')
          const response = await fetch(`${ROUTE}?${params.toString()}`, {
            signal: next.signal,
            headers: { accept: 'application/json' },
            cache: 'no-store',
          })
          if (!response.ok) throw new Error(`HTTP ${String(response.status)}`)
          const body = await response.json()
          setData(body)
          setFailure(null)
        } catch (error) {
          if (error === null || typeof error !== 'object' || error.name !== 'AbortError') setFailure(error)
        } finally {
          if (controller.current === next) setBusy(false)
        }
      }, [range, sessionId, withCalls])

      useEffect(() => {
        let timer
        const tick = () => {
          if (document.visibilityState !== 'hidden') load(false)
        }
        tick()
        timer = window.setInterval(tick, Math.max(15, prefs.refreshSeconds) * 1000)
        const onVisibility = () => {
          if (document.visibilityState === 'visible') load(false)
        }
        document.addEventListener('visibilitychange', onVisibility)
        return () => {
          window.clearInterval(timer)
          document.removeEventListener('visibilitychange', onVisibility)
          if (controller.current !== null) controller.current.abort()
        }
      }, [load, prefs.refreshSeconds])

      const refresh = useCallback(() => load(true), [load])
      return { data, failure, busy, refresh }
    }

    // ---------------------------------------------------------------------
    // atoms
    // ---------------------------------------------------------------------

    function StyleTag() {
      return h('style', { dangerouslySetInnerHTML: { __html: STYLE } })
    }

    function Icon(props) {
      const paths = {
        gauge: ['M4 18a8 8 0 1 1 16 0', 'M12 18l4.5-5'],
        activity: ['M3 12h3l2.5-7 4 14 2.5-7h3', 'M3 12h18'],
        bars: ['M5 19V11', 'M10 19V5', 'M15 19v-6', 'M20 19V8'],
        table: ['M4 6h16v12H4z', 'M4 10h16', 'M10 10v8'],
        layers: ['M12 4l8 4-8 4-8-4 8-4z', 'M4 12l8 4 8-4', 'M4 16l8 4 8-4'],
        sliders: ['M4 8h9', 'M17 8h3', 'M4 16h4', 'M12 16h8'],
        refresh: ['M20 12a8 8 0 1 1-2.6-5.9', 'M20 4v4h-4'],
        close: ['M6 6l12 12', 'M18 6L6 18'],
        chevron: ['M8 10l4 4 4-4'],
        clock: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 7v5l3 2'],
        help: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M9.5 9a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.8-.9 1.4v.3', 'M12 17h.01'],
      }
      const list = paths[props.name] ?? paths.help
      return h('svg', {
        width: props.size ?? 13, height: props.size ?? 13, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true, style: { flex: 'none' },
      }, list.map((d, index) => h('path', { key: index, d })))
    }

    function Ring(props) {
      const size = props.size
      const stroke = props.stroke
      const radius = (size - stroke) / 2
      const circumference = 2 * Math.PI * radius
      const percent = Math.min(100, Math.max(0, num(props.percent)))
      const filled = (percent / 100) * circumference
      return h('svg', {
        width: size, height: size, viewBox: `0 0 ${String(size)} ${String(size)}`,
        'aria-hidden': true, style: { display: 'block', flex: 'none' },
      }, [
        h('circle', { key: 'track', cx: size / 2, cy: size / 2, r: radius, fill: 'none', stroke: T.track, strokeWidth: stroke }),
        h('circle', {
          key: 'value', cx: size / 2, cy: size / 2, r: radius, fill: 'none', stroke: props.color,
          strokeWidth: stroke, strokeLinecap: 'round',
          strokeDasharray: `${String(filled)} ${String(circumference)}`,
          transform: `rotate(-90 ${String(size / 2)} ${String(size / 2)})`,
          style: { transition: 'stroke-dasharray 420ms ease, stroke 200ms ease' },
        }),
      ])
    }

    function StateChip(props) {
      return h('span', { className: 'ocu-state', 'data-tone': props.tone }, [
        h('span', { key: 'dot', className: 'ocu-dot' }),
        h('span', { key: 'text' }, props.label),
      ])
    }

    function Kpi(props) {
      return h('div', { className: 'ocu-kpi' }, [
        h('div', { key: 'label', className: 'ocu-kpi-label' }, props.label),
        h('div', { key: 'value', className: 'ocu-kpi-value', style: props.color === undefined ? undefined : { color: props.color } }, [
          props.value,
          props.unit === undefined ? null : h('span', { key: 'unit', className: 'ocu-kpi-unit' }, props.unit),
        ]),
        props.sub === undefined ? null : h('div', { key: 'sub', className: 'ocu-kpi-sub' }, props.sub),
      ])
    }

    function StackBar(props) {
      const { segments, height } = props
      const total = segments.reduce((sum, segment) => sum + Math.max(0, segment.value), 0)
      if (total <= 0) {
        return h('div', { className: 'ocu-bar', style: height === undefined ? undefined : { height } })
      }
      return h('div', { className: 'ocu-bar', style: height === undefined ? undefined : { height } },
        segments.map(segment => h('div', {
          key: segment.key,
          className: 'ocu-bar-seg',
          style: { width: `${String((Math.max(0, segment.value) / total) * 100)}%`, background: segment.color },
          title: segment.title,
        })))
    }

    // ---------------------------------------------------------------------
    // chart
    // ---------------------------------------------------------------------

    function smoothPath(points) {
      if (points.length === 0) return ''
      if (points.length === 1) return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`
      let path = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`
      for (let index = 0; index < points.length - 1; index += 1) {
        const p0 = points[index - 1] ?? points[index]
        const p1 = points[index]
        const p2 = points[index + 1]
        const p3 = points[index + 2] ?? p2
        const tension = 0.16
        const c1x = p1.x + (p2.x - p0.x) * tension
        const c1y = p1.y + (p2.y - p0.y) * tension
        const c2x = p2.x - (p3.x - p1.x) * tension
        const c2y = p2.y - (p3.y - p1.y) * tension
        path += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`
      }
      return path
    }

    function TrendChart(props) {
      const { series, t, bucketMs } = props
      const [hover, setHover] = useState(null)
      const valid = Array.isArray(series) ? series.filter(point => point.calls > 0 || point.tokens > 0) : []
      if (valid.length === 0 || series.length < 2) return h('div', { className: 'ocu-empty' }, t('noData'))
      const values = series.map(point => num(point.tokens))
      const max = Math.max(1, ...values)
      const first = series[0].t
      const span = Math.max(1, series[series.length - 1].t - first)
      const points = series.map(point => ({
        x: ((point.t - first) / span) * 100,
        y: 96 - (num(point.tokens) / max) * 86 - 4,
        point,
      }))
      const peakIndex = values.reduce((best, value, index) => (value > values[best] ? index : best), 0)
      const peak = points[peakIndex]
      const line = smoothPath(points)
      const area = `${line} L 100 96 L 0 96 Z`
      const lastIndex = series.length - 1
      const tickLabels = []
      for (const index of [0, Math.floor(lastIndex / 3), Math.floor((lastIndex * 2) / 3), lastIndex]) {
        const label = bucketLabel(series[index].t, bucketMs)
        if (tickLabels[tickLabels.length - 1] !== label) tickLabels.push(label)
      }
      const hovered = hover === null ? null : points[hover]

      const onMove = event => {
        const rect = event.currentTarget.getBoundingClientRect()
        if (rect.width <= 0) return
        const fraction = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
        let index = 0
        for (let i = 0; i < points.length; i += 1) {
          if (Math.abs(points[i].x - fraction * 100) < Math.abs(points[index].x - fraction * 100)) index = i
        }
        setHover(index)
      }

      return h('div', null, [
        h('div', { key: 'wrap', className: 'ocu-chart-wrap' }, [
          h('svg', {
            key: 'svg', className: 'ocu-chart', viewBox: '0 0 100 100', preserveAspectRatio: 'none',
            role: 'img', 'aria-label': t('trend'),
          }, [
            h('defs', { key: 'defs' }, h('linearGradient', { id: 'ocu-trend-fill', x1: 0, y1: 0, x2: 0, y2: 1 }, [
              h('stop', { key: 'a', offset: '0%', stopColor: T.accent, stopOpacity: 0.26 }),
              h('stop', { key: 'b', offset: '100%', stopColor: T.accent, stopOpacity: 0.01 }),
            ])),
            [0, 25, 50, 75, 100].map(y => h('line', {
              key: `grid-${String(y)}`, x1: 0, y1: y, x2: 100, y2: y, stroke: T.hair, strokeWidth: 1,
              strokeDasharray: '2 4', vectorEffect: 'non-scaling-stroke',
            })),
            h('path', { key: 'area', d: area, fill: 'url(#ocu-trend-fill)' }),
            h('path', { key: 'line', d: line, fill: 'none', stroke: T.accent, strokeWidth: 1.5, vectorEffect: 'non-scaling-stroke' }),
            hovered === null ? null : h('line', {
              key: 'cursor', x1: hovered.x, y1: 0, x2: hovered.x, y2: 96, stroke: T.border,
              strokeWidth: 1, vectorEffect: 'non-scaling-stroke',
            }),
          ]),
          h('div', {
            key: 'overlay', className: 'ocu-chart-overlay',
            onMouseMove: onMove, onMouseLeave: () => setHover(null),
          }, [
            h('span', { key: 'dot', className: 'ocu-peak-dot', style: { left: `${String(peak.x)}%`, top: `${String(peak.y)}%` } }),
            hovered === null ? null : h('span', { key: 'hover', className: 'ocu-chart-tip', style: { left: `${String(hovered.x)}%`, top: `${String(hovered.y)}%` } },
              `${bucketLabel(hovered.point.t, bucketMs)} · ${compact(hovered.point.tokens)}`),
          ]),
          hovered === null ? h('span', {
            key: 'tag', className: 'ocu-peak-tag',
            style: {
              left: `${String(Math.min(78, Math.max(22, peak.x)))}%`,
              top: `${String(peak.y)}%`,
              transform: peak.y < 24 ? 'translate(-50%, 12px)' : 'translate(-50%, -135%)',
            },
          }, t('peakAt', { time: bucketLabel(peak.point.t, bucketMs), value: compact(peak.point.tokens) })) : null,
        ]),
        h('div', { key: 'axis', className: 'ocu-axis' }, tickLabels.map((tick, index) => h('span', { key: index }, tick))),
      ])
    }

    // ---------------------------------------------------------------------
    // capsule
    // ---------------------------------------------------------------------

    function Capsule(props) {
      const { t } = seatProps(props)
      const [prefs] = usePrefs()
      const { data, failure, busy, refresh } = useInsights(prefs, { range: 'today', calls: false })
      const [anchor, setAnchor] = useState(null)
      const [open, setOpen] = useWindowOpen()
      const button = useRef(null)
      const now = useNow(anchor !== null)

      const quota = data?.quota ?? null
      const meters = quota?.meters ?? null
      const todayCost = data?.insights?.totals?.cost ?? 0
      const configured = prefs.capsuleMeters.filter(id => WINDOWS.some(w => w.id === id))
      const list = configured.length === 0 ? ['rolling'] : configured
      const tightest = meters === null
        ? null
        : list.reduce((acc, id) => {
            const meter = meters[id]
            if (meter === undefined) return acc
            const percent = num(meter.percent)
            return acc === null || percent > acc.percent ? { id, percent, status: meter.status } : acc
          }, null)
      const compact = prefs.compactCapsule
      const headTone = data === null ? 'idle' : quota?.error !== null || quota?.stale ? 'warn' : 'ok'

      const openPanel = () => {
        setAnchor(null)
        setOpen(!open)
      }
      const hoverIn = () => {
        const element = button.current
        if (element !== null) {
          const rect = element.getBoundingClientRect()
          setAnchor({ left: rect.left, top: rect.bottom + 7 })
        }
      }

      const groups = (compact && tightest !== null)
        ? [{
            id: tightest.id,
            windowDef: WINDOWS.find(w => w.id === tightest.id) ?? WINDOWS[0],
            meter: meters === null ? null : meters[tightest.id] ?? null,
            percent: tightest.percent,
            tone: toneOf(tightest.percent, tightest.status, prefs),
          }]
        : list.map(id => {
            const windowDef = WINDOWS.find(w => w.id === id) ?? WINDOWS[0]
            const meter = meters === null ? null : meters[id]
            const percent = meter === null ? 0 : num(meter.percent)
            return { id, windowDef, meter, percent, tone: meter === null ? 'ok' : toneOf(percent, meter.status, prefs) }
          })

      const tip = anchor === null ? null : h('div', {
        className: 'ocu-tip',
        role: 'tooltip',
        style: { left: Math.max(8, Math.min(anchor.left, window.innerWidth - 268)), top: anchor.top },
        onMouseEnter: hoverIn,
        onMouseLeave: () => setAnchor(null),
      }, [
        h('div', { key: 'head', className: 'ocu-tip-head' }, [
          h(Icon, { key: 'i', name: 'gauge' }),
          h('span', { key: 't' }, t('title')),
          h('span', { key: 's', className: 'ocu-tip-state' },
            busy ? t('loading') : data === null ? t('loading')
              : quota?.error !== null ? t('failed')
                : quota?.stale ? t('stale') : t('live')),
        ]),
        ...(meters === null
          ? [h('div', { key: 'empty', style: { opacity: 0.75 } }, failure === null ? t('loading') : t('errorGeneric'))]
          : groups.map(group => {
              if (group.meter === null) return null
              const remaining = untilReset(group.meter.resetsAt, now)
              return h('div', { key: group.id, className: 'ocu-tip-row' }, [
                h('span', { key: 'l' }, t(group.windowDef.labelKey)),
                h('span', { key: 'p', style: { color: TONE_COLOR[group.tone], fontWeight: 600 } }, `${String(Math.round(group.percent))}%`),
                h('span', { key: 'r', style: { opacity: 0.72 } }, remaining === null ? '' : duration(remaining)),
              ])
            })),
        h('div', { key: 'cost', className: 'ocu-tip-row', style: { marginTop: 4 } }, [
          h('span', { key: 'l' }, t('cost')),
          h('span', { key: 'r' }, usd(todayCost)),
        ]),
        h('div', { key: 'foot', className: 'ocu-tip-foot' },
          quota !== null && quota.fetchedAt !== null ? t('updated', { time: clockSeconds(quota.fetchedAt) }) : t('never')),
      ])

      const items = []
      groups.forEach((group, index) => {
        if (index > 0) items.push(h('span', { key: `div-${group.id}`, className: 'ocu-cap-div' }))
        items.push(h('span', { key: group.id, className: 'ocu-cap-grp' }, [
          h(Ring, { key: 'ring', percent: group.percent, size: 18, stroke: 2.5, color: TONE_COLOR[group.tone] }),
          compact ? null : h('span', { key: 'label', className: 'ocu-cap-label' }, group.windowDef.short),
          h('span', { key: 'pct', className: 'ocu-cap-pct', style: { color: TONE_COLOR[group.tone] } },
            meters === null ? '—' : `${String(Math.round(group.percent))}%`),
        ]))
      })
      if (!compact) {
        items.push(h('span', { key: 'div-cost', className: 'ocu-cap-div' }))
        items.push(h('span', { key: 'cost', className: 'ocu-cap-grp' }, [
          h('span', { key: 'v', className: 'ocu-cap-pct', style: { color: T.text } }, usd(todayCost)),
        ]))
      }

      return h('span', { style: { position: 'relative', display: 'inline-flex' } }, [
        h(StyleTag, { key: 'style' }),
        h('button', {
          key: 'button',
          ref: button,
          type: 'button',
          className: 'ocu-capsule',
          title: t('capsule'),
          'aria-label': t('capsule'),
          'aria-expanded': open ? 'true' : 'false',
          onClick: openPanel,
          onMouseEnter: hoverIn,
          onMouseLeave: () => setAnchor(null),
          onFocus: hoverIn,
          onBlur: () => setAnchor(null),
          onContextMenu: event => {
            event.preventDefault()
            refresh()
          },
        }, [
          h('span', { key: 'state', style: { display: 'inline-flex', marginRight: 4, color: TONE_COLOR[headTone === 'idle' ? 'ok' : headTone] } },
            h('span', { className: 'ocu-dot', style: { width: 8, height: 8 } })),
          ...items,
        ]),
        tip,
      ])
    }

    /** Root-scoped overlay seat: the scrim plus the floating window. */
    function WindowSeat(props) {
      const { t } = seatProps(props)
      const [open, setOpen] = useWindowOpen()

      useEffect(() => {
        if (!open) return undefined
        const onKey = event => {
          if (event.key === 'Escape') setOpen(false)
        }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
      }, [open, setOpen])

      if (!open) return null
      return h('div', null, [
        h(StyleTag, { key: 'style' }),
        h('div', { key: 'scrim', className: 'ocu-scrim', onClick: () => setOpen(false) }),
        h(Panel, { key: 'window', t, onClose: () => setOpen(false) }),
      ])
    }

    // ---------------------------------------------------------------------
    // tabs
    // ---------------------------------------------------------------------

    function OverviewTab(props) {
      const { t, data, prefs, now } = props
      const insights = data.insights
      const quota = data.quota
      const current = insights.current
      const meters = quota.meters
      const context = current?.context ?? null
      const last = current?.last ?? null
      const allowance = quota.allowance ?? null
      const allowanceUsd = typeof allowance?.usd === 'number' ? allowance.usd : quota.monthlyAllowanceUsd
      const hasUsd = prefs.showUsd && typeof allowanceUsd === 'number' && Number.isFinite(allowanceUsd)
      const planName = allowance?.planName ?? 'Go'
      const usdTitle = typeof allowance?.model === 'string' && allowance.model !== ''
        ? `${t('quotaEquivalent')} (${allowance.model})`
        : t('quotaEquivalent')
      const windowTokens = context === null ? 0 : (context.contextWindowEvent ?? context.window ?? 0)
      const contextPercent = windowTokens > 0 ? (context.prompt / windowTokens) * 100 : 0
      const cacheHit = context === null || context.prompt === 0 ? null : (context.cached / context.prompt) * 100
      const messageTokens = context === null ? 0 : Math.max(0, context.prompt - context.systemTokens - context.toolsTokens)

      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } }, [
        h('div', { key: 'kpis', className: 'ocu-kpis' }, [
          h(Kpi, {
            key: 'speed', label: t('speed'),
            value: last?.tps === null || last?.tps === undefined ? '—' : String(Math.round(last.tps)),
            unit: last?.tps === null || last?.tps === undefined ? undefined : 'tok/s',
            color: T.accent,
            sub: current === null ? undefined : `${String(current.calls)} ${t('callsUnit')}`,
          }),
          h(Kpi, {
            key: 'ttft', label: t('ttft'),
            value: last?.ttftMs === null || last?.ttftMs === undefined ? '—' : latency(last.ttftMs),
            sub: last === null ? undefined : clockOf(last.t),
          }),
          h(Kpi, {
            key: 'avg', label: t('avgSpeed'),
            value: current?.averageTps === null || current?.averageTps === undefined ? '—' : String(Math.round(current.averageTps)),
            unit: current?.averageTps === null || current?.averageTps === undefined ? undefined : 'tok/s',
            color: T.ok,
          }),
          h(Kpi, {
            key: 'cost', label: t('cost'),
            value: current === null ? '—' : usd(current.cost),
          }),
        ]),

        context === null ? null : h('div', { key: 'context', className: 'ocu-card' }, [
          h('div', { key: 'head', className: 'ocu-sec-head' }, [
            h(Icon, { key: 'i', name: 'layers' }),
            h('span', { key: 'title', className: 'ocu-sec-title' }, t('context')),
            h('span', { key: 'tag', className: 'ocu-sec-tag' }, t('mainAgent')),
            h('span', {
              key: 'right', className: 'ocu-sec-right',
              style: { color: contextPercent >= prefs.danger ? T.danger : contextPercent >= prefs.warn ? T.warn : T.accent },
            }, `${compact(context.prompt)} / ${compact(windowTokens)} (${contextPercent.toFixed(1)}%)`),
          ]),
          h('div', { key: 'chips', className: 'ocu-chips' }, [
            h('span', { key: 'hit', className: 'ocu-chip' }, [
              h('span', { key: 'd', className: 'ocu-chip-dot', style: { background: C.cached } }),
              `${t('cacheHit')} ${cacheHit === null ? '—' : `${cacheHit.toFixed(1)}%`}`,
            ]),
            h('span', { key: 'in', className: 'ocu-chip' }, [
              h('span', { key: 'd', className: 'ocu-chip-dot', style: { background: C.input } }),
              `${t('newInput')} ${compact(context.input)}`,
            ]),
            h('span', { key: 'out', className: 'ocu-chip' }, [
              h('span', { key: 'd', className: 'ocu-chip-dot', style: { background: C.output } }),
              `${t('output')} ${compact(context.output)}`,
            ]),
          ]),
          h('div', { key: 'bar', style: { marginBottom: 8 } }, h(StackBar, {
            segments: [
              { key: 'cached', value: context.cached, color: C.cached, title: t('cached') },
              { key: 'input', value: context.input, color: C.input, title: t('newInput') },
              { key: 'free', value: Math.max(0, context.window - context.prompt), color: T.track, title: t('window') },
            ],
          })),
          h('div', { key: 'rows', style: { display: 'flex', flexDirection: 'column', gap: 2 } }, [
            h('div', { key: 'system', className: 'ocu-token-row' }, [
              h('span', { key: 's', className: 'ocu-token-swatch', style: { background: C.system } }),
              h('span', { key: 'l' }, t('systemPrompt')),
              h('span', { key: 'v', className: 'ocu-token-value' }, approx(context.systemTokens)),
            ]),
            h('div', { key: 'tools', className: 'ocu-token-row' }, [
              h('span', { key: 's', className: 'ocu-token-swatch', style: { background: C.tools } }),
              h('span', { key: 'l' }, t('tools')),
              h('span', { key: 'v', className: 'ocu-token-value' }, approx(context.toolsTokens)),
            ]),
            h('div', { key: 'messages', className: 'ocu-token-row' }, [
              h('span', { key: 's', className: 'ocu-token-swatch', style: { background: C.messages } }),
              h('span', { key: 'l' }, t('messages')),
              h('span', { key: 'v', className: 'ocu-token-value' }, approx(messageTokens)),
            ]),
          ]),
        ]),

        h('div', { key: 'quota', className: 'ocu-card' }, [
          h('div', { key: 'head', className: 'ocu-sec-head' }, [
            h(Icon, { key: 'i', name: 'gauge' }),
            h('span', { key: 'title', className: 'ocu-sec-title' }, t('quota')),
            h('span', { key: 'help', style: { display: 'inline-flex', color: T.caption }, title: t('quotaHint') }, h(Icon, { name: 'help', size: 11 })),
            h('span', {
              key: 'right', className: 'ocu-sec-right',
              title: hasUsd ? usdTitle : undefined,
            }, hasUsd
              ? t('plan', { plan: planName, usd: `$${String(Math.round(allowanceUsd))}` })
              : t('planPlain', { plan: planName })),
          ]),
          ...WINDOWS.map(windowDef => {
            const meter = meters === null ? null : meters[windowDef.id]
            if (meter === null || meter === undefined) return null
            const percent = num(meter.percent)
            const tone = toneOf(percent, meter.status, prefs)
            const remaining = untilReset(meter.resetsAt, now)
            const showAmounts = hasUsd
              && typeof meter.usedUsd === 'number' && Number.isFinite(meter.usedUsd)
              && typeof meter.limitUsd === 'number' && Number.isFinite(meter.limitUsd)
            return h('div', { key: windowDef.id, className: 'ocu-q-row' }, [
              h('div', { key: 'line', className: 'ocu-q-line' }, [
                h('span', { key: 'name', className: 'ocu-q-name' }, [
                  t(windowDef.labelKey),
                  showAmounts
                    ? h('em', { key: 'em', title: usdTitle }, `≈ ${usd(meter.usedUsd)} / ${usd(meter.limitUsd)}`)
                    : null,
                  meter.status === 'rate-limited' ? h('span', { key: 'f', className: 'ocu-q-flag' }, t('rateLimited')) : null,
                ]),
                h('span', { key: 'meta', className: 'ocu-q-meta' }, [
                  remaining === null ? '' : t('resets', { time: duration(remaining) }),
                  h('span', { key: 'sep', style: { opacity: 0.5 } }, ' · '),
                  h('span', { key: 'p', className: 'ocu-q-pct', style: { color: TONE_COLOR[tone] } }, t('used', { p: percent.toFixed(1) })),
                ]),
              ]),
              h('div', { key: 'bar', className: 'ocu-bar' }, h('div', {
                key: 'fill', className: 'ocu-bar-seg',
                style: { width: `${String(Math.min(100, percent))}%`, background: TONE_COLOR[tone] },
              })),
            ])
          }),
        ]),
      ])
    }

    function StatsTab(props) {
      const { t, data, prefs, update } = props
      const insights = data.insights
      const totals = insights.totals
      const hit = totals.cached + totals.input === 0 ? 0 : (totals.cached / (totals.cached + totals.input)) * 100
      const bucket = insights.bucketMs === 3600000 ? t('hourly') : t('daily')
      const [tab, setTab] = useState(prefs.rank)
      const metric = prefs.rankMetric

      const ranking = tab === 'model' ? insights.byModel : tab === 'project' ? insights.byProject : insights.bySession
      const valueOf = entry => {
        if (metric === 'cost') return num(entry.cost)
        if (metric === 'calls') return num(entry.calls)
        if (metric === 'speed') return entry.calls > 0 ? num(entry.tokens) / entry.calls : 0
        return num(entry.tokens)
      }
      const rows = ranking.slice().sort((a, b) => valueOf(b) - valueOf(a)).slice(0, 8)
      const maxValue = rows.length === 0 ? 1 : Math.max(1, ...rows.map(valueOf))
      const labelOf = entry => (tab === 'model' ? entry.model ?? entry.key : tab === 'project' ? entry.key.split(/[\\/]/).pop() || entry.key : entry.title ?? entry.key)
      const metrics = [
        { id: 'tokens', label: t('byTokens') },
        { id: 'cost', label: t('byCost') },
        { id: 'calls', label: t('byCalls') },
      ]

      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } }, [
        h('div', { key: 'range', className: 'ocu-range' }, RANGES.map(range => h('button', {
          key: range.id, type: 'button', 'data-active': prefs.range === range.id ? '1' : '0',
          onClick: () => update({ range: range.id }),
        }, t(range.labelKey)))),
        h('div', { key: 'kpis', className: 'ocu-kpis6' }, [
          h(Kpi, { key: 'total', label: t('totalTokens'), value: compact(totals.tokens), sub: `${String(totals.calls)} ${t('callsUnit')}` }),
          h(Kpi, { key: 'cost', label: t('estimatedCost'), value: usd(totals.cost), color: T.accent }),
          h(Kpi, { key: 'hit', label: t('cacheHit'), value: `${hit.toFixed(1)}%`, color: T.ok, sub: compact(totals.cached) }),
          h(Kpi, { key: 'input', label: t('newInputLabel'), value: compact(totals.input), sub: `${((totals.input / Math.max(1, totals.tokens)) * 100).toFixed(1)}%` }),
          h(Kpi, { key: 'cached', label: t('cachedLabel'), value: compact(totals.cached), sub: `${((totals.cached / Math.max(1, totals.tokens)) * 100).toFixed(1)}%` }),
          h(Kpi, { key: 'output', label: t('outputLabel'), value: compact(totals.output), sub: `${((totals.output / Math.max(1, totals.tokens)) * 100).toFixed(1)}%` }),
        ]),
        h('div', { key: 'ratio', style: { padding: '0 2px' } }, h(StackBar, {
          height: 6,
          segments: [
            { key: 'cached', value: totals.cached, color: C.cached, title: t('cachedLabel') },
            { key: 'input', value: totals.input, color: C.input, title: t('newInputLabel') },
            { key: 'output', value: totals.output, color: C.output, title: t('outputLabel') },
          ],
        })),
        h('div', { key: 'trend', className: 'ocu-card' }, [
          h('div', { key: 'head', className: 'ocu-sec-head' }, [
            h(Icon, { key: 'i', name: 'activity' }),
            h('span', { key: 'title', className: 'ocu-sec-title' }, t('trend')),
            h('span', { key: 'right', className: 'ocu-sec-right' }, bucket),
          ]),
          h(TrendChart, { key: 'chart', series: insights.series, t, bucketMs: insights.bucketMs }),
        ]),
        h('div', { key: 'rank', className: 'ocu-card' }, [
          h('div', { key: 'head', className: 'ocu-rank-tabs' }, [
            ...['model', 'project', 'session'].map(id => h('button', {
              key: id, type: 'button', className: 'ocu-rank-tab', 'data-active': tab === id ? '1' : '0',
              onClick: () => {
                setTab(id)
                update({ rank: id })
              },
            }, `${t(id === 'model' ? 'modelRank' : id === 'project' ? 'projectRank' : 'sessionRank')} (${String((id === 'model' ? insights.byModel : id === 'project' ? insights.byProject : insights.bySession).length)})`)),
            h('span', { key: 'metrics', className: 'ocu-rank-metric' }, metrics.map(item => h('button', {
              key: item.id, type: 'button', 'data-active': metric === item.id ? '1' : '0',
              onClick: () => update({ rankMetric: item.id }),
            }, item.label))),
          ]),
          rows.length === 0
            ? h('div', { key: 'empty', className: 'ocu-empty' }, t('noData'))
            : rows.map((entry, index) => h('div', { key: `${tab}-${entry.key}`, className: 'ocu-rank-row' }, [
                h('span', { key: 'i', className: 'ocu-rank-index' }, String(index + 1)),
                h('div', { key: 'm', className: 'ocu-rank-main' }, [
                  h('div', { key: 'n', className: 'ocu-rank-name' }, labelOf(entry)),
                  h('div', { key: 'b', className: 'ocu-rank-bar' }, h('div', {
                    className: 'ocu-rank-fill', style: { width: `${String((valueOf(entry) / maxValue) * 100)}%` },
                  })),
                ]),
                h('span', { key: 'v', className: 'ocu-rank-value' },
                  metric === 'cost' ? usd(valueOf(entry)) : compact(valueOf(entry))),
              ])),
        ]),
      ])
    }

    function CallsTab(props) {
      const { t, data } = props
      const calls = Array.isArray(data.insights.calls) ? data.insights.calls : []
      const [column, setColumn] = useState('t')
      const [desc, setDesc] = useState(true)
      const sorted = useMemo(() => {
        const copy = calls.slice()
        const key = column === 't' ? 't' : column
        copy.sort((a, b) => (desc ? num(b[key]) - num(a[key]) : num(a[key]) - num(b[key])))
        return copy
      }, [calls, column, desc])

      const header = (id, label, numeric, className) => h('th', { key: id, className, 'data-sort': column === id ? '1' : '0' }, h('button', {
        type: 'button',
        onClick: () => {
          if (column === id) setDesc(!desc)
          else {
            setColumn(id)
            setDesc(numeric !== false)
          }
        },
      }, column === id ? `${label} ${desc ? '↓' : '↑'}` : label))

      if (calls.length === 0) return h('div', { className: 'ocu-empty' }, t('noData'))

      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 } }, [
        h('div', { key: 'wrap', className: 'ocu-table-wrap' }, h('table', { className: 'ocu-table' }, [
          h('thead', { key: 'h' }, h('tr', null, [
            header('t', t('colTime'), false),
            h('th', { key: 'model', style: { textAlign: 'left' } }, t('colModel')),
            header('input', t('colInput')),
            header('cached', t('colCached')),
            header('output', t('colOutput')),
            header('generationMs', t('colDuration'), true, 'ocu-wide'),
            header('tps', t('colSpeed')),
            header('cost', t('colCost')),
          ])),
          h('tbody', { key: 'b' }, sorted.map((call, index) => h('tr', { key: `${String(call.t)}-${String(index)}` }, [
            h('td', { key: 't' }, clockSeconds(call.t)),
            h('td', { key: 'm', className: 'ocu-cell-name' }, [
              h('div', { key: 'name' }, call.model ?? '—'),
              call.sessionId === data.insights.current?.id
                ? null
                : h('div', { key: 'session', className: 'ocu-cell-sub', title: call.sessionTitle }, call.sessionTitle),
            ]),
            h('td', { key: 'i' }, compact(call.input)),
            h('td', { key: 'c' }, compact(call.cached)),
            h('td', { key: 'o' }, compact(call.output)),
            h('td', { key: 'd', className: 'ocu-wide' }, call.generationMs === null ? '—' : `${(call.generationMs / 1000).toFixed(1)}s`),
            h('td', { key: 'v' }, call.tps === null ? '—' : String(Math.round(call.tps))),
            h('td', { key: 'cost' }, call.cost === null ? '—' : usd(call.cost)),
          ]))),
        ])),
      ])
    }

    function ControlTab(props) {
      const { t, data, failure, refresh, busy } = props
      const [prefs, update] = usePrefs()
      const quota = data.quota
      const insights = data.insights
      const meta = quota.pricing
      const toggle = (key, value) => update({ [key]: value })
      const row = (key, label, control) => h('div', { key, className: 'ocu-row' }, [
        h('span', { key: 'l', className: 'ocu-row-label' }, label),
        control,
      ])
      const switchButton = (key, on, onClick) => h('button', {
        key, type: 'button', className: 'ocu-switch', 'data-on': on ? '1' : '0',
        role: 'switch', 'aria-checked': on ? 'true' : 'false', onClick,
      })
      const meterToggle = id => {
        const set = new Set(prefs.capsuleMeters)
        if (set.has(id)) set.delete(id)
        else set.add(id)
        const next = WINDOWS.map(windowDef => windowDef.id).filter(candidate => set.has(candidate))
        update({ capsuleMeters: next.length === 0 ? [id] : next })
      }

      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } }, [
        h('div', { key: 'display', className: 'ocu-card ocu-group' }, [
          h('div', { key: 'title', className: 'ocu-group-title' }, t('display')),
          row('warn', t('warnAt'), h('input', {
            key: 'i', className: 'ocu-input', type: 'number', min: 10, max: 99, value: prefs.warn,
            onChange: event => toggle('warn', clampInt(event.target.value, 10, 99, prefs.warn)),
          })),
          row('danger', t('dangerAt'), h('input', {
            key: 'i', className: 'ocu-input', type: 'number', min: prefs.warn + 1, max: 100, value: prefs.danger,
            onChange: event => toggle('danger', clampInt(event.target.value, prefs.warn + 1, 100, prefs.danger)),
          })),
          row('refresh', t('refreshEvery'), h('select', {
            key: 's', className: 'ocu-input ocu-select', value: prefs.refreshSeconds,
            onChange: event => toggle('refreshSeconds', clampInt(event.target.value, 15, 3600, prefs.refreshSeconds)),
          }, [15, 30, 60, 120, 300].map(seconds => h('option', { key: seconds, value: seconds }, t('seconds', { n: seconds }))))),
          row('usd', t('showUsd'), switchButton('s', prefs.showUsd, () => toggle('showUsd', !prefs.showUsd))),
        ]),
        h('div', { key: 'capsule', className: 'ocu-card ocu-group' }, [
          h('div', { key: 'title', className: 'ocu-group-title' }, t('capsuleSection')),
          row('compact', t('compactCapsule'), switchButton('s', prefs.compactCapsule, () => toggle('compactCapsule', !prefs.compactCapsule))),
          h('div', { key: 'meters', className: 'ocu-row' }, [
            h('span', { key: 'l', className: 'ocu-row-label' }, t('capsuleMeters')),
            h('span', { key: 'opts', style: { display: 'inline-flex', gap: 4 } }, WINDOWS.map(windowDef => h('button', {
              key: windowDef.id, type: 'button', className: 'ocu-rank-tab',
              'data-active': prefs.capsuleMeters.includes(windowDef.id) ? '1' : '0',
              onClick: () => meterToggle(windowDef.id),
            }, t(windowDef.labelKey)))),
          ]),
        ]),
        h('div', { key: 'data', className: 'ocu-card ocu-group' }, [
          h('div', { key: 'title', className: 'ocu-group-title' }, t('dataSection')),
          row('endpoint', t('endpoint'), h('span', { className: 'ocu-row-value' },
            quota.upstream === null ? '—' : String(quota.upstream.endpoint).replace('https://', ''))),
          row('http', t('http'), h('span', { className: 'ocu-row-value' }, quota.upstream === null ? '—' : String(quota.upstream.httpStatus))),
          row('success', t('lastSuccess'), h('span', { className: 'ocu-row-value' }, quota.fetchedAt === null ? t('never') : clockSeconds(quota.fetchedAt))),
          row('key', t('keyName'), h('span', { className: 'ocu-row-value' }, 'OPENCODE_GO_API_KEY')),
          row('scanned', t('scanned'), h('span', { className: 'ocu-row-value' },
            `${String(insights.scan.sessions)} · ${compact(insights.scan.events)}`)),
          row('pricing', t('pricingInfo'), h('span', { className: 'ocu-row-value' },
            meta === null ? '—' : `${String(meta.models)} · ${compact(meta.contextWindow ?? 0)}`)),
          h('div', { key: 'hint', style: { fontSize: 10, color: T.caption, padding: '4px 2px 0' } }, t('keyHint')),
          h('div', { key: 'hint2', style: { fontSize: 10, color: T.caption, padding: '2px 2px 0' } }, t('pricingHint')),
          failure === null ? null : h('div', { key: 'fail', style: { fontSize: 10, color: T.danger, padding: '4px 2px 0' } },
            String(failure.message ?? failure)),
        ]),
        h('div', { key: 'actions', className: 'ocu-card ocu-group' }, [
          h('div', { key: 'title', className: 'ocu-group-title' }, t('actions')),
          h('div', { key: 'buttons', style: { display: 'flex', gap: 8, paddingTop: 4 } }, [
            h('button', { key: 'now', type: 'button', className: 'ocu-btn', 'data-primary': '1', disabled: busy, onClick: () => refresh() },
              busy ? t('loading') : t('refreshNow')),
            h('button', { key: 'reset', type: 'button', className: 'ocu-btn', onClick: () => update({
              warn: 70, danger: 90, refreshSeconds: 60, showUsd: true,
              capsuleMeters: ['rolling', 'weekly', 'monthly'], compactCapsule: false,
              tab: 'overview', range: 'today', rank: 'model', rankMetric: 'tokens', sessionId: null,
            }) }, t('resetPrefs')),
          ]),
        ]),
      ])
    }

    // ---------------------------------------------------------------------
    // panel
    // ---------------------------------------------------------------------

    function Panel(props) {
      const { t } = seatProps(props)
      const onClose = typeof props.onClose === 'function' ? props.onClose : () => {}
      const [storedPrefs, update] = usePrefs()
      const prefs = storedPrefs ?? readPrefs()
      const { data, failure, busy, refresh } = useInsights(prefs, { range: prefs.range })
      const [menu, setMenu] = useState(false)
      const now = useNow(data !== null)
      const tab = prefs.tab

      const quota = data?.quota ?? null
      const insights = data?.insights ?? null
      const meters = quota?.meters ?? null
      const errorCode = quota?.error?.code ?? null
      const errorKey = errorCode === null ? null : ERROR_KEYS[errorCode] ?? 'errorGeneric'
      const tone = data === null ? 'idle' : quota?.error !== null ? 'warn' : quota?.stale ? 'warn' : 'ok'
      const stateLabel = data === null ? t('loading') : quota?.error !== null ? t('failed') : quota?.stale ? t('stale') : t('live')
      const currentTitle = insights?.current?.title ?? t('noSessions')
      const callsCount = insights?.totals?.calls ?? 0

      const tabs = [
        { id: 'overview', label: t('tabOverview'), icon: 'activity' },
        { id: 'stats', label: t('tabStats'), icon: 'bars' },
        { id: 'calls', label: t('tabCalls'), icon: 'table', count: callsCount },
      ]

      const body = data === null
        ? h('div', { key: 'empty', className: 'ocu-empty' }, failure === null ? t('loading') : t('errorGeneric'))
        : tab === 'stats'
          ? h(StatsTab, { key: 'stats', t, data, prefs, update })
          : tab === 'calls'
            ? h(CallsTab, { key: 'calls', t, data })
            : h(OverviewTab, { key: 'overview', t, data, prefs, now })

      const sessions = insights?.sessions ?? []

      return h('div', { className: 'ocu-win', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('title') }, [
        h(StyleTag, { key: 'style' }),
        h('div', { key: 'head', className: 'ocu-win-head', style: { position: 'relative' } }, [
          h('button', {
            key: 'window', type: 'button', className: 'ocu-window',
            onClick: () => setMenu(!menu), title: t('selectWindow'),
          }, [
            h('span', { key: 'l', className: 'ocu-window-label' }, t('windowLabel')),
            h('span', { key: 't', className: 'ocu-window-title' }, currentTitle),
            h(Icon, { key: 'c', name: 'chevron' }),
          ]),
          h('div', { key: 'right', className: 'ocu-top-right' }, [
            h(StateChip, { key: 'chip', tone, label: stateLabel }),
            h('button', {
              key: 'refresh', type: 'button', className: 'ocu-icon-btn', 'data-spin': busy ? '1' : '0',
              title: t('refreshNow'), 'aria-label': t('refreshNow'), disabled: busy, onClick: () => refresh(),
            }, h(Icon, { name: 'refresh' })),
            h('button', {
              key: 'close', type: 'button', className: 'ocu-close',
              title: t('close'), 'aria-label': t('close'), onClick: onClose,
            }, h(Icon, { name: 'close' })),
          ]),
          menu ? h('div', { key: 'menu', className: 'ocu-menu', style: { top: 38 } }, sessions.length === 0
            ? h('div', { className: 'ocu-menu-item' }, t('noSessions'))
            : sessions.map(session => h('button', {
                key: session.id, type: 'button', className: 'ocu-menu-item',
                onClick: () => {
                  update({ sessionId: session.id })
                  setMenu(false)
                },
              }, [
                h('span', { key: 't' }, session.title),
                h('span', { key: 'm', className: 'ocu-menu-meta' }, `${clockOf(session.lastAt)} · ${String(session.calls)} ${t('callsUnit')}`),
              ]))) : null,
        ]),

        h('div', { key: 'body', className: 'ocu-root' }, [
          h('div', { key: 'tabs', className: 'ocu-tabs', role: 'tablist' }, tabs.map(item => h('button', {
            key: item.id, type: 'button', className: 'ocu-tab', role: 'tab',
            'data-active': item.id === tab ? '1' : '0', 'aria-selected': item.id === tab ? 'true' : 'false',
            onClick: () => update({ tab: item.id }),
          }, [
            h(Icon, { key: 'i', name: item.icon }),
            h('span', { key: 'l' }, item.label),
            item.count === undefined || item.count === 0 ? null : h('span', { key: 'c', className: 'ocu-tab-count' }, `(${String(item.count)})`),
          ]))),

          errorKey === null ? null : h('div', {
            key: 'error', className: 'ocu-banner',
            'data-tone': errorCode === 'entitlement' || errorCode === 'unauthorized' ? 'danger' : 'warn',
          }, [
            h('div', { key: 'title', className: 'ocu-banner-title' }, t(errorKey)),
            quota?.error?.message === undefined ? null : h('div', { key: 'detail', className: 'ocu-banner-detail' }, String(quota.error.message)),
          ]),

          meters === null && tab === 'overview'
            ? h('div', { key: 'nom', className: 'ocu-empty' }, failure === null ? t('loading') : t('errorGeneric'))
            : body,
        ]),
      ])
    }

    // ---------------------------------------------------------------------
    // plugin
    // ---------------------------------------------------------------------

    return {
      // `layout` orders activation after the shell that declares the overlay
      // seat; without it our apply can run before `shell.overlay` exists.
      inject: ['slots', 'locale', 'layout'],
      apply(ctx) {
        const locale = ctx.locale
        const bind = locale !== undefined && typeof locale.bind === 'function' ? locale.bind(NS) : key => key
        if (locale !== undefined && typeof locale.register === 'function') {
          ctx.effect(() => locale.register(NS, { zh: DICT.zh, en: DICT.en }), 'opencode-usage: dictionaries')
        }

        const t = (key, vars) => {
          let text
          try {
            text = bind(key)
          } catch {
            text = key
          }
          if (typeof text !== 'string' || text === key) text = fallbackText(key)
          if (vars !== null && typeof vars === 'object') {
            for (const [name, value] of Object.entries(vars)) text = text.split(`{${name}}`).join(String(value))
          }
          return text
        }

        // The right-aligned utilities band, not the left action band: this is
        // the seat that sits next to the header's icon buttons.
        ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
          name: 'conversation.session.header.utilities',
          id: 'opencode-usage-capsule',
          order: 10,
          locale: NS,
          inject: () => ({ t }),
        }, Capsule))

        // The window itself: the frame's full-page overlay, so it floats above
        // the conversation instead of docking into the right sidebar. A missing
        // seat must never take the capsule down with it.
        try {
          ctx.slots.inject('shell.overlay', () => ctx.slots.register({
            name: 'shell.overlay',
            id: 'opencode-usage-window',
            locale: NS,
            inject: () => ({ t }),
          }, WindowSeat))
        } catch (error) {
          console.warn('[opencode-usage] the floating window could not register:', error)
        }
      },
    }
  },
})
