/**
 * TabAgent-Lite Service Worker (background.js, v1.2.0)
 * Responsibilities:
 * 1. Perform all LLM API fetch requests (using host_permissions: <all_urls> to bypass page CORS)
 * 2. Define OpenAI-compatible Function Calling tools and execute the full browser agent loop
 * 3. Penetrate all same-origin and cross-origin iframes via chrome.scripting.executeScript (allFrames/frameIds)
 * 4. Read/write modern code editors (Monaco, CodeMirror 5/6, Ace) natively via MAIN world + DOM fallbacks
 * Compatibility: Windows 7 Chrome 109 MV3 (no chrome.sidePanel / chrome.runtime.getContexts)
 */

importScripts('i18n.js');

const I18n = self.TabAgentI18n;
const CONFIG_KEY = 'tabagent_config';
const TARGET_TAB_KEY = 'tabagent_target_tab_id';
const INJECTABLE_RE = /^(https?|file):/i;
const CONTENT_SCRIPT_VERSION = '1.2.0';

let boundTargetTabId = null;
const activeRuns = new Map();       // runId -> AbortController
const tabRefRegistries = new Map(); // tabId -> Map<globalRef, { frameId, localRef, kind, editorType }>

chrome.tabs.onRemoved.addListener((tabId) => {
  tabRefRegistries.delete(tabId);
  if (boundTargetTabId === tabId) {
    boundTargetTabId = null;
  }
});

