import { FAQS_EN, FAQS_ZH, type Faq } from "./faq";

export type Locale = "en" | "zh";
export const LOCALES: Locale[] = ["en", "zh"];

export interface Story {
  eyebrow: string;
  title: string;
  body: string;
}

export interface Copy {
  htmlLang: string;
  nav: { why: string; inside: string; agents: string; docs: string; updates: string; download: string; langLabel: string; switchTo: string };
  downloadButton: string;
  downloadModal: { close: string; started: string; title: string; note: string; steps: [string, string, string]; done: string };
  hero: {
    aside: [string, string, string];
    badge: string;
    headline: [string, string, string];
    body: string;
    windowsDownload: string;
    windowsLabel: string;
    windowsBeta?: string;
    platform: string;
    workbench: string;
    facts: [string, string][];
  };
  features: {
    position: string;
    positionTitle: string;
    positionBody: string;
    chapters: { write: [string, string]; connect: [string, string]; find: [string, string]; plan: [string, string] };
    files: Story;
    editor: Story;
    themes: Story;
    backlinks: Story;
    graph: Story;
    split: Story;
    library: Story;
    palette: Story;
    tasks: Story;
    projects: Story;
  };
  agents: { eyebrow: string; title: string; body: string; terminal: string };
  faq: { title: string; lead: string; items: Faq[] };
  footer: {
    madeFor: string;
    start: string;
    title: string;
    body: string;
    updates: string;
    links: { why: string; inside: string; agents: string; docs: string; updates: string; faq: string; direct: string; source: string };
    more: string;
    version: (v: string) => string;
    tagline: string;
  };
  docs: { eyebrow: string; title: string; lead: string; onThisPage: string };
  updates: {
    archive: string;
    eyebrow: string;
    title: string;
    summary: (version: string, date: string, text: string) => string;
    download: string;
    latest: string;
    ariaLabel: string;
  };
  meta: { title: string; description: string; docsTitle: string; docsDescription: string; updatesTitle: string; updatesDescription: string };
}

