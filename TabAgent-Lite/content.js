/**
 * TabAgent-Lite Content Script (v1.3.0)
 * Dynamically injected into the main frame and all subframes (including cross-origin iframes)
 * via chrome.scripting.executeScript({ target: { tabId, allFrames: true } }).
 * Windows 7 Chrome 109 compatible: avoids scrollIntoView({ behavior: 'instant' }) and ES2023+ syntax.
 */
(function () {
  'use strict';

  if (window.__tabAgentLite && window.__tabAgentLite.ready && window.__tabAgentLite.version === '1.3.0') {
    return;
  }

  const NODE_SCAN_BUDGET = 5000;
  const LABEL_MAX_CHARS = 80;
  const TREE_MAX_DEPTH = 15;

  const NATIVE_INTERACTIVE_TAGS = new Set([
    'a', 'button', 'input', 'select', 'textarea', 'summary', 'label', 'option',
  ]);

  const ARIA_INTERACTIVE_ROLES = new Set([
    'button', 'link', 'checkbox', 'radio', 'textbox', 'combobox', 'listbox',
    'slider', 'switch', 'tab', 'menuitem', 'menuitemcheckbox', 'menuitemradio',
    'option', 'searchbox', 'spinbutton', 'treeitem',
  ]);

  const SENSITIVE_AUTOCOMPLETE_FIELDS = [
    'current-password',
    'new-password',
    'one-time-code',
    'cc-number',
    'cc-csc',
    'cc-exp',
    'cc-exp-month',
    'cc-exp-year',
  ];

  const EDITOR_LABELS = {
    monaco: 'Monaco Code Editor',
    codemirror5: 'CodeMirror 5 Code Editor',
    codemirror6: 'CodeMirror 6 Code Editor',
    ace: 'Ace Code Editor',
  };

  const registry = {
    nextId: 0,
    byRef: Object.create(null), // localRef -> { node, offset, kind, editorType }
    byNode: new WeakMap(),      // node -> localRef
    overlayTimer: null,
  };

  function msg(lang, enText, zhText) {
    return lang === 'zh' ? zhText : enText;
  }

  function detectCodeEditorType(node) {
    if (!node || !node.classList) return null;
    if (node.classList.contains('monaco-editor')) return 'monaco';
    if (node.classList.contains('CodeMirror')) return 'codemirror5';
    if (node.classList.contains('cm-editor')) return 'codemirror6';
    if (node.classList.contains('ace_editor')) return 'ace';
    return null;
  }

  function getEditorPreviewText(node, editorType) {
    try {
      let sourceNode = node;
      if (editorType === 'monaco') {
        sourceNode = node.querySelector('.view-lines') || node;
      } else if (editorType === 'codemirror5') {
        sourceNode = node.querySelector('.CodeMirror-code') || node;
      } else if (editorType === 'codemirror6') {
        sourceNode = node.querySelector('.cm-content') || node;
      } else if (editorType === 'ace') {
        sourceNode = node.querySelector('.ace_content') || node;
      }
      const text = String(sourceNode.innerText || sourceNode.textContent || '')
        .replace(/\u00a0/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return text.slice(0, 70);
    } catch (_) {
      return '';
    }
  }

  function detectElementRole(node) {
    const editorType = detectCodeEditorType(node);
    if (editorType) return 'code_editor';

    const explicitRole = node.getAttribute && node.getAttribute('role');
    if (explicitRole) return explicitRole.toLowerCase();

    const tagName = node.tagName ? node.tagName.toLowerCase() : '';
    if (tagName === 'input') {
      const inputType = (node.getAttribute('type') || 'text').toLowerCase();
      if (inputType === 'submit' || inputType === 'button' || inputType === 'reset' || inputType === 'file') {
        return 'button';
      }
      if (inputType === 'checkbox') return 'checkbox';
      if (inputType === 'radio') return 'radio';
      if (inputType === 'range') return 'slider';
      if (inputType === 'search') return 'searchbox';
      if (inputType === 'number') return 'spinbutton';
      return 'textbox';
    }

    const semanticRoles = {
      a: 'link',
      button: 'button',
      select: 'combobox',
      option: 'option',
      textarea: 'textbox',
      summary: 'button',
      label: 'label',
      h1: 'heading',
      h2: 'heading',
      h3: 'heading',
      h4: 'heading',
      h5: 'heading',
      h6: 'heading',
      img: 'image',
      nav: 'navigation',
      main: 'main',
      header: 'banner',
      footer: 'contentinfo',
      form: 'form',
    };
    return semanticRoles[tagName] || 'generic';
  }

  function isSensitiveField(node) {
    const inputType = (node.getAttribute && node.getAttribute('type') || '').toLowerCase();
    if (inputType === 'password' || inputType === 'hidden') return true;
    const autoComplete = (node.getAttribute && node.getAttribute('autocomplete') || '').toLowerCase();
    return SENSITIVE_AUTOCOMPLETE_FIELDS.some((token) => autoComplete.includes(token));
  }

  function getDirectText(node) {
    let buffer = '';
    for (const child of node.childNodes || []) {
      if (child.nodeType === Node.TEXT_NODE) {
        buffer += child.textContent;
      }
    }
    return buffer.replace(/\s+/g, ' ').trim();
  }

  function getFullText(node) {
    return String(node.innerText || node.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function isInteractiveNode(node) {
    if (detectCodeEditorType(node)) return true;
    const tagName = node.tagName ? node.tagName.toLowerCase() : '';
    if (NATIVE_INTERACTIVE_TAGS.has(tagName)) {
      if (tagName === 'input' && (node.getAttribute('type') || '').toLowerCase() === 'hidden') {
        return false;
      }
      return true;
    }
    const role = (node.getAttribute && node.getAttribute('role') || '').toLowerCase();
    if (ARIA_INTERACTIVE_ROLES.has(role)) return true;
    if (node.isContentEditable) return true;
    if (node.hasAttribute && (node.hasAttribute('onclick') || node.hasAttribute('tabindex'))) return true;
    return false;
  }

  function extractLabelText(node) {
    const ariaLabel = node.getAttribute && node.getAttribute('aria-label');
    if (ariaLabel && ariaLabel.trim()) return ariaLabel.trim();

    if (node.id) {
      try {
        const root = node.getRootNode();
        if (root && root.querySelector) {
          const boundLabel = root.querySelector(`label[for="${CSS.escape(node.id)}"]`);
          if (boundLabel) {
            const labelContent = getDirectText(boundLabel) || getFullText(boundLabel);
            if (labelContent) return labelContent;
          }
        }
      } catch (_) {}
    }

    const parentLabel = node.closest && node.closest('label');
    if (parentLabel) {
      const labelContent = getDirectText(parentLabel) || getFullText(parentLabel);
      if (labelContent) return labelContent;
    }

    const attrKeys = ['placeholder', 'title', 'alt'];
    for (const key of attrKeys) {
      const val = node.getAttribute && node.getAttribute(key);
      if (val && val.trim()) return val.trim();
    }
    return '';
  }

  function computeElementLabel(node) {
    const editorType = detectCodeEditorType(node);
    if (editorType) {
      const explicit = extractLabelText(node);
      return explicit || EDITOR_LABELS[editorType] || 'Code Editor';
    }

    const labelledBy = node.getAttribute && node.getAttribute('aria-labelledby');
    if (labelledBy) {
      const root = node.getRootNode();
      const chunks = labelledBy.split(/\s+/).map((id) => {
        try {
          const target = root && root.getElementById ? root.getElementById(id) : document.getElementById(id);
          return target ? (getDirectText(target) || getFullText(target)) : '';
        } catch (_) {
          return '';
        }
      });
      const merged = chunks.filter(Boolean).join(' ').trim();
      if (merged) return merged.slice(0, LABEL_MAX_CHARS);
    }

    const labelStr = extractLabelText(node);
    if (labelStr) return labelStr.slice(0, LABEL_MAX_CHARS);

    const tagName = node.tagName ? node.tagName.toLowerCase() : '';
    if (tagName === 'input' || tagName === 'textarea') {
      const val = node.value || '';
      if (val) return isSensitiveField(node) ? '[redacted]' : `value: ${val.slice(0, LABEL_MAX_CHARS)}`;
    }
    if (tagName === 'select') {
      const selected = node.options && node.options[node.selectedIndex];
      if (selected) return selected.textContent.replace(/\s+/g, ' ').trim().slice(0, LABEL_MAX_CHARS);
    }
    if (tagName === 'img') return '';

    const own = getDirectText(node);
    if (own) return own.slice(0, LABEL_MAX_CHARS);

    if (isInteractiveNode(node) || /^h[1-6]$/.test(tagName)) {
      const nested = getFullText(node);
      if (nested) return nested.slice(0, LABEL_MAX_CHARS);
    }
    return '';
  }

  function isElementHidden(node) {
    if (node.hidden || (node.getAttribute && node.getAttribute('aria-hidden') === 'true')) {
      return true;
    }
    const win = node.ownerDocument && node.ownerDocument.defaultView ? node.ownerDocument.defaultView : window;
    const computed = win.getComputedStyle(node);
    if (!computed) return false;
    if (computed.display === 'none' || computed.visibility === 'hidden' || computed.opacity === '0') {
      return true;
    }
    const tagName = node.tagName ? node.tagName.toLowerCase() : '';
    if (tagName === 'option') return false;
    const box = node.getBoundingClientRect();
    if (box.width === 0 && box.height === 0) {
      if (node.offsetParent === null && computed.position !== 'fixed' && tagName !== 'body' && tagName !== 'html') {
        return true;
      }
      if (!NATIVE_INTERACTIVE_TAGS.has(tagName) && !detectCodeEditorType(node)) return true;
    }
    return false;
  }

  function assignElementRef(node, offset, kind, editorType) {
    let refId = registry.byNode.get(node);
    if (refId == null) {
      refId = ++registry.nextId;
      registry.byNode.set(node, refId);
    }
    registry.byRef[refId] = {
      node,
      offset: offset || { x: 0, y: 0 },
      kind: kind || 'element',
      editorType: editorType || null,
    };
    return refId;
  }

  function formatCompactHref(rawHref) {
    try {
      const parsed = new URL(rawHref, document.baseURI);
      return (parsed.pathname + parsed.search).slice(0, 60) || '/';
    } catch (_) {
      return String(rawHref).slice(0, 60);
    }
  }

  function sanitizeAttr(value) {
    return String(value).replace(/"/g, "'").replace(/\n/g, ' ').slice(0, LABEL_MAX_CHARS);
  }

  // ── Accessibility Tree & Page Snapshot Extraction ─────────────────────────
  function extractPageSnapshot(options = {}) {
    const lang = options.lang === 'zh' ? 'zh' : 'en';
    const mode = options.filter === 'all' ? 'all' : 'interactive';
    const maxItems = Math.min(Math.max(Number(options.max_elements) || 120, 10), 300);
    const maxTextLen = Math.min(Math.max(Number(options.max_text) || 2500, 300), 6000);
    const structured = Boolean(options.structured);

    const entries = [];
    const collectedRefs = [];
    let scanLeft = NODE_SCAN_BUDGET;
    let isTruncated = false;

    function traverseChildren(container, depth, offset) {
      if (depth > TREE_MAX_DEPTH || collectedRefs.length >= maxItems || isTruncated) return;

      if (container.shadowRoot) {
        for (const child of Array.from(container.shadowRoot.children || [])) {
          if (scanLeft-- <= 0 || collectedRefs.length >= maxItems) {
            isTruncated = true;
            return;
          }
          visitNode(child, depth, offset);
        }
      }

      for (const child of Array.from(container.children || [])) {
        if (scanLeft-- <= 0 || collectedRefs.length >= maxItems) {
          isTruncated = true;
          return;
        }
        visitNode(child, depth, offset);
      }
    }

    function visitNode(node, depth, offset) {
      if (node.id === 'tabagent-lite-overlay') return;
      const tagName = node.tagName ? node.tagName.toLowerCase() : '';
      if (tagName === 'script' || tagName === 'style' || tagName === 'noscript' || tagName === 'template') return;

      if (tagName === 'iframe') {
        let frameDoc = null;
        let frameWin = null;
        try {
          frameDoc = node.contentDocument;
          frameWin = node.contentWindow;
        } catch (_) {
          frameDoc = null;
          frameWin = null;
        }
        // When background.js runs allFrames: true, injected iframes are scanned as their own frameId.
        // Only descend here if the iframe is same-origin AND was NOT injected independently (e.g. about:blank/srcdoc).
        if (frameWin && frameWin.__tabAgentLite && frameWin.__tabAgentLite.ready) {
          return;
        }
        if (frameDoc && frameDoc.documentElement) {
          const frameRect = node.getBoundingClientRect();
          const nestedOffset = {
            x: (offset ? offset.x : 0) + frameRect.left,
            y: (offset ? offset.y : 0) + frameRect.top,
          };
          entries.push({ type: 'marker', depth, text: '- iframe (inline same-origin)' });
          traverseChildren(frameDoc.documentElement, depth + 1, nestedOffset);
        } else if (!structured) {
          entries.push({
            type: 'marker',
            depth,
            text: `- iframe (src=${(node.src || 'inline').slice(0, 100)})`,
          });
        }
        return;
      }

      if (isElementHidden(node)) return;

      // Handle recognized rich code editors as a single atomic interactive node
      const editorType = detectCodeEditorType(node);
      if (editorType) {
        const refId = assignElementRef(node, offset, 'code_editor', editorType);
        const label = computeElementLabel(node);
        const preview = getEditorPreviewText(node, editorType);
        const meta = [`editor=${editorType}`];
        if (preview) meta.push(`preview="${sanitizeAttr(preview)}"`);
        collectedRefs.push(refId);
        entries.push({
          type: 'element',
          localRef: refId,
          depth,
          kind: 'code_editor',
          editorType,
          role: 'code_editor',
          label: sanitizeAttr(label),
          meta,
        });
        if (collectedRefs.length >= maxItems) {
          isTruncated = true;
        }
        // Do not descend into internal syntax-highlighted lines or hidden textareas
        return;
      }

      const interactive = isInteractiveNode(node);
      const headingOrImage = /^h[1-6]$/.test(tagName) || tagName === 'img';

      if (mode === 'interactive' && !interactive) {
        traverseChildren(node, depth, offset);
        return;
      }

      if (mode === 'all' && !interactive && !headingOrImage && !getDirectText(node)) {
        traverseChildren(node, depth, offset);
        return;
      }

      const refId = assignElementRef(node, offset, 'element', null);
      const role = detectElementRole(node);
      const label = computeElementLabel(node);
      collectedRefs.push(refId);

      const meta = [];
      if (tagName === 'a' && node.href) meta.push(`href=${formatCompactHref(node.href)}`);
      if (tagName === 'input') {
        const type = (node.getAttribute('type') || 'text').toLowerCase();
        meta.push(`type=${type}`);
        if (isSensitiveField(node)) meta.push('value=[redacted]');
        else if (node.value) meta.push(`value="${sanitizeAttr(node.value.slice(0, 40))}"`);
        if (node.checked) meta.push('checked');
      }
      if ((tagName === 'input' || tagName === 'textarea') && node.placeholder && node.placeholder.trim() && node.placeholder.trim() !== label) {
        meta.push(`placeholder="${sanitizeAttr(node.placeholder.trim().slice(0, 40))}"`);
      }
      if (tagName === 'select') meta.push(`value="${sanitizeAttr(node.value)}"`);
      if (tagName === 'option' && node.selected) meta.push('selected');
      if (node.isContentEditable && !editorType) meta.push('contenteditable');
      if (node.disabled || (node.getAttribute && node.getAttribute('aria-disabled') === 'true')) meta.push('disabled');

      entries.push({
        type: 'element',
        localRef: refId,
        depth,
        kind: 'element',
        editorType: null,
        role,
        label: label ? sanitizeAttr(label) : '',
        meta,
      });

      if (collectedRefs.length >= maxItems) {
        isTruncated = true;
        return;
      }
      // Avoid descending into contenteditable body spans if it's already a textbox
      if (node.isContentEditable) return;
      traverseChildren(node, depth + 1, offset);
    }

    const rootNode = document.body || document.documentElement;
    if (!rootNode) {
      return {
        ok: false,
        error: msg(lang, 'Document root element is not initialized yet', '当前页面尚未初始化 DOM 根节点'),
      };
    }

    traverseChildren(rootNode, 0, { x: 0, y: 0 });

    const pageText = String((document.body && document.body.innerText) || '')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .slice(0, maxTextLen);

    const result = {
      ok: true,
      isTop: window === window.top,
      url: location.href,
      title: document.title || '',
      scroll: {
        y: Math.round(window.scrollY || 0),
        viewportHeight: Math.round(window.innerHeight || 0),
        scrollHeight: Math.round((document.documentElement && document.documentElement.scrollHeight) || 0),
      },
      elementCount: collectedRefs.length,
      truncated: isTruncated,
      pageText,
    };

    if (structured) {
      result.entries = entries;
    } else {
      const outputLines = entries.map((e) => {
        const indent = '  '.repeat(e.depth);
        if (e.type === 'marker') return `${indent}${e.text}`;
        let line = `${indent}- [ref=${e.localRef}] ${e.role}`;
        if (e.label) line += ` "${e.label}"`;
        if (e.meta && e.meta.length) line += ` (${e.meta.join(', ')})`;
        return line;
      });
      result.tree = outputLines.join('\n') || msg(lang, '(no interactive elements found)', '(未检测到可交互元素)');
    }

    return result;
  }

  // ── Visual Highlight Overlay ──────────────────────────────────────────────
  function injectOverlayCss() {
    if (document.getElementById('tabagent-lite-style')) return;
    const style = document.createElement('style');
    style.id = 'tabagent-lite-style';
    style.textContent = `
#tabagent-lite-overlay {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 2147483647;
}
#tabagent-lite-box {
  position: fixed;
  border: 2.5px solid #2563eb;
  background-color: rgba(37, 99, 235, 0.14);
  box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.35), 0 4px 14px rgba(15, 23, 42, 0.2);
  border-radius: 6px;
  transition: opacity 0.25s ease;
}
#tabagent-lite-badge {
  position: fixed;
  background-color: #2563eb;
  color: #ffffff;
  font-family: "Microsoft YaHei", "Segoe UI", sans-serif;
  font-size: 12px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 4px;
  white-space: nowrap;
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.25);
}
#tabagent-lite-ripple {
  position: fixed;
  width: 18px;
  height: 18px;
  margin-left: -9px;
  margin-top: -9px;
  border-radius: 50%;
  border: 2px solid #0ea5e9;
  background-color: rgba(56, 189, 248, 0.38);
  animation: tabagentRipple 0.55s ease-out forwards;
}
@keyframes tabagentRipple {
  0% { transform: scale(0.5); opacity: 1; }
  100% { transform: scale(2.2); opacity: 0; }
}
`;
    (document.head || document.documentElement).appendChild(style);
  }

  function renderHighlight(rect, offset, badgeText, showRipple) {
    try {
      injectOverlayCss();
      if (registry.overlayTimer) {
        clearTimeout(registry.overlayTimer);
        registry.overlayTimer = null;
      }

      const oldOverlay = document.getElementById('tabagent-lite-overlay');
      if (oldOverlay) oldOverlay.remove();

      const overlay = document.createElement('div');
      overlay.id = 'tabagent-lite-overlay';
      overlay.setAttribute('aria-hidden', 'true');

      const ox = offset ? offset.x : 0;
      const oy = offset ? offset.y : 0;
      const left = Math.max(0, rect.left + ox - 3);
      const top = Math.max(0, rect.top + oy - 3);
      const width = Math.max(8, rect.width + 6);
      const height = Math.max(8, rect.height + 6);

      const box = document.createElement('div');
      box.id = 'tabagent-lite-box';
      box.style.left = `${left}px`;
      box.style.top = `${top}px`;
      box.style.width = `${width}px`;
      box.style.height = `${height}px`;
      overlay.appendChild(box);

      const badge = document.createElement('div');
      badge.id = 'tabagent-lite-badge';
      badge.textContent = badgeText || 'TabAgent';
      const badgeTop = top >= 26 ? top - 24 : top + height + 4;
      badge.style.left = `${Math.min(left, Math.max(4, window.innerWidth - 180))}px`;
      badge.style.top = `${badgeTop}px`;
      overlay.appendChild(badge);

      if (showRipple) {
        const ripple = document.createElement('div');
        ripple.id = 'tabagent-lite-ripple';
        ripple.style.left = `${rect.left + ox + rect.width / 2}px`;
        ripple.style.top = `${rect.top + oy + rect.height / 2}px`;
        overlay.appendChild(ripple);
      }

      (document.body || document.documentElement).appendChild(overlay);

      registry.overlayTimer = setTimeout(() => {
        if (overlay.parentNode) overlay.remove();
        registry.overlayTimer = null;
      }, 950);
    } catch (_) {}
  }

  // ── Element Resolution (ref + deep CSS selector) ──────────────────────────
  function findInDeepDom(root, selector, lang) {
    try {
      const directHit = root.querySelector(selector);
      if (directHit) {
        const editorType = detectCodeEditorType(directHit);
        return {
          node: directHit,
          offset: { x: 0, y: 0 },
          kind: editorType ? 'code_editor' : 'element',
          editorType,
        };
      }
    } catch (err) {
      throw new Error(msg(lang, `Invalid CSS selector: ${err.message}`, `无效的 CSS 选择器: ${err.message}`));
    }

    const candidates = root.querySelectorAll ? root.querySelectorAll('*') : [];
    for (const host of candidates) {
      if (host.shadowRoot) {
        const hit = findInDeepDom(host.shadowRoot, selector, lang);
        if (hit) return hit;
      }
      if (host.tagName && host.tagName.toLowerCase() === 'iframe') {
        try {
          if (host.contentDocument) {
            const hit = findInDeepDom(host.contentDocument, selector, lang);
            if (hit) {
              const r = host.getBoundingClientRect();
              return {
                node: hit.node,
                kind: hit.kind,
                editorType: hit.editorType,
                offset: {
                  x: hit.offset.x + r.left,
                  y: hit.offset.y + r.top,
                },
              };
            }
          }
        } catch (_) {}
      }
    }
    return null;
  }

  function waitLayoutSettled() {
    return new Promise((resolve) => {
      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        resolve();
      };
      // Chrome 109 pauses requestAnimationFrame in background tabs; setTimeout fallback prevents hangs.
      const fallbackTimer = setTimeout(done, 80);
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => {
          clearTimeout(fallbackTimer);
          setTimeout(done, 16);
        });
      }
    });
  }

  async function resolveDomTarget(options = {}) {
    const lang = options.lang === 'zh' ? 'zh' : 'en';
    let record = null;

    if (options.ref !== undefined && options.ref !== null && options.ref !== '') {
      const cleanRef = String(options.ref).replace(/^ref=/i, '').trim();
      const numericRef = Number(cleanRef);
      record = registry.byRef[numericRef] || registry.byRef[cleanRef];
      if (!record) {
        return {
          ok: false,
          notFound: true,
          error: msg(
            lang,
            `Unknown ref=${options.ref}; please call read_page again to refresh elements`,
            `未找到 ref=${options.ref}，请先调用 read_page 重新获取页面元素`
          ),
        };
      }
    } else if (options.selector) {
      try {
        record = findInDeepDom(document, String(options.selector), lang);
      } catch (err) {
        return { ok: false, error: err.message };
      }
      if (!record) {
        return {
          ok: false,
          notFound: true,
          error: msg(
            lang,
            `No element matched selector "${options.selector}"`,
            `未找到匹配选择器 "${options.selector}" 的元素`
          ),
        };
      }
    } else {
      return {
        ok: false,
        error: msg(lang, 'Either ref or selector is required', '必须提供 ref 或 selector 参数'),
      };
    }

    const { node, offset } = record;
    if (!node || !node.isConnected) {
      return {
        ok: false,
        error: msg(
          lang,
          'Target element is detached from DOM; please call read_page again',
          '目标元素已从 DOM 中移除，请重新调用 read_page'
        ),
      };
    }

    // Chrome 109 does not support scrollIntoView({ behavior: 'instant' }).
    try {
      node.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' });
    } catch (_) {}
    await waitLayoutSettled();

    const rect = node.getBoundingClientRect();
    const editorType = record.editorType || detectCodeEditorType(node);
    if (rect.width === 0 && rect.height === 0 && node.tagName.toLowerCase() !== 'option' && !editorType) {
      return {
        ok: false,
        error: msg(lang, 'Target element has zero size (hidden or collapsed)', '目标元素尺寸为 0（可能被隐藏或折叠）'),
      };
    }

    return {
      ok: true,
      node,
      rect,
      offset: offset || { x: 0, y: 0 },
      ref: registry.byNode.get(node) || options.ref || null,
      editorType,
    };
  }

  // ── Editor Marker Preparation & DOM Fallback Input ────────────────────────
  async function prepareEditorTarget(options = {}) {
    const lang = options.lang === 'zh' ? 'zh' : 'en';
    const resolved = await resolveDomTarget(options);
    if (!resolved.ok) return resolved;

    const { node, rect, offset, ref, editorType } = resolved;
    const token = options.token || `ta_${Date.now()}_${Math.random().toString(16).slice(2)}`;
    node.setAttribute('data-tabagent-editor-target', token);

    if (options.highlight !== false) {
      const label = options.mode === 'read'
        ? msg(lang, 'TabAgent · Reading code', 'TabAgent · 读取代码')
        : msg(lang, 'TabAgent · Writing code', 'TabAgent · 写入代码');
      renderHighlight(rect, offset, label, false);
    }

    return {
      ok: true,
      token,
      ref,
      editorType: editorType || detectCodeEditorType(node) || null,
      tag: node.tagName ? node.tagName.toLowerCase() : '',
    };
  }

  function findEditorInputElement(container, editorType) {
    if (editorType === 'monaco') {
      return container.querySelector('textarea.inputarea') || container.querySelector('textarea');
    }
    if (editorType === 'codemirror5') {
      return container.querySelector('textarea');
    }
    if (editorType === 'codemirror6') {
      return container.querySelector('.cm-content[contenteditable="true"]') || container.querySelector('[contenteditable="true"]');
    }
    if (editorType === 'ace') {
      return container.querySelector('textarea.ace_text-input') || container.querySelector('textarea');
    }
    return container.querySelector('textarea, [contenteditable="true"]') || container;
  }

  async function fallbackEditorInput(options = {}) {
    const lang = options.lang === 'zh' ? 'zh' : 'en';
    const resolved = await resolveDomTarget(options);
    if (!resolved.ok) return resolved;

    const { node, ref, editorType } = resolved;
    const text = String(options.text || '');
    const clearFirst = options.clear_first !== false;

    const inputEl = findEditorInputElement(node, editorType);
    if (!inputEl) {
      return {
        ok: false,
        error: msg(lang, 'Could not find editable input inside code editor', '未能在代码编辑器内找到可输入节点'),
      };
    }

    try {
      inputEl.focus({ preventScroll: true });
    } catch (_) {
      try { inputEl.focus(); } catch (__) {}
    }
    await new Promise((r) => setTimeout(r, 60));

    if (clearFirst) {
      try {
        if (inputEl.isContentEditable) {
          const sel = window.getSelection();
          if (sel) {
            sel.selectAllChildren(inputEl);
          }
        }
        document.execCommand('selectAll', false, null);
      } catch (_) {}

      // Also dispatch Ctrl+A so Monaco / Ace internal key handlers select all
      const selectAllEvt = {
        key: 'a',
        code: 'KeyA',
        keyCode: 65,
        which: 65,
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      };
      inputEl.dispatchEvent(new KeyboardEvent('keydown', selectAllEvt));
      inputEl.dispatchEvent(new KeyboardEvent('keyup', selectAllEvt));
      await new Promise((r) => setTimeout(r, 40));
    }

    let usedMethod = 'execCommand_insertText';
    let okInsert = false;
    try {
      okInsert = document.execCommand('insertText', false, text);
    } catch (_) {
      okInsert = false;
    }

    if (!okInsert) {
      // Fallback: synthetic paste event with DataTransfer
      try {
        const dt = new DataTransfer();
        dt.setData('text/plain', text);
        const pasteEvt = new ClipboardEvent('paste', {
          bubbles: true,
          cancelable: true,
          clipboardData: dt,
        });
        inputEl.dispatchEvent(pasteEvt);
        usedMethod = 'synthetic_paste';
        okInsert = true;
      } catch (_) {}
    }

    if (!okInsert && inputEl.tagName && inputEl.tagName.toLowerCase() === 'textarea') {
      applyNativeInputValue(inputEl, clearFirst ? text : `${inputEl.value || ''}${text}`);
      inputEl.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
      inputEl.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
      usedMethod = 'textarea_native_value';
      okInsert = true;
    }

    return {
      ok: okInsert,
      action: 'input_editor',
      method: usedMethod,
      editorType: editorType || 'unknown',
      ref,
      length: text.length,
    };
  }

  // ── Click Element ─────────────────────────────────────────────────────────
  async function performClick(options = {}) {
    const lang = options.lang === 'zh' ? 'zh' : 'en';
    const resolved = await resolveDomTarget(options);
    if (!resolved.ok) return resolved;

    const { node, rect, offset, ref } = resolved;
    const tag = node.tagName.toLowerCase();
    const role = detectElementRole(node);
    const label = computeElementLabel(node);

    if (node.disabled || (node.getAttribute && node.getAttribute('aria-disabled') === 'true')) {
      return {
        ok: false,
        error: msg(
          lang,
          `Target element (${tag} "${label}") is disabled and cannot be clicked`,
          `目标元素 (${tag} "${label}") 处于禁用状态，无法点击`
        ),
      };
    }

    const shortLabel = label ? `"${label.slice(0, 16)}"` : tag;
    const badgeText = lang === 'zh' ? `TabAgent · 点击 ${shortLabel}` : `TabAgent · Click ${shortLabel}`;
    renderHighlight(rect, offset, badgeText, true);
    await new Promise((r) => setTimeout(r, 120));

    if (tag === 'option' && node.parentElement && node.parentElement.tagName.toLowerCase() === 'select') {
      const sel = node.parentElement;
      sel.value = node.value;
      sel.dispatchEvent(new Event('input', { bubbles: true }));
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, action: 'select_option', ref, tag, role, name: label, url: location.href };
    }

    const cx = Math.round(rect.left + rect.width / 2);
    const cy = Math.round(rect.top + rect.height / 2);
    const win = node.ownerDocument.defaultView || window;

    try {
      if (typeof node.focus === 'function') {
        node.focus({ preventScroll: true });
      }
    } catch (_) {}

    const pointerOpts = {
      bubbles: true,
      cancelable: true,
      view: win,
      clientX: cx,
      clientY: cy,
      button: 0,
      buttons: 1,
    };

    try {
      if (typeof PointerEvent === 'function') {
        node.dispatchEvent(new PointerEvent('pointerover', pointerOpts));
        node.dispatchEvent(new PointerEvent('pointerdown', pointerOpts));
      }
      node.dispatchEvent(new MouseEvent('mouseover', pointerOpts));
      node.dispatchEvent(new MouseEvent('mousedown', pointerOpts));
      if (typeof PointerEvent === 'function') {
        node.dispatchEvent(new PointerEvent('pointerup', { ...pointerOpts, buttons: 0 }));
      }
      node.dispatchEvent(new MouseEvent('mouseup', { ...pointerOpts, buttons: 0 }));
    } catch (_) {}

    if (typeof node.click === 'function') {
      node.click();
    } else {
      node.dispatchEvent(new MouseEvent('click', { ...pointerOpts, buttons: 0 }));
    }

    if (options.double_click) {
      node.dispatchEvent(new MouseEvent('dblclick', { ...pointerOpts, buttons: 0, detail: 2 }));
    }

    await new Promise((r) => setTimeout(r, 120));
    return {
      ok: true,
      action: options.double_click ? 'double_click' : 'click',
      ref,
      tag,
      role,
      name: label,
      url: location.href,
    };
  }

  // ── Input Text (React/Vue, ContentEditable, & Cross-Frame Safe) ───────────
  function applyNativeInputValue(node, value) {
    const win = node.ownerDocument.defaultView || window;
    const tag = node.tagName.toLowerCase();
    const proto = tag === 'textarea' ? win.HTMLTextAreaElement.prototype : win.HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor && descriptor.set) {
      descriptor.set.call(node, value);
    } else {
      node.value = value;
    }
  }

  async function performTextInput(options = {}) {
    const lang = options.lang === 'zh' ? 'zh' : 'en';
    if (options.text === undefined || options.text === null) {
      return { ok: false, error: msg(lang, 'input_text requires a text parameter', 'input_text 缺少 text 参数') };
    }

    const resolved = await resolveDomTarget(options);
    if (!resolved.ok) return resolved;

    const { node, rect, offset, ref, editorType } = resolved;
    if (editorType) {
      return fallbackEditorInput(options);
    }

    const tag = node.tagName.toLowerCase();
    const text = String(options.text);
    const clearFirst = options.clear_first !== false;
    const pressEnter = Boolean(options.press_enter);

    if (node.disabled || node.readOnly) {
      return {
        ok: false,
        error: msg(lang, `Target input (${tag}) is disabled or read-only`, `目标输入框 (${tag}) 处于禁用或只读状态`),
      };
    }

    renderHighlight(rect, offset, msg(lang, 'TabAgent · Typing', 'TabAgent · 输入文本'), false);
    await new Promise((r) => setTimeout(r, 100));

    try {
      node.focus({ preventScroll: true });
    } catch (_) {}

    if (tag === 'select') {
      const opt = Array.from(node.options).find(
        (o) => o.value === text || o.textContent.trim() === text
      );
      if (!opt) {
        return { ok: false, error: msg(lang, `Option not found in select: ${text}`, `下拉框中未找到匹配选项: ${text}`) };
      }
      node.value = opt.value;
      node.dispatchEvent(new Event('input', { bubbles: true }));
      node.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, action: 'input', ref, tag, value: node.value };
    }

    if (node.isContentEditable) {
      let inserted = false;
      try {
        if (clearFirst) {
          const sel = window.getSelection();
          if (sel) sel.selectAllChildren(node);
          document.execCommand('selectAll', false, null);
        } else {
          const sel = window.getSelection();
          if (sel) {
            const range = document.createRange();
            range.selectNodeContents(node);
            range.collapse(false);
            sel.removeAllRanges();
            sel.addRange(range);
          }
        }
        inserted = document.execCommand('insertText', false, text);
      } catch (_) {
        inserted = false;
      }

      if (!inserted) {
        const nextText = clearFirst ? text : `${node.textContent || ''}${text}`;
        node.textContent = nextText;
        node.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
      }
      if (pressEnter) {
        dispatchKeySequence(node, 'Enter', {});
      }
      return {
        ok: true,
        action: 'input',
        ref,
        tag,
        length: String(node.textContent || '').length,
        pressedEnter: pressEnter,
      };
    }

    const nextValue = clearFirst ? text : `${node.value || ''}${text}`;
    applyNativeInputValue(node, nextValue);

    try {
      node.dispatchEvent(new InputEvent('input', {
        bubbles: true,
        cancelable: true,
        inputType: 'insertText',
        data: text,
      }));
    } catch (_) {
      node.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
    }
    node.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));

    if (pressEnter) {
      const notCancelled = dispatchKeySequence(node, 'Enter', {});
      if (notCancelled && node.form) {
        const canSubmit =
          Boolean(node.form.getAttribute('action')) ||
          Boolean(node.form.querySelector('[type="submit"], button:not([type="button"])'));
        if (canSubmit && typeof node.form.requestSubmit === 'function') {
          try {
            node.form.requestSubmit();
          } catch (_) {}
        }
      }
    }

    return {
      ok: true,
      action: 'input',
      ref,
      tag,
      value: isSensitiveField(node) ? '[redacted]' : node.value,
      pressedEnter: pressEnter,
    };
  }

  // ── Keyboard Action (press_key) ───────────────────────────────────────────
  const SPECIAL_KEY_CODES = {
    Enter: { code: 'Enter', keyCode: 13 },
    Tab: { code: 'Tab', keyCode: 9 },
    Escape: { code: 'Escape', keyCode: 27 },
    Backspace: { code: 'Backspace', keyCode: 8 },
    Delete: { code: 'Delete', keyCode: 46 },
    Space: { key: ' ', code: 'Space', keyCode: 32 },
    ArrowUp: { code: 'ArrowUp', keyCode: 38 },
    ArrowDown: { code: 'ArrowDown', keyCode: 40 },
    ArrowLeft: { code: 'ArrowLeft', keyCode: 37 },
    ArrowRight: { code: 'ArrowRight', keyCode: 39 },
    Home: { code: 'Home', keyCode: 36 },
    End: { code: 'End', keyCode: 35 },
    PageUp: { code: 'PageUp', keyCode: 33 },
    PageDown: { code: 'PageDown', keyCode: 34 },
  };

  function dispatchKeySequence(target, rawKey, modifiers) {
    const spec = SPECIAL_KEY_CODES[rawKey] || {};
    const key = spec.key || rawKey;
    const code = spec.code || (rawKey.length === 1 ? `Key${rawKey.toUpperCase()}` : rawKey);
    const keyCode = spec.keyCode || (rawKey.length === 1 ? rawKey.toUpperCase().charCodeAt(0) : 0);

    const keyParams = {
      key,
      code,
      keyCode,
      which: keyCode,
      ctrlKey: Boolean(modifiers && modifiers.ctrl),
      altKey: Boolean(modifiers && modifiers.alt),
      shiftKey: Boolean(modifiers && modifiers.shift),
      metaKey: Boolean(modifiers && modifiers.meta),
      bubbles: true,
      cancelable: true,
    };
    const notCancelled = target.dispatchEvent(new KeyboardEvent('keydown', keyParams));
    target.dispatchEvent(new KeyboardEvent('keypress', keyParams));
    target.dispatchEvent(new KeyboardEvent('keyup', keyParams));
    return notCancelled;
  }

  async function performPressKey(options = {}) {
    const lang = options.lang === 'zh' ? 'zh' : 'en';
    const key = String(options.key || '').trim();
    if (!key) {
      return { ok: false, error: msg(lang, 'press_key requires a key parameter', 'press_key 缺少 key 参数') };
    }

    let target = document.activeElement || document.body || document.documentElement;
    if (options.ref !== undefined && options.ref !== null && options.ref !== '' || options.selector) {
      const resolved = await resolveDomTarget(options);
      if (!resolved.ok) return resolved;
      target = resolved.editorType
        ? (findEditorInputElement(resolved.node, resolved.editorType) || resolved.node)
        : resolved.node;
      try { target.focus({ preventScroll: true }); } catch (_) {}
    }

    dispatchKeySequence(target, key, {
      ctrl: options.ctrl,
      alt: options.alt,
      shift: options.shift,
      meta: options.meta,
    });

    await waitLayoutSettled();
    return {
      ok: true,
      action: 'press_key',
      key,
      modifiers: {
        ctrl: Boolean(options.ctrl),
        alt: Boolean(options.alt),
        shift: Boolean(options.shift),
        meta: Boolean(options.meta),
      },
      url: location.href,
    };
  }

  // ── Page / Container Scroll ───────────────────────────────────────────────
  async function performPageScroll(options = {}) {
    const direction = String(options.direction || 'down').toLowerCase();
    const amount = Math.min(Math.max(Number(options.amount) || 600, 100), 3000);

    let scrollTarget = null;
    if ((options.ref !== undefined && options.ref !== null && options.ref !== '') || options.selector) {
      const resolved = await resolveDomTarget(options);
      if (!resolved.ok) return resolved;
      scrollTarget = resolved.node;
    }

    if (scrollTarget) {
      if (direction === 'top') scrollTarget.scrollTop = 0;
      else if (direction === 'bottom') scrollTarget.scrollTop = scrollTarget.scrollHeight || 999999;
      else if (direction === 'up') scrollTarget.scrollTop -= amount;
      else scrollTarget.scrollTop += amount;

      await waitLayoutSettled();
      return {
        ok: true,
        direction,
        container: true,
        scrollY: Math.round(scrollTarget.scrollTop || 0),
        viewportHeight: Math.round(scrollTarget.clientHeight || 0),
        scrollHeight: Math.round(scrollTarget.scrollHeight || 0),
      };
    }

    if (direction === 'top') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    } else if (direction === 'bottom') {
      window.scrollTo({ top: document.documentElement.scrollHeight || 999999, behavior: 'auto' });
    } else if (direction === 'up') {
      window.scrollBy({ top: -amount, behavior: 'auto' });
    } else {
      window.scrollBy({ top: amount, behavior: 'auto' });
    }

    await waitLayoutSettled();
    return {
      ok: true,
      direction,
      scrollY: Math.round(window.scrollY || 0),
      viewportHeight: Math.round(window.innerHeight || 0),
      scrollHeight: Math.round((document.documentElement && document.documentElement.scrollHeight) || 0),
    };
  }

  // ── Extract Full Text of Element or Frame ─────────────────────────────────
  async function performExtractText(options = {}) {
    const maxChars = Math.min(Math.max(Number(options.max_chars) || 8000, 500), 20000);
    let targetNode = document.body || document.documentElement;
    if ((options.ref !== undefined && options.ref !== null && options.ref !== '') || options.selector) {
      const resolved = await resolveDomTarget(options);
      if (!resolved.ok) return resolved;
      targetNode = resolved.node;
    }
    const raw = (targetNode.tagName && (targetNode.tagName.toLowerCase() === 'textarea' || targetNode.tagName.toLowerCase() === 'input'))
      ? String(targetNode.value || '')
      : String(targetNode.innerText || targetNode.textContent || '');
    const cleaned = raw.replace(/\u00a0/g, ' ').replace(/\n{4,}/g, '\n\n\n').trim();
    return {
      ok: true,
      url: location.href,
      totalLength: cleaned.length,
      truncated: cleaned.length > maxChars,
      text: cleaned.slice(0, maxChars),
    };
  }

  // ── Export Injection Dispatcher ───────────────────────────────────────────
  window.__tabAgentLite = {
    ready: true,
    version: '1.3.0',
    async dispatch(action, payload) {
      const lang = payload && payload.lang === 'zh' ? 'zh' : 'en';
      switch (action) {
        case 'read_page':
          return extractPageSnapshot(payload);
        case 'click_element':
          return performClick(payload);
        case 'input_text':
          return performTextInput(payload);
        case 'prepare_editor_target':
          return prepareEditorTarget(payload);
        case 'fallback_editor_input':
          return fallbackEditorInput(payload);
        case 'press_key':
          return performPressKey(payload);
        case 'scroll_page':
          return performPageScroll(payload);
        case 'extract_text':
          return performExtractText(payload);
        default:
          return {
            ok: false,
            error: msg(lang, `Unknown page action: ${action}`, `未知的页面操作指令: ${action}`),
          };
      }
    },
  };
})();
