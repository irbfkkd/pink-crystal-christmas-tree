# Pink Crystal Christmas Tree (`noel.js`)

[English](./README.en.md)

纯代码实现的 3D 粉色水晶圣诞树动画（Three.js + 自定义 GLSL Shader + UnrealBloom 后期）。**零图片、零视频素材、零构建步骤**，Fork 后开启 GitHub Pages 即可生成专属在线圣诞贺卡链接。

![Preview](./docs/preview.png)

## 镜头一览

![Storyboard](./docs/storyboard.png)

| 时间 | 代码阶段 | 画面效果 |
|---|---|---|
| `00.0s – 01.9s` | `crossGate(t)` | 穿越三层倾斜粉色水晶星门，中心菱形晶核闪耀 |
| `01.9s – 03.6s` | `openGift(t)` | 粉紫星云漩涡隧道、波浪冲击波、3D 水晶礼盒开盖 |
| `03.6s – 07.4s` | `formTree(t)` / `unwrapGift(t)` | 粒子与冰晶针叶旋转聚合成树，礼盒化作星尘消散 |
| `07.4s – 08.8s` | `chargeIce(t)` | 汇聚光丝与白热化蓄力炫光 |
| `08.8s – 11.4s` | `scatter(t)` | 双层冲击波环爆开，大块粉色菱形碎晶飞向镜头 |
| `11.4s – 14.0s` | `gather(t)` | 逆流光束牵引，碎晶旋转重组为完整圣诞树 |
| `14.0s – 16.3s` | `windRibbon(t)` / `lightHeart(t)` | 发光星尘光带螺旋缠绕至树顶，点燃立体粒子爱心 |
| `16.3s – 21.5s+` | `writeWish(t)` / `pulseHeart(t)` | 手写体祝福语落笔成句，定格在树顶持续心跳脉动 |

## 一键部署到 GitHub Pages（零构建）

1. 点击右上角 **Fork** 将本仓库复刻到你的 GitHub 账号下。
2. 进入仓库 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**。
3. 推送任意改动（或在 **Actions** 中手动触发 `Deploy to GitHub Pages`），稍等片刻即可获得在线访问链接。

## 自定义祝福语（两种方式）

### 方式一：通过 URL 参数直接分享（无需改代码）

在你的在线链接后面加上参数即可定制送给不同人的专属链接：

```text
https://<你的用户名>.github.io/pink-crystal-christmas-tree/?title=Merry%20Christmas&msg=愿你牵挂的人，这个冬天都好。|替他们许愿的时候，|记得给自己也留一个。&en=May%20this%20winter%20be%20kind%20to%20you,%20too.
```

支持的 URL 参数：

| 参数 | 说明 | 示例 |
|---|---|---|
| `title` | 手写体主标题 | `?title=Merry%20Christmas` |
| `msg` | 中文祝福语，用 `\|` 分行 | `?msg=圣诞快乐\|平安喜乐` |
| `en` | 底部英文斜体副标题 | `?en=Best%20wishes%20to%20you.` |
| `loop` | 设为 `1` 时播完自动循环（默认停在心跳画面） | `?loop=1` |
| `code` | 设为 `0` 可隐藏左上角 `noel.js` 面板 | `?code=0` |
| `quality` | 粒子档位：`low` / `medium` / `high` | `?quality=low` |
| `t` | 定格到指定秒数（便于截图调试） | `?t=20.5` |
| `record` | 设为 `1` 自动录制 22 秒 WebM 视频并下载 | `?record=1` |

### 方式二：修改配置文件

直接编辑 [`src/config.js`](./src/config.js) 中的 `wish`、配色或默认参数即可。

## 本地运行

由于使用了原生 ES Modules，请在项目根目录启动任意静态服务器后访问：

```bash
# 任选其一
npx serve .
# 或
python -m http.server 8080
```

然后浏览器打开 `http://localhost:8080`。

## 项目结构

```text
pink-crystal-christmas-tree/
├─ index.html                     # 页面入口（importmap 引入 Three.js）
├─ style.css                      # 样式、字体与移动端竖屏适配
├─ src/
│  ├─ config.js                   # 全局配置与 URL 参数解析
│  ├─ timeline.js                 # 确定性时间轴、缓动函数与 11 个代码阶段
│  ├─ main.js                     # 渲染器、UnrealBloom 后期、镜头运镜与主循环
│  ├─ utils/textures.js           # 纯代码 Canvas 粒子/光斑贴图与水晶几何体
│  ├─ scenes/
│  │  ├─ sky.js                   # 暗紫极光 Shader、星空与飘雪
│  │  ├─ portal.js                # 穿越星门（三层水晶环 + 中心菱形晶核）
│  │  ├─ vortex.js                # 星云漩涡隧道、波浪冲击波与 3D 礼盒
│  │  ├─ tree.js                  # 圣诞树粒子云、水晶针叶、蓄力、炸裂与重组
│  │  ├─ ribbon.js                # 螺旋发光光带与星尘尾迹
│  │  └─ heart.js                 # 树顶粒子爱心与双搏心跳动画
│  └─ ui/
│     ├─ codePanel.js             # 左上角 noel.js 代码打字机面板
│     └─ wishText.js              # 右侧祝福语逐字呈现
├─ docs/                          # README 预览图
├─ .github/workflows/pages.yml    # GitHub Pages 自动部署工作流
└─ LICENSE                        # MIT 开源协议
```

## License

[MIT](./LICENSE)
