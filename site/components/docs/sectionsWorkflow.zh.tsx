import { Code, H3, Kbd, Li, Note, P, Pre, Table, Ul, type DocSection } from "./Prose";

const B = ({ children }: { children: React.ReactNode }) => (
  <strong className="font-medium text-foreground">{children}</strong>
);

export const WORKFLOW_ZH: DocSection[] = [
  {
    id: "panes",
    title: "标签页与分屏",
    lead: "同时打开多篇笔记，或并排阅读两篇。",
    body: (
      <>
        <P>
          每篇打开的笔记是一个标签页。<Kbd>⌘W</Kbd> 关闭当前标签；标签页的菜单里有批量关闭选项。重启后，你打开的标签会恢复。
        </P>
        <H3>分屏</H3>
        <Ul>
          <Li>
            从命令面板按 <Kbd>⌘↵</Kbd>、从标签页或文件的菜单，或 <Kbd>⌘</Kbd> 点击链接，都能把笔记 <B>在侧边打开</B>。窗格最多四个，取决于窗口宽度。
          </Li>
          <Li>
            每个窗格有自己的标题栏 —— 自己的前进后退箭头、面包屑和操作。窗格菜单（分栏图标）可以拆分、与下一个窗格交换，并列出已打开的窗格。
          </Li>
          <Li>拖动分隔条调整大小。新增或关闭窗格后，宽度会重新均分。</Li>
          <Li>
            <Kbd>⌘1</Kbd>–<Kbd>⌘4</Kbd> 跳到对应窗格，<Kbd>⌘.</Kbd> 切到下一个，<Kbd>⌘⇧\</Kbd> 拆分当前窗格。
          </Li>
          <Li>布局、各窗格宽度和每个窗格的浏览轨迹在重启后都会恢复。</Li>
        </Ul>
        <H3>后退与前进</H3>
        <P>
          <Kbd>⌘[</Kbd> 和 <Kbd>⌘]</Kbd> 沿着窗格显示过的笔记后退和前进。每个窗格都有自己的轨迹，所以箭头只移动它所在的窗格；如果某一步会落到已在另一个窗格里打开的笔记上，就会跳过。
        </P>
      </>
    ),
  },
  {
    id: "find",
    title: "查找",
    lead: "搜索、跳转，把常用的放在手边。",
    body: (
      <Ul>
        <Li>
          <Kbd>⌘K</Kbd> 同时搜索标题和内容。标题匹配排在前面，并且支持缩写：<Code>prjroad</Code> 能找到「project roadmap」。选择内容匹配会滚动到对应位置。没输入搜索词时，面板会列出最近的笔记和所有操作。
        </Li>
        <Li>
          <Kbd>⌘⇧K</Kbd>（或边栏的「搜索全部笔记」）逐篇列出所有匹配的行，并标出搜到的词。笔记要包含全部词语，顺序不限；词组用引号括起来。可以限定在某个文件夹或某个标签里；不输入文字时，这两个条件会直接列出符合的笔记。点一行，或用 ↑ ↓ 和回车，就在那一行打开笔记；结果留在边栏里，方便接着看下一处。
        </Li>
        <Li>
          筛选条件以 <Code>$</Code> 开头（输入 <Code>$</Code> 时面板会列出来）：<Code>$updated:7d</Code>（也可以写 <Code>today</Code>，或 <Code>&gt;30d</Code> 表示超过 30 天没改）、<Code>$task</Code> 只列未完成的任务行（<Code>$task:done</Code> 列已完成的）、<Code>$words:&gt;500</Code>（也可以写 <Code>&lt;100</Code>、<Code>100..500</Code>）。它们可以和词语组合：<Code>$task !urgent</Code> 就是所有项目里紧急的未完成任务。输入框旁的书签按钮可以收藏当前搜索，搜索框为空时会列出收藏的搜索。
        </Li>
        <Li>边栏可以按名称或修改时间排序（「笔记」标题上的按钮）。在右键菜单里置顶一篇笔记，它就留在最上面。</Li>
        <Li>底部的栏会显示当前视图最相关的快捷键。可从命令面板隐藏（显示或隐藏快捷键栏）。</Li>
      </Ul>
    ),
  },
  {
    id: "daily",
    title: "日记、待办、模板",
    lead: "记下来，稍后再回来。",
    body: (
      <Ul>
        <Li>
          <Kbd>⌘J</Kbd> 打开今天的笔记，例如 <Code>journal/2026-10-18.md</Code>，没有就创建。想让每天从模板开始，保存一个名为 <Code>daily</Code> 的模板（见下）。
        </Li>
        <Li>
          <B>待办：</B>任何 <Code>- [ ]</Code> 行（或 <Code>*</Code> 加空格）都是待办。边栏的「任务」会打开「任务」页签，列出整个笔记库里的任务（见下）。
        </Li>
        <Li>
          <B>模板：</B>在命令面板里可以把笔记存为模板、从模板新建笔记，或打开模板文件夹（<Code>.ornata/templates</Code>）。
        </Li>
      </Ul>
    ),
  },
  {
    id: "projects",
    title: "任务与项目",
    lead: "笔记里的待办，放上看板。",
    body: (
      <Ul>
        <Li>
          <B>任务页签：</B>边栏的「任务」（或 <Kbd>⌘K</Kbd> →「任务」）列出笔记里的每一行任务，按笔记分组，也可以用看板显示。除了你的 Markdown，不会在别处存任何东西。
        </Li>
        <Li>
          <B>项目：</B>右键文件夹，选「设为项目」，就能单独看它的任务。它在侧栏里会多一个小看板图标，点一下打开；点任务页签顶部的标题，可以在「全部笔记」和各个项目之间切换。
        </Li>
        <Li>
          <B>状态：</B><Code>[ ]</Code> 待办，<Code>[/]</Code> 进行中，<Code>[x]</Code> 已完成，<Code>[-]</Code> 已取消。在行首输入 <Code>[/]</Code> 或 <Code>[-]</Code> 加空格，或用斜杠菜单。
        </Li>
        <Li>
          <B>写在行上的细节：</B><Code>#标签</Code>、<Code>!urgent</Code> / <Code>!high</Code> / <Code>!medium</Code> / <Code>!low</Code>、<Code>@2026-11-10</Code>。Ornata 还会记下待办的创建、完成和取消时间。待办下方缩进的列表项是它的备注。
        </Li>
        <Li>
          <B>看板：</B>拖动卡片改状态，点状态循环切换，右键卡片或行选择任意状态或优先级，在项目里，列顶的「+」可直接在该列新增任务（写进项目的 <Code>Tasks.md</Code>）。把卡片放到同一列、同一篇笔记的另一张卡片上可以排序，对应的任务行会在文件里移动。单击任务就在笔记里打开那一行。
        </Li>
        <Li>
          <B>侧边面板：</B>按 <Kbd>空格</Kbd>（或鼠标停在任务上时出现的面板按钮），任务所在那一节会从右侧滑出，以 Markdown 显示并可直接编辑，停下来就会保存。如果这期间笔记被改过（你在编辑器里改的，或者 agent 改的），面板会提示并让你重新载入，而不会覆盖。下面嵌套了子任务的任务会显示完成了几个。
        </Li>
        <Li>
          <B>键盘：</B><Kbd>J</Kbd> / <Kbd>K</Kbd> 上下移动，看板里 <Kbd>H</Kbd> / <Kbd>L</Kbd> 换列，<Kbd>↵</Kbd> 打开笔记，<Kbd>空格</Kbd> 显示侧边面板，<Kbd>X</Kbd> 切换状态，<Kbd>1</Kbd>–<Kbd>4</Kbd> 设优先级（<Kbd>0</Kbd> 清除），<Kbd>C</Kbd> 新建任务，<Kbd>Esc</Kbd> 关闭面板。底部状态栏会列出这些键。
        </Li>
        <Li>
          <B>输入细节：</B>在任务行里，<Code>!h</Code> 或 <Code>!高</Code> 会提示 <Code>!high</Code>，<Code>@明天</Code>、<Code>@周五</Code>、<Code>@下周一</Code>、<Code>@+3</Code>、<Code>@12-25</Code> 会提示日期，按 <Kbd>Tab</Kbd> 采纳。文件里保存的是标准写法（<Code>@2026-12-04</Code>）。
        </Li>
        <Li>
          <B>收集：</B>在任意笔记里选中文字，选「创建任务」；或右键任务选「升级为独立页面」，在项目的 <Code>issues/</Code> 文件夹里给它一篇独立的笔记。
        </Li>
        <Li>
          <B>智能体：</B>有读写权限时，智能体可以列出项目和任务、取下一个任务、认领、改状态或优先级、写决策备注、新增任务（它的工具里叫 issue）。被认领的任务会显示该智能体自己的 logo；智能体标记完成后，卡片上会留下完成者徽章，点它可以看这个智能体在做这条任务期间改了哪些笔记、改了什么。认领者已经离开（不再连接，且笔记一小时没动）的任务会变淡并显示「无人处理」，点一下就退回待办。
        </Li>
      </Ul>
    ),
  },
  {
    id: "history",
    title: "历史与清理",
    lead: "比 ⌘Z 撤得更远。",
    body: (
      <Ul>
        <Li>
          Ornata 会在笔记变化时保留它的快照。右下角的时钟打开笔记历史：选一个快照与当前文本对比，需要时恢复它。
        </Li>
        <Li>
          时间久了，粘贴的图片可能不再被引用。<Kbd>⌘K</Kbd> → 清理图片会列出没有任何笔记引用的图片，并把它们移到废纸篓，你仍可以找回。
        </Li>
      </Ul>
    ),
  },
  {
    id: "export",
    title: "导出",
    lead: "你的笔记本来就是 Markdown。其他需求：",
    body: (
      <>
        <P>笔记右上角的 ··· 菜单里有：</P>
        <Ul>
          <Li>
            <B>PDF</B> —— 带由标题生成的书签目录。纸张大小（A4、Letter、A5）和页边距在「设置 → 导出」里选。完成后，「在 Finder 中显示」（Windows 上是文件资源管理器）会带你到该文件。
          </Li>
          <Li>
            <B>HTML</B> —— 一个独立的页面。
          </Li>
          <Li>
            <B>Markdown</B>、<B>复制为富文本</B> 和 <B>复制 Markdown</B>。
          </Li>
        </Ul>
      </>
    ),
  },
  {
    id: "agents",
    title: "其他智能体：MCP 与命令行",
    lead: "让 Claude Code、Codex、Cursor 或一个脚本处理你的笔记。",
    body: (
      <>
        <P>
          Ornata 支持 <B>MCP</B> —— AI 智能体用来调用工具的开放标准。智能体可以搜索和读取你的笔记，查看反向链接和未完成待办，并且 —— 只有你允许时 —— 新建、编辑、追加、勾选待办、处理项目 issue、重命名、移动和删除。
        </P>
        <H3>连接智能体</H3>
        <Ul>
          <Li>
            点击状态栏的插头图标（或 <Kbd>⌘K</Kbd> → MCP 设置）。服务开启或有智能体连接时它是绿色的。
          </Li>
          <Li>
            点 <B>连接</B> 在你的电脑上启动服务。选择你的智能体对应的标签页并复制那一行，例如：
            <Pre>{`claude mcp add ornata --transport http http://127.0.0.1:13200/mcp \\
  --header "Authorization: Bearer <你的令牌>"`}</Pre>
          </Li>
          <Li>
            Claude Code、Gemini CLI、Cursor 和 VS Code 连接的是这个服务，所以 Ornata 必须开着。Codex 和 Claude Desktop 通过 stdio 自己启动 Ornata,Ornata 关着也能用。其他任何 MCP 客户端可以使用「其他」标签页里的 URL 和请求头。
          </Li>
        </Ul>
        <H3>看它做了什么</H3>
        <Ul>
          <Li>
            智能体干活时，状态栏插头旁会显示它在做什么：它自己说的那句话（会要求智能体用 <Code>set_status</Code> 说明），没说时用斜体显示它最近的动作，比如「claude-code 修改了 周报」。点它跳到那篇笔记。智能体正在读或改的笔记，在侧栏、页签和笔记顶部都会挂上它的标志；打开「跟随智能体」（在活动页里，或 <Kbd>⌘K</Kbd>），它改哪篇笔记，就打开哪篇。智能体改过、你还没打开看的笔记，在侧栏里会有一个小圆点，活动页最上面的「待你过目」也会列出它们。旁边的列表图标，或 <Kbd>⌘K</Kbd> →「智能体活动」，能按天、按每一段工作看到智能体在这个笔记库里做过的所有事和各用了多久：读、改、认领、移动，以及被拒绝的操作。修改那一条可以打开改动对比。
          </Li>
          <Li>
            智能体改了你正开着的笔记时，被改的段落左侧会出现一条淡色竖线和它的标志，点标志能对比改前改后。笔记的历史里，含智能体修改的版本也会带上它的标志。如果你当时正在这篇笔记里打字，两边的修改都会保留；如果你们改了同一处，保留你的版本，智能体的版本在这篇笔记的历史里。
          </Li>
          <Li>
            记录在笔记库的 <Code>.ornata/agent-log.jsonl</Code> 里：只有工具名、笔记、时间，以及智能体自己说的在做什么，不含它读到或搜索的内容，也不会离开你的电脑。
          </Li>
        </Ul>
        <H3>智能体能做什么</H3>
        <P>你可以按笔记库在 MCP 设置（或「设置 → 智能体」）里选择：</P>
        <Table
          head={["级别", "智能体可以"]}
          rows={[
            ["关闭", "什么都不能做。"],
            ["只读（默认）", "列出、读取、搜索笔记；查看反向链接、未完成待办和日记。"],
            ["读写", "还可以新建、更新、追加笔记，写入日记，勾选待办。每次编辑都会把旧文本保留在笔记的历史里。"],
            ["完全访问", "还可以重命名、移动和删除。被删除的笔记进入废纸篓。"],
          ]}
        />
        <P>
          这个级别只能在 Ornata 里设置，智能体自己的启动选项只能把它调低。智能体只能看到真正位于笔记库内的笔记 —— 指向别处的符号链接会被忽略。发给本地服务的每个请求都带访问令牌；如果泄露了，点「重新生成」换一个新的（用旧令牌配置的智能体需要换成新的那一行）。
        </P>
        <Note>
          同时能运行 shell 命令的智能体，可以编辑你能编辑的任何文件，包括 Ornata 的设置。访问级别只约束通过这些工具工作的智能体 —— 给能运行 shell 的智能体的信任，应与你给一个坐在你键盘前的人的信任相当。
        </Note>
        <H3>命令行</H3>
        <P>
          在 MCP 面板里安装 <Code>ornata</Code> 命令（它会链接到 <Code>~/.local/bin</Code>）。同样的级别同样适用。
        </P>
        <Pre>{`ornata search "roadmap"
ornata read projects/roadmap.md
ornata outline projects/roadmap.md     # 先看标题，再读其中一节：
ornata section projects/roadmap.md Next
ornata tasks
echo "ship it" | ornata journal add     # 追加到今天的笔记
ornata help`}</Pre>
        <H3>链接到 Ornata</H3>
        <P>
          其他应用（Raycast、Alfred、浏览器书签）可以用 <Code>ornata://</Code> 链接把你带到笔记库里的某个位置。这些链接只负责跳转，不会写入任何东西。
        </P>
        <Pre>{`ornata://open?note=projects/roadmap.md&line=12     # 打开笔记，定位到某一行
ornata://open?note=projects/roadmap.md&heading=Next # 或定位到某个标题
ornata://open?folder=projects                       # 在笔记库页签里打开文件夹
ornata://search?q=roadmap                           # 打开命令面板并搜索`}</Pre>
        <P>
          智能体也用它把改过的地方展示给你：MCP 里的 <Code>open_in_app</Code>，或命令行{" "}
          <Code>ornata open projects/roadmap.md --line 11</Code>。
        </P>
        <H3>让智能体安全地改笔记</H3>
        <P>
          智能体读笔记时会拿到它的版本号，写入时带回去；如果这期间笔记被改过（比如你正在里面打字），写入会被拒绝，智能体要重新读一遍，而不是覆盖你的修改。长笔记可以一节一节地读和改，写入也可以先试运行，只返回改动的差异。
        </P>
        <P>
          对支持 skill 的智能体（Claude Code、Codex 等），Ornata 的 skill 会教它这些习惯：先读后写、少改多加、大改动先给你看、改完说清楚改了什么：
        </P>
        <Pre>{`npx skills add 08820048/ornata`}</Pre>
      </>
    ),
  },
];