const en: Copy = {
  htmlLang: "en",
  nav: { why: "Why Ornata", inside: "Inside the app", agents: "Agents", docs: "Docs", updates: "Updates", download: "Download", langLabel: "中文", switchTo: "简体中文" },
  downloadButton: "Download for macOS",
  downloadModal: {
    close: "Close",
    started: "Download started",
    title: "Three small steps, then it is yours.",
    note: "Ornata releases are signed with a Developer ID and notarized by Apple before distribution.",
    steps: ["Open the downloaded Ornata .dmg", "Drag Ornata into Applications", "Open it and choose your notes folder"],
    done: "Got it",
  },
  hero: {
    aside: ["Local-first", "Markdown", "Mac & Windows"],
    badge: "Notes you share with your agents",
    headline: ["Your notes.", "Your agents.", "One folder."],
    body: "Ornata is a local-first Markdown notes app for macOS and Windows where the AI agents you already use — Claude Code, Codex, Cursor — can work in your notes safely, and you can see what they did. Every note stays a plain .md file in a folder you own. No account, no proprietary database, no model of our own.",
    windowsDownload: "Windows",
    windowsLabel: "Download Ornata for Windows (64-bit)",
    windowsBeta: "Beta",
    platform: "macOS 12+ (Apple Silicon) · Windows 10+ (64-bit)",
    workbench: "The workbench / 01",
    facts: [["Format", "Plain .md"], ["Storage", "Your folder"], ["Account", "Not required"], ["Build", "Signed & notarized"]],
  },
  features: {
    position: "The principle",
    positionTitle: "Notes should outlive the app.",
    positionBody: "Whatever you and your agents write lands as ordinary Markdown in real folders: no plugins to maintain, no sync layer, no private database. Open the files in any editor, keep them in git, or walk away with them.",
    chapters: { write: ["Write.", "Plain files underneath, a precise editor on top."], connect: ["Connect.", "Links become context, and the context becomes a map."], find: ["Find.", "Everything important is one keystroke away."], plan: ["Plan.", "The tasks in your notes, on a board your agents can work."] },
    files: { eyebrow: "Plain files, real folders", title: "Your notes are already exported.", body: "Pick any folder. Ornata writes ordinary Markdown into real directories, keeps frontmatter from other tools, and notices edits made elsewhere. When you need to share, export a PDF with a bookmark outline, or standalone HTML." },
    editor: { eyebrow: "A professional editor", title: "Rich where it helps. Plain underneath.", body: "Clean typography, language-aware code, pasted images, and a magnetic outline for long notes — while the file on disk stays readable anywhere." },
    themes: { eyebrow: "Themes", title: "One theme for the day, another for the night.", body: "Pick a colour scheme for light mode and another for dark — warm Paper with a hand-drawn touch, near-black Basalt, a neon-pink noir — and switch from the status bar without opening Settings." },
    backlinks: { eyebrow: "Linked mentions", title: "See what links here.", body: "Every note lists the notes that reference it, with the linking line as context — and surfaces plain mentions that should become links." },
    graph: { eyebrow: "The link graph", title: "See how your ideas connect.", body: "Folders gather into soft regions, hovering a note traces its links and which way they point, and search flies straight to the note you need. Any note can also show its own neighborhood beneath the text." },
    split: { eyebrow: "Side by side", title: "Read one note while you write another.", body: "⌘-click a link, or press ⌘↵ in the palette, and the note opens beside this one. Up to four panes, each with its own header and history arrows. Drag a divider to resize, or close a pane when you're done." },
    library: { eyebrow: "The library", title: "Your notes, laid out on a desk.", body: "Open the Library and your folders and notes become cards. Point at a folder and the pages inside lift and fan out, newest on top; a note card shows how the note begins. Rename, pin or move a card right where it is." },
    palette: { eyebrow: "Command palette", title: "One keystroke to anywhere.", body: "Search titles and content, jump between notes, or run any action from ⌘K." },
    tasks: { eyebrow: "Tasks", title: "Every task, one tab.", body: "Every checkbox in your notes, grouped by note, as a list or a board. Mark one done here and it's done in its note." },
    projects: { eyebrow: "Projects", title: "A board made of your own notes.", body: "Mark a folder as a project and see its tasks on their own board. Drag a card to change its status, set a priority, and let an agent claim one — its logo shows on the card and stays as the one who finished it, with what it changed one click away. Every change is just a line in a Markdown file." },
  },
  agents: {
    eyebrow: "Any agent, one vault",
    title: "Let your agents work. Watch what they do.",
    body: "Ornata speaks MCP, so Claude Code, Codex, Cursor and the rest can search your notes, add to today’s page and pick up tasks from your boards. You decide per vault what an agent may do — off, read only, or read & write. A write over a change it hasn’t seen is refused, every edit keeps the old version in the note’s history, and a finished task shows what the agent changed.",
    terminal: "Or from any terminal:",
  },
  faq: { title: "The practical questions.", lead: "Storage, compatibility, updates, and exactly what an outside agent can do.", items: FAQS_EN },
  footer: {
    madeFor: "Made for Mac and Windows",
    start: "Start with a folder",
    title: "Give your notes less software.",
    body: "Download Ornata, choose a folder, and keep writing in files that never stop being yours.",
    updates: "Read the updates",
    links: { why: "Why Ornata", inside: "Inside the app", agents: "Agents", docs: "Docs", updates: "Updates", faq: "FAQ", direct: "Direct download", source: "Source on GitHub" },
    more: "More products",
    version: (v) => `© Ornata · version ${v}`,
    tagline: "Plain Markdown · open source (MIT)",
  },
  docs: { eyebrow: "Documentation", title: "Using Ornata.", lead: "Everything the app does, in the order you are likely to need it.", onThisPage: "On this page" },
  updates: {
    archive: "Release archive",
    eyebrow: "Product updates",
    title: "What's new in Ornata.",
    summary: (version, date, text) => `Version ${version} (${date}): ${text} Earlier releases are listed below.`,
    download: "Download latest",
    latest: "Latest",
    ariaLabel: "Ornata release history",
  },
  meta: {
    title: "Ornata — Markdown notes you share with your AI agents",
    description: "Ornata is a free, local-first Markdown notes app for macOS and Windows where the AI agents you already use can work in your notes, only as far as you allow, and you can see what they changed. Notes stay as plain .md files in a folder you own, with task boards, backlinks and a link graph.",
    docsTitle: "Docs",
    docsDescription: "How to use Ornata: vaults, writing, links, split view, search, daily notes, export, MCP and the command line, shortcuts, and troubleshooting.",
    updatesTitle: "Updates",
    updatesDescription: "Release notes for every version of Ornata.",
  },
};

