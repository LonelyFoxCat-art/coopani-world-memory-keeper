# 记忆整理（coopani-world-memory-keeper）

给大肥鱼用的记忆整理世界：清点、找重复、给建议。三个工具全部只读。

## 工具

| 工具 | 干什么 |
|---|---|
| `memory_scan` | 列目录里的文件：路径、大小、修改日期、首个标题 |
| `memory_duplicates` | 标题相同 / 文件名相近的候选组 |
| `memory_plan` | 归档、补索引、合并的建议清单 |

## 目录

```
package.json        扩展声明（cortico.kind = world，api 6）
src/index.ts        导出 { id, label, defaults, create, describe }
src/world.ts        MemoryWorld：tools()、webUi()、三个工具的实现
ENV_PROMPT.md       注入给大肥鱼的环境提示词
assets/icon.svg     图标
```

## 安装

把这个文件夹放进 Coopanion 的扩展目录（`data\extensions\node_modules\`），在「世界」里启用即可。默认工作区写死在 `src/world.ts` 的 `DEFAULT_ROOT`，换了工作区改那一行，或者每次调用时传 `root`。

## 注意

- 只读：不写、不删、不移动任何文件。
- `SKIP_DIRS` 里的目录不扫（`node_modules`、`handoffs`、`_backup`、`扩展`、`drafts`），它们不是记忆内容。
