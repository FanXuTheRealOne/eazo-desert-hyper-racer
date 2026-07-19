# Eazo Desert Hyper Racer

基于 Eazo Creator 官方 Next.js 模板和 Three.js 的实时 3D 赛车体验。原项目的程序化车型、沙漠赛道、驾驶物理、镜头、Sculpt Lab 拆解系统与测试接口均保持不变，并补充了 Eazo 品牌入口、双语切换、用户控制的氛围声和移动端安全区适配。

## 技术栈

- Next.js 16、React 19、TypeScript、Tailwind CSS 4
- `@eazo/sdk`、EazoProvider、Eazo 国际化和用户同步
- Three.js 程序化建模与后处理，不依赖 GLB、FBX 或 OBJ
- Bun 依赖管理、测试和构建

## 本地运行

```bash
bun install
cp .env.example .env
bun run dev
```

在 `.env` 中配置 Creator 提供的 `NEXT_PUBLIC_EAZO_APP_ID`、`NEXT_PUBLIC_EAZO_API_BASE_URL` 和 `NEXT_PUBLIC_EAZO_CREATOR_ORIGIN`。页面加载后会以自动巡航启动；背景声音默认关闭，必须由用户手动开启。

生产检查：

```bash
bun run test
bun run lint
bun run build
```

## 操作

- `W` / `↑`：加速
- `S` / `↓`：制动
- `A D` / `← →`：转向
- `Space`：紧急制动
- `C`：切换追逐、赛道侧拍、车头、航拍镜头
- `R`：重置车辆
- `V`：进入/退出正交模型检视
- `X`：切换 Y2K、Endurance 50、Toyota 8 三种车型
- `B`：Toyota 8 进入/退出 Sculpt Lab 精密拆解模式
- `F`：进入/退出全屏
- `P`：暂停/继续
- 右侧按钮可切换自动巡航、镜头、模型检视和全屏
- 触屏或鼠标可在画布上拖拽控制方向与油门/制动

## 建模与效果

- 自定义截面放样 `BufferGeometry`：中央单座胶囊、酸绿色双侧桥、黑色腹板
- 双尾帆、前端 boomerang 分流翼、轮舱护盾与开放负空间
- 四个带轮毂/刹车盘/胎纹的真实轮组和外露双 A 臂
- 透明青蓝座舱、驾驶位、蜂窝进气格栅、程序化标识与青色发光缝
- 无尽赛道、门架、护栏、远山、速度线、路面薄雾、动态 FOV 和高速镜头震动
- 自动巡航与手动驾驶；最高速度约 425 km/h

## Toyota 8 Sculpt Lab

Toyota 8 是依据单张前左三分之四参考图制作的全代码程序化耐力赛车，不使用 GLB、FBX 或 OBJ。模型包含独立鼻壳、分流板、灯组、前后翼子板、侧箱、座舱盖、进气口、驾驶位、方向盘、发动机盖、背鳍、扩散器、尾翼及四个轮组。

Sculpt Lab 支持爆炸视图、语义零件树、点击选择、拖拽移动、隐藏、独立脱落及磁吸复位。安全件未复位时控制器会阻止直接恢复驾驶；界面的“REASSEMBLE ALL”可一键还原。

- 拖拽零件：移动已脱离组件
- 拖拽空白：环绕查看
- 滚轮：缩放
- `R`：拆解模式下一键复位
- `B`：复位安全件并返回驾驶

## 检视与测试入口

- `/?studio=1&view=side`
- `/?studio=1&view=front`
- `/?studio=1&view=rear`
- `/?studio=1&view=top`
- `/?studio=1&vehicle=toyota8&view=reference`：Toyota 8 参考匹配视角
- `/?vehicle=toyota8&lab=1`：直接进入 Toyota 8 Sculpt Lab
- `/?test=1`：关闭真实时间物理，只通过 `window.advanceTime(ms)` 固定步进
- `/?runtimeError=1`：一次性触发可恢复启动错误，用于检查错误页和重试流程

页面暴露：

- `window.render_game_to_text()`：返回当前车辆、镜头、特效和画布状态 JSON
- `window.advanceTime(ms)`：以固定 60Hz 推进物理
- `window.setStudioView(view)`：切换正交模型检视角度
- `window.enterSculptLab()` / `window.leaveSculptLab()`：进入或退出拆解模式
- `window.setSculptExplosion(amount)`：设置 `0..1` 的确定性爆炸比例
- `window.resetRace()`：重置驾驶状态

## Eazo 适配

- 保留官方模板的 `EazoProvider`、国际化初始化、用户同步和错误边界
- 顶部显示 Eazo SDK 官方 Creator handoff，并在产品 HUD 中显示 Eazo Edition 品牌
- Header、Footer、操作栏和 Sculpt Lab 同时使用 `100dvh` 与四边 `safe-area-inset-*`
- `design/interaction-map.json` 记录静态产品控件；Three.js 画布手势与动态生成的零件树由运行时和浏览器回归脚本验证
- `scripts/verify-racer.mjs` 覆盖桌面、手机竖屏和手机横屏的主要交互、控制区边界与非空 WebGL 画布
