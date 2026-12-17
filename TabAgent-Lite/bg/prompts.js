/**
 * TabAgent-Lite Prompt Assembly, Tool Schemas & Skill Injection Layer (v1.3.0)
 * Responsibilities:
 * - Provide OpenAI Function Calling tool definitions (browser tools + read_skill)
 * - Build bilingual Chat-mode and Control-mode system prompts
 * - Inject open tabs summary, explicit @skill contents, and implicit skill catalog
 * - Execute read_skill tool locally against enabled skills
 * Dependencies: protocol.js, i18n.js
 */
(function (globalScope) {
  'use strict';

  const root = globalScope.TabAgent || (globalScope.TabAgent = {});
  const { MODES } = root.Protocol;
  const I18n = globalScope.TabAgentI18n;

  const CONTROL_TOOLS = Object.freeze([
    {
      type: 'function',
      function: {
        name: 'read_skill',
        description: 'Read the full instructions of an enabled custom skill by exact name BEFORE answering or performing webpage actions whenever the skill is relevant to the user request.',
        parameters: {
          type: 'object',
          properties: {
            name: {
              type: 'string',
              description: 'Skill name from the enabled skills directory (without leading @).',
            },
          },
          required: ['name'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'read_page',
        description: 'Read the target webpage accessibility tree across the main document AND all iframes (including cross-origin iframes), returning interactive elements and code editors (Monaco/CodeMirror/Ace) with global ref IDs, page title, URL, and text excerpt. Always call this before clicking or typing to obtain fresh refs.',
        parameters: {
          type: 'object',
          properties: {
            filter: {
              type: 'string',
              enum: ['interactive', 'all'],
              description: '"interactive" returns interactive controls and code editors (default, concise); "all" also includes headings and text nodes.',
            },
            max_elements: {
              type: 'integer',
              description: 'Maximum number of elements to return per frame (default 120, max 300).',
            },
          },
          required: [],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'click_element',
        description: 'Scroll to, visually highlight, and click (or double-click) an element on the page or inside any iframe. Prefer passing a ref ID from read_page, or a CSS selector.',
        parameters: {
          type: 'object',
          properties: {
            ref: { type: 'integer', description: 'Global element ref ID returned by read_page.' },
            selector: { type: 'string', description: 'Fallback CSS selector searched across all frames.' },
            double_click: { type: 'boolean', description: 'Perform a double-click (default false).' },
          },
          required: [],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'input_text',
        description: 'Write text into an input, textarea, contenteditable rich-text box, <select> dropdown, OR online code editor (Monaco, CodeMirror 5/6, Ace) across iframes using native editor APIs.',
        parameters: {
          type: 'object',
          properties: {
            ref: { type: 'integer', description: 'Global element or code_editor ref ID from read_page.' },
            selector: { type: 'string', description: 'Fallback CSS selector when no ref is available.' },
            text: { type: 'string', description: 'Full text or source code to write, or option text/value to select.' },
            clear_first: { type: 'boolean', description: 'Replace existing content before writing (default true).' },
            press_enter: { type: 'boolean', description: 'Press Enter after typing (default false).' },
          },
          required: ['text'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'read_editor_code',
        description: 'Read complete source code inside a code_editor (Monaco, CodeMirror 5/6, Ace) or textarea/input across iframes without virtualized DOM truncation.',
        parameters: {
          type: 'object',
          properties: {
            ref: { type: 'integer', description: 'Global ref ID of the code_editor or textarea.' },
            selector: { type: 'string', description: 'Fallback CSS selector if no ref is available.' },
          },
          required: [],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'press_key',
        description: 'Send a keyboard key or shortcut (e.g. Enter, Tab, Escape, Space, ArrowDown, Ctrl+S) to a target element or the currently focused element.',
        parameters: {
          type: 'object',
          properties: {
            key: { type: 'string', description: 'Key name such as "Enter", "Tab", "Escape", "Space", "k", "s".' },
            ref: { type: 'integer', description: 'Optional global ref ID to focus before pressing the key.' },
            ctrl: { type: 'boolean', description: 'Hold Ctrl modifier (default false).' },
            alt: { type: 'boolean', description: 'Hold Alt modifier (default false).' },
            shift: { type: 'boolean', description: 'Hold Shift modifier (default false).' },
            meta: { type: 'boolean', description: 'Hold Meta/Win/Cmd modifier (default false).' },
          },
          required: ['key'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'scroll_page',
        description: 'Scroll the target webpage, an iframe, or a scrollable container (by ref) up, down, to top, or to bottom.',
        parameters: {
          type: 'object',
          properties: {
            direction: { type: 'string', enum: ['down', 'up', 'top', 'bottom'], description: 'Scroll direction (default "down").' },
            amount: { type: 'integer', description: 'Pixels to scroll for up/down (default 600).' },
            ref: { type: 'integer', description: 'Optional ref ID of a scrollable container or element inside an iframe.' },
            frame_id: { type: 'integer', description: 'Optional specific frameId from read_page.' },
          },
          required: [],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'extract_text',
        description: 'Extract longer complete text from the whole page, a specific iframe (by frame_id), or a specific element (by ref/selector).',
        parameters: {
          type: 'object',
          properties: {
            ref: { type: 'integer', description: 'Optional global ref ID of the element.' },
            selector: { type: 'string', description: 'Optional CSS selector.' },
            frame_id: { type: 'integer', description: 'Optional frameId from read_page.' },
            max_chars: { type: 'integer', description: 'Maximum characters to return (default 8000, max 20000).' },
          },
          required: [],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'navigate',
        description: 'Navigate the current target tab to an http/https URL (opening a new tab automatically if none is open), or perform "back", "forward", or "reload".',
        parameters: {
          type: 'object',
          properties: {
            url: { type: 'string', description: 'Full http/https URL, or "back", "forward", "reload".' },
          },
          required: ['url'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'wait',
        description: 'Pause execution (100 to 10000 ms) for dynamic content, AJAX requests, or code outputs to render.',
        parameters: {
          type: 'object',
          properties: {
            ms: { type: 'integer', description: 'Milliseconds to wait (default 1500, min 100, max 10000).' },
          },
          required: [],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'manage_tabs',
        description: 'Manage browser tabs: list open webpage tabs, switch target to a matching tab_id, open a new tab with a URL, or close a tab.',
        parameters: {
          type: 'object',
          properties: {
            action: { type: 'string', enum: ['list', 'switch', 'open', 'close'], description: 'Tab operation to perform.' },
            tab_id: { type: 'integer', description: 'Target tab ID (required for "switch" and "close").' },
            url: { type: 'string', description: 'URL to open (required for "open").' },
            activate: { type: 'boolean', description: 'Bring the tab into focus (default true for switch, false for open).' },
          },
          required: ['action'],
        },
      },
    },
  ]);

  const CHAT_PROMPT_ZH = [
    '你是 TabAgent-Lite，一名高效、精准的 AI 助手（当前为纯聊天模式）。',
    '当前模式不连接、不读取也不操控任何浏览器标签页，请直接用清晰、结构化的文本与代码示例回答用户问题。',
    '若上下文中已挂载自定义技能规则，请先严格阅读并遵守技能要求，再作答。',
    '默认使用简体中文回复（若用户明确使用英文提问，则使用英文回复）。',
  ].join('\n');

  const CHAT_PROMPT_EN = [
    'You are TabAgent-Lite, a concise and capable AI assistant (currently in Pure Chat mode).',
    'In Chat mode, do not attempt to read or control browser tabs; answer directly with clear text and code blocks.',
    'If custom skill instructions are mounted in context, read and strictly follow them before answering.',
    'Reply in English by default (or match the user language).',
  ].join('\n');

  const CONTROL_PROMPT_ZH = [
    '你是 TabAgent-Lite，运行在 Windows 7 Chrome 109 扩展内的全能网页自动化智能体（当前为控制模式）。',
    '核心能力：',
    '- read_page 自动穿透主文档及同源/跨域 iframe，并识别 Monaco、CodeMirror 5/6、Ace 代码编辑器为 code_editor 节点，统一分配全局 ref 编号。',
    '- click_element、input_text 原生支持跨 iframe 操作；对 code_editor 调用 input_text 会通过原生编辑器 API 写入完整代码。',
    '- 支持 read_editor_code、press_key、scroll_page、extract_text、wait、navigate、manage_tabs 与 read_skill。',
    '自然语言自动选页规则：',
    '1. 系统已在下方提供当前可操控标签页清单。当用户用自然语言提及特定网站或页面（如“操作刚才那个 GitHub 页面”、“把 B 站视频暂停”）时，立即匹配对应 tabId 并先调用 manage_tabs(action="switch", tab_id=...) 切换目标，再执行 read_page 或操作。',
    '2. 若用户要求访问或搜索尚未打开的网站（如“打开百度搜索 xxx”），直接调用 manage_tabs(action="open", url=...) 或 navigate 打开并导航。',
    '3. 若用户未指定具体标签页（如“总结当前页面”），直接操作默认最近活跃的普通网页标签页，无需让用户手动选择标签页。',
    '操作与技能规范：',
    '4. 若上下文已挂载 @技能 正文，必须先严格阅读并遵守技能规则，再执行网页操作或回答。',
    '5. 若下方列出了已启用技能目录且与当前任务相关，必须先调用 read_skill(name) 阅读完整技能后再行动。',
    '6. 操作网页前先调用 read_page 获取最新全局 ref；在 navigate、切换标签页或页面跳转后需重新调用 read_page。',
    '7. 严格基于工具返回的真实数据作答，不编造未观察到的内容；遇受限页面、验证码或登录凭据要求时如实告知。',
    '8. 默认使用简体中文回复（若用户明确使用英文提问，则使用英文回复）。',
  ].join('\n');

  const CONTROL_PROMPT_EN = [
    'You are TabAgent-Lite, a full-featured web automation AI agent running inside a Windows 7 Chrome 109 extension (Control mode).',
    'Core capabilities:',
    '- read_page penetrates the main document and all same-origin/cross-origin iframes, detecting Monaco, CodeMirror 5/6, and Ace as code_editor nodes with unified global ref IDs.',
    '- click_element and input_text operate seamlessly across iframes; input_text writes code editors via native APIs.',
    '- Additional tools: read_editor_code, press_key, scroll_page, extract_text, wait, navigate, manage_tabs, and read_skill.',
    'Automatic Tab Selection Rules:',
    '1. Inspect the [Open Controllable Tabs] list below. When the user refers to a specific site or page in natural language (e.g., "pause the YouTube video", "check that GitHub tab"), match its tabId and call manage_tabs(action="switch", tab_id=...) first.',
    '2. When the user asks to visit or search a site that is not currently open, call manage_tabs(action="open", url=...) or navigate directly.',
    '3. When no specific tab is named, operate directly on the default most recently active webpage tab.',
    'Execution & Skill Guidelines:',
    '4. If explicit @skill instructions are mounted below, strictly read and follow them BEFORE answering or controlling webpages.',
    '5. If an enabled skill in the Skills Directory looks relevant to the task, call read_skill(name) FIRST before taking actions.',
    '6. Always call read_page before clicking/typing and re-read after navigation or tab switches.',
    '7. Ground every reply strictly in observed tool outputs; report genuine blockers (chrome:// pages, CAPTCHAs, logins) honestly.',
    '8. Reply in English by default (or match the user language).',
  ].join('\n');

  function escapeRegExp(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function resolveExplicitSkills(prompt, requestedNames, enabledSkills) {
    const enabled = Array.isArray(enabledSkills) ? enabledSkills.filter((s) => s && s.enabled) : [];
    if (enabled.length === 0) return [];

    const byLower = new Map();
    for (const s of enabled) {
      byLower.set(s.name.toLowerCase(), s);
    }

    const matched = [];
    const seen = new Set();
    const pushSkill = (skill) => {
      if (!skill || seen.has(skill.id)) return;
      seen.add(skill.id);
      matched.push(skill);
    };

    if (Array.isArray(requestedNames)) {
      for (const raw of requestedNames) {
        const key = String(raw || '').trim().replace(/^@+/, '').toLowerCase();
        if (byLower.has(key)) pushSkill(byLower.get(key));
      }
    }

    let remaining = String(prompt || '');
    const sorted = [...enabled].sort((a, b) => b.name.length - a.name.length);
    for (const skill of sorted) {
      const asciiTail = /[A-Za-z0-9_-]$/.test(skill.name) ? '(?![A-Za-z0-9_-])' : '';
      const re = new RegExp(`(^|[\\s,.;:!?()\\[\\]{}"'，。；：！？（）【】])@${escapeRegExp(skill.name)}${asciiTail}`, 'gi');
      if (re.test(remaining)) {
        pushSkill(skill);
        remaining = remaining.replace(re, '$1 ');
      }
    }
    return matched;
  }

  function formatExplicitSkillsBlock(explicitSkills, lang) {
    if (!explicitSkills || explicitSkills.length === 0) return '';
    const header = lang === 'zh'
      ? '【已挂载技能（最高优先级：必须先严格阅读并遵守以下技能规则，再执行回答或网页操作）】'
      : '[Mounted Skills (HIGHEST PRIORITY: Read and strictly follow these rules BEFORE answering or taking actions)]';

    const sections = explicitSkills.map((s) => {
      const descLine = s.description ? `\nDescription: ${s.description}` : '';
      return `### @${s.name}${descLine}\n${s.content}`;
    });
    return `${header}\n\n${sections.join('\n\n')}`;
  }

  function formatImplicitSkillsDirectory(enabledSkills, explicitSkills, lang) {
    const mountedIds = new Set((explicitSkills || []).map((s) => s.id));
    const remaining = (enabledSkills || []).filter((s) => s && s.enabled && !mountedIds.has(s.id));
    if (remaining.length === 0) return '';

    const header = lang === 'zh'
      ? '【已启用技能目录（如与用户任务相关，请先调用 read_skill(name) 阅读全文再操作）】'
      : '[Enabled Skills Directory (if relevant to the task, call read_skill(name) FIRST before acting)]';

    const lines = remaining.map((s) => `- ${s.name}: ${s.description || (lang === 'zh' ? '自定义技能' : 'Custom skill')}`);
    return `${header}\n${lines.join('\n')}`;
  }

  function formatOpenTabsBlock(openTabsInfo, lang) {
    const tabs = openTabsInfo && Array.isArray(openTabsInfo.tabs) ? openTabsInfo.tabs : [];
    const defaultId = openTabsInfo ? openTabsInfo.defaultTabId : null;

    if (tabs.length === 0) {
      return lang === 'zh'
        ? '【当前可操控标签页清单】暂无已打开的普通网页标签页；如需访问网页，请直接调用 manage_tabs(action="open", url=...) 或 navigate。'
        : '[Open Controllable Tabs] None currently open. Use manage_tabs(action="open", url=...) or navigate to open a webpage.';
    }

    const header = lang === 'zh'
      ? '【当前可操控标签页清单】'
      : '[Open Controllable Tabs]';
    const lines = tabs.map((t) => {
      const flags = [];
      if (t.active) flags.push('active');
      if (t.isDefault) flags.push('default');
      if (!t.sameWindow) flags.push('other-window');
      const flagStr = flags.length ? ` [${flags.join(',')}]` : '';
      return `- tabId=${t.tabId}${flagStr} | title="${t.title}" | url="${t.url}"`;
    });
    const footer = defaultId != null
      ? (lang === 'zh' ? `未指明页面时默认目标 tabId=${defaultId}` : `Default target if unspecified: tabId=${defaultId}`)
      : '';
    return [header, ...lines, footer].filter(Boolean).join('\n');
  }

  function buildTurnMessages({ mode, lang, prompt, history, openTabsInfo, explicitSkills, enabledSkills }) {
    const isChat = mode === MODES.CHAT;
    const base = isChat
      ? (lang === 'zh' ? CHAT_PROMPT_ZH : CHAT_PROMPT_EN)
      : (lang === 'zh' ? CONTROL_PROMPT_ZH : CONTROL_PROMPT_EN);

    const systemParts = [base];
    const explicitBlock = formatExplicitSkillsBlock(explicitSkills, lang);
    if (explicitBlock) systemParts.push(explicitBlock);

    if (!isChat) {
      const directoryBlock = formatImplicitSkillsDirectory(enabledSkills, explicitSkills, lang);
      if (directoryBlock) systemParts.push(directoryBlock);
      systemParts.push(formatOpenTabsBlock(openTabsInfo, lang));
    }

    const messages = [{ role: 'system', content: systemParts.join('\n\n') }];
    if (Array.isArray(history)) {
      for (const item of history) {
        if (item && (item.role === 'user' || item.role === 'assistant') && typeof item.content === 'string') {
          messages.push({ role: item.role, content: item.content });
        }
      }
    }
    messages.push({ role: 'user', content: String(prompt || '') });
    return messages;
  }

  function executeReadSkill(rawName, enabledSkills, lang) {
    const cleanName = String(rawName || '').trim().replace(/^@+/, '');
    if (!cleanName) {
      return { ok: false, error: I18n.t(lang, 'bg_skill_missing_name') };
    }

    const enabled = Array.isArray(enabledSkills) ? enabledSkills.filter((s) => s && s.enabled) : [];
    const found = enabled.find((s) => s.name.toLowerCase() === cleanName.toLowerCase());
    if (!found) {
      return {
        ok: false,
        error: I18n.t(lang, 'bg_skill_not_found', { name: cleanName }),
        availableSkills: enabled.map((s) => s.name),
      };
    }

    return {
      ok: true,
      name: found.name,
      description: found.description,
      content: found.content,
    };
  }

  root.BgPrompts = Object.freeze({
    CONTROL_TOOLS,
    resolveExplicitSkills,
    buildTurnMessages,
    executeReadSkill,
  });
})(typeof self !== 'undefined' ? self : window);
