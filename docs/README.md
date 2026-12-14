# Shooter 设计文档

这里按 **游戏设计（Game Design）** 与 **UI 设计（UI Design）** 两部分整理项目的设计意图、当前规则和实现约定；另设 **用户记录** 目录，只记录用户提出的游戏设计与数值设计要点；**调研** 目录存放外部参考，不代表本项目实现。

> 文档校准时间：2026-12-05，对应 `package.json` 的 `0.3.47` 代码状态。
> 文档描述的是当前实现，不代替代码；数值以源码为准，设计意图以本文为准。

## 文档地图

| 分类 | 文档 | 内容 |
| --- | --- | --- |
| 游戏设计 | [总览](game-design/README.md) | 一句话定位、设计支柱、三种模式、单局流程、术语表 |
| 游戏设计 | [战斗规则](game-design/combat.md) | 玩家属性、移动、自动索敌、闪避、伤害、暴击、连杀、计分、镜头 |
| 游戏设计 | [武器](game-design/weapons.md) | 双武器槽、副武器浮游炮、24 把主武器数据与机制 |
| 游戏设计 | [敌人与 BOSS](game-design/enemies.md) | 10 种杂兵、行为循环、出场节奏、压制核心 |
| 游戏设计 | [地牢与流程](game-design/dungeon.md) | 7×3 地图、房间、清房奖励、商店、楼层、测试房、BOSS 房 |
| 游戏设计 | [装甲与模块](game-design/builds.md) | 4 件装甲、9 个模块、配装思路与限制 |
| UI 设计 | [总览与原则](ui-design/README.md) | UI 目标、信息层级、界面清单、状态矩阵 |
| UI 设计 | [布局与层级](ui-design/layout.md) | 画布、HUD、触摸层、弹层的 z-index 与安全区 |
| UI 设计 | [战斗 HUD](ui-design/hud.md) | 左中右三栏、每条信息、小地图、BOSS 血条、状态颜色 |
| UI 设计 | [界面与流程](ui-design/screens.md) | 主界面、测试房设置、暂停、结算、横屏提示、房间横幅 |
| UI 设计 | [操作与触控](ui-design/controls.md) | 键盘、手柄、触屏键位；输入优先级与焦点规则 |
| UI 设计 | [视觉风格](ui-design/visual-style.md) | 色板、字体、几何语言、动效、可访问性 |
| UI 设计 | [响应式与适配](ui-design/responsive.md) | 镜头缩放、断点、安全区、横屏、全屏、设备检测 |
| 用户记录 | [用户记录](user-notes/README.md) | 只记游戏设计与数值设计要求，不含 UI 与项目维护 |
| 调研 | [元气骑士数值调研](research/soul-knight-numerics.md) | 外部参考：武器、小怪、首领面板与比例，不是当前实现 |
| 调研 | [TTK 速查](research/ttk.md) | 本作与元气骑士的击杀秒数对照 |

## 阅读路径

- 想改玩法数值：先看 [战斗规则](game-design/combat.md) 和 [武器](game-design/weapons.md)，再改 `src/game/weapons.ts`、`src/game/core/config.ts`。
- 想加敌人：看 [敌人与 BOSS](game-design/enemies.md) 的出场表与攻击模板，再改 `src/game/core/enemyDefs.ts`、`src/game/systems/rooms.ts`。
- 想调界面：看 [战斗 HUD](ui-design/hud.md) 与 [视觉风格](ui-design/visual-style.md)，再改 `src/components/` 和 `src/styles.css`。
- 想做移动端适配：先看 [响应式与适配](ui-design/responsive.md)。
- 想核对某个玩法或数值要求：看 [用户记录](user-notes/README.md)。

## 事实来源

| 主题 | 主文件 |
| --- | --- |
| 玩家、闪避、瞄准、武器槽 | `src/game/systems/player.ts` |
| 武器数值与特性 | `src/game/weapons.ts` |
| 装甲 | `src/game/armors.ts` |
| 模块与暴击 | `src/game/modules.ts` |
| 敌人属性与行为 | `src/game/core/enemyDefs.ts`、`src/game/systems/enemies.ts` |
| 地牢房间、门、坐标 | `src/game/core/dungeon.ts` |
| 全局数值、镜头、奖励 | `src/game/core/config.ts` |
| 清房、商店、楼层、测试房、BOSS | `src/game/systems/rooms.ts`、`shop.ts`、`boss.ts` |
| HUD 数据 | `src/game/systems/hud.ts`、`src/game/types.ts` |
| HUD 结构与界面 | `src/components/` |
| 布局、响应式、视觉 | `src/styles.css` |
| 流程与热键 | `src/App.tsx` |

## 维护约定

1. **一次逻辑改动，同步一处文档**：玩法改动更新 `game-design/` 对应页面，界面改动更新 `ui-design/` 对应页面。
2. **文档只记稳定结论**：具体数值可以写在文档里方便查阅，但必须与源码一致；调参后先改源码，再核对文档。
3. **与 README 分工**：根目录 `README.md` 保留启动方式、键位速查和完整功能清单；本目录负责把功能按设计主题重新组织。两者冲突时以源码和本目录的当前规则为准，并尽快修正 README。
4. **不复制大段实现细节**：需要算法时给出规则与数值，并指向源码位置，避免文档变成第二份代码。
5. **用户记录随最新要求更新**：`user-notes/` 只记游戏设计与数值设计要点，不逐字抄写，不写解释或执行说明，也不记 UI、项目维护等内容；后续要求改变旧要求时，对应修改或删除旧条目，不保留过时内容。