// ── Standard OpenAI JSON Schema Tools ───────────────────────────────────────
const TOOLS = [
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
          ref: {
            type: 'integer',
            description: 'Global element ref ID returned by read_page (works seamlessly across iframes).',
          },
          selector: {
            type: 'string',
            description: 'Fallback CSS selector when no ref is available (searched across all frames).',
          },
          double_click: {
            type: 'boolean',
            description: 'Whether to perform a double-click (default false).',
          },
        },
        required: [],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'input_text',
      description: 'Type or write text into an input, textarea, contenteditable rich-text box, <select> dropdown, OR online code editor (Monaco, CodeMirror 5/6, Ace) — including inside cross-origin iframes. Automatically uses native editor APIs for code editors.',
      parameters: {
        type: 'object',
        properties: {
          ref: {
            type: 'integer',
            description: 'Global element or code_editor ref ID returned by read_page.',
          },
          selector: {
            type: 'string',
            description: 'Fallback CSS selector when no ref is available.',
          },
          text: {
            type: 'string',
            description: 'Full text or source code to write, or option text/value to select.',
          },
          clear_first: {
            type: 'boolean',
            description: 'Whether to replace/clear existing content before writing (default true).',
          },
          press_enter: {
            type: 'boolean',
            description: 'Whether to press Enter after typing (useful for search boxes, default false).',
          },
        },
        required: ['text'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_editor_code',
      description: 'Read the complete source code currently inside a code_editor (Monaco, CodeMirror 5/6, Ace) or textarea/input — including inside cross-origin iframes — without virtualized DOM truncation.',
      parameters: {
        type: 'object',
        properties: {
          ref: {
            type: 'integer',
            description: 'Global ref ID of the code_editor or textarea returned by read_page.',
          },
          selector: {
            type: 'string',
            description: 'Fallback CSS selector if no ref is available.',
          },
        },
        required: [],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'press_key',
      description: 'Send a keyboard key or shortcut (e.g. Enter, Tab, Escape, Backspace, ArrowDown, or Ctrl+S / Ctrl+Enter) to a target element or the currently focused element (works across iframes).',
      parameters: {
        type: 'object',
        properties: {
          key: {
            type: 'string',
            description: 'Key name such as "Enter", "Tab", "Escape", "Backspace", "ArrowDown", "ArrowUp", "s", "a".',
          },
          ref: {
            type: 'integer',
            description: 'Optional global ref ID to focus before pressing the key.',
          },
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
      description: 'Scroll the target webpage, an iframe, or a specific scrollable container (by ref) up, down, to top, or to bottom.',
      parameters: {
        type: 'object',
        properties: {
          direction: {
            type: 'string',
            enum: ['down', 'up', 'top', 'bottom'],
            description: 'Scroll direction (default "down").',
          },
          amount: {
            type: 'integer',
            description: 'Pixels to scroll for up/down (default 600).',
          },
          ref: {
            type: 'integer',
            description: 'Optional ref ID of a scrollable container or an element inside an iframe to scroll.',
          },
          frame_id: {
            type: 'integer',
            description: 'Optional specific frameId (from read_page) to scroll that iframe.',
          },
        },
        required: [],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'extract_text',
      description: 'Extract longer complete text from the whole page, a specific iframe (by frame_id), or a specific element (by ref/selector) — useful for reading long articles, compiler outputs, or test logs.',
      parameters: {
        type: 'object',
        properties: {
          ref: {
            type: 'integer',
            description: 'Optional global ref ID of the element to read text from.',
          },
          selector: {
            type: 'string',
            description: 'Optional CSS selector to read text from.',
          },
          frame_id: {
            type: 'integer',
            description: 'Optional frameId (from read_page) to read full text from that iframe.',
          },
          max_chars: {
            type: 'integer',
            description: 'Maximum characters to return (default 8000, max 20000).',
          },
        },
        required: [],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'navigate',
      description: 'Navigate the target tab to a URL, or perform "back", "forward", or "reload". Waits until the page finishes loading.',
      parameters: {
        type: 'object',
        properties: {
          url: {
            type: 'string',
            description: 'Full http/https URL (e.g. https://www.google.com), or "back", "forward", "reload".',
          },
        },
        required: ['url'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'wait',
      description: 'Pause execution for a specified duration (100 to 10000 ms) to allow dynamic content, AJAX requests, or code execution outputs to finish rendering.',
      parameters: {
        type: 'object',
        properties: {
          ms: {
            type: 'integer',
            description: 'Milliseconds to wait (default 1500, min 100, max 10000).',
          },
        },
        required: [],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'manage_tabs',
      description: 'Manage browser tabs: list all open webpage tabs, switch the agent target to another tab, open a new tab with a URL, or close a tab.',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['list', 'switch', 'open', 'close'],
            description: 'Tab operation to perform.',
          },
          tab_id: {
            type: 'integer',
            description: 'Target tab ID (required for "switch" and "close").',
          },
          url: {
            type: 'string',
            description: 'URL to open (required for "open").',
          },
          activate: {
            type: 'boolean',
            description: 'Whether to bring the tab to focus in the browser window (default true for switch, false for open).',
          },
        },
        required: ['action'],
      },
    },
  },
];

const SYSTEM_PROMPT_ZH = [
  '你是 TabAgent-Lite，一位运行在 Windows 7 Chrome 109 浏览器扩展内的全能网页自动化智能体。',
  '核心能力：',
  '- read_page 会自动穿透主文档及所有同源/跨域 iframe，并自动识别网页代码编辑器（Monaco、CodeMirror 5/6、Ace）为 code_editor 节点，统一分配全局 ref 编号。',
  '- click_element 与 input_text 原生支持跨 iframe 操作；对 code_editor 节点调用 input_text 时会自动通过编辑器原生 API 写入完整代码（无需让用户手动粘贴）。',
  '- 你还可以使用 read_editor_code（读取编辑器完整源码）、press_key（快捷键/按键）、scroll_page（滚动页面或指定容器/iframe）、extract_text（读取完整文本/报错输出）、wait（等待异步渲染/运行结果）、navigate（跳转/刷新/前进后退）和 manage_tabs（多标签页管理）。',
  '操作规范：',
  '1. 当需要了解或操作网页时，首先调用 read_page 获取包含所有 iframe 的元素树与全局 ref 编号。',
  '2. 调用 click_element、input_text、read_editor_code 等工具时，优先使用 read_page 返回的 ref 编号。',
  '3. 遇到在线代码编辑器（code_editor）时，先可用 read_editor_code 查看现有代码，再直接用 input_text（clear_first: true）填入完整代码，然后点击运行/保存/提交按钮，并用 wait + read_page/extract_text 验证运行结果。',
  '4. 每次调用 navigate、切换标签页或触发页面跳转的 click_element 后，原有 ref 编号会失效，请重新调用 read_page 观察新页面。',
  '5. 严格基于工具返回的真实页面数据进行回答，不要编造未观察到的元素或结果。只有当页面确实受浏览器安全策略限制（如 chrome:// 页面、图形验证码或需要用户登录凭据）时，才如实告知用户。',
  '6. 默认使用简体中文回复用户（如用户明确使用英文提问，则可用英文回复）。',
].join('\n');

const SYSTEM_PROMPT_EN = [
  'You are TabAgent-Lite, a full-featured web automation AI agent running inside a Windows 7 Chrome 109 browser extension.',
  'Core capabilities:',
  '- read_page automatically penetrates the main document AND all same-origin/cross-origin iframes, detecting online code editors (Monaco, CodeMirror 5/6, Ace) as code_editor elements with unified global ref IDs.',
  '- click_element and input_text work seamlessly across iframes; calling input_text on a code_editor ref automatically writes full code via native editor APIs (never ask the user to manually paste unless a technical fallback truly fails).',
  '- Additional tools: read_editor_code (read complete editor source code), press_key (keys & shortcuts), scroll_page (page/container/iframe scrolling), extract_text (full text/output extraction), wait (wait for async loads or test runs), navigate (URL/back/forward/reload), and manage_tabs (multi-tab control).',
  'Guidelines:',
  '1. Call read_page first to inspect the page, all iframes, and global ref IDs before acting.',
  '2. Prefer passing global ref IDs from read_page to click_element, input_text, and read_editor_code.',
  '3. For online coding platforms, use read_editor_code if you need the full starter code, write the solution directly with input_text (clear_first: true), click Run/Save/Submit, and verify results with wait + read_page/extract_text.',
  '4. After navigate, tab switching, or clicks that cause page navigation, call read_page again because previous refs become invalid.',
  '5. Base every response strictly on observed tool outputs; never fabricate unseen elements or results. Report genuine blockers (such as chrome:// pages, CAPTCHAs, or login credentials) honestly.',
  '6. Reply in English by default (or match the user language if they write in another language).',
].join('\n');

function getSystemPrompt(lang) {
  return lang === 'zh' ? SYSTEM_PROMPT_ZH : SYSTEM_PROMPT_EN;
}

// ── Helpers & Tab Resolution ────────────────────────────────────────────────
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isControllableTab(tab) {
  return Boolean(tab && typeof tab.url === 'string' && INJECTABLE_RE.test(tab.url));
}

async function getStoredTargetTabId() {
  if (boundTargetTabId != null) return boundTargetTabId;
  const data = await chrome.storage.local.get([TARGET_TAB_KEY]);
  if (data[TARGET_TAB_KEY] != null) {
    boundTargetTabId = Number(data[TARGET_TAB_KEY]);
  }
  return boundTargetTabId;
}

async function setStoredTargetTabId(tabId) {
  boundTargetTabId = tabId != null ? Number(tabId) : null;
  await chrome.storage.local.set({ [TARGET_TAB_KEY]: boundTargetTabId });
}

async function resolveTargetTab(explicitTabId, allowEmptyForNavigate, lang) {
  const candidateId = explicitTabId != null ? Number(explicitTabId) : await getStoredTargetTabId();
  if (candidateId != null) {
    const tab = await chrome.tabs.get(candidateId).catch(() => null);
    if (tab && isControllableTab(tab)) {
      return tab;
    }
  }

  const allTabs = await chrome.tabs.query({});
  const webTabs = allTabs.filter((t) => isControllableTab(t));
  if (webTabs.length > 0) {
    const activeWeb = webTabs.find((t) => t.active) || webTabs[webTabs.length - 1];
    await setStoredTargetTabId(activeWeb.id);
    return activeWeb;
  }

  if (allowEmptyForNavigate) return null;
  throw new Error(I18n.t(lang, 'bg_no_web_tab'));
}

async function waitForTabComplete(tabId, timeoutMs, lang) {
  const limit = timeoutMs || 15000;
  const deadline = Date.now() + limit;
  const current = await chrome.tabs.get(tabId).catch(() => null);
  if (!current) return { ok: false, error: I18n.t(lang, 'bg_tab_closed') };
  if (current.status === 'complete') return { ok: true, tab: current };

  return new Promise((resolve) => {
    let settled = false;
    function finish(result) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearInterval(poller);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      resolve(result);
    }

    function onUpdated(updatedId, info, tab) {
      if (updatedId === tabId && info.status === 'complete') {
        finish({ ok: true, tab });
      }
    }

    chrome.tabs.onUpdated.addListener(onUpdated);

    const poller = setInterval(async () => {
      const t = await chrome.tabs.get(tabId).catch(() => null);
      if (!t) {
        finish({ ok: false, error: I18n.t(lang, 'bg_tab_closed') });
      } else if (t.status === 'complete' || Date.now() >= deadline) {
        finish({ ok: t.status === 'complete', tab: t });
      }
    }, 300);

    const timer = setTimeout(async () => {
      const t = await chrome.tabs.get(tabId).catch(() => null);
      finish({ ok: false, tab: t, warning: I18n.t(lang, 'bg_load_timeout') });
    }, limit);
  });
}

// ── Multi-Frame Dynamic Injection (Main + Cross-Origin Iframes) ─────────────
async function ensureContentScriptInFrames(tabId, targetFrameIds) {
  const probeTarget = Array.isArray(targetFrameIds) && targetFrameIds.length > 0
    ? { tabId, frameIds: targetFrameIds }
    : { tabId, allFrames: true };

  let probeRes = [];
  try {
    probeRes = await chrome.scripting.executeScript({
      target: probeTarget,
      func: (expectedVer) => Boolean(
        window.__tabAgentLite &&
        window.__tabAgentLite.ready &&
        window.__tabAgentLite.version === expectedVer
      ),
      args: [CONTENT_SCRIPT_VERSION],
    });
  } catch (_) {
    // Fallback to top frame if allFrames probe fails unexpectedly
    probeRes = await chrome.scripting.executeScript({
      target: { tabId },
      func: (expectedVer) => Boolean(
        window.__tabAgentLite &&
        window.__tabAgentLite.ready &&
        window.__tabAgentLite.version === expectedVer
      ),
      args: [CONTENT_SCRIPT_VERSION],
    });
  }

  const readyFrameIds = [];
  const unreadyFrameIds = [];
  for (const entry of probeRes || []) {
    if (typeof entry.frameId !== 'number') continue;
    if (entry.result) readyFrameIds.push(entry.frameId);
    else unreadyFrameIds.push(entry.frameId);
  }

  if (unreadyFrameIds.length > 0) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId, frameIds: unreadyFrameIds },
        files: ['content.js'],
      });
      readyFrameIds.push(...unreadyFrameIds);
    } catch (_) {
      // Inject individually so one sandboxed/restricted iframe never blocks the rest
      for (const fid of unreadyFrameIds) {
        try {
          await chrome.scripting.executeScript({
            target: { tabId, frameIds: [fid] },
            files: ['content.js'],
          });
          readyFrameIds.push(fid);
        } catch (__) {}
      }
    }
  }

  return readyFrameIds.sort((a, b) => a - b);
}

