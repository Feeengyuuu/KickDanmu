# KickDanmu 隐私说明 / Privacy Policy

最后更新 / Last updated: 2026-11-29

## 中文

KickDanmu 不收集、不存储、不出售、也不分享任何用户数据。

- 不需要账号或登录。
- 没有统计、追踪、广告或第三方服务代码。
- 你的设置（弹幕样式、屏蔽词）只保存在浏览器本地，存在对应网站（kick.com、youtube.com、twitch.tv）的 localStorage 里，不会离开你的电脑。
- 扩展只在 kick.com、www.youtube.com、www.twitch.tv 上运行，读取页面上已经显示的聊天来生成弹幕。
- 在 Kick 上，回放页面以及页面没有聊天列表时，扩展会向 Kick 自己的公开接口（kick.com、web.kick.com）请求频道信息和聊天记录。弹幕里的表情图片从 Kick 的图片服务器（files.kick.com）加载。这些请求和 Kick 网页自身发出的请求相同，不包含任何额外的个人信息。
- 「屏蔽 Kick 视频广告」开启时（默认开启，可在设置面板关闭），扩展会修改 Kick 网页自己发往 web.kick.com 的播放请求：把其中「广告组件是否已加载」改为未加载，并去掉广告用的一次性标识。它不会增加请求，也不会读取或发送任何其他数据。

有问题请到 https://github.com/Feeengyuuu/KickDanmu/issues 反馈。

## English

KickDanmu does not collect, store, sell, or share any user data.

- No account or sign-in.
- No analytics, tracking, ads, or third-party services.
- Your settings (danmaku style, block rules) are stored only in your browser, in the localStorage of the site they apply to (kick.com, youtube.com, twitch.tv). They never leave your computer.
- The extension runs only on kick.com, www.youtube.com and www.twitch.tv, and reads the chat already shown on the page to draw danmaku.
- On Kick, for VODs and when the page has no chat list, it requests channel info and chat history from Kick's own public endpoints (kick.com, web.kick.com), and emote images load from Kick's image server (files.kick.com). These are the same requests Kick's web page makes and carry no extra personal information.
- While "Block Kick video ads" is on (the default; it can be switched off in the settings panel), the extension edits the playback request that Kick's own page sends to web.kick.com: it marks the ad components as not loaded and removes the one-time ad identifier. It adds no requests and reads or sends no other data.

Questions: https://github.com/Feeengyuuu/KickDanmu/issues
