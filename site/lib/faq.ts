export type Faq = { q: string; a: string };

export const FAQS_EN: Faq[] = [
  {
    q: "How much does Ornata cost?",
    a: "Ornata is free to download and use — no account, no subscription. The macOS build is signed with an Apple Developer ID certificate and notarized by Apple.",
  },
  {
    q: "Is Ornata open source?",
    a: "Yes. The source is on GitHub (github.com/08820048/ornata) under the MIT License: you can read it, build it yourself, and send fixes. The name and icon are kept for the official app, so a fork you publish needs its own.",
  },
  {
    q: "Where are my notes stored?",
    a: "On your computer, as plain Markdown files in a folder you choose. The core editor needs no account or proprietary database, and you can open the folder in Finder or File Explorer at any time.",
  },
  {
    q: "Does Ornata collect any data?",
    a: "Nothing from your notes, ever, and no account. The app sends anonymous usage statistics once a day: how often each feature and agent tool was used, which settings are chosen (a palette, the language, the agent access level), the app version, the system and the country. No note text, titles, paths or ids are in them. Switch them off in Settings › General, or set DO_NOT_TRACK=1. Otherwise it only loads remote images your notes point to, uploads images if you set that up, and checks for updates. Our download server counts installers and update checks the same way: a one-day hash of the network address counts a device once a day and cannot be followed from one day to the next, and IP addresses are not stored.",
  },
  {
    q: "Is there sync?",
    a: "Not built in yet. Because notes are just files in a folder, you can sync them today with iCloud Drive, Dropbox, or git. Native sync is on the roadmap.",
  },
  {
    q: "Does it work with Obsidian?",
    a: "Yes. Ornata uses the same plain-Markdown vault with real folders, and preserves frontmatter from other tools. Point Ornata and Obsidian at the same folder and both just work. To move your notes over instead, ⌘K → “Import from another app…” copies an Obsidian vault (or a Logseq graph, iA Writer or any Markdown folder) into a new folder, with wiki links, embeds and images converted; the original vault is not changed.",
  },
  {
    q: "Is there a graph view?",
    a: "Yes. The link graph opens as a tab beside your notes: folders form soft colored regions, hovering a note traces its links and their direction, and you can search, drag, and zoom. Any note can also show its own local graph beneath the text.",
  },
  {
    q: "Can I view two notes side by side?",
    a: "Yes. ⌘-click a link, press ⌘↵ on a result in the command palette, or choose Open to the side from a tab or a file's menu. You can have up to four panes, each with its own header and history arrows. Drag a divider to resize, or close a pane when you're done.",
  },
  {
    q: "Does Ornata have projects or a task board?",
    a: "Yes. The Tasks tab shows every task line in your notes, as a list or on a board with Todo, In progress, Done and Canceled columns; mark a folder as a project to see its tasks on their own. Statuses, priority, due dates and tags are written on the line itself, so nothing is stored outside your Markdown. Agents with read & write access can claim a task and finish it; the card shows which agent did, and its badge opens what the agent changed.",
  },
  {
    q: "Can I export my notes?",
    a: "They're already Markdown files, so there's nothing to export to keep them. To share, export a note as a PDF — with a bookmark outline built from its headings, plus your choice of paper size and margins — or as standalone HTML. Each export offers Show in Finder when it's done.",
  },
  {
    q: "Is the macOS download signed?",
    a: "Yes. Production downloads are signed with an Apple Developer ID certificate, notarized by Apple, and distributed through Ornata’s signed update feed.",
  },
  {
    q: "Is there a Windows version?",
    a: "Yes — a 64-bit installer for Windows 10 and later, with the same plain-Markdown vaults and the same update feed. It is newer than the Mac app, so expect rougher edges, and the installer is not yet code-signed: Windows SmartScreen may warn on first run (choose More info, then Run anyway). On Windows, Ctrl takes the place of ⌘, and PDF export goes through the system print dialog. Linux is not available yet.",
  },
  {
    q: "Can I use Claude Code, Codex, or Cursor with my notes?",
    a: "Yes. Ornata speaks MCP. Open MCP Settings from the plug in the status bar, press Connect, and add it to your agent with the one line shown there — it includes the access token the server requires. Agents that only run commands can start ornata mcp instead, which works even when Ornata is closed. The same tools are available in a terminal as ornata search, ornata journal add, ornata tasks, and more.",
  },
  {
    q: "What can an outside agent do to my notes?",
    a: "Only what you allow, per vault, in Settings: off, read only (the default), read & write, or full access. Read only lists, reads, and searches. Read & write can also create, edit, append, and tick tasks, and every edit keeps the previous version in the note's history. Full access adds rename, move, and delete, and deleted notes go to the Trash. It is set only in Ornata — an agent's own configuration can only lower it — and the server only listens on your computer’s localhost and requires an access token. An agent that can also run shell commands has your file access anyway, so give those the level you'd trust them with.",
  },
  {
    q: "How do updates work?",
    a: "Ornata automatically checks its signed update feed. When a release is available, you can download it with visible progress and restart to install it. The macOS build is Developer ID signed and notarized by Apple.",
  },
  {
    q: "What if I lose my notes or delete them by mistake?",
    a: "Deleted notes go to the system Trash, and every note keeps a history of earlier versions. For a copy that survives losing the folder itself, turn on Backup in Settings › Vault: Ornata saves a dated zip of your notes and images to a folder you choose, such as one inside iCloud Drive or Dropbox, about once a day, and keeps recent ones plus a few older ones. To restore, unzip a backup.",
  },
  {
    q: "Does Ornata have a dark mode and themes?",
    a: "Yes. Choose light, dark, or follow the system, and pick a theme for each: Default, Paper, or Paper Textured in light; Default, Basalt Bedrock, Tokyo Techno, Early Ember, or Neon Noir in dark. The palette icon in the status bar switches them without opening Settings.",
  },
  {
    q: "Which interface languages are supported?",
    a: "English and Simplified Chinese are built in. You can switch languages from Settings without changing the language of your notes.",
  },
];

