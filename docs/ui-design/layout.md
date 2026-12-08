# UI 设计 · 布局与层级

## 根布局

```text
<div class="app">                  固定全屏，overflow: hidden
  <canvas class="game-canvas">     世界、实体、弹道、特效
  <div class="vignette-overlay">   暗角
  <div class="scanline-overlay">   扫描线
  <Hud>                            顶部三栏
  <WeaponSwitch>                   左侧中部（桌面）
  <TouchControls>                  左右下角（触屏）
  <Overlay>                        主界面 / 暂停 / 结算 / 设置 / 局内装备
  <RotateOverlay>                  竖屏提示
</div>
```

- `html / body / #root / .app` 都是 `100%` 宽高；`body` 禁止滚动、回弹、选中和系统触摸手势。
- 画布绝对定位铺满；窗口尺寸变化由 `ResizeObserver` 同步内部分辨率与镜头。
- 弹层是画布上的独立层，打开时游戏仍保留最后一帧，不会闪白。

## 层级（z-index）

| z | 层 | 位置 | 说明 |
| --- | --- | --- | --- |
| 0 | 画布 | 全屏 | 游戏世界 |
| 2 | `.vignette-overlay` | 全屏 | 静态暗角，不吃事件 |
| 3 | `.scanline-overlay` | 全屏 | 扫描线纹理，不吃事件 |
| 10 | `.hud` | 顶部 | 左中右三栏，整体不吃事件 |
| 10 | `.boss-hud` | 顶部中央下方 | BOSS 血条，不吃事件 |
| 14 | `.weapon-switch` | 左侧中部 | 桌面换枪面板，可点 |
| 20 | `.touch-ui` | 全屏 | 触屏摇杆 / FIRE / 闪避 / 换枪 |
| 30 | `.overlay` | 全屏 | 通用弹层基类；当前菜单用 40、模态用 50 覆盖 |
| 40 | `.menu-overlay` | 全屏 | 主界面 |
| 50 | `.modal-overlay` | 全屏 | 模态框（暂停 / 结算 / 测试房设置 / 局内装备） |
| 100 | `.rotate-overlay` | 全屏 | 竖屏提示，最高优先级 |

规则：

- 层级越靠上，越接近「必须处理」的流程；横屏提示可以盖住暂停与结算。
- 触摸层在弹层之下，弹层打开时不会误触摇杆。
- HUD 与 BOSS 血条只读；声音 / 暂停按钮单独恢复 `pointer-events`。

## 顶部 HUD 网格

```css
grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
gap: 12px;
padding: 14px + safe-top, 18px + safe-right, 0, 18px + safe-left;
```

- **左栏**：从左上角开始，按 `HULL → ARMOR/SHIELD → MODULE → SCORE → WEAPON → INTERACT` 纵向排列，行距 9px。
- **中栏**：模式徽章（FLOOR / TEST / BOSS），水平居中。
- **右栏**：右对齐的工具列：声音 / 暂停 → FPS → 小地图，间距 6px。
- 三栏都允许收缩，`minmax(0, 1fr)` 防止长武器名把中栏挤走。
- 窄屏（≤820px）把顶部 padding 收到 10px / 11px，栏间距 8px，左栏行距 7px。

## 关键组件位置

| 组件 | 位置 | 尺寸 |
| --- | --- | --- |
| HUD 左栏 | 左上，距顶 14px，距左 18px | 随内容，最大宽 1fr |
| 模式徽章 | 顶部中央 | 最小 92px，padding 6/16 |
| 工具列 | 右上，距顶 14px，距右 18px | 两个 38px 方钮 |
| FPS | 工具列下方 | 内边距 3/7 |
| 小地图 | FPS 下方 | 90×38（7×3 格，12px 格 + 1px 缝） |
| BOSS 血条 | 距顶 82px，水平居中 | `min(460px, 68vw)` |
| 武器面板 | 左侧中部，距左 14px | 最小 84px |
| 摇杆 | 左 16.7%，底 19.5%（中心锚点） | `min(24.6vh, 23vw)` |
| FIRE | 右 26.1%，底 23.4%（中心锚点） | 与摇杆同尺寸 |
| 换枪 | FIRE 左侧 | FIRE 的 65% |
| 主动模块 | FIRE 正上方 | FIRE 的 65% |
| 闪避 | FIRE 右侧 | FIRE 的 68% |

## 安全区

所有贴边元素都把 `env(safe-area-inset-*)` 加进定位：

- HUD / 武器面板 / 摇杆 / FIRE 用 `--safe-top / right / bottom / left`。
- 弹层的内边距同时加四边安全区，避免刘海、圆角和手势条遮挡。
- 横屏游戏主要受左右刘海影响；竖屏提示层也保留安全区，防止文字被圆角切掉。

## 弹层布局

| 弹层 | 宽度 | 对齐 | 滚动 |
| --- | --- | --- | --- |
| 主界面 `.menu-panel` | `min(1140px, 100%)` | 垂直居中 | 面板内部不滚，整层可滚 |
| 测试房设置 `.setup-panel` | `min(760px, 100%)` | 顶部对齐 | 整层纵向滚动 |
| 局内装备 `.setup-panel` | `min(760px, 100%)` | 顶部对齐 | 整层纵向滚动 |
| 暂停 / 结算 `.modal-panel` | `min(520px, 100%)` | 垂直居中 | 整层纵向滚动 |
| 横屏提示 `.rotate-panel` | 内容宽 | 居中 | 不滚动 |

- `.overlay` 负责滚动：`overflow-y: auto; overscroll-behavior: contain; touch-action: pan-y;`。
- 设置页在矮屏（高度 ≤620px）会进一步压缩间距、隐藏说明文字，保证「开始」按钮可见。
- 主界面在宽度 ≤820px 时从两栏（文案 + 操作卡）变为单栏；高度 ≤620px 时隐藏大段说明与功能标签。

## 中心留白

- 画布中心 50% 区域没有常驻 DOM 元素；BOSS 血条只占顶部。
- 触屏的摇杆和 FIRE 在左右下角，中心仍可看到敌人与弹幕。
- 房间横幅、BOSS DOWN 等提示由画布绘制，出现在画面中上部，停留 1.9~2.7 秒后自动消失。

## 指针与焦点

- HUD、暗角、扫描线、BOSS 血条：`pointer-events: none`。
- 声音 / 暂停、换枪、触屏按钮：单个控件恢复 `pointer-events: auto`。
- 游戏按钮统一 `tabIndex={-1}` 并移除 focus ring：这是游戏，不是表单；键盘操作走全局热键。
- 设置页与局内装备的芯片保留 `tabIndex={0}` 与 `aria-pressed`，方便键盘 / 读屏在模态内选择。
- 没有鼠标锁定、没有自定义鼠标指针、没有 hover 才能触发的功能。

## 相关文档

- [战斗 HUD](hud.md)
- [操作与触控](controls.md)
- [响应式与适配](responsive.md)
- [视觉风格](visual-style.md)
