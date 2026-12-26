雀境麻将 · GitHub Pages（iPhone / 安卓 PWA）部署说明
==============================================

这个文件夹就是可以上传到 GitHub Pages 的完整网站（只需要这个文件夹里的内容，不是整个工程）。

一、在 GitHub 上创建仓库并上传（网页版，不需要装 git）
1. 登录 github.com → 右上角 + → New repository。
2. Repository name：例如 quejing-mahjong；选 Public（免费账号的 Pages 需要公开仓库）；不要勾选 README/.gitignore；Create repository。
3. 在新仓库页面点 “uploading an existing file”（或 Add file → Upload files）。
4. 打开本文件夹，把里面的 **所有文件和文件夹**（index.html、css、js、icons、manifest.webmanifest、sw.js、.nojekyll）一起拖进上传框。
   - 如果浏览器不支持拖文件夹：装 GitHub Desktop（免费）→ Add Local Repository / 或把本文件夹用 GitHub Desktop 添加后 Publish；也可以装 Git 后 git init / add / commit / push。
5. 等文件上传完 → 下方 Commit changes（可以留默认信息）。
6. 仓库 Settings → Pages → Build and deployment：
   - Source 选 “Deploy from a branch”
   - Branch 选 “main”，目录选 “/(root)” → Save。
7. 等 1–3 分钟；Pages 页面会显示网址：
   https://<你的GitHub用户名>.github.io/<仓库名>/
   （例如 https://yourname.github.io/quejing-mahjong/）

二、手机上“装”到桌面（PWA）
- iPhone：Safari 打开上面的 https 网址 → 底部 Share（分享）→ Add to Home Screen（添加到主屏幕）→ 桌面出现「雀境麻将」图标，点开全屏。
- 安卓：Chrome 打开网址 → 菜单 → 安装应用 / 添加到主屏幕。
- 第一次联网打开后，Service Worker 会缓存页面（sw.js），之后可离线打开。
- 请用横屏：页面就是电脑端同款的横屏布局（牌局分析 / 播放条 / 实时解说 / 全部功能）。

三、备注
- index.html 必须和 css、js、icons、manifest.webmanifest、sw.js 保持相对位置一起上传；不能只传 index.html。
- 若改了项目，请重新生成这个文件夹（项目根：python tools/auto-sync/build_dist.py + 复制单文件等），保持全部文件最新。
- .nojekyll 用于关闭 Jekyll 处理，保留它，避免以 _ 开头的文件被过滤（本项目没有，但留着无妨）。
- 自定义域名不是必须的；github.io 子域名免费且自动 HTTPS。
