# Lumina Studio — 项目交接说明

> 写给接手这个项目的 AI 助手。读完这一份就能上手，不必重新踩我踩过的坑。

---

## 一、项目在哪

```
/Users/zion/Documents/deepseek-harness/default-workspace/color4bg-studio
```

GitHub：`https://github.com/zionsgit/Lumina-Studio`（分支 `main`，当前 `v2.0.1`）

发布包：`release/Lumina-Studio-v2.0.1-mac-arm64.zip`、`release/Lumina Studio-2.0.1-win-x64-portable.zip`

### 它是什么

一个本地桌面应用（Electron + WebGL + WebCodecs），用来生成「环境光」类的动态循环背景，
并导出为无缝循环的 MP4 或单帧 PNG。

17 个生成器，其中：

- **14 个** 来自 `color4bg` 这个 npm 包（OGL 场景图，帧驱动）
- **2 个** 是我自己写的着色器（缎面 satin、光环 ring）
- **1 个**（日食 eclipse）移植自 GradFlow（MIT），改写过以支持精确循环

### 关键文件

| 文件 | 行数 | 作用 |
|---|---|---|
| `src/renderer/app.js` | 2733 | 主逻辑：生成器表、渲染调度、导出、撤销、UI 事件 |
| `src/renderer/style.css` | 1287 | 双主题 token + 全部样式 |
| `src/renderer/index.html` | 247 | 界面骨架 |
| `src/renderer/surface/engine.js` | 986 | 缎面/光环的 WebGL2 渲染器（HDR + bloom） |
| `src/renderer/surface/gradflow-presets.js` | 522 | GradFlow 的 GLSL 源码与 22 个预设 |
| `src/renderer/normalize.js` | — | 导出时的画布放大与预览锁定 |
| `electron/main.js` | 379 | 主进程、保存对话框、启动画面 |

### 构建与打包

```bash
# Node 在：
/Users/zion/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node

cd /Users/zion/Documents/deepseek-harness/default-workspace/color4bg-studio

# 1) 打包 renderer（改了 app.js 就必须重跑）
node node_modules/esbuild/bin/esbuild src/renderer/app.js \
  --bundle --format=iife --platform=browser --outfile=dist/renderer.js

# 2) macOS
node node_modules/electron-builder/cli.js --mac dir

# 3) Windows 绿色版（在 Mac 上也能打，但必须指定 win32 的 Electron）
node node_modules/electron-builder/cli.js --win --x64 -c.electronDist=electron-win-x64
```

⚠️ **`dist/renderer.js` 是必须的**，它被提交进了仓库，因为应用直接加载它。

---

## 二、我踩过的坑（按严重程度排序）

### 1. 循环的数学本质：先搞清楚这个，否则全是无用功

这是整个项目最核心的问题，我在这上面错了很多次。

**三种生成器，三种循环方式：**

| 类型 | 能否精确循环 | 处理方式 |
|---|---|---|
| 缎面 / 光环 | ✅ 天生周期 | 硬切即可，无需淡化 |
| 日食 eclipse | ✅ 改写后周期 | 用 `u_loopPhase` 整数谐波驱动，硬切 |
| 14 个 color4bg | ❌ 无周期 | 必须交叉淡化 |

**color4bg 那 14 个为什么不能循环**：它们的时间在 shader 内部用
`sin(t*0.9)`、`cos(t*0.7)` 这类**互不可约**的系数推进。想让它们同时回到原点，
需要 200π ≈ 628 秒的周期，不现实。

**日食怎么救的**：原版也是不可约系数（`t*0.7` / `t*0.5` / `t*0.35`），
我把它改成 `u_loopPhase * 2π` 的**整数谐波**（2 / 1 / 3 倍），视觉不变但能精确闭合。

**关键教训**：不要试图用「整数倍时钟」去凑循环。我试过让 `time` 走整数个 2π，
接缝依然是 39。必须逐个看 shader 里的时间项。

### 2. 交叉淡化必须「预渲染尾部」

淡化看似简单，但我第一版做错了：直接对第 N 帧取模，结果淡化的是**自己**，接缝反而更大。

正确做法：

```
Tail[k] = 内容在 t = duration + k/fps 的画面     ← 必须真的渲染未来
输出第 i 帧（i < fade）= Tail[i] 混合 当前帧（alpha = i/fade）
```

这就要求渲染器**不要在内部取模**。为此我加了 `freeRun` 开关，只在预渲染尾部时打开。

**另一个坑**：淡化位置。放在片尾是错的（末帧拉不回开头），必须放在**片头**。

### 3. 导出 PNG 抓的不是暂停帧

根因有两层：

**第一层**，`state.previewFrame` 在 `await` 之后读取，时钟已经走了。要在函数入口就冻结。

