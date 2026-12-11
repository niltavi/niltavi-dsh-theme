# dsh-theme-niltavi

DeepSeek Harness 的 Niltavi UI 配色：浅色 paper + ink，深色 throat + paper。

![浅色](docs/light.jpg)
![深色](docs/dark.jpg)

## 安装

```bash
dsh plugin --profile desktop add ~/Personal/CodeLibrary/Personal/dsh-theme-niltavi
```

装完重启 DeepSeek Harness。在侧栏「插件」页可以关闭或移除。

## 更新

```bash
npm run sync   # 从已安装的 App 和 Niltavi UI 重新拉两份色板，再生成
npm run build  # 只重新生成 lib/
```

改完重启 App。DeepSeek Harness 升级后跑一次 `npm run sync`。
