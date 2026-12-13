(function () {
  'use strict';

  const I18n = self.TabAgentI18n;
  const CONFIG_KEY = 'tabagent_config';
  const TARGET_TAB_KEY = 'tabagent_target_tab_id';
  const HISTORY_KEY = 'tabagent_chat_history';

  const PRESETS = {
    deepseek: {
      apiUrl: 'https://api.deepseek.com/v1/chat/completions',
      model: 'deepseek-chat',
    },
    openai: {
      apiUrl: 'https://api.openai.com/v1/chat/completions',
      model: 'gpt-4o-mini',
    },
    ollama: {
      apiUrl: 'http://localhost:11434/v1/chat/completions',
      model: 'qwen2.5:7b',
    },
    qwen: {
      apiUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
      model: 'qwen-plus',
    },
  };

  // DOM References
  const appEl = document.getElementById('app');
  const settingsSectionEl = document.getElementById('settings-section');
  const languageSelectEl = document.getElementById('language-select');
  const presetSelectEl = document.getElementById('preset-select');
  const apiUrlEl = document.getElementById('api-url');
  const apiKeyEl = document.getElementById('api-key');
  const btnToggleKeyEl = document.getElementById('btn-toggle-key');
  const modelNameEl = document.getElementById('model-name');
  const maxStepsEl = document.getElementById('max-steps');
  const maxStepsHintEl = document.getElementById('max-steps-hint');
  const btnSaveConfigEl = document.getElementById('btn-save-config');
  const configFeedbackEl = document.getElementById('config-feedback');

  const targetTabSelectEl = document.getElementById('target-tab-select');
  const btnRefreshTabsEl = document.getElementById('btn-refresh-tabs');
  const btnFocusTargetEl = document.getElementById('btn-focus-target');
  const topbarTargetTitleEl = document.getElementById('topbar-target-title');
  const btnClearChatEl = document.getElementById('btn-clear-chat');
  const btnToggleSidebarEl = document.getElementById('btn-toggle-sidebar');

  const runStatusEl = document.getElementById('run-status');
  const chatMessagesEl = document.getElementById('chat-messages');
  const chatFormEl = document.getElementById('chat-form');
  const chatInputEl = document.getElementById('chat-input');
  const btnSendEl = document.getElementById('btn-send');
  const btnStopEl = document.getElementById('btn-stop');

  // Local State
  let port = null;
  let heartbeatTimer = null;
  let currentRunId = null;
  let activeTurnUi = null;
  let chatHistory = [];
  let selectedTargetTabId = null;
  let currentLangPref = 'auto';
  let currentLang = I18n.detectBrowserLanguage();
  let lastRunStatusMsg = null;

  function tr(key, vars) {
    return I18n.t(currentLang, key, vars);
  }

  // ── i18n Rendering ────────────────────────────────────────────────────────
  function applyUiLanguage(lang, pref) {
    currentLang = lang === 'zh' ? 'zh' : 'en';
    if (pref !== undefined) {
      currentLangPref = I18n.normalizePreference(pref);
    }

    document.documentElement.lang = currentLang === 'zh' ? 'zh-CN' : 'en';
    document.title = tr('chat_page_title');

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (!key) return;
      if (key === 'lang_opt_auto') {
        const detected = I18n.detectBrowserLanguage();
        const detectedLabel = tr(detected === 'zh' ? 'lang_name_zh' : 'lang_name_en');
        el.textContent = tr('lang_opt_auto', { detected: detectedLabel });
      } else {
        el.textContent = tr(key);
      }
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.setAttribute('placeholder', tr(key));
    });

    document.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const key = el.getAttribute('data-i18n-title');
      if (key) el.setAttribute('title', tr(key));
    });

    if (languageSelectEl) {
      languageSelectEl.value = currentLangPref;
    }

    btnToggleKeyEl.textContent = apiKeyEl.type === 'password' ? tr('btn_show') : tr('btn_hide');
    updateMaxStepsHint();

    if (!currentRunId) {
      runStatusEl.textContent = tr('status_ready');
    } else if (lastRunStatusMsg) {
      renderRunStatus(lastRunStatusMsg);
    }

    if (!currentRunId) {
      renderAllHistory();
    }
    void refreshTargetTabs();
  }

  // ── Port Communication & Keepalive (Win7 Chrome 109 MV3 SW) ───────────────
  function ensurePort() {
    if (port) return port;
    port = chrome.runtime.connect({ name: 'tabagent-chat' });

    port.onMessage.addListener((msg) => {
      handleBackgroundEvent(msg);
    });

    port.onDisconnect.addListener(() => {
      port = null;
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      if (currentRunId) {
        setRunningState(false);
        finalizeActiveTurnWithError(tr('msg_sw_disconnected'));
      }
    });

    heartbeatTimer = setInterval(() => {
      if (port) {
        try {
          port.postMessage({ type: 'PING' });
        } catch (_) {}
      }
    }, 20000);

    return port;
  }

  // ── Config Load & Save ────────────────────────────────────────────────────
  function parseMaxStepsSetting(rawValue) {
    const trimmed = String(rawValue ?? '').trim();
    if (!trimmed) return { stored: 50, unlimited: false, effective: 50 };
    const n = Math.floor(Number(trimmed));
    if (!Number.isFinite(n) || n < 0) return { stored: 50, unlimited: false, effective: 50 };
    if (n === 0 || n > 50) return { stored: n, unlimited: true, effective: Infinity };
    return { stored: n, unlimited: false, effective: n };
  }

  function updateMaxStepsHint() {
    if (!maxStepsHintEl) return;
    const parsed = parseMaxStepsSetting(maxStepsEl.value);
    maxStepsHintEl.textContent = parsed.unlimited
      ? tr('max_steps_hint_unlimited')
      : tr('max_steps_hint_limited', { n: parsed.effective });
  }

  async function loadConfig() {
    const res = await chrome.storage.local.get([CONFIG_KEY]);
    const cfg = res[CONFIG_KEY] || {};
    const defaultPreset = currentLang === 'zh' ? PRESETS.deepseek : PRESETS.openai;
    apiUrlEl.value = cfg.apiUrl || defaultPreset.apiUrl;
    apiKeyEl.value = cfg.apiKey || '';
    modelNameEl.value = cfg.model || defaultPreset.model;
    maxStepsEl.value = cfg.maxSteps != null ? String(cfg.maxSteps) : '50';
    updateMaxStepsHint();
  }

  async function saveConfig() {
    const apiUrl = apiUrlEl.value.trim();
    const apiKey = apiKeyEl.value.trim();
    const model = modelNameEl.value.trim();
    const parsedSteps = parseMaxStepsSetting(maxStepsEl.value);

    if (!apiUrl) {
      showConfigFeedback(tr('err_empty_api_url'), false);
      return;
    }
    if (!model) {
      showConfigFeedback(tr('err_empty_model'), false);
      return;
    }

    await chrome.storage.local.set({
      [CONFIG_KEY]: { apiUrl, apiKey, model, maxSteps: parsedSteps.stored, language: currentLangPref },
    });
    maxStepsEl.value = String(parsedSteps.stored);
    updateMaxStepsHint();
    const stepText = parsedSteps.unlimited
      ? tr('steps_unlimited_label')
      : tr('steps_count_label', { n: parsedSteps.effective });
    showConfigFeedback(tr('feedback_saved', { steps: stepText }), true);
  }

  function showConfigFeedback(text, ok) {
    configFeedbackEl.textContent = text;
    configFeedbackEl.className = `feedback ${ok ? 'ok' : 'err'}`;
    configFeedbackEl.hidden = false;
    setTimeout(() => {
      configFeedbackEl.hidden = true;
    }, 3000);
  }

  // ── Target Tab Selection ──────────────────────────────────────────────────
  function isControllableUrl(url) {
    return typeof url === 'string' && /^(https?|file):/i.test(url);
  }

  async function refreshTargetTabs(preferredTabId) {
    const [stored, tabs] = await Promise.all([
      chrome.storage.local.get([TARGET_TAB_KEY]),
      chrome.tabs.query({}),
    ]);

    const webTabs = tabs.filter((t) => isControllableUrl(t.url));
    const candidateId = preferredTabId !== undefined ? preferredTabId : (selectedTargetTabId ?? stored[TARGET_TAB_KEY]);

    targetTabSelectEl.innerHTML = '';
    const autoOpt = document.createElement('option');
    autoOpt.value = '';
    autoOpt.textContent = tr('target_auto_option');
    targetTabSelectEl.appendChild(autoOpt);

    let matchedTab = null;
    for (const tab of webTabs) {
      const opt = document.createElement('option');
      opt.value = String(tab.id);
      const shortTitle = (tab.title || tab.url || tr('untitled_tab')).slice(0, 36);
      opt.textContent = `[Tab ${tab.id}] ${shortTitle}`;
      targetTabSelectEl.appendChild(opt);
      if (candidateId != null && tab.id === Number(candidateId)) {
        matchedTab = tab;
      }
    }

    if (matchedTab) {
      selectedTargetTabId = matchedTab.id;
      targetTabSelectEl.value = String(matchedTab.id);
      topbarTargetTitleEl.textContent = matchedTab.title || matchedTab.url;
      topbarTargetTitleEl.title = matchedTab.url || '';
    } else {
      selectedTargetTabId = null;
      targetTabSelectEl.value = '';
      if (webTabs.length > 0) {
        const fallback = webTabs[0];
        topbarTargetTitleEl.textContent = tr('topbar_target_auto', { title: fallback.title || fallback.url });
        topbarTargetTitleEl.title = fallback.url || '';
      } else {
        topbarTargetTitleEl.textContent = tr('topbar_target_empty');
        topbarTargetTitleEl.title = '';
      }
    }
  }

  async function setTargetTab(tabId) {
    selectedTargetTabId = tabId ? Number(tabId) : null;
    await chrome.storage.local.set({ [TARGET_TAB_KEY]: selectedTargetTabId });
    await chrome.runtime.sendMessage({ type: 'SET_TARGET_TAB', tabId: selectedTargetTabId }).catch(() => {});
    await refreshTargetTabs(selectedTargetTabId);
  }

  // ── Safe Markdown Rendering ───────────────────────────────────────────────
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderSafeMarkdown(text) {
    const raw = String(text || '');
    const codeBlocks = [];
    let replaced = raw.replace(/```([\s\S]*?)```/g, (_m, code) => {
      const idx = codeBlocks.length;
      codeBlocks.push(`<pre><code>${escapeHtml(code.replace(/^\w*\n/, ''))}</code></pre>`);
      return `__CODE_BLOCK_${idx}__`;
    });

    replaced = escapeHtml(replaced);
    replaced = replaced.replace(/`([^`\n]+)`/g, '<code>$1</code>');
    replaced = replaced.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');

    const lines = replaced.split(/\r?\n/);
    const htmlParts = [];
    let inList = false;

    for (const line of lines) {
      const trimmed = line.trim();
      if (/^[-*]\s+/.test(trimmed)) {
        if (!inList) {
          htmlParts.push('<ul>');
          inList = true;
        }
        htmlParts.push(`<li>${trimmed.replace(/^[-*]\s+/, '')}</li>`);
      } else {
        if (inList) {
          htmlParts.push('</ul>');
          inList = false;
        }
        if (/^__CODE_BLOCK_\d+__$/.test(trimmed)) {
          htmlParts.push(trimmed);
        } else if (trimmed) {
          htmlParts.push(`<p>${line}</p>`);
        }
      }
    }
    if (inList) htmlParts.push('</ul>');

    let finalHtml = htmlParts.join('');
    codeBlocks.forEach((block, idx) => {
      finalHtml = finalHtml.replace(`__CODE_BLOCK_${idx}__`, () => block);
    });
    return finalHtml || `<p>${escapeHtml(raw)}</p>`;
  }

  // ── Messages & Tool Steps Rendering ───────────────────────────────────────
  function renderWelcome() {
    chatMessagesEl.innerHTML = `
      <div class="welcome-box">
        <img src="icons/icon128.png" alt="TabAgent-Lite" class="welcome-logo">
        <h2>${escapeHtml(tr('welcome_title'))}</h2>
        <p>${escapeHtml(tr('welcome_desc'))}</p>
        <div class="prompt-chips">
          <button type="button" class="prompt-chip" data-prompt="${escapeHtml(tr('chip1_prompt'))}">${escapeHtml(tr('chip1_label'))}</button>
          <button type="button" class="prompt-chip" data-prompt="${escapeHtml(tr('chip2_prompt'))}">${escapeHtml(tr('chip2_label'))}</button>
          <button type="button" class="prompt-chip" data-prompt="${escapeHtml(tr('chip3_prompt'))}">${escapeHtml(tr('chip3_label'))}</button>
        </div>
      </div>
    `;
    const chips = chatMessagesEl.querySelectorAll('.prompt-chip');
    chips.forEach((chip) => {
      chip.addEventListener('click', () => {
        chatInputEl.value = chip.getAttribute('data-prompt') || '';
        autoResizeInput();
        chatInputEl.focus();
      });
    });
  }

  function clearWelcomeIfNeeded() {
    const welcome = chatMessagesEl.querySelector('.welcome-box');
    if (welcome) welcome.remove();
  }

  function appendUserMessage(text) {
    clearWelcomeIfNeeded();
    const row = document.createElement('div');
    row.className = 'msg-row user';
    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    bubble.textContent = text;
    row.appendChild(bubble);
    chatMessagesEl.appendChild(row);
    scrollToBottom();
  }

  function createAssistantTurnElement(initialSteps, replyContent, isError) {
    clearWelcomeIfNeeded();
    const row = document.createElement('div');
    row.className = 'msg-row assistant';

    const stepsContainer = document.createElement('div');
    stepsContainer.className = 'steps-container';
    row.appendChild(stepsContainer);

    const stepCards = new Map();

    function upsertStep(stepData) {
      const key = stepData.toolCallId || String(stepData.step);
      let card = stepCards.get(key);
      if (!card) {
        card = document.createElement('div');
        card.className = 'step-card';
        card.innerHTML = `
          <div class="step-head">
            <div class="step-title">
              <span class="step-tool"></span>
              <span class="step-args-preview"></span>
            </div>
            <span class="step-badge step-badge-running">${escapeHtml(tr('step_running'))}</span>
          </div>
          <div class="step-detail" hidden></div>
        `;
        const head = card.querySelector('.step-head');
        const detail = card.querySelector('.step-detail');
        head.addEventListener('click', () => {
          detail.hidden = !detail.hidden;
        });
        stepsContainer.appendChild(card);
        stepCards.set(key, card);
      }

      const toolEl = card.querySelector('.step-tool');
      const argsPreviewEl = card.querySelector('.step-args-preview');
      const badgeEl = card.querySelector('.step-badge');
      const detailEl = card.querySelector('.step-detail');

      toolEl.textContent = stepData.name || 'tool';
      const argsStr = stepData.args ? JSON.stringify(stepData.args) : '{}';
      argsPreviewEl.textContent = argsStr;

      if (stepData.status === 'running') {
        card.className = 'step-card';
        badgeEl.className = 'step-badge step-badge-running';
        badgeEl.textContent = tr('step_running');
        detailEl.textContent = `${tr('step_args')}\n${JSON.stringify(stepData.args || {}, null, 2)}`;
      } else if (stepData.ok) {
        card.className = 'step-card step-ok';
        badgeEl.className = 'step-badge step-badge-ok';
        badgeEl.textContent = tr('step_done', { ms: stepData.durationMs ?? 0 });
        detailEl.textContent = `${tr('step_args')}\n${JSON.stringify(stepData.args || {}, null, 2)}\n\n${tr('step_result')}\n${JSON.stringify(stepData.result || {}, null, 2)}`;
      } else {
        card.className = 'step-card step-err';
        badgeEl.className = 'step-badge step-badge-err';
        badgeEl.textContent = tr('step_failed');
        detailEl.textContent = `${tr('step_args')}\n${JSON.stringify(stepData.args || {}, null, 2)}\n\n${tr('step_error')}\n${JSON.stringify(stepData.result || {}, null, 2)}`;
      }
      scrollToBottom();
    }

    if (Array.isArray(initialSteps)) {
      for (const s of initialSteps) upsertStep(s);
    }

    const bubble = document.createElement('div');
    bubble.className = isError ? 'msg-bubble msg-error' : 'msg-bubble';
    if (replyContent) {
      bubble.innerHTML = isError ? escapeHtml(replyContent) : renderSafeMarkdown(replyContent);
    } else {
      bubble.textContent = tr('bubble_thinking');
    }
    row.appendChild(bubble);
    chatMessagesEl.appendChild(row);
    scrollToBottom();

    return { row, stepsContainer, bubble, upsertStep };
  }

  function renderAllHistory() {
    chatMessagesEl.innerHTML = '';
    if (!chatHistory.length) {
      renderWelcome();
      return;
    }
    for (const item of chatHistory) {
      if (item.role === 'user') {
        appendUserMessage(item.content);
      } else {
        createAssistantTurnElement(item.steps || [], item.content, Boolean(item.isError));
      }
    }
  }

  async function saveHistory() {
    const trimmed = chatHistory.slice(-40);
    await chrome.storage.local.set({ [HISTORY_KEY]: trimmed });
  }

  function scrollToBottom() {
    chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
  }

  function setRunningState(running, statusText) {
    if (running) {
      btnSendEl.disabled = true;
      btnStopEl.hidden = false;
      runStatusEl.className = 'status-pill status-busy';
      runStatusEl.textContent = statusText || tr('status_running');
    } else {
      currentRunId = null;
      lastRunStatusMsg = null;
      btnSendEl.disabled = false;
      btnStopEl.hidden = true;
      runStatusEl.className = 'status-pill status-idle';
      runStatusEl.textContent = tr('status_ready');
    }
  }

  function renderRunStatus(msg) {
    lastRunStatusMsg = msg;
    if (msg.phase === 'thinking') {
      runStatusEl.textContent = msg.maxSteps
        ? tr('status_thinking_limited', { step: msg.step, maxSteps: msg.maxSteps })
        : tr('status_thinking_unlimited', { step: msg.step });
    } else if (msg.phase === 'executing_tool') {
      runStatusEl.textContent = tr('status_executing_tool', { tool: msg.detail || '' });
    }
  }

  function finalizeActiveTurnWithError(errText) {
    if (!activeTurnUi) return;
    activeTurnUi.bubble.className = 'msg-bubble msg-error';
    activeTurnUi.bubble.textContent = errText;
    chatHistory.push({
      role: 'assistant',
      content: errText,
      steps: activeTurnUi.steps || [],
      isError: true,
    });
    activeTurnUi = null;
    void saveHistory();
  }

  // ── Handle Events from background.js ──────────────────────────────────────
  function handleBackgroundEvent(msg) {
    if (!msg || !msg.type) return;
    if (msg.type === 'PONG') return;
    if (msg.runId && msg.runId !== currentRunId) return;

    switch (msg.type) {
      case 'RUN_STATUS': {
        renderRunStatus(msg);
        break;
      }
      case 'TOOL_CALL_START': {
        if (!activeTurnUi) break;
        const stepObj = {
          step: msg.step,
          toolCallId: msg.toolCallId,
          name: msg.name,
          args: msg.args,
          status: 'running',
        };
        activeTurnUi.steps.push(stepObj);
        activeTurnUi.upsertStep(stepObj);
        activeTurnUi.bubble.textContent = tr('bubble_executing', { name: msg.name });
        break;
      }
      case 'TOOL_CALL_RESULT': {
        if (!activeTurnUi) break;
        const found = activeTurnUi.steps.find(
          (s) => (msg.toolCallId && s.toolCallId === msg.toolCallId) || s.step === msg.step
        );
        const updated = found || {
          step: msg.step,
          toolCallId: msg.toolCallId,
          name: msg.name,
          args: msg.args,
        };
        updated.status = msg.ok ? 'ok' : 'error';
        updated.ok = Boolean(msg.ok);
        updated.result = msg.result;
        updated.durationMs = msg.durationMs;
        if (!found) activeTurnUi.steps.push(updated);
        activeTurnUi.upsertStep(updated);
        if (msg.targetTabId != null) {
          void refreshTargetTabs(msg.targetTabId);
        }
        break;
      }
      case 'RUN_COMPLETE': {
        if (activeTurnUi) {
          const finalText = msg.content || tr('bubble_done_fallback');
          activeTurnUi.bubble.className = 'msg-bubble';
          activeTurnUi.bubble.innerHTML = renderSafeMarkdown(finalText);
          chatHistory.push({
            role: 'assistant',
            content: finalText,
            steps: activeTurnUi.steps,
            isError: false,
          });
          activeTurnUi = null;
          void saveHistory();
        }
        if (msg.targetTabId != null) {
          void refreshTargetTabs(msg.targetTabId);
        }
        setRunningState(false);
        scrollToBottom();
        break;
      }
      case 'RUN_ERROR': {
        setRunningState(false);
        finalizeActiveTurnWithError(
          tr('msg_run_error', { error: msg.error || tr('msg_unknown_error') })
        );
        break;
      }
      case 'RUN_ABORTED': {
        setRunningState(false);
        finalizeActiveTurnWithError(tr('msg_run_aborted'));
        break;
      }
      default:
        break;
    }
  }

  // ── Submit User Prompt ────────────────────────────────────────────────────
  async function submitUserPrompt() {
    if (currentRunId) return;
    const prompt = chatInputEl.value.trim();
    if (!prompt) return;

    const cfgRes = await chrome.storage.local.get([CONFIG_KEY]);
    const cfg = cfgRes[CONFIG_KEY] || {};
    if (!cfg.apiUrl || !cfg.model) {
      highlightSettingsPanel();
      showConfigFeedback(tr('msg_save_required'), false);
      return;
    }

    const contextMessages = chatHistory
      .filter((m) => !m.isError && (m.role === 'user' || m.role === 'assistant'))
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content }));

    chatInputEl.value = '';
    autoResizeInput();

    appendUserMessage(prompt);
    chatHistory.push({ role: 'user', content: prompt });
    void saveHistory();

    const turnUi = createAssistantTurnElement([], '', false);
    turnUi.steps = [];
    activeTurnUi = turnUi;

    currentRunId = crypto.randomUUID ? crypto.randomUUID() : `run_${Date.now()}_${Math.random().toString(16).slice(2)}`;
    setRunningState(true, tr('status_connecting'));

    try {
      const p = ensurePort();
      p.postMessage({
        type: 'START_CHAT',
        runId: currentRunId,
        prompt,
        history: contextMessages,
        targetTabId: selectedTargetTabId,
        lang: currentLang,
      });
    } catch (err) {
      setRunningState(false);
      finalizeActiveTurnWithError(tr('msg_send_failed', { error: err.message }));
    }
  }

  function highlightSettingsPanel() {
    appEl.classList.remove('sidebar-collapsed');
    settingsSectionEl.classList.add('highlight-focus');
    apiUrlEl.focus();
    setTimeout(() => {
      settingsSectionEl.classList.remove('highlight-focus');
    }, 1800);
  }

  function autoResizeInput() {
    chatInputEl.style.height = 'auto';
    chatInputEl.style.height = `${Math.min(chatInputEl.scrollHeight, 160)}px`;
  }

  // ── Event Listeners ───────────────────────────────────────────────────────
  languageSelectEl.addEventListener('change', async () => {
    const res = await I18n.saveLanguagePreference(languageSelectEl.value);
    applyUiLanguage(res.lang, res.preference);

    // Sync default preset values only if user hasn't modified custom URL/API key yet
    const cfgRes = await chrome.storage.local.get([CONFIG_KEY]);
    const cfg = cfgRes[CONFIG_KEY] || {};
    if (cfg.apiUrl || cfg.model) {
      await chrome.storage.local.set({
        [CONFIG_KEY]: { ...cfg, language: res.preference },
      });
    } else {
      const fallbackPreset = res.lang === 'zh' ? PRESETS.deepseek : PRESETS.openai;
      apiUrlEl.value = fallbackPreset.apiUrl;
      modelNameEl.value = fallbackPreset.model;
    }

    const label = res.preference === 'auto'
      ? tr('lang_opt_auto', { detected: tr(res.detected === 'zh' ? 'lang_name_zh' : 'lang_name_en') })
      : tr(res.lang === 'zh' ? 'lang_name_zh' : 'lang_name_en');
    showConfigFeedback(tr('lang_saved_toast', { label }), true);
  });

  presetSelectEl.addEventListener('change', () => {
    const p = PRESETS[presetSelectEl.value];
    if (!p) return;
    apiUrlEl.value = p.apiUrl;
    modelNameEl.value = p.model;
  });

  btnToggleKeyEl.addEventListener('click', () => {
    const isPwd = apiKeyEl.type === 'password';
    apiKeyEl.type = isPwd ? 'text' : 'password';
    btnToggleKeyEl.textContent = isPwd ? tr('btn_hide') : tr('btn_show');
  });

  btnSaveConfigEl.addEventListener('click', () => {
    void saveConfig();
  });

  maxStepsEl.addEventListener('input', updateMaxStepsHint);

  btnRefreshTabsEl.addEventListener('click', () => {
    void refreshTargetTabs();
  });

  targetTabSelectEl.addEventListener('change', () => {
    const val = targetTabSelectEl.value ? Number(targetTabSelectEl.value) : null;
    void setTargetTab(val);
  });

  btnFocusTargetEl.addEventListener('click', async () => {
    if (selectedTargetTabId == null) return;
    try {
      const tab = await chrome.tabs.get(selectedTargetTabId);
      await chrome.windows.update(tab.windowId, { focused: true });
      await chrome.tabs.update(tab.id, { active: true });
    } catch (_) {
      await refreshTargetTabs(null);
    }
  });

  btnClearChatEl.addEventListener('click', async () => {
    if (currentRunId) return;
    chatHistory = [];
    await chrome.storage.local.remove([HISTORY_KEY]);
    renderWelcome();
  });

  btnToggleSidebarEl.addEventListener('click', () => {
    appEl.classList.toggle('sidebar-collapsed');
  });

  chatFormEl.addEventListener('submit', (e) => {
    e.preventDefault();
    void submitUserPrompt();
  });

  chatInputEl.addEventListener('input', autoResizeInput);

  chatInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      void submitUserPrompt();
    }
  });

  btnStopEl.addEventListener('click', () => {
    if (!currentRunId || !port) return;
    port.postMessage({ type: 'STOP_CHAT', runId: currentRunId });
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (!message || message.type !== 'WORKBENCH_ACTIVATE') return;
    if (message.targetTabId != null) {
      void refreshTargetTabs(message.targetTabId);
    }
    if (message.focusSettings) {
      highlightSettingsPanel();
    }
  });

  chrome.tabs.onUpdated.addListener((_tabId, changeInfo) => {
    if (changeInfo.status === 'complete' || changeInfo.title) {
      void refreshTargetTabs();
    }
  });
  chrome.tabs.onRemoved.addListener(() => {
    void refreshTargetTabs();
  });

  // ── Initialization ────────────────────────────────────────────────────────
  async function init() {
    applyUiLanguage(currentLang, 'auto');
    ensurePort();

    const langInfo = await I18n.loadLanguagePreference();
    currentLangPref = langInfo.preference;
    currentLang = langInfo.lang;

    await loadConfig();

    const stored = await chrome.storage.local.get([HISTORY_KEY, TARGET_TAB_KEY]);
    chatHistory = Array.isArray(stored[HISTORY_KEY]) ? stored[HISTORY_KEY] : [];

    applyUiLanguage(currentLang, currentLangPref);
    await refreshTargetTabs(stored[TARGET_TAB_KEY]);

    const params = new URLSearchParams(window.location.search);
    if (params.get('view') === 'settings') {
      highlightSettingsPanel();
    }
  }

  void init();
})();