async function executeInSpecificFrame(tabId, frameId, action, payload = {}, lang = 'en') {
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (!tab) return { ok: false, error: I18n.t(lang, 'bg_tab_not_found', { tabId }) };
  if (!isControllableTab(tab)) {
    return { ok: false, error: I18n.t(lang, 'bg_tab_restricted', { url: tab.url || 'unknown' }) };
  }

  await ensureContentScriptInFrames(tabId, [frameId]);

  const enrichedPayload = { ...payload, lang };
  const execRes = await chrome.scripting.executeScript({
    target: { tabId, frameIds: [frameId] },
    func: (act, data, activeLang) => {
      if (!window.__tabAgentLite || typeof window.__tabAgentLite.dispatch !== 'function') {
        return {
          ok: false,
          error: activeLang === 'zh' ? 'content.js 未能正确初始化' : 'content.js failed to initialize properly',
        };
      }
      return window.__tabAgentLite.dispatch(act, data);
    },
    args: [action, enrichedPayload, lang],
  });

  if (!execRes || !execRes[0]) {
    return { ok: false, error: I18n.t(lang, 'bg_no_script_result') };
  }
  return execRes[0].result || { ok: false, error: I18n.t(lang, 'bg_empty_script_result') };
}

// ── MAIN-World Native Code Editor Read & Write (Monaco / CodeMirror / Ace) ──
function mainWorldWriteEditorFn(token, editorType, text, clearFirst) {
  const el = document.querySelector(`[data-tabagent-editor-target="${token}"]`);
  if (!el) return { ok: false, fallback: true, reason: 'marker_not_found' };
  el.removeAttribute('data-tabagent-editor-target');

  function tryReactOrVueEditor(startNode) {
    let cur = startNode;
    for (let depth = 0; cur && depth < 8; depth++, cur = cur.parentElement) {
      try {
        const keys = Object.keys(cur);
        for (let i = 0; i < keys.length; i++) {
          const k = keys[i];
          if (k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$')) {
            let fiber = cur[k];
            for (let steps = 0; fiber && steps < 12; steps++, fiber = fiber.return) {
              const cand = (fiber.stateNode && (fiber.stateNode.editor || fiber.stateNode._editor || fiber.stateNode.monacoEditor))
                || (fiber.memoizedProps && (fiber.memoizedProps.editor || fiber.memoizedProps.editorRef && fiber.memoizedProps.editorRef.current));
              if (cand && typeof cand.getModel === 'function' && typeof cand.setValue === 'function') {
                return cand;
              }
            }
          }
          if (k === '__vue__' || k === '__vueParentComponent') {
            const vm = cur[k];
            const cand = vm && (vm.editor || vm.monacoEditor || vm.cm || (vm.exposed && vm.exposed.editor));
            if (cand && typeof cand.setValue === 'function') return cand;
          }
        }
      } catch (_) {}
    }
    return null;
  }

  try {
    // 1. CodeMirror 5
    if (editorType === 'codemirror5' || el.CodeMirror) {
      const cm = el.CodeMirror;
      if (cm && typeof cm.setValue === 'function') {
        const next = clearFirst ? text : `${cm.getValue()}${text}`;
        cm.setValue(next);
        if (typeof cm.save === 'function') {
          try { cm.save(); } catch (_) {}
        }
        return { ok: true, method: 'codemirror5.setValue', length: cm.getValue().length };
      }
    }

    // 2. CodeMirror 6
    if (editorType === 'codemirror6' || el.classList.contains('cm-editor')) {
      const contentEl = el.querySelector('.cm-content');
      const view = (contentEl && contentEl.cmView && contentEl.cmView.view)
        || (el.cmView && el.cmView.view);
      if (view && typeof view.dispatch === 'function' && view.state && view.state.doc) {
        const docLen = view.state.doc.length;
        view.dispatch({
          changes: { from: clearFirst ? 0 : docLen, to: docLen, insert: text },
        });
        return { ok: true, method: 'codemirror6.dispatch', length: view.state.doc.length };
      }
    }

    // 3. Ace Editor
    if (editorType === 'ace' || el.classList.contains('ace_editor')) {
      const aceEd = (el.env && el.env.editor)
        || (window.ace && typeof window.ace.edit === 'function' ? window.ace.edit(el) : null);
      if (aceEd && typeof aceEd.setValue === 'function') {
        const next = clearFirst ? text : `${aceEd.getValue()}${text}`;
        aceEd.setValue(next, -1);
        return { ok: true, method: 'ace.setValue', length: aceEd.getValue().length };
      }
    }

    // 4. Monaco Editor
    if (editorType === 'monaco' || el.classList.contains('monaco-editor')) {
      if (window.monaco && window.monaco.editor) {
        if (typeof window.monaco.editor.getEditors === 'function') {
          const editors = window.monaco.editor.getEditors() || [];
          let targetEd = editors.find((ed) => {
            try {
              const dom = ed.getDomNode && ed.getDomNode();
              return dom && (dom === el || el.contains(dom) || dom.contains(el));
            } catch (_) {
              return false;
            }
          });
          if (!targetEd && editors.length === 1) targetEd = editors[0];
          if (targetEd) {
            const model = targetEd.getModel && targetEd.getModel();
            if (model) {
              const next = clearFirst ? text : `${model.getValue()}${text}`;
              if (typeof targetEd.executeEdits === 'function' && typeof model.getFullModelRange === 'function') {
                targetEd.executeEdits('tabagent', [{
                  range: model.getFullModelRange(),
                  text: next,
                  forceMoveMarkers: true,
                }]);
              } else {
                model.setValue(next);
              }
              return { ok: true, method: 'monaco.editor.executeEdits', length: model.getValue().length };
            }
          }
        }
        if (typeof window.monaco.editor.getModels === 'function') {
          const models = (window.monaco.editor.getModels() || []).filter((m) => m && !m.isDisposed());
          if (models.length > 0) {
            const targetModel = models.length === 1 ? models[0] : (models.find((m) => !m.uri || !String(m.uri).includes('readonly')) || models[models.length - 1]);
            const next = clearFirst ? text : `${targetModel.getValue()}${text}`;
            targetModel.setValue(next);
            return { ok: true, method: 'monaco.model.setValue', length: targetModel.getValue().length };
          }
        }
      }

      const frameworkEd = tryReactOrVueEditor(el);
      if (frameworkEd) {
        const model = frameworkEd.getModel && frameworkEd.getModel();
        const next = clearFirst ? text : `${model ? model.getValue() : (frameworkEd.getValue ? frameworkEd.getValue() : '')}${text}`;
        if (model && typeof frameworkEd.executeEdits === 'function' && typeof model.getFullModelRange === 'function') {
          frameworkEd.executeEdits('tabagent', [{
            range: model.getFullModelRange(),
            text: next,
            forceMoveMarkers: true,
          }]);
        } else {
          frameworkEd.setValue(next);
        }
        return { ok: true, method: 'framework_monaco.setValue', length: next.length };
      }
    }
  } catch (err) {
    return { ok: false, fallback: true, error: err && err.message ? err.message : String(err) };
  }

  return { ok: false, fallback: true };
}

