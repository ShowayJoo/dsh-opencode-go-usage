# OpenCode Go 用量

会话头部一个胶囊，点开是一扇浮在页面上的窗口：额度、速度、上下文、用量、调用明细都在里面。窗口不占右侧栏，关掉即走。

## 显示位置

| 位置 | 内容 |
|---|---|
| 会话头部操作区 | 状态点 + 5h / 周限 / 月额度三组「环 + 已用百分比」+ 本次费用。悬停出摘要，点击打开窗口。 |
| 浮窗（点击胶囊） | 实时监控 / 用量统计 / 调用明细 三个页面。点遮罩、按 Esc 或右上角 × 关闭。 |

### 三个页面

- **实时监控**：输出速度、首字延迟、平均速度、本次费用；上下文窗口（缓存读取 / 新输入 / 输出用量、系统提示词与工具定义估算、上下文上限）；可用额度三行（已用金额、重置倒计时、进度条）。
- **用量统计**：今天 / 24 小时 / 7 / 14 / 30 天 / 全部；总 Token、预估费用、缓存命中率、新输入、缓存读取、输出用量；按小时或按天的用量趋势；模型 / 项目 / 会话排行（可切 Token / 费用 / 调用）。
- **调用明细**：逐次调用的时间、模型、输入、缓存读、输出、耗时、速度、费用，表头可排序，窗口内滚动。

## 数据来源

### 额度

Host 读取凭据缝里的 `OPENCODE_GO_API_KEY`，调用 OpenCode 官方额度端点：

```
GET https://opencode.ai/inference/go/v1/usage
Authorization: Bearer <opencode-go api key>
-> { "usage": { "rolling": {...}, "weekly": {...}, "monthly": {...} } }
```

官方路径 404 时回退到 `https://opencode.ai/zen/go/v1/usage`。Go 的三个窗口分别是月额度的 20% / 50% / 100%。

usage 接口只给百分比，不给美元上限。美元数从模型目录 `GET https://opencode.ai/inference/go/v1/models` 读取当前会话模型的 `go.monthly_usage.<plan>` 再换算。Go 的月额度按模型和套餐不同（例如 DeepSeek V4.1 Flash：Go $100、Go Plus $200、Go Teams $105），所以不再写死一个全局金额。套餐在配置里用 `plan` 指定，默认 `go`。

百分比是官方口径，始终准确；美元数是「按当前模型与套餐折算的等效值」。如果这个月混用过多个模型，各模型的美元用量不能直接相加，此时以百分比为准。

### Token 与费用

Host 扫描 `$DSH_HOME/sessions` 下的会话日志（zstd 分帧），把每条 `assistant/message` 的 provider usage 和流式时间戳折叠成调用记录：

- 输出速度 = 输出 token ÷ 生成时长（首个内容块到消息结束）
- 首字延迟 = 步骤开始到首个内容块
- 费用 = 输入 / 缓存读 / 缓存写 / 输出 token × 官方单价（来自模型目录的 `cost.text`，每百万 token），并应用目录里的时段倍率（`multipliers`）和上下文分级价（`overrides`）
- 费用是等效估算，不是账单：Go 是订阅制，额度按订阅计。

日志按文件大小与修改时间缓存，未变化的文件不重复解析。

## 失败时的表现

| 情况 | 界面 |
|---|---|
| 没有配置 key | 「未找到 API key」，不重试打接口 |
| key 被拒（401） | 「API key 无效」 |
| 无 Go 订阅（403） | 「没有 Go 订阅」 |
| 网络不可达 / 超时 | 「网络不可达」/「请求超时」，继续显示上次成功数据并标「数据过期」 |
| 返回格式变了 | 「返回格式异常」，保留上次数据 |

额度失败不影响用量页：token 数据来自本地日志。

## 配置

写在 profile 层（覆盖 bundle 的同 id 行），改动重启 DSH 生效：

```yaml
- id: opencode-usage
  config:
    apiKeyEnv: OPENCODE_GO_API_KEY   # 凭据缝里的键名
    plan: go                         # go | go-plus | go-teams
    allowanceModel: ''               # 默认取当前会话的模型；也可强制指定模型 id
    monthlyAllowanceUsd: null        # 可选：手动覆盖月额度；默认按当前模型+plan 自动读取
    refreshSeconds: 60               # 界面轮询间隔（15–3600）
    minIntervalSeconds: 20           # 上游最小请求间隔
    timeoutSeconds: 10
    pricingCacheMinutes: 30          # 官方单价缓存
    maxCalls: 400                    # 调用明细最多返回的条数
    sessionsDir: ''                  # 默认 $DSH_HOME/sessions
    endpoint: ''                     # 留空走官方双路径
    path: /api/plugins/opencode-usage/insights
```

## 隐私

API key 只出现在 Host 进程内，从不下发到浏览器；路由只返回额度百分比、token 统计与费用估算。路由只在本机监听，且只接受 GET/HEAD。

## 已知限制

- 只支持 `opencode-go` 单账号；其它订阅商的额度适配器未实现。
- 美元额度是等效值：官方接口只返回百分比；混用多个模型时不能用单一美元数表示已用额度。
- 模型目录的缓存写入价若按 TTL 分档，会话日志没有 TTL，费用估算取最低档。
- 上下文窗口里的「系统提示词 / 工具定义 / 会话消息」按字符数估算（4 字符 ≈ 1 token），与 provider 计费口径不同。
- 子代理的调用会计入会话统计，但顶部的速度/延迟取该会话最后一条消息。
- 额度端点与模型目录属于订阅商侧接口，字段随上游变化；归一化集中在 `index.js` 的 `readMeters` / `meterOut` 与 `loadPricing`。

## 卸载

在 Plugins 里移除本 bundle 后路由、头部胶囊与浮窗一并消失。
