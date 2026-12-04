# OpenCode Go 用量

DeepSeek Harness 的小插件：会话头部一个胶囊，点开是一扇浮窗，显示 **OpenCode Go** 订阅的额度，以及会话日志里的 token 用量、调用明细和费用估算。

## 功能

- **胶囊**：5 小时 / 周限 / 月额度的已用百分比，加今日费用。悬停看摘要，点击开浮窗。
- **浮窗三个页面**
  - 实时监控：输出速度、首字延迟、平均速度、本次费用、上下文窗口、可用额度。
  - 用量统计：今天 / 24 小时 / 7 / 14 / 30 天 / 全部，token 总量、缓存命中率、用量趋势、模型 / 项目 / 会话排行。
  - 调用明细：逐次调用的时间、模型、输入、缓存读、输出、耗时、速度、费用，表头可排序。
- 浮窗用遮罩 + Esc + 右上角 × 关闭，不占用右侧栏。

## 数据来源

| 数据 | 来源 |
|---|---|
| 5h / 周限 / 月额度 | `https://opencode.ai/inference/go/v1/usage`（官方额度接口） |
| 单价与上下文上限 | `https://opencode.ai/v1/models` 的 `cost.text` 与 `limit.context` |
| token、速度、首字延迟 | `$DSH_HOME/sessions` 下的会话日志（zstd 分帧） |

费用是按官方单价算出来的**等效值**，不是账单；Go 是订阅制。

## 安装

1. 把本目录放到本地，例如 `~/plugins/opencode-go-usage`。
2. DSH → **Plugins** → **Add plugin**，选择这个目录。
3. 重启 DSH（Host 侧新增了读取会话日志的路由）。

要求 DSH `0.2.2-rc.x`，零 npm 依赖。

## 配置

默认读凭据缝里的 `OPENCODE_GO_API_KEY`。要改额度、轮询间隔等，在 profile 的 `cordis.patch.yml` 覆盖同 id 行，重启生效：

```yaml
- id: opencode-usage
  config:
    apiKeyEnv: OPENCODE_GO_API_KEY
    monthlyAllowanceUsd: 60      # Go = 60
    refreshSeconds: 60
    minIntervalSeconds: 20
    timeoutSeconds: 10
    maxCalls: 400
```

## 目录

```
index.js          Host：额度接口、模型单价、会话日志解析、/insights 路由
client.js         浏览器端：胶囊 + 浮窗
cordis.patch.yml  插入插件行
locale/           插件列表里的中英文标题与描述
docs/DETAIL.md    插件详情页
icon.svg          图标
```

## 说明

- API key 只在 Host 进程内使用，不会下发到浏览器；数据不离开本机。
- 上下文窗口里的系统提示词 / 工具定义 / 对话消息按字符数估算（约 4 字符 = 1 token）。
- 只支持 OpenCode Go 单账号。
- 会话日志按文件大小与修改时间缓存，未变化的文件不重复解析。

## 许可

MIT