function mainWorldReadEditorFn(token, editorType) {
  const el = document.querySelector(`[data-tabagent-editor-target="${token}"]`);
  if (!el) return { ok: false, fallback: true };
  el.removeAttribute('data-tabagent-editor-target');

  try {
    if (editorType === 'codemirror5' || el.CodeMirror) {
      const cm = el.CodeMirror;
      if (cm && typeof cm.getValue === 'function') {
        return { ok: true, method: 'codemirror5.getValue', code: cm.getValue() };
      }
    }
    if (editorType === 'codemirror6' || el.classList.contains('cm-editor')) {
      const contentEl = el.querySelector('.cm-content');
      const view = (contentEl && contentEl.cmView && contentEl.cmView.view)
        || (el.cmView && el.cmView.view);
      if (view && view.state && view.state.doc) {
        return { ok: true, method: 'codemirror6.doc', code: view.state.doc.toString() };
      }
    }
    if (editorType === 'ace' || el.classList.contains('ace_editor')) {
      const aceEd = (el.env && el.env.editor)
        || (window.ace && typeof window.ace.edit === 'function' ? window.ace.edit(el) : null);
      if (aceEd && typeof aceEd.getValue === 'function') {
        return { ok: true, method: 'ace.getValue', code: aceEd.getValue() };
      }
    }
    if (editorType === 'monaco' || el.classList.contains('monaco-editor')) {
      if (window.monaco && window.monaco.editor) {
        if (typeof window.monaco.editor.getEditors === 'function') {
          const editors = window.monaco.editor.getEditors() || [];
          let targetEd = editors.find((ed) => {
            try {
              const dom = ed.getDomNode && ed.getDomNode();
              return dom && (dom === el || el.contains(dom) || dom.contains(el));
            } catch (_) {
              return false;
            }
          });
          if (!targetEd && editors.length === 1) targetEd = editors[0];
          if (targetEd && typeof targetEd.getValue === 'function') {
            return { ok: true, method: 'monaco.editor.getValue', code: targetEd.getValue() };
          }
        }
        if (typeof window.monaco.editor.getModels === 'function') {
          const models = (window.monaco.editor.getModels() || []).filter((m) => m && !m.isDisposed());
          if (models.length > 0) {
            return { ok: true, method: 'monaco.model.getValue', code: models[0].getValue() };
          }
        }
      }
    }
  } catch (err) {
    return { ok: false, fallback: true, error: err && err.message ? err.message : String(err) };
  }

  return { ok: false, fallback: true };
}

// ── Cross-Frame Orchestrators ───────────────────────────────────────────────
function resolveRefRoute(tabId, rawRef) {
  if (rawRef === undefined || rawRef === null || rawRef === '') return null;
  const clean = String(rawRef).replace(/^ref=/i, '').trim();
  const num = Number(clean);
  const map = tabRefRegistries.get(tabId);
  if (!map) return null;
  return map.get(num) || map.get(clean) || null;
}

