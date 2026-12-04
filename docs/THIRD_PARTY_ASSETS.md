# Third-party character assets

Blue Whale uses five original transparent VP9-alpha WebM clips from **PC2005-cloud / dsh-pet 0.4.9**. The videos are unchanged. Display crops transparent outer margins and preserves the original proportions.

- Upstream repository: <https://github.com/PC2005-cloud/dsh-pet>
- Upstream package: <https://registry.npmjs.org/dsh-pet/-/dsh-pet-0.4.9.tgz>
- Upstream animation / compatibility code: `src/client/pet/animation/animation.ts`, `src/client/pet/animation/media.ts`.

The plugin uses the character assets only. It does not copy upstream account, balance, weather, chat, or desktop-control features.

| Local file    | Original upstream filename | SHA-256                                                          |
| ------------- | -------------------------- | ---------------------------------------------------------------- |
| idle.webm     | 待机呼吸休闲.webm          | deb965d05a85dacf5ff4a20faa757846f0d11679598c3ec578a5571487660395 |
| thinking.webm | 工作状态-思考冒泡.webm     | b4a36cfa28ea5d7089e362a01972c6e880297c6dcd0d39f1994efd889a3c1be5 |
| working.webm  | 工作状态-忙碌点按.webm     | b5d702e0c04adb7b255ac702001c24da36c8bf95efc891f693f4976986ab2435 |
| alert.webm    | 工作状态-垂头叹气冒汗.webm | ab00c844e62221905574b4c070e0d7b6fa14fb2afa1064c27a160f10e25f7196 |
| happy.webm    | 点击回应-开心跃动.webm     | 86dcb0c3dd7b651de9c107e927d57a5c4224599101706dbdcc782fa48bcd0ad7 |

Three transparent PNG poses were extracted from those clips without redrawing: `happy-pose.png` at 4.8 seconds of `happy.webm`, `alert-pose.png` at 2.6 seconds of `alert.webm`, and `thinking-pose.png` at 5.5 seconds of `thinking.webm`. Exact provenance and hashes are recorded in [`src/mascot/sources.json`](../src/mascot/sources.json).

## License scope

The upstream package README states:

> 许可：代码 MIT；素材禁止商用；二创在公开渠道须署名（同上链接）。

English translation: **Code is MIT; assets may not be used commercially; public derivative works must credit the upstream project linked above.**

The plugin's MIT code license does not cover these videos or PNG poses. Preserve upstream attribution and terms when redistributing them. The combined asset-bearing distribution retains the noncommercial restriction; do not describe the artwork as MIT-licensed.

Original clips and poses are included in source. The runtime bundle and standalone preview embed the same assets as data URLs.

## Rendering

Videos decode locally and their transparent frames are drawn to Canvas. The previous frame remains visible until a replacement clip is ready. Disconnection, hidden pages, and reduced-motion preferences pause automatic playback.

VP9-alpha targets Chromium, Edge, Electron, and Firefox. No Safari-specific HEVC-alpha MOV assets are supplied.

Earlier widget layout reference: [MeteorNOX / DeepSeek-Balance-Whale-Widget](https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget). The current character artwork comes directly from dsh-pet.
