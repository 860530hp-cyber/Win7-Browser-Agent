/**
 * TabAgent-Lite Automatic Tab Matching, Multi-Frame Router & MAIN-World Editor Bridge (v1.3.0)
 * Responsibilities:
 * - Track recently active webpage tabs for natural-language auto-control (Chrome 109 compatible)
 * - Collect compact open-tabs context per turn
 * - Dynamically inject content.js (v1.3.0) across main frame and cross-origin iframes
 * - Route global refs across frames & bridge native MAIN-world code editors (Monaco/CodeMirror/Ace)
 * - Execute all browser automation tool calls
 * Dependencies: protocol.js, i18n.js
 */
(function (globalScope) {
  'use strict';

  const root = globalScope.TabAgent || (globalScope.TabAgent = {});
  const { VERSION } = root.Protocol;
  const I18n = globalScope.TabAgentI18n;

  const INJECTABLE_RE = /^(https?|file):/i;
  const tabRefRegistries = new Map(); // tabId -> Map<globalRef, { frameId, localRef, kind, editorType }>
  const tabLastActiveAt = new Map();  // tabId -> timestamp (Chrome 109 has no tab.lastAccessed)

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function isControllableTab(tab) {
    return Boolean(tab && typeof tab.url === 'string' && INJECTABLE_RE.test(tab.url));
  }

  function markTabActive(tabId) {
    if (typeof tabId === 'number') {
      tabLastActiveAt.set(tabId, Date.now());
    }
  }

  function registerTabListeners() {
    chrome.tabs.onActivated.addListener((info) => {
      markTabActive(info.tabId);
    });
    chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      if (changeInfo.status === 'complete' && isControllableTab(tab) && !tabLastActiveAt.has(tabId)) {
        tabLastActiveAt.set(tabId, Date.now() - 1);
      }
    });
    chrome.tabs.onRemoved.addListener((tabId) => {
      tabRefRegistries.delete(tabId);
      tabLastActiveAt.delete(tabId);
    });
  }

  function scoreTabRecency(tab, preferredWindowId) {
    const sameWinBoost = preferredWindowId != null && tab.windowId === preferredWindowId ? 1e13 : 0;
    const activeBoost = tab.active ? 1e12 : 0;
    const touched = tabLastActiveAt.get(tab.id) || 0;
    return sameWinBoost + activeBoost + touched + (tab.index || 0);
  }

  async function collectOpenTabsContext(preferredWindowId) {
    const allTabs = await chrome.tabs.query({});
    const controllable = allTabs.filter(isControllableTab);
    const ordered = [...controllable].sort(
      (a, b) => scoreTabRecency(b, preferredWindowId) - scoreTabRecency(a, preferredWindowId)
    );
    const defaultTab = ordered[0] || null;

    const tabs = ordered.slice(0, 25).map((t) => ({
      tabId: t.id,
      title: String(t.title || t.url || '').slice(0, 80),
      url: String(t.url || '').slice(0, 140),
      active: Boolean(t.active),
      sameWindow: preferredWindowId == null ? true : t.windowId === preferredWindowId,
      isDefault: Boolean(defaultTab && t.id === defaultTab.id),
    }));
    return { tabs, defaultTabId: defaultTab ? defaultTab.id : null };
  }

  async function resolveTargetTab(context, allowEmptyForNavigate, lang) {
    if (context.targetTabId != null) {
      const existing = await chrome.tabs.get(context.targetTabId).catch((err) => {
        console.warn('[TabAgent-Lite tabs] Target tab unavailable:', err.message);
        return null;
      });
      if (existing && isControllableTab(existing)) {
        return existing;
      }
      context.targetTabId = null;
    }

    const summary = await collectOpenTabsContext(context.senderWindowId);
    if (summary.defaultTabId != null) {
      const tab = await chrome.tabs.get(summary.defaultTabId).catch((err) => {
        console.warn('[TabAgent-Lite tabs] Default tab fetch failed:', err.message);
        return null;
      });
      if (tab && isControllableTab(tab)) {
        context.targetTabId = tab.id;
        return tab;
      }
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

  // ── Multi-Frame Injection ───────────────────────────────────────────────────
  function probeContentScriptReady(expectedVer) {
    return Boolean(
      window.__tabAgentLite &&
      window.__tabAgentLite.ready &&
      window.__tabAgentLite.version === expectedVer
    );
  }

  async function ensureContentScriptInFrames(tabId, targetFrameIds) {
    const probeTarget = Array.isArray(targetFrameIds) && targetFrameIds.length > 0
      ? { tabId, frameIds: targetFrameIds }
      : { tabId, allFrames: true };

    let probeRes = [];
    try {
      probeRes = await chrome.scripting.executeScript({
        target: probeTarget,
        func: probeContentScriptReady,
        args: [VERSION],
      });
    } catch (probeErr) {
      console.warn('[TabAgent-Lite tabs] allFrames probe fallback to top frame:', probeErr.message);
      probeRes = await chrome.scripting.executeScript({
        target: { tabId },
        func: probeContentScriptReady,
        args: [VERSION],
      });
    }

    const readyIds = [];
    const unreadyIds = [];
    for (const entry of probeRes || []) {
      if (typeof entry.frameId !== 'number') continue;
      if (entry.result) readyIds.push(entry.frameId);
      else unreadyIds.push(entry.frameId);
    }

    if (unreadyIds.length > 0) {
      await injectContentScriptFrames(tabId, unreadyIds, readyIds);
    }
    return readyIds.sort((a, b) => a - b);
  }

  async function injectContentScriptFrames(tabId, unreadyIds, readyIds) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId, frameIds: unreadyIds },
        files: ['content.js'],
      });
      readyIds.push(...unreadyIds);
    } catch (batchErr) {
      console.warn('[TabAgent-Lite tabs] Batch frame inject failed; falling back per-frame:', batchErr.message);
      for (const fid of unreadyIds) {
        try {
          await chrome.scripting.executeScript({
            target: { tabId, frameIds: [fid] },
            files: ['content.js'],
          });
          readyIds.push(fid);
        } catch (frameErr) {
          console.warn(`[TabAgent-Lite tabs] Skipped restricted frame ${fid}:`, frameErr.message);
        }
      }
    }
  }

  async function executeInSpecificFrame(tabId, frameId, action, payload, lang) {
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (!tab) return { ok: false, error: I18n.t(lang, 'bg_tab_not_found', { tabId }) };
    if (!isControllableTab(tab)) {
      return { ok: false, error: I18n.t(lang, 'bg_tab_restricted', { url: tab.url || 'unknown' }) };
    }

    await ensureContentScriptInFrames(tabId, [frameId]);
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
      args: [action, { ...(payload || {}), lang }, lang],
    });

    if (!execRes || !execRes[0]) {
      return { ok: false, error: I18n.t(lang, 'bg_no_script_result') };
    }
    return execRes[0].result || { ok: false, error: I18n.t(lang, 'bg_empty_script_result') };
  }

  // ── MAIN-World Native Code Editor Bridge (self-contained for executeScript) ─
  function mainWorldWriteEditorFn(token, editorType, text, clearFirst) {
    const el = document.querySelector(`[data-tabagent-editor-target="${token}"]`);
    if (!el) return { ok: false, fallback: true, reason: 'marker_not_found' };
    el.removeAttribute('data-tabagent-editor-target');

    function findFrameworkEditor(startNode) {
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
                  || (fiber.memoizedProps && (fiber.memoizedProps.editor || (fiber.memoizedProps.editorRef && fiber.memoizedProps.editorRef.current)));
                if (cand && typeof cand.getModel === 'function' && typeof cand.setValue === 'function') return cand;
              }
            }
            if (k === '__vue__' || k === '__vueParentComponent') {
              const vm = cur[k];
              const cand = vm && (vm.editor || vm.monacoEditor || vm.cm || (vm.exposed && vm.exposed.editor));
              if (cand && typeof cand.setValue === 'function') return cand;
            }
          }
        } catch (err) {
          void err;
        }
      }
      return null;
    }

    function applyMonacoEdit(editor, model, next) {
      if (model && typeof editor.executeEdits === 'function' && typeof model.getFullModelRange === 'function') {
        editor.executeEdits('tabagent', [{ range: model.getFullModelRange(), text: next, forceMoveMarkers: true }]);
      } else if (model && typeof model.setValue === 'function') {
        model.setValue(next);
      } else {
        editor.setValue(next);
      }
    }

    try {
      if (editorType === 'codemirror5' || el.CodeMirror) {
        const cm = el.CodeMirror;
        if (cm && typeof cm.setValue === 'function') {
          cm.setValue(clearFirst ? text : `${cm.getValue()}${text}`);
          if (typeof cm.save === 'function') {
            try { cm.save(); } catch (err) { void err; }
          }
          return { ok: true, method: 'codemirror5.setValue', length: cm.getValue().length };
        }
      }
      if (editorType === 'codemirror6' || el.classList.contains('cm-editor')) {
        const contentEl = el.querySelector('.cm-content');
        const view = (contentEl && contentEl.cmView && contentEl.cmView.view) || (el.cmView && el.cmView.view);
        if (view && typeof view.dispatch === 'function' && view.state && view.state.doc) {
          const docLen = view.state.doc.length;
          view.dispatch({ changes: { from: clearFirst ? 0 : docLen, to: docLen, insert: text } });
          return { ok: true, method: 'codemirror6.dispatch', length: view.state.doc.length };
        }
      }
      if (editorType === 'ace' || el.classList.contains('ace_editor')) {
        const aceEd = (el.env && el.env.editor) || (window.ace && typeof window.ace.edit === 'function' ? window.ace.edit(el) : null);
        if (aceEd && typeof aceEd.setValue === 'function') {
          aceEd.setValue(clearFirst ? text : `${aceEd.getValue()}${text}`, -1);
          return { ok: true, method: 'ace.setValue', length: aceEd.getValue().length };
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
              } catch (err) {
                return false;
              }
            });
            if (!targetEd && editors.length === 1) targetEd = editors[0];
            if (targetEd && targetEd.getModel) {
              const model = targetEd.getModel();
              if (model) {
                applyMonacoEdit(targetEd, model, clearFirst ? text : `${model.getValue()}${text}`);
                return { ok: true, method: 'monaco.editor.executeEdits', length: model.getValue().length };
              }
            }
          }
          if (typeof window.monaco.editor.getModels === 'function') {
            const models = (window.monaco.editor.getModels() || []).filter((m) => m && !m.isDisposed());
            if (models.length > 0) {
              const targetModel = models.length === 1
                ? models[0]
                : (models.find((m) => !m.uri || !String(m.uri).includes('readonly')) || models[models.length - 1]);
              targetModel.setValue(clearFirst ? text : `${targetModel.getValue()}${text}`);
              return { ok: true, method: 'monaco.model.setValue', length: targetModel.getValue().length };
            }
          }
        }
        const fwEd = findFrameworkEditor(el);
        if (fwEd) {
          const model = fwEd.getModel && fwEd.getModel();
          const prev = model ? model.getValue() : (fwEd.getValue ? fwEd.getValue() : '');
          const next = clearFirst ? text : `${prev}${text}`;
          applyMonacoEdit(fwEd, model, next);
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
        const view = (contentEl && contentEl.cmView && contentEl.cmView.view) || (el.cmView && el.cmView.view);
        if (view && view.state && view.state.doc) {
          return { ok: true, method: 'codemirror6.doc', code: view.state.doc.toString() };
        }
      }
      if (editorType === 'ace' || el.classList.contains('ace_editor')) {
        const aceEd = (el.env && el.env.editor) || (window.ace && typeof window.ace.edit === 'function' ? window.ace.edit(el) : null);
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
              } catch (err) {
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

  // ── Multi-Frame Snapshot & Routing ──────────────────────────────────────────
  function resolveRefRoute(tabId, rawRef) {
    if (rawRef === undefined || rawRef === null || rawRef === '') return null;
    const clean = String(rawRef).replace(/^ref=/i, '').trim();
    const map = tabRefRegistries.get(tabId);
    if (!map) return null;
    return map.get(Number(clean)) || map.get(clean) || null;
  }

  function mergeFrameSnapshots(tab, sortedFrames, lang) {
    const refMap = new Map();
    let nextRef = 1;
    const treeChunks = [];
    const textChunks = [];
    let topInfo = sortedFrames[0].result;
    let anyTruncated = false;
    let frameCount = 0;

    for (const entry of sortedFrames) {
      const fid = entry.frameId;
      const snap = entry.result;
      if (fid === 0) topInfo = snap;
      if (snap.truncated) anyTruncated = true;

      const items = Array.isArray(snap.entries) ? snap.entries : [];
      const hasText = typeof snap.pageText === 'string' && snap.pageText.trim().length > 20;
      if (fid !== 0 && items.length === 0 && !hasText) continue;

      frameCount++;
      const lines = fid !== 0 ? [`--- Iframe [frameId=${fid}] (${String(snap.url || '').slice(0, 110)}) ---`] : [];
      for (const item of items) {
        const indent = '  '.repeat(item.depth + (fid === 0 ? 0 : 1));
        if (item.type === 'marker') {
          lines.push(`${indent}${item.text}`);
          continue;
        }
        const gRef = nextRef++;
        refMap.set(gRef, { frameId: fid, localRef: item.localRef, kind: item.kind || 'element', editorType: item.editorType || null });
        let line = `${indent}- [ref=${gRef}] ${item.role}`;
        if (item.label) line += ` "${item.label}"`;
        if (item.meta && item.meta.length) line += ` (${item.meta.join(', ')})`;
        lines.push(line);
      }
      if (lines.length) treeChunks.push(lines.join('\n'));
      if (snap.pageText && snap.pageText.trim()) {
        textChunks.push(fid === 0 ? snap.pageText.trim() : `[Iframe frameId=${fid}]\n${snap.pageText.trim().slice(0, 1500)}`);
      }
    }

    tabRefRegistries.set(tab.id, refMap);
    return {
      ok: true,
      tabId: tab.id,
      url: topInfo.url || tab.url,
      title: topInfo.title || tab.title || '',
      scroll: topInfo.scroll || null,
      frameCount,
      elementCount: refMap.size,
      truncated: anyTruncated,
      tree: treeChunks.join('\n') || (lang === 'zh' ? '(未检测到可交互元素)' : '(no interactive elements found)'),
      pageText: textChunks.join('\n\n').slice(0, 4500),
    };
  }

  async function runMultiFrameReadPage(tabId, args, lang) {
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (!tab) return { ok: false, error: I18n.t(lang, 'bg_tab_not_found', { tabId }) };
    if (!isControllableTab(tab)) {
      return { ok: false, error: I18n.t(lang, 'bg_tab_restricted', { url: tab.url || 'unknown' }) };
    }

    const readyIds = await ensureContentScriptInFrames(tabId);
    const results = await chrome.scripting.executeScript({
      target: { tabId, frameIds: readyIds.length ? readyIds : [0] },
      func: (payload) => (window.__tabAgentLite && typeof window.__tabAgentLite.dispatch === 'function'
        ? window.__tabAgentLite.dispatch('read_page', payload)
        : { ok: false }),
      args: [{ ...args, lang, structured: true }],
    });

    const sorted = (results || [])
      .filter((r) => r && r.result && r.result.ok)
      .sort((a, b) => (a.frameId === 0 ? -1 : b.frameId === 0 ? 1 : a.frameId - b.frameId));
    if (sorted.length === 0) {
      return { ok: false, error: I18n.t(lang, 'bg_no_script_result') };
    }
    return mergeFrameSnapshots(tab, sorted, lang);
  }

  async function runCodeEditorWrite(tabId, route, args, lang) {
    const token = `ta_w_${Date.now()}_${Math.random().toString(16).slice(2)}`;
    const prep = await executeInSpecificFrame(tabId, route.frameId, 'prepare_editor_target', {
      ref: route.localRef, token, mode: 'write', highlight: true,
    }, lang);
    if (!prep || !prep.ok) return prep || { ok: false, error: I18n.t(lang, 'bg_no_script_result') };

    const editorType = prep.editorType || route.editorType;
    const text = String(args.text == null ? '' : args.text);
    const clearFirst = args.clear_first !== false;

    try {
      const mainRes = await chrome.scripting.executeScript({
        target: { tabId, frameIds: [route.frameId] },
        world: 'MAIN',
        func: mainWorldWriteEditorFn,
        args: [token, editorType, text, clearFirst],
      });
      const outcome = mainRes && mainRes[0] && mainRes[0].result;
      if (outcome && outcome.ok) {
        return { ok: true, action: 'input_editor', method: outcome.method, editorType, ref: Number(args.ref), frameId: route.frameId, length: outcome.length };
      }
    } catch (mainErr) {
      console.warn('[TabAgent-Lite tabs] MAIN-world editor write fallback:', mainErr.message);
    }

    const fb = await executeInSpecificFrame(tabId, route.frameId, 'fallback_editor_input', {
      ref: route.localRef, text, clear_first: clearFirst,
    }, lang);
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
      if (!route) return { ok: false, error: I18n.t(lang, 'bg_ref_expired', { ref: args.ref }) };
    }

    const frameId = route ? route.frameId : (args.frame_id != null ? Number(args.frame_id) : 0);
    const localArgs = route ? { ref: route.localRef } : { selector: args.selector };
    const token = `ta_r_${Date.now()}_${Math.random().toString(16).slice(2)}`;

    const prep = await executeInSpecificFrame(tabId, frameId, 'prepare_editor_target', {
      ...localArgs, token, mode: 'read', highlight: false,
    }, lang);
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
          return { ok: true, method: outcome.method, editorType, frameId, totalLength: code.length, truncated: code.length > 14000, code: code.slice(0, 14000) };
        }
      } catch (mainErr) {
        console.warn('[TabAgent-Lite tabs] MAIN-world editor read fallback:', mainErr.message);
      }
    }
    return executeInSpecificFrame(tabId, frameId, 'extract_text', { ...localArgs, max_chars: 14000 }, lang);
  }

  async function runActionWithCrossFrameRouting(tabId, action, args, lang) {
    if (args.ref !== undefined && args.ref !== null && args.ref !== '') {
      const route = resolveRefRoute(tabId, args.ref);
      if (!route) return { ok: false, error: I18n.t(lang, 'bg_ref_expired', { ref: args.ref }) };
      if (action === 'input_text' && route.kind === 'code_editor') {
        return runCodeEditorWrite(tabId, route, args, lang);
      }
      const res = await executeInSpecificFrame(tabId, route.frameId, action, { ...args, ref: route.localRef }, lang);
      if (res && res.ok) {
        res.ref = Number(args.ref);
        res.frameId = route.frameId;
      }
      return res;
    }

    if (args.frame_id !== undefined && args.frame_id !== null) {
      return executeInSpecificFrame(tabId, Number(args.frame_id), action, args, lang);
    }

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
        if (res && !res.notFound) return res;
      }
      return lastError || { ok: false, error: I18n.t(lang, 'bg_no_script_result') };
    }

    return executeInSpecificFrame(tabId, 0, action, args, lang);
  }

  // ── Tool Action Handlers ────────────────────────────────────────────────────
  async function attachNavigationStatusIfLoading(tabId, result, waitMs, lang) {
    await sleep(waitMs);
    const refreshed = await chrome.tabs.get(tabId).catch(() => null);
    if (refreshed && refreshed.status === 'loading') {
      const loaded = await waitForTabComplete(tabId, 10000, lang);
      if (loaded.tab) {
        result.url = loaded.tab.url;
        result.title = loaded.tab.title;
        result.navigated = true;
      }
    }
    return result;
  }

  function normalizeHttpUrl(rawUrl, lang) {
    let targetUrl = String(rawUrl || '').trim();
    if (!targetUrl) return { ok: false, error: I18n.t(lang, 'bg_nav_missing_url') };
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(targetUrl)) {
      targetUrl = `https://${targetUrl}`;
    }
    if (!/^https?:\/\//i.test(targetUrl)) {
      return { ok: false, error: I18n.t(lang, 'bg_nav_http_only', { url: rawUrl }) };
    }
    return { ok: true, url: targetUrl };
  }

  async function handleManageTabsTool(args, context, lang) {
    const action = String(args.action || '').toLowerCase();
    if (action === 'list') {
      const summary = await collectOpenTabsContext(context.senderWindowId);
      const tabs = summary.tabs.map((t) => ({ ...t, isCurrentTarget: t.tabId === context.targetTabId }));
      return { ok: true, count: tabs.length, tabs };
    }
    if (action === 'switch') {
      const tid = Number(args.tab_id);
      if (!Number.isFinite(tid)) return { ok: false, error: I18n.t(lang, 'bg_tab_invalid_id') };
      const tab = await chrome.tabs.get(tid).catch(() => null);
      if (!tab) return { ok: false, error: I18n.t(lang, 'bg_tab_not_found', { tabId: tid }) };
      if (!isControllableTab(tab)) return { ok: false, error: I18n.t(lang, 'bg_tab_restricted', { url: tab.url || 'unknown' }) };
      context.targetTabId = tab.id;
      markTabActive(tab.id);
      if (args.activate !== false) {
        await chrome.tabs.update(tab.id, { active: true }).catch((err) => console.warn('[TabAgent-Lite tabs] Focus switch skipped:', err.message));
      }
      return { ok: true, tabId: tab.id, url: tab.url, title: tab.title };
    }
    if (action === 'open') {
      const parsed = normalizeHttpUrl(args.url, lang);
      if (!parsed.ok) return parsed;
      const newTab = await chrome.tabs.create({ url: parsed.url, active: Boolean(args.activate) });
      context.targetTabId = newTab.id;
      markTabActive(newTab.id);
      await sleep(200);
      const loaded = await waitForTabComplete(newTab.id, 15000, lang);
      const finalTab = loaded.tab || (await chrome.tabs.get(newTab.id).catch(() => newTab));
      return { ok: true, tabId: finalTab.id, url: finalTab.url || parsed.url, title: finalTab.title || '' };
    }
    if (action === 'close') {
      const tid = Number(args.tab_id);
      if (!Number.isFinite(tid)) return { ok: false, error: I18n.t(lang, 'bg_tab_invalid_id') };
      await chrome.tabs.remove(tid);
      tabRefRegistries.delete(tid);
      tabLastActiveAt.delete(tid);
      if (context.targetTabId === tid) context.targetTabId = null;
      return { ok: true, closedTabId: tid };
    }
    return { ok: false, error: I18n.t(lang, 'bg_unknown_tool', { name: `manage_tabs.${action}` }) };
  }

  async function handleNavigateTool(args, context, lang) {
    const rawUrl = String(args.url || '').trim();
    if (!rawUrl) return { ok: false, error: I18n.t(lang, 'bg_nav_missing_url') };

    let tab = await resolveTargetTab(context, true, lang);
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

    const parsed = normalizeHttpUrl(rawUrl, lang);
    if (!parsed.ok) return parsed;
    if (!tab) {
      tab = await chrome.tabs.create({ url: parsed.url, active: false });
    } else {
      await chrome.tabs.update(tab.id, { url: parsed.url });
    }

    context.targetTabId = tab.id;
    markTabActive(tab.id);
    await sleep(200);
    const loaded = await waitForTabComplete(tab.id, 15000, lang);
    const finalTab = loaded.tab || (await chrome.tabs.get(tab.id).catch(() => tab));
    return { ok: true, tabId: finalTab.id, url: finalTab.url || parsed.url, title: finalTab.title || '', warning: loaded.warning };
  }

  async function executeBrowserTool(name, args, context) {
    const lang = context.lang || 'en';
    if (name === 'wait') {
      const ms = Math.min(Math.max(Number(args.ms) || 1500, 100), 10000);
      await sleep(ms);
      return { ok: true, waitedMs: ms };
    }
    if (name === 'manage_tabs') return handleManageTabsTool(args, context, lang);
    if (name === 'navigate') return handleNavigateTool(args, context, lang);

    const tab = await resolveTargetTab(context, false, lang);
    context.targetTabId = tab.id;
    markTabActive(tab.id);

    if (name === 'read_page') return runMultiFrameReadPage(tab.id, args, lang);
    if (name === 'read_editor_code') return runReadEditorCode(tab.id, args, lang);
    if (name === 'click_element') {
      const res = await runActionWithCrossFrameRouting(tab.id, 'click_element', args, lang);
      return res && res.ok ? attachNavigationStatusIfLoading(tab.id, res, 250, lang) : res;
    }
    if (name === 'input_text') {
      const res = await runActionWithCrossFrameRouting(tab.id, 'input_text', args, lang);
      return res && res.ok && args.press_enter ? attachNavigationStatusIfLoading(tab.id, res, 350, lang) : res;
    }
    if (name === 'press_key' || name === 'scroll_page' || name === 'extract_text') {
      return runActionWithCrossFrameRouting(tab.id, name, args, lang);
    }
    return { ok: false, error: I18n.t(lang, 'bg_unknown_tool', { name }) };
  }

  root.BgTabs = Object.freeze({
    registerTabListeners,
    collectOpenTabsContext,
    executeBrowserTool,
  });
})(typeof self !== 'undefined' ? self : window);