const zh: Copy = {
  htmlLang: "zh-CN",
  nav: { why: "为什么是 Ornata", inside: "应用一览", agents: "智能体", docs: "文档", updates: "更新日志", download: "下载", langLabel: "EN", switchTo: "English" },
  downloadButton: "下载 macOS 版",
  downloadModal: {
    close: "关闭",
    started: "已开始下载",
    title: "三个小步骤，然后它就属于你。",
    note: "Ornata 的每个版本在分发前都经过 Developer ID 签名和 Apple 公证。",
    steps: ["打开下载好的 Ornata .dmg", "把 Ornata 拖进「应用程序」", "打开它，选择你的笔记文件夹"],
    done: "知道了",
  },
  hero: {
    aside: ["本地优先", "Markdown", "Mac 与 Windows"],
    badge: "人和智能体共用的笔记",
    headline: ["你的笔记，", "你的智能体，", "同一个文件夹。"],
    body: "Ornata 是一款支持 macOS 和 Windows 的本地优先 Markdown 笔记应用：你已经在用的 AI 智能体（Claude Code、Codex、Cursor……）可以安全地在你的笔记里干活，它们做了什么，你都看得见。每篇笔记都是你自己文件夹里的普通 .md 文件。不需要账号，没有私有数据库，也不内置模型。",
    windowsDownload: "Windows 版",
    windowsLabel: "下载 Ornata Windows 版（64 位）",
    windowsBeta: "Beta",
    platform: "macOS 12+（Apple 芯片）· Windows 10+（64 位）",
    workbench: "工作台 / 01",
    facts: [["格式", "纯 .md"], ["存储", "你的文件夹"], ["账号", "无需账号"], ["构建", "已签名并公证"]],
  },
  features: {
    position: "底层原则",
    positionTitle: "笔记应该比应用活得更久。",
    positionBody: "你和智能体写下的一切，都是真实文件夹里的普通 Markdown：没有要维护的插件，没有同步层，没有私有数据库。用任何编辑器打开，放进 git，或者随时带走。",
    chapters: { write: ["写。", "底层是纯文件，上层是精准的编辑器。"], connect: ["连。", "链接成为上下文，上下文连成地图。"], find: ["找。", "重要的东西，一个快捷键就到。"], plan: ["排。", "笔记里的待办，成了智能体也能干活的看板。"] },
    files: { eyebrow: "纯文件，真文件夹", title: "你的笔记，本来就已经导出了。", body: "选任意一个文件夹。Ornata 把普通 Markdown 写进真实的目录，保留其他工具写的 frontmatter，并能发现别处所做的修改。要分享时，导出带书签目录的 PDF，或独立的 HTML。" },
    editor: { eyebrow: "专业的编辑器", title: "该丰富时丰富，底层始终朴素。", body: "清爽的排版、识别语言的代码块、粘贴图片，以及长笔记的磁吸大纲 —— 而磁盘上的文件在任何地方都能读。" },
    themes: { eyebrow: "主题", title: "白天一套，夜里另一套。", body: "分别为浅色和深色模式选配色 —— 带手绘笔触的暖色纸张、近乎纯黑的玄武岩、霓虹粉的黑色电影 —— 在状态栏里就能切换，不用打开设置。" },
    backlinks: { eyebrow: "链接提及", title: "看看谁链接到这里。", body: "每篇笔记都会列出引用它的笔记，并附上链接所在的那一行作为上下文，还会找出本该变成链接的普通提及。" },
    graph: { eyebrow: "链接图谱", title: "看见想法如何相连。", body: "文件夹聚成柔和的区域，悬停一篇笔记会描出它的链接和方向，搜索可直接飞到你要找的笔记。任何一篇笔记也能在正文下方显示它自己的邻域。" },
    split: { eyebrow: "并排查看", title: "写这一篇时，读另一篇。", body: "⌘ 点击链接，或在命令面板里按 ⌘↵，笔记就在旁边打开。最多四个窗格，每个都有自己的标题栏和前进后退箭头。拖动分隔条调整大小，用完关掉即可。" },
    library: { eyebrow: "笔记库", title: "把笔记摊在桌面上。", body: "打开笔记库，文件夹和笔记都变成卡片。鼠标移到文件夹上，里面的纸张会依次抬起、扇开，最新的在最前；笔记卡片就是正文开头的样子。重命名、置顶、移动，都在卡片上直接完成。" },
    palette: { eyebrow: "命令面板", title: "一个快捷键，去哪都行。", body: "搜索标题与内容，在笔记间跳转，或用 ⌘K 执行任何操作。" },
    tasks: { eyebrow: "任务", title: "所有任务，一个页签。", body: "笔记里的每一个复选框，按笔记分组，可以看列表，也可以看看板。在这里标记完成，它所在的笔记里就同步完成。" },
    projects: { eyebrow: "项目", title: "由你自己的笔记组成的看板。", body: "把一个文件夹标记为项目，就能在单独的看板上看它的任务。拖动卡片改状态、设优先级，也可以让智能体来认领 —— 卡片上会显示它的 logo，完成后还会留下完成者，点一下就能看到它改了什么。每一次改动，都只是 Markdown 文件里的一行。" },
  },
  agents: {
    eyebrow: "任何智能体，同一个笔记库",
    title: "智能体干活，你看得见。",
    body: "Ornata 支持 MCP，所以 Claude Code、Codex、Cursor 等都能搜索你的笔记、往今天的日记里追加内容，还能从看板上认领任务。每个笔记库允许智能体做什么由你决定 —— 关闭、只读，或读写。它没看过的改动不会被它覆盖，每次编辑都会把旧版本留在笔记的历史里，完成的任务能看到它改了什么。",
    terminal: "也可以在任意终端里：",
  },
  faq: { title: "实际会问的问题。", lead: "存储、兼容、更新，以及外部智能体到底能做什么。", items: FAQS_ZH },
  footer: {
    madeFor: "为 Mac 和 Windows 而做",
    start: "从一个文件夹开始",
    title: "让笔记少一点软件。",
    body: "下载 Ornata，选一个文件夹，继续在永远属于你的文件里写作。",
    updates: "查看更新日志",
    links: { why: "为什么是 Ornata", inside: "应用一览", agents: "智能体", docs: "文档", updates: "更新日志", faq: "常见问题", direct: "直接下载", source: "GitHub 源码" },
    more: "更多产品",
    version: (v) => `© Ornata · 版本 ${v}`,
    tagline: "纯 Markdown · 开源（MIT）",
  },
  docs: { eyebrow: "文档", title: "使用 Ornata。", lead: "应用的全部功能，按你最可能用到的顺序排列。", onThisPage: "本页内容" },
  updates: {
    archive: "版本存档",
    eyebrow: "产品更新",
    title: "Ornata 有什么新变化。",
    summary: (version, date, text) => `版本 ${version}（${date}）：${text} 更早的版本列在下方。`,
    download: "下载最新版",
    latest: "最新",
    ariaLabel: "Ornata 版本历史",
  },
  meta: {
    title: "Ornata — 人和 AI 智能体共用的 Markdown 笔记",
    description: "Ornata 是一款免费的、本地优先的 Markdown 笔记应用，支持 macOS 和 Windows：你已经在用的 AI 智能体可以在你允许的范围内处理笔记，改了什么你都看得见。笔记就是你自己文件夹里的普通 .md 文件，带任务看板、反向链接和链接图谱。",
    docsTitle: "文档",
    docsDescription: "如何使用 Ornata：笔记库、写作、链接、分屏、搜索、日记、导出、MCP 与命令行、快捷键和故障排查。",
    updatesTitle: "更新日志",
    updatesDescription: "Ornata 每个版本的更新说明。",
  },
};

export const COPY: Record<Locale, Copy> = { en, zh };