async function runMultiFrameReadPage(tabId, args, lang) {
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (!tab) return { ok: false, error: I18n.t(lang, 'bg_tab_not_found', { tabId }) };
  if (!isControllableTab(tab)) {
    return { ok: false, error: I18n.t(lang, 'bg_tab_restricted', { url: tab.url || 'unknown' }) };
  }

  const readyFrameIds = await ensureContentScriptInFrames(tabId);
  const execResults = await chrome.scripting.executeScript({
    target: { tabId, frameIds: readyFrameIds.length ? readyFrameIds : [0] },
    func: (payload) => {
      if (!window.__tabAgentLite || typeof window.__tabAgentLite.dispatch !== 'function') {
        return { ok: false };
      }
      return window.__tabAgentLite.dispatch('read_page', payload);
    },
    args: [{ ...args, lang, structured: true }],
  });

  const sorted = (execResults || [])
    .filter((r) => r && r.result && r.result.ok)
    .sort((a, b) => (a.frameId === 0 ? -1 : b.frameId === 0 ? 1 : a.frameId - b.frameId));

  if (sorted.length === 0) {
    return { ok: false, error: I18n.t(lang, 'bg_no_script_result') };
  }

  const refMap = new Map();
  let nextGlobalRef = 1;
  const treeChunks = [];
  const textChunks = [];
  let topInfo = sorted[0].result;
  let anyTruncated = false;
  let includedFrameCount = 0;

  for (const frameEntry of sorted) {
    const fid = frameEntry.frameId;
    const snap = frameEntry.result;
    if (fid === 0) topInfo = snap;
    if (snap.truncated) anyTruncated = true;

    const entries = Array.isArray(snap.entries) ? snap.entries : [];
    const hasMeaningfulText = typeof snap.pageText === 'string' && snap.pageText.trim().length > 20;

    // Skip empty tracking/ad subframes
    if (fid !== 0 && entries.length === 0 && !hasMeaningfulText) {
      continue;
    }

    includedFrameCount++;
    const frameLines = [];
    if (fid !== 0) {
      const shortUrl = String(snap.url || '').slice(0, 110);
      frameLines.push(`--- Iframe [frameId=${fid}] (${shortUrl}) ---`);
    }

    for (const item of entries) {
      const indent = '  '.repeat(item.depth + (fid === 0 ? 0 : 1));
      if (item.type === 'marker') {
        frameLines.push(`${indent}${item.text}`);
        continue;
      }
      const globalRef = nextGlobalRef++;
      refMap.set(globalRef, {
        frameId: fid,
        localRef: item.localRef,
        kind: item.kind || 'element',
        editorType: item.editorType || null,
      });

      let line = `${indent}- [ref=${globalRef}] ${item.role}`;
      if (item.label) line += ` "${item.label}"`;
      if (item.meta && item.meta.length) line += ` (${item.meta.join(', ')})`;
      frameLines.push(line);
    }

    if (frameLines.length > 0) {
      treeChunks.push(frameLines.join('\n'));
    }

    if (snap.pageText && snap.pageText.trim()) {
      if (fid === 0) {
        textChunks.push(snap.pageText.trim());
      } else {
        textChunks.push(`[Iframe frameId=${fid}]\n${snap.pageText.trim().slice(0, 1500)}`);
      }
    }
  }

  tabRefRegistries.set(tabId, refMap);

  return {
    ok: true,
    url: topInfo.url || tab.url,
    title: topInfo.title || tab.title || '',
    scroll: topInfo.scroll || null,
    frameCount: includedFrameCount,
    elementCount: refMap.size,
    truncated: anyTruncated,
    tree: treeChunks.join('\n') || (lang === 'zh' ? '(未检测到可交互元素)' : '(no interactive elements found)'),
    pageText: textChunks.join('\n\n').slice(0, 4500),
  };
}

async function runActionWithCrossFrameRouting(tabId, action, args, lang) {
  // 1. Route by global ref if provided
  if (args.ref !== undefined && args.ref !== null && args.ref !== '') {
    const route = resolveRefRoute(tabId, args.ref);
    if (!route) {
      return {
        ok: false,
        error: I18n.t(lang, 'bg_ref_expired', { ref: args.ref }),
      };
    }

    // Special native MAIN-world path for code_editor on input_text
    if (action === 'input_text' && route.kind === 'code_editor') {
      return runCodeEditorWrite(tabId, route, args, lang);
    }

    const res = await executeInSpecificFrame(
      tabId,
      route.frameId,
      action,
      { ...args, ref: route.localRef },
      lang
    );
    if (res && res.ok) {
      res.ref = Number(args.ref);
      res.frameId = route.frameId;
    }
    return res;
  }

  // 2. Route by explicit frame_id if provided
  if (args.frame_id !== undefined && args.frame_id !== null) {
    return executeInSpecificFrame(tabId, Number(args.frame_id), action, args, lang);
  }

  // 3. Route by selector across all frames (main frame first, then subframes)
  if (args.selector) {
    const frameIds = await ensureContentScriptInFrames(tabId);
    let lastError = null;
    for (const fid of frameIds) {
      const res = await executeInSpecificFrame(tabId, fid, action, args, lang);
      if (res && res.ok) {
        res.frameId = fid;
        return res;
      }
      lastError = res;
      if (res && !res.notFound) {
        // Matched element but failed for a real reason (e.g., disabled)
        return res;
      }
    }
    return lastError || { ok: false, error: I18n.t(lang, 'bg_no_script_result') };
  }

  // 4. Default to top frame (frameId = 0)
  return executeInSpecificFrame(tabId, 0, action, args, lang);
}

