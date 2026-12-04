# OpenCode Go 用量

DeepSeek Harness 的检测OpenCode Go用量的插件：

## 功能

- **胶囊**：5 小时 / 周限 / 月额度的已用百分比，以及今日费用。
- **浮窗**
  - 实时监控：输出速度、首字延迟、平均速度、本次费用、上下文窗口、可用额度。
  - 用量统计：今天 / 24 小时 / 7 / 14 / 30 天 / 全部，token 总量、缓存命中率、用量趋势、模型 / 项目 / 会话排行。
  - 调用明细：逐次调用的时间、模型、输入、缓存读、输出、耗时、速度、费用，表头可排序。

## 数据来源

| 数据            | 来源                                                              |
| ------------- | --------------------------------------------------------------- |
| 5h / 周限 / 月额度 | `https://opencode.ai/inference/go/v1/usage`                     |
| 单价与上下文上限      | `https://opencode.ai/v1/models` 的 `cost.text` 与 `limit.context` |
| token、速度、首字延迟 | `$DSH_HOME/sessions` 下的会话日志                                     |

## 安装

1. 把本目录放到本地，例如 `~/plugins/opencode-go-usage`。
2. DSH → **Plugins** → **Add plugin**，选择这个目录。
3. 重启 DSH。

要求 DSH `0.2.2-rc.x`。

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

## 许可

MIT