/** Kept for callers that only need the English list (llms.txt). */
export const FAQS = FAQS_EN;

export const FAQS_ZH: Faq[] = [
  {
    q: "Ornata 要花多少钱？",
    a: "Ornata 可免费下载和使用 —— 无需账号，没有订阅。macOS 版使用 Apple Developer ID 证书签名，并经过 Apple 公证。",
  },
  {
    q: "Ornata 开源吗？",
    a: "开源。源码在 GitHub（github.com/08820048/ornata），采用 MIT 许可证：你可以阅读、自己构建，也可以提交修复。名称和图标保留给官方应用，你发布的分支版本需要换成自己的。",
  },
  {
    q: "我的笔记存在哪里？",
    a: "存在你的电脑上，是你所选文件夹里的普通 Markdown 文件。核心编辑器不需要账号，也没有私有数据库，你随时可以在 Finder 或文件资源管理器里打开这个文件夹。",
  },
  {
    q: "Ornata 会收集数据吗？",
    a: "不会收集你笔记里的任何内容，也不需要账号。应用每天发送一次匿名使用统计：各功能和 agent 工具用了几次、设置选了哪一项（配色、语言、agent 权限档位等）、应用版本、系统和国家，不含笔记内容、标题、路径或任何 ID。可以在设置 › 通用里关掉，或设置环境变量 DO_NOT_TRACK=1。除此之外，应用只会加载笔记里引用的远程图片、执行你自己设置的图片上传、检查更新。下载服务器对安装包和更新检查也是这样计数：用一个只在当天有效的网络地址哈希让同一台设备一天只算一次，这个哈希无法跨天追踪，我们也不保存 IP 地址。",
  },
  {
    q: "有同步功能吗？",
    a: "目前还没有内置同步。因为笔记就是文件夹里的文件，今天就可以用 iCloud 云盘、Dropbox 或 git 来同步。原生同步在计划中。",
  },
  {
    q: "能和 Obsidian 一起用吗？",
    a: "可以。Ornata 使用同样的纯 Markdown 笔记库和真实文件夹，并保留其他工具写入的 frontmatter。让 Ornata 和 Obsidian 指向同一个文件夹，两边都能正常工作。如果想把笔记搬过来，⌘K →「从其他应用导入…」会把 Obsidian 笔记库（或 Logseq、iA Writer、任何 Markdown 文件夹）复制到一个新文件夹，wiki 链接、嵌入和图片一并转换，原来的库不会改动。",
  },
  {
    q: "有图谱视图吗？",
    a: "有。链接图谱作为标签页在笔记旁边打开：文件夹形成柔和的彩色区域，悬停一篇笔记会描出它的链接和方向，还能搜索、拖动和缩放。任何一篇笔记也可以在正文下方显示它自己的局部图谱。",
  },
  {
    q: "可以并排查看两篇笔记吗？",
    a: "可以。⌘ 点击链接，在命令面板的结果上按 ⌘↵，或在标签页或文件的菜单里选择「在侧边打开」。最多可以有四个窗格，每个都有自己的标题栏和前进后退箭头。拖动分隔条调整大小，用完关掉即可。",
  },
  {
    q: "Ornata 有项目或任务看板吗？",
    a: "有。「任务」页签列出笔记里的每一行任务，可以用列表查看，也可以放在「待办、进行中、已完成、已取消」四列的看板上；把文件夹标记为项目，就能单独看它的任务。状态、优先级、截止日期和标签都写在行本身，所以不会有任何内容存在你的 Markdown 之外。有读写权限的智能体可以认领并完成任务，卡片上会显示是哪个智能体，点它的徽标能看到它改了什么。",
  },
  {
    q: "可以导出笔记吗？",
    a: "它们本来就是 Markdown 文件，想留住它们无需导出。要分享时，可以把笔记导出为 PDF —— 带有由标题生成的书签目录，纸张大小和页边距可选 —— 或导出为独立的 HTML。每次导出完成后都可以「在 Finder 中显示」。",
  },
  {
    q: "macOS 版下载包有签名吗？",
    a: "有。正式下载包使用 Apple Developer ID 证书签名，经 Apple 公证，并通过 Ornata 的签名更新源分发。",
  },
  {
    q: "有 Windows 版吗？",
    a: "有。提供适用于 Windows 10 及以上的 64 位安装包，使用同样的纯 Markdown 笔记库和同一个更新源。它比 Mac 版更新，细节上会更粗糙一些，而且安装包暂时还没有代码签名：首次运行时 Windows SmartScreen 可能会提示（选择「更多信息」，再点「仍要运行」）。在 Windows 上用 Ctrl 代替 ⌘，PDF 导出走系统打印对话框。Linux 版暂时没有。",
  },
  {
    q: "能用 Claude Code、Codex 或 Cursor 处理我的笔记吗？",
    a: "能。Ornata 支持 MCP。点击状态栏的插头图标打开 MCP 设置，点「连接」，再把那里给出的一行命令加到你的智能体里 —— 其中带有服务所需的访问令牌。只会运行命令的智能体可以改用 ornata mcp，这样即使 Ornata 没打开也能工作。同样的工具在终端里也可用，如 ornata search、ornata journal add、ornata tasks 等。",
  },
  {
    q: "外部智能体能对我的笔记做什么？",
    a: "只有你允许的事，并且按笔记库在设置里分别设定：关闭、只读（默认）、读写或完全访问。只读只能列出、读取和搜索。读写还能新建、编辑、追加和勾选待办，每次编辑都会把旧版本留在笔记的历史里。完全访问再加上重命名、移动和删除，被删除的笔记会进入废纸篓。这个级别只能在 Ornata 里设置 —— 智能体自己的配置只能把它调低 —— 并且服务只监听你电脑的本机地址，每个请求都要带访问令牌。能运行 shell 命令的智能体本来就拥有你的文件访问权限，所以请按你信任它的程度来授权。",
  },
  {
    q: "更新是怎么进行的？",
    a: "Ornata 会自动检查它的签名更新源。有新版本时，你可以在看得见进度的情况下下载，然后重启安装。macOS 版经过 Developer ID 签名，并由 Apple 公证。",
  },
  {
    q: "笔记丢了或者误删了能找回吗？",
    a: "删除的笔记会进系统废纸篓，每篇笔记还保留着历史版本。想要一份在笔记库之外的副本，可以在「设置 › 笔记库」里打开「备份」：Ornata 大约每天把笔记和图片打成一个带日期的压缩包，存到你选的文件夹（比如 iCloud 云盘或 Dropbox 里的文件夹），保留最近的几份和更早的少数几份。要恢复时，解压备份即可。",
  },
  {
    q: "有深色模式和主题吗？",
    a: "有。可以选浅色、深色或跟随系统，并分别为它们选主题：浅色有默认、纸张、纸张纹理；深色有默认、玄武岩、东京科技、初燃余烬、霓虹暗夜。状态栏里的调色板图标不用打开设置就能切换。",
  },
  {
    q: "支持哪些界面语言？",
    a: "内置英文和简体中文。你可以在设置里切换语言，这不会改变你笔记本身的语言。",
  },
];