async function runCodeEditorWrite(tabId, route, args, lang) {
  const token = `ta_w_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  const prep = await executeInSpecificFrame(
    tabId,
    route.frameId,
    'prepare_editor_target',
    { ref: route.localRef, token, mode: 'write', highlight: true },
    lang
  );
  if (!prep || !prep.ok) return prep || { ok: false, error: I18n.t(lang, 'bg_no_script_result') };

  const editorType = prep.editorType || route.editorType;
  const text = String(args.text ?? '');
  const clearFirst = args.clear_first !== false;

  // Attempt native MAIN-world editor API first (Chrome 95+ / Win7 Chrome 109 supported)
  try {
    const mainRes = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [route.frameId] },
      world: 'MAIN',
      func: mainWorldWriteEditorFn,
      args: [token, editorType, text, clearFirst],
    });
    const outcome = mainRes && mainRes[0] && mainRes[0].result;
    if (outcome && outcome.ok) {
      return {
        ok: true,
        action: 'input_editor',
        method: outcome.method,
        editorType,
        ref: Number(args.ref),
        frameId: route.frameId,
        length: outcome.length,
      };
    }
  } catch (_) {
    // Fall through to DOM execCommand/paste fallback
  }

  const fb = await executeInSpecificFrame(
    tabId,
    route.frameId,
    'fallback_editor_input',
    { ref: route.localRef, text, clear_first: clearFirst },
    lang
  );
  if (fb && fb.ok) {
    fb.ref = Number(args.ref);
    fb.frameId = route.frameId;
  }
  return fb;
}

async function runReadEditorCode(tabId, args, lang) {
  let route = null;
  if (args.ref !== undefined && args.ref !== null && args.ref !== '') {
    route = resolveRefRoute(tabId, args.ref);
    if (!route) {
      return { ok: false, error: I18n.t(lang, 'bg_ref_expired', { ref: args.ref }) };
    }
  }

  const frameId = route ? route.frameId : (args.frame_id != null ? Number(args.frame_id) : 0);
  const localArgs = route ? { ref: route.localRef } : { selector: args.selector };
  const token = `ta_r_${Date.now()}_${Math.random().toString(16).slice(2)}`;

  const prep = await executeInSpecificFrame(
    tabId,
    frameId,
    'prepare_editor_target',
    { ...localArgs, token, mode: 'read', highlight: false },
    lang
  );
  if (!prep || !prep.ok) return prep || { ok: false, error: I18n.t(lang, 'bg_no_script_result') };

  const editorType = prep.editorType || (route && route.editorType);
  if (editorType) {
    try {
      const mainRes = await chrome.scripting.executeScript({
        target: { tabId, frameIds: [frameId] },
        world: 'MAIN',
        func: mainWorldReadEditorFn,
        args: [token, editorType],
      });
      const outcome = mainRes && mainRes[0] && mainRes[0].result;
      if (outcome && outcome.ok) {
        const code = String(outcome.code || '');
        return {
          ok: true,
          method: outcome.method,
          editorType,
          frameId,
          totalLength: code.length,
          truncated: code.length > 14000,
          code: code.slice(0, 14000),
        };
      }
    } catch (_) {}
  }

  // Fallback to extract_text (works for textarea / input / contenteditable)
  return executeInSpecificFrame(
    tabId,
    frameId,
    'extract_text',
    { ...localArgs, max_chars: 14000 },
    lang
  );
}

// ── Execute Tool Calls ──────────────────────────────────────────────────────
async function executeToolCall(name, args, context) {
  const lang = context.lang || 'en';
  switch (name) {
    case 'read_page': {
      const tab = await resolveTargetTab(context.targetTabId, false, lang);
      context.targetTabId = tab.id;
      return runMultiFrameReadPage(tab.id, args, lang);
    }

    case 'click_element': {
      const tab = await resolveTargetTab(context.targetTabId, false, lang);
      context.targetTabId = tab.id;
      const clickRes = await runActionWithCrossFrameRouting(tab.id, 'click_element', args, lang);
      if (clickRes && clickRes.ok) {
        await sleep(250);
        const refreshed = await chrome.tabs.get(tab.id).catch(() => null);
        if (refreshed && refreshed.status === 'loading') {
          const loaded = await waitForTabComplete(tab.id, 10000, lang);
          if (loaded.tab) {
            clickRes.url = loaded.tab.url;
            clickRes.title = loaded.tab.title;
            clickRes.navigated = true;
          }
        }
      }
      return clickRes;
    }

    case 'input_text': {
      const tab = await resolveTargetTab(context.targetTabId, false, lang);
      context.targetTabId = tab.id;
      const inputRes = await runActionWithCrossFrameRouting(tab.id, 'input_text', args, lang);
      if (inputRes && inputRes.ok && args.press_enter) {
        await sleep(350);
        const refreshed = await chrome.tabs.get(tab.id).catch(() => null);
        if (refreshed && refreshed.status === 'loading') {
          const loaded = await waitForTabComplete(tab.id, 10000, lang);
          if (loaded.tab) {
            inputRes.url = loaded.tab.url;
            inputRes.title = loaded.tab.title;
            inputRes.navigated = true;
          }
        }
      }
      return inputRes;
    }

    case 'read_editor_code': {
      const tab = await resolveTargetTab(context.targetTabId, false, lang);
      context.targetTabId = tab.id;
      return runReadEditorCode(tab.id, args, lang);
    }

    case 'press_key': {
      const tab = await resolveTargetTab(context.targetTabId, false, lang);
      context.targetTabId = tab.id;
      return runActionWithCrossFrameRouting(tab.id, 'press_key', args, lang);
    }

    case 'scroll_page': {
      const tab = await resolveTargetTab(context.targetTabId, false, lang);
      context.targetTabId = tab.id;
      return runActionWithCrossFrameRouting(tab.id, 'scroll_page', args, lang);
    }

    case 'extract_text': {
      const tab = await resolveTargetTab(context.targetTabId, false, lang);
      context.targetTabId = tab.id;
      return runActionWithCrossFrameRouting(tab.id, 'extract_text', args, lang);
    }

    case 'wait': {
      const ms = Math.min(Math.max(Number(args.ms) || 1500, 100), 10000);
      await sleep(ms);
      return { ok: true, waitedMs: ms };
    }

    case 'manage_tabs': {
      const action = String(args.action || '').toLowerCase();
      if (action === 'list') {
        const allTabs = await chrome.tabs.query({});
        const webTabs = allTabs
          .filter((t) => isControllableTab(t))
          .map((t) => ({
            tabId: t.id,
            title: (t.title || '').slice(0, 80),
            url: (t.url || '').slice(0, 140),
            active: Boolean(t.active),
            isCurrentTarget: t.id === context.targetTabId,
          }));
        return { ok: true, count: webTabs.length, tabs: webTabs };
      }

      if (action === 'switch') {
        const tid = Number(args.tab_id);
        if (!Number.isFinite(tid)) return { ok: false, error: I18n.t(lang, 'bg_tab_invalid_id') };
        const tab = await chrome.tabs.get(tid).catch(() => null);
        if (!tab) return { ok: false, error: I18n.t(lang, 'bg_tab_not_found', { tabId: tid }) };
        if (!isControllableTab(tab)) {
          return { ok: false, error: I18n.t(lang, 'bg_tab_restricted', { url: tab.url || 'unknown' }) };
        }
        context.targetTabId = tab.id;
        await setStoredTargetTabId(tab.id);
        if (args.activate !== false) {
          await chrome.tabs.update(tab.id, { active: true }).catch(() => {});
        }
        return { ok: true, tabId: tab.id, url: tab.url, title: tab.title };
      }

      if (action === 'open') {
        let targetUrl = String(args.url || '').trim();
        if (!targetUrl) return { ok: false, error: I18n.t(lang, 'bg_nav_missing_url') };
        if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(targetUrl)) {
          targetUrl = `https://${targetUrl}`;
        }
        if (!/^https?:\/\//i.test(targetUrl)) {
          return { ok: false, error: I18n.t(lang, 'bg_nav_http_only', { url: targetUrl }) };
        }
        const newTab = await chrome.tabs.create({ url: targetUrl, active: Boolean(args.activate) });
        context.targetTabId = newTab.id;
        await setStoredTargetTabId(newTab.id);
        await sleep(200);
        const loaded = await waitForTabComplete(newTab.id, 15000, lang);
        const finalTab = loaded.tab || (await chrome.tabs.get(newTab.id).catch(() => newTab));
        return { ok: true, tabId: finalTab.id, url: finalTab.url || targetUrl, title: finalTab.title || '' };
      }

      if (action === 'close') {
        const tid = Number(args.tab_id);
        if (!Number.isFinite(tid)) return { ok: false, error: I18n.t(lang, 'bg_tab_invalid_id') };
        await chrome.tabs.remove(tid);
        tabRefRegistries.delete(tid);
        if (context.targetTabId === tid) {
          context.targetTabId = null;
          await setStoredTargetTabId(null);
        }
        return { ok: true, closedTabId: tid };
      }

      return { ok: false, error: I18n.t(lang, 'bg_unknown_tool', { name: `manage_tabs.${action}` }) };
    }

    case 'navigate': {
      const rawUrl = String(args.url || '').trim();
      if (!rawUrl) return { ok: false, error: I18n.t(lang, 'bg_nav_missing_url') };

      let tab = await resolveTargetTab(context.targetTabId, true, lang);
      const lower = rawUrl.toLowerCase();

      if (lower === 'back' || lower === 'forward' || lower === 'reload') {
        if (!tab) return { ok: false, error: I18n.t(lang, 'bg_nav_no_tab') };
        if (lower === 'back') await chrome.tabs.goBack(tab.id);
        else if (lower === 'forward') await chrome.tabs.goForward(tab.id);
        else await chrome.tabs.reload(tab.id);

        await sleep(200);
        const loaded = await waitForTabComplete(tab.id, 15000, lang);
        const finalTab = loaded.tab || (await chrome.tabs.get(tab.id).catch(() => tab));
        return { ok: true, tabId: finalTab.id, url: finalTab.url, title: finalTab.title };
      }

      let targetUrl = rawUrl;
      if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(targetUrl)) {
        targetUrl = `https://${targetUrl}`;
      }
      if (!/^https?:\/\//i.test(targetUrl)) {
        return { ok: false, error: I18n.t(lang, 'bg_nav_http_only', { url: rawUrl }) };
      }

      if (!tab) {
        tab = await chrome.tabs.create({ url: targetUrl, active: false });
      } else {
        await chrome.tabs.update(tab.id, { url: targetUrl });
      }

      context.targetTabId = tab.id;
      await setStoredTargetTabId(tab.id);

      await sleep(200);
      const loaded = await waitForTabComplete(tab.id, 15000, lang);
      const finalTab = loaded.tab || (await chrome.tabs.get(tab.id).catch(() => tab));
      return {
        ok: true,
        tabId: finalTab.id,
        url: finalTab.url || targetUrl,
        title: finalTab.title || '',
        warning: loaded.warning,
      };
    }

    default:
      return { ok: false, error: I18n.t(lang, 'bg_unknown_tool', { name }) };
  }
}