**第二层**，也是更隐蔽的：某些生成器（大色团、三角马赛克）的几何在**构造那一刻**
就按画布尺寸算好了：

```js
_size() { this.radius = this.canvasW / 4 }
```

导出时把画布从 268 放大到 3840，`radius` 就变了，构图完全不同。

**解法**：导出时**按预览尺寸渲染，最后再放大位图**。
另外 `growToOutput` 要扫描**所有** shader 属性（不只是 `planeShader`），
`_blobShader`、`_cubeShader` 这些也要跟。

### 4. 用错误的方法验证，导致我反复误报「已修复」

这是我最该反省的地方。

- 我在应用内部比较渲染结果，**从未真正解码过 MP4**，所以「循环正常」是假的
- 我用不同尺寸的图做平均差比较，把缩放误差当成了帧差
- 我只测了自己新写的日食，没测那 14 个原生生成器

**正确做法**：写一个 Objective-C + AVFoundation 的解码器，按帧号取像素。
我最后用的源码在 `/tmp/avdec.m` 和 `/tmp/avall.m`（如果还在），命令是
`clang -isysroot $(xcrun --show-sdk-path) -framework Foundation -framework AVFoundation
-framework AppKit -framework CoreMedia -o /tmp/avdec /tmp/avdec.m`。

判断标准：**接缝差 ≈ 相邻帧差**才算真无缝。

### 5. 环境光第一帧纯黑

渲染顺序错了：

```js
// 错的：主画面先渲染，采样的是上一帧的 RTT
render(scene);  if (isRenderTarget) render(rtt, target);

// 对的：先填 RTT，再画主画面
if (isRenderTarget) render(rtt, target);  render(scene);
```

### 6. 撤销/重做：手工埋点必然遗漏

我一开始在十几个地方手工调用 `pushHistory()`，结果你每提一个新操作，我就漏一个。

**正确架构**：全局捕获阶段监听 `pointerdown` / `keydown` / `focus` / `change`，
自动快照。这样新增控件自动被覆盖。

**特别注意 `<select>`**：它的值在 `change` 触发时**已经变了**，
直接快照记录的是新值，undo 等于没动。要在 `pointerdown`/`focus` 时先存一份
「编辑前快照」，`change` 时提交它。

### 7. 打包白名单会漏新文件

`package.json` 的 `build.files` 是逐条列举的。我加了个 logo，图片没进包，
界面上是个破图图标——我一开始还以为是图片损坏。

**已经修复**：加了 `src/renderer/*.png` 和 `src/renderer/thumbs/*` 通配。
**以后加任何资源，先检查这个列表。**

### 8. 在 Mac 上打 Windows 包

```
⨯ ENOENT: release/win-unpacked/electron.exe
```

因为 `electronDist` 指向的是 macOS 版 Electron，里面根本没有 `.exe`。

**解法**：解压 win32 版 Electron 到 `electron-win-x64/`，构建时用
`-c.electronDist=electron-win-x64`。绿色版（zip）不需要 wine。

### 9. 色彩：蓝色 UI 配暖色作品会打架

你的作品是暖红橙色系，而界面原来是蓝色。这不是审美偏好，是**冷暖对撞**。

现在全站无彩色（灰阶 + 橙色单一强调色），彩色只出现在作品本身。

### 10. `ELECTRON_RUN_AS_NODE=1`

这个环境变量会让 Electron 秒退、退出码 0，看起来像应用坏了。
调试时用 `env -u ELECTRON_RUN_AS_NODE`。

---

## 三、用户明确定下的规则，别改

1. **不要噪点**。要「如丝绸般丝滑」，参考图里的噪点只是像素低，不是需求
2. **左右两侧必须渐消为纯黑**，主体只在中间一段
3. **循环必须精确**，接缝不许有任何跳变
4. **日食 / 光环固定导出一个完整循环**，不让用户调时间
5. **不要任何彩色强调**，界面灰阶
6. **版本号规则**：小版本号不超过 10，下一个大版本可以写 3.0.0
7. **每次改完必须把文件发给用户**（截图或安装包），不然他看不到

## 四、当前状态

- 版本 `2.0.1`
- 17 个生成器全部正常，0 报错
- PNG 导出实测为暂停帧（17/17）
- 撤销/重做覆盖 slider / number / select / color / 生成器切换
- 双主题（跟随系统 / 浅色 / 深色）
- macOS + Windows 绿色版均已构建并发布

## 五、建议的下一步

1. 在真机 Windows 上跑一遍（我没法测）
2. `app.js` 已经 2733 行，适合拆分成 generator / export / history 几个模块
3. 导出时的 `renderExportFrame` 路径有三份分支（bg / surface / gradflow），可以合并
4. 如果还要加生成器，先想清楚它属于哪一类循环（见坑 1），别事后补救
