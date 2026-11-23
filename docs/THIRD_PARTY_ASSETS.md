# 原版肥鱼动画来源

本版采用 **PC2005-cloud / dsh-pet 0.4.9** 发行包中的透明 VP9-alpha WebM 视频。它们是原项目发布的角色动画，未重新绘制、生成或改动画面；显示时裁去外围透明留白，保持原始比例。

- 源码与运行效果：<https://github.com/PC2005-cloud/dsh-pet>
- 上游发行包：<https://registry.npmjs.org/dsh-pet/-/dsh-pet-0.4.9.tgz>
- 上游渲染逻辑：`src/client/pet/animation/animation.ts`（视频换源与播放），`src/client/pet/animation/media.ts`（VP9-alpha 兼容性）。
- 本插件只使用角色动画，未复制上游的账户、余额、天气、聊天、桌面控制等业务功能。

| 本地文件      | 上游文件                   | SHA-256                                                          |
| ------------- | -------------------------- | ---------------------------------------------------------------- |
| idle.webm     | 待机呼吸休闲.webm          | deb965d05a85dacf5ff4a20faa757846f0d11679598c3ec578a5571487660395 |
| thinking.webm | 工作状态-思考冒泡.webm     | b4a36cfa28ea5d7089e362a01972c6e880297c6dcd0d39f1994efd889a3c1be5 |
| working.webm  | 工作状态-忙碌点按.webm     | b5d702e0c04adb7b255ac702001c24da36c8bf95efc891f693f4976986ab2435 |
| alert.webm    | 工作状态-垂头叹气冒汗.webm | ab00c844e62221905574b4c070e0d7b6fa14fb2afa1064c27a160f10e25f7196 |
| happy.webm    | 点击回应-开心跃动.webm     | 86dcb0c3dd7b651de9c107e927d57a5c4224599101706dbdcc782fa48bcd0ad7 |

圆环的开心、难过、疑惑静帧分别取自 happy.webm 的 4.8 秒、alert.webm 的 2.6 秒和 thinking.webm 的 5.5 秒，经 VP9-alpha 解码为透明 PNG，未重新绘制。精确来源和 SHA-256 见 `src/mascot/sources.json`；静帧沿用上游素材许可。

## 许可范围

上游发行包 README 原文：

> 许可：代码 MIT；素材禁止商用；二创在公开渠道须署名（同上链接）。

本插件代码的 MIT 许可不覆盖上述视频和静帧。本次交付保留原作者署名和素材条款；原版素材仅按其原有非商业范围使用。安装包中素材作为 data URL 嵌入客户端，源码包保留以上五个原视频，字节与上游文件一致。

## 渲染

视频在本机解码，再将带透明通道的原始帧绘制到 Canvas。这样保留原版美术细节，也避免部分截图环境遗漏视频合成层。切换状态时保留旧帧直到新片段可解码；断线、隐藏页面或用户偏好减少动画时暂停播放。

上游 WebM 透明通道面向 Chromium、Edge、Electron 与 Firefox；本版没有重新制作 Safari 所需的 HEVC-alpha MOV 素材。