// ── LLM API URL Normalization & Fetch ───────────────────────────────────────
function normalizeApiUrl(rawUrl, lang) {
  const clean = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!clean) throw new Error(I18n.t(lang, 'bg_missing_api_url'));
  if (/\/chat\/completions$/i.test(clean) || /\/completions$/i.test(clean)) {
    return clean;
  }
  if (/\/v\d+(beta\d*)?(\/openai)?$/i.test(clean)) {
    return `${clean}/chat/completions`;
  }
  return `${clean}/v1/chat/completions`;
}

async function callLlmApi({ apiUrl, apiKey, model, messages, signal, lang }) {
  const endpoint = normalizeApiUrl(apiUrl, lang);
  const headers = {
    'Content-Type': 'application/json',
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const body = {
    model,
    messages,
    tools: TOOLS,
    tool_choice: 'auto',
    temperature: 0.2,
  };

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal,
  });

  const rawText = await response.text();
  let json = null;
  try {
    json = JSON.parse(rawText);
  } catch (_) {
    json = null;
  }

  if (!response.ok) {
    const errDetail = (json && json.error && (json.error.message || JSON.stringify(json.error)))
      || rawText.slice(0, 300)
      || `HTTP ${response.status}`;
    throw new Error(I18n.t(lang, 'bg_api_error', { status: response.status, detail: errDetail }));
  }

  if (!json || !Array.isArray(json.choices) || json.choices.length === 0) {
    throw new Error(I18n.t(lang, 'bg_bad_response'));
  }

  return json.choices[0].message;
}

// ── Agent ReAct / Function Calling Loop ─────────────────────────────────────
function safePost(port, payload) {
  try {
    port.postMessage(payload);
  } catch (_) {}
}

function truncateToolOutput(obj, maxChars = 18000) {
  const str = JSON.stringify(obj);
  if (str.length <= maxChars) return str;
  if (obj && typeof obj === 'object' && typeof obj.tree === 'string') {
    const copy = {
      ...obj,
      tree: `${obj.tree.slice(0, 12000)}\n...(truncated)`,
      pageText: String(obj.pageText || '').slice(0, 2000),
    };
    return JSON.stringify(copy).slice(0, maxChars);
  }
  return `${str.slice(0, maxChars)}...(truncated)`;
}

function trimOldToolOutputsIfNeeded(messages, lang, maxTotalChars = 120000) {
  let total = 0;
  for (const m of messages) {
    total += typeof m.content === 'string' ? m.content.length : 0;
  }
  if (total <= maxTotalChars) return;

  const protectTailFrom = Math.max(2, messages.length - 8);
  for (let i = 1; i < protectTailFrom && total > maxTotalChars; i++) {
    const msg = messages[i];
    if (msg.role === 'tool' && typeof msg.content === 'string' && msg.content.length > 600) {
      const compact = JSON.stringify({
        ok: true,
        tool: msg.name,
        note: I18n.t(lang, 'bg_snapshot_folded'),
      });
      total -= msg.content.length - compact.length;
      msg.content = compact;
    }
  }
}

function resolveStepLimit(rawValue) {
  if (rawValue === undefined || rawValue === null || rawValue === '') return 50;
  const n = Math.floor(Number(rawValue));
  if (!Number.isFinite(n) || n < 0) return 50;
  if (n === 0 || n > 50) return Infinity;
  return n;
}

async function runAgentLoop({ runId, prompt, history, targetTabId, lang: requestedLang, port }) {
  const controller = new AbortController();
  activeRuns.set(runId, controller);

  let lang = requestedLang === 'zh' || requestedLang === 'en'
    ? requestedLang
    : (await I18n.loadLanguagePreference()).lang;

  try {
    const cfgRes = await chrome.storage.local.get([CONFIG_KEY]);
    const cfg = cfgRes[CONFIG_KEY] || {};
    if (!cfg.apiUrl || !cfg.model) {
      throw new Error(I18n.t(lang, 'bg_missing_config'));
    }

    const maxSteps = resolveStepLimit(cfg.maxSteps);
    const maxStepsDisplay = Number.isFinite(maxSteps) ? maxSteps : null;
    const context = {
      targetTabId: targetTabId != null ? Number(targetTabId) : await getStoredTargetTabId(),
      lang,
    };

    const loopMessages = [{ role: 'system', content: getSystemPrompt(lang) }];
    if (Array.isArray(history)) {
      for (const item of history) {
        if (item && (item.role === 'user' || item.role === 'assistant') && typeof item.content === 'string') {
          loopMessages.push({ role: item.role, content: item.content });
        }
      }
    }
    loopMessages.push({ role: 'user', content: prompt });

    const executedSteps = [];
    let toolStepCounter = 0;

    for (let round = 1; round <= maxSteps; round++) {
      if (controller.signal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      safePost(port, {
        type: 'RUN_STATUS',
        runId,
        phase: 'thinking',
        step: round,
        maxSteps: maxStepsDisplay,
      });

      trimOldToolOutputsIfNeeded(loopMessages, lang);

      const assistantMsg = await callLlmApi({
        apiUrl: cfg.apiUrl,
        apiKey: cfg.apiKey || '',
        model: cfg.model,
        messages: loopMessages,
        signal: controller.signal,
        lang,
      });

      let toolCalls = Array.isArray(assistantMsg.tool_calls) ? assistantMsg.tool_calls : [];
      if (toolCalls.length === 0 && assistantMsg.function_call) {
        toolCalls = [{
          id: `legacy_call_${round}`,
          type: 'function',
          function: assistantMsg.function_call,
        }];
      }

      if (toolCalls.length === 0) {
        safePost(port, {
          type: 'RUN_COMPLETE',
          runId,
          content: assistantMsg.content || I18n.t(lang, 'bg_done_fallback'),
          steps: executedSteps,
          targetTabId: context.targetTabId,
        });
        return;
      }

      loopMessages.push({
        role: 'assistant',
        content: assistantMsg.content ?? null,
        tool_calls: toolCalls,
      });

      for (const tc of toolCalls) {
        if (controller.signal.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }

        const fnName = tc.function && tc.function.name;
        const callId = tc.id || `call_${++toolStepCounter}`;
        let parsedArgs = {};
        let parseError = null;

        try {
          const rawArgs = tc.function && typeof tc.function.arguments === 'string'
            ? tc.function.arguments.trim()
            : '';
          parsedArgs = rawArgs ? JSON.parse(rawArgs) : {};
        } catch (err) {
          parseError = I18n.t(lang, 'bg_bad_tool_args', { error: err.message });
        }

        const stepNum = ++toolStepCounter;
        safePost(port, {
          type: 'RUN_STATUS',
          runId,
          phase: 'executing_tool',
          step: round,
          maxSteps: maxStepsDisplay,
          detail: fnName,
        });

        safePost(port, {
          type: 'TOOL_CALL_START',
          runId,
          step: stepNum,
          toolCallId: callId,
          name: fnName,
          args: parsedArgs,
        });

        const startedAt = Date.now();
        let toolResult;
        if (parseError) {
          toolResult = { ok: false, error: parseError };
        } else {
          try {
            toolResult = await executeToolCall(fnName, parsedArgs, context);
          } catch (err) {
            toolResult = { ok: false, error: err && err.message ? err.message : String(err) };
          }
        }
        const durationMs = Date.now() - startedAt;
        const ok = Boolean(toolResult && toolResult.ok !== false);

        executedSteps.push({
          step: stepNum,
          toolCallId: callId,
          name: fnName,
          args: parsedArgs,
          ok,
          result: toolResult,
          durationMs,
        });

        safePost(port, {
          type: 'TOOL_CALL_RESULT',
          runId,
          step: stepNum,
          toolCallId: callId,
          name: fnName,
          args: parsedArgs,
          ok,
          result: toolResult,
          durationMs,
          targetTabId: context.targetTabId,
        });

        loopMessages.push({
          role: 'tool',
          tool_call_id: callId,
          name: fnName,
          content: truncateToolOutput(toolResult),
        });
      }
    }

    safePost(port, {
      type: 'RUN_COMPLETE',
      runId,
      content: I18n.t(lang, 'bg_max_steps_reached', { maxSteps }),
      steps: executedSteps,
      targetTabId: context.targetTabId,
    });
  } catch (err) {
    if (err && err.name === 'AbortError') {
      safePost(port, { type: 'RUN_ABORTED', runId });
    } else {
      safePost(port, {
        type: 'RUN_ERROR',
        runId,
        error: err && err.message ? err.message : String(err),
      });
    }
  } finally {
    activeRuns.delete(runId);
  }
}

// ── Port & Runtime Message Listeners ────────────────────────────────────────
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'tabagent-chat') return;

  port.onMessage.addListener((msg) => {
    if (!msg || !msg.type) return;
    if (msg.type === 'PING') {
      safePost(port, { type: 'PONG' });
      return;
    }
    if (msg.type === 'START_CHAT') {
      void runAgentLoop({
        runId: msg.runId,
        prompt: msg.prompt,
        history: msg.history,
        targetTabId: msg.targetTabId,
        lang: msg.lang,
        port,
      });
      return;
    }
    if (msg.type === 'STOP_CHAT' && msg.runId) {
      const ctrl = activeRuns.get(msg.runId);
      if (ctrl) ctrl.abort();
    }
  });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || !message.type) return false;
  if (message.type === 'SET_TARGET_TAB') {
    setStoredTargetTabId(message.tabId)
      .then(() => sendResponse({ ok: true, targetTabId: boundTargetTabId }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }
  return false;
});
