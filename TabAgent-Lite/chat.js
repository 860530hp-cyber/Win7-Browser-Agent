/**
 * TabAgent-Lite Workbench Coordinator (v1.3.0)
 * Single Source of Truth state store, Port keepalive & module assembly.
 * Dependencies: protocol.js, i18n.js, storage.js, skills.js, conversations.js, ui/*.js
 */
(function () {
  'use strict';

  const { PORT_NAME, MODES, MSG, normalizeMode, parseMaxStepsSetting, createId } = self.TabAgent.Protocol;
  const I18n = self.TabAgentI18n;
  const Storage = self.TabAgent.Storage;
  const Skills = self.TabAgent.Skills;
  const Conversations = self.TabAgent.Conversations;

  const state = {
    langPref: 'auto',
    lang: I18n.detectBrowserLanguage(),
    config: null,
    conversations: [],
    activeConversationId: null,
    currentMode: MODES.CONTROL,
    skills: [],
    fetchedModels: [],
    modelsStatus: { state: 'idle' },
    activeDrawer: null, // null | 'settings' | 'skills'
    sidebarCollapsed: false,
    running: null, // null | { runId, conversationId, messageId, phase, step, maxSteps, detail }
  };

  let port = null;
  let heartbeatTimer = null;
  let modelFetchSeq = 0;
  let lastAutoFetchSignature = '';

  const backdropEl = document.getElementById('drawer-backdrop');

  function tr(key, vars) {
    return I18n.t(state.lang, key, vars);
  }

  function getActiveConversation() {
    return state.conversations.find((c) => c.id === state.activeConversationId) || null;
  }

  // ── Static DOM i18n Synchronization ─────────────────────────────────────────
  function applyStaticI18n() {
    document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
    document.title = tr('chat_page_title');

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (!key) return;
      if (key === 'lang_opt_auto') {
        const detected = I18n.detectBrowserLanguage();
        el.textContent = tr('lang_opt_auto', { detected: tr(detected === 'zh' ? 'lang_name_zh' : 'lang_name_en') });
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
  }

  // ── UI Controllers ──────────────────────────────────────────────────────────
  const sidebarUi = self.TabAgent.UiSidebar.create({
    onNewChat: handleNewChat,
    onSelectConversation: handleSelectConversation,
    onDeleteConversation: handleDeleteConversation,
    onOpenDrawer: handleOpenDrawer,
    onToggleSidebar: () => {
      state.sidebarCollapsed = !state.sidebarCollapsed;
      renderAll();
    },
  });

  const messagesUi = self.TabAgent.UiMessages.create({
    onOpenSettings: () => handleOpenDrawer('settings'),
    onPickWelcomePrompt: (prompt) => composerUi.setInputValue(prompt),
  });

  const composerUi = self.TabAgent.UiComposer.create({
    onChangeMode: handleChangeMode,
    onSubmit: handleSubmitPrompt,
    onStop: handleStopRun,
  });

  const settingsUi = self.TabAgent.UiSettings.create({
    onClose: closeDrawers,
    onLanguageChange: handleLanguageChange,
    onFetchModels: handleFetchModels,
    onSaveConfig: handleSaveConfig,
  });

  const skillsUi = self.TabAgent.UiSkillsDrawer.create({
    onClose: closeDrawers,
    onSaveSkill: handleSaveSkill,
    onToggleSkill: handleToggleSkill,
    onDeleteSkill: handleDeleteSkill,
    onExportSkills: handleExportSkills,
    onImportSkillsText: handleImportSkillsText,
  });

  function renderAll(msgOpts) {
    backdropEl.hidden = !state.activeDrawer;
    sidebarUi.render(state);
    messagesUi.render(state, msgOpts);
    composerUi.render(state);
    settingsUi.render(state);
    skillsUi.render(state);
  }

  function handleOpenDrawer(name) {
    state.activeDrawer = state.activeDrawer === name ? null : name;
    renderAll();
  }

  function closeDrawers() {
    if (!state.activeDrawer) return;
    state.activeDrawer = null;
    skillsUi.closeForm();
    renderAll();
  }

  backdropEl.addEventListener('click', closeDrawers);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.activeDrawer) {
      closeDrawers();
    }
  });

  // ── Port Connection & 20s Keepalive ─────────────────────────────────────────
  function ensurePort() {
    if (port) return port;
    port = chrome.runtime.connect({ name: PORT_NAME });
    port.onMessage.addListener(handlePortEvent);
    port.onDisconnect.addListener(() => {
      port = null;
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      if (state.running) {
        finalizeRunWithError(tr('msg_sw_disconnected'));
      }
    });

    heartbeatTimer = setInterval(() => {
      if (!port) return;
      try {
        port.postMessage({ type: MSG.PING });
      } catch (err) {
        console.warn('[TabAgent-Lite chat] Heartbeat ping failed:', err.message);
      }
    }, 20000);
    return port;
  }

  // ── Conversation Actions ────────────────────────────────────────────────────
  function persistConversationsSafely() {
    Conversations.persistAll(state.conversations, state.activeConversationId).catch((err) => {
      console.error('[TabAgent-Lite chat] Persist conversations failed:', err);
    });
  }

  function ensureActiveConversation() {
    let conv = getActiveConversation();
    if (conv) return conv;
    conv = Conversations.createConversation(state.currentMode);
    state.conversations.unshift(conv);
    state.activeConversationId = conv.id;
    return conv;
  }

  function handleNewChat() {
    const active = getActiveConversation();
    if (active && active.messages.length === 0) {
      renderAll();
      return;
    }
    const fresh = Conversations.createConversation(state.currentMode);
    state.conversations.unshift(fresh);
    state.activeConversationId = fresh.id;
    persistConversationsSafely();
    renderAll({ scrollToBottom: true });
  }

  function handleSelectConversation(convId) {
    const target = state.conversations.find((c) => c.id === convId);
    if (!target) return;
    state.activeConversationId = target.id;
    state.currentMode = normalizeMode(target.mode);
    persistConversationsSafely();
    renderAll({ scrollToBottom: true });
  }

  function handleDeleteConversation(convId) {
    if (state.running && state.running.conversationId === convId) return;
    state.conversations = state.conversations.filter((c) => c.id !== convId);
    if (state.activeConversationId === convId) {
      if (state.conversations.length > 0) {
        state.activeConversationId = state.conversations[0].id;
        state.currentMode = normalizeMode(state.conversations[0].mode);
      } else {
        const fresh = Conversations.createConversation(state.currentMode);
        state.conversations = [fresh];
        state.activeConversationId = fresh.id;
      }
    }
    persistConversationsSafely();
    renderAll();
  }

  async function handleChangeMode(nextMode) {
    if (state.running) return;
    const normalized = normalizeMode(nextMode);
    state.currentMode = normalized;
    const active = getActiveConversation();
    if (active) {
      active.mode = normalized;
      persistConversationsSafely();
    }
    try {
      await Storage.saveLastMode(normalized);
    } catch (err) {
      console.warn('[TabAgent-Lite chat] Failed to save last mode:', err.message);
    }
    renderAll();
  }

  // ── Settings & Model Discovery Actions ──────────────────────────────────────
  async function handleLanguageChange(pref) {
    try {
      const normalized = await Storage.saveLanguagePref(pref);
      state.langPref = normalized;
      state.lang = I18n.resolveLanguage(normalized);
      if (state.config) state.config.language = normalized;
      applyStaticI18n();
      renderAll();

      const detectedLabel = tr(I18n.detectBrowserLanguage() === 'zh' ? 'lang_name_zh' : 'lang_name_en');
      const label = normalized === 'auto'
        ? tr('lang_opt_auto', { detected: detectedLabel })
        : tr(state.lang === 'zh' ? 'lang_name_zh' : 'lang_name_en');
      settingsUi.showFeedback(tr('lang_saved_toast', { label }), true);
    } catch (err) {
      settingsUi.showFeedback(err.message || tr('msg_unknown_error'), false);
    }
  }

  async function handleFetchModels({ apiUrl, apiKey, trigger }) {
    if (!apiUrl) {
      if (trigger === 'manual') {
        state.modelsStatus = { state: 'error', message: tr('models_status_need_url') };
        settingsUi.render(state);
      }
      return;
    }

    const signature = `${apiUrl}||${apiKey}`;
    if (trigger === 'blur' && signature === lastAutoFetchSignature) return;
    lastAutoFetchSignature = signature;

    const seq = ++modelFetchSeq;
    state.modelsStatus = { state: 'loading' };
    settingsUi.render(state);

    try {
      const res = await chrome.runtime.sendMessage({
        type: MSG.FETCH_MODELS,
        apiUrl,
        apiKey,
        lang: state.lang,
      });
      if (seq !== modelFetchSeq) return;

      if (res && res.ok && Array.isArray(res.models) && res.models.length > 0) {
        state.fetchedModels = res.models;
        state.modelsStatus = { state: 'ok', count: res.models.length, source: res.source };
        settingsUi.render(state);
        settingsUi.setModelIfEmpty(res.models[0]);
      } else {
        const errText = (res && res.error) || tr('bg_models_fetch_failed');
        state.fetchedModels = [];
        state.modelsStatus = { state: 'error', message: tr('models_status_fallback', { error: errText }) };
        settingsUi.render(state);
      }
    } catch (err) {
      if (seq !== modelFetchSeq) return;
      state.fetchedModels = [];
      state.modelsStatus = {
        state: 'error',
        message: tr('models_status_fallback', { error: err && err.message ? err.message : tr('msg_unknown_error') }),
      };
      settingsUi.render(state);
    }
  }

  async function handleSaveConfig({ apiUrl, apiKey, model, maxSteps }) {
    if (!apiUrl) {
      settingsUi.showFeedback(tr('err_empty_api_url'), false);
      return;
    }
    if (!model) {
      settingsUi.showFeedback(tr('err_empty_model'), false);
      return;
    }

    try {
      const parsed = parseMaxStepsSetting(maxSteps);
      state.config = await Storage.saveConfig({
        apiUrl,
        apiKey,
        model,
        maxSteps: parsed.stored,
        language: state.langPref,
        cachedModels: state.fetchedModels,
      });
      const stepLabel = parsed.unlimited
        ? tr('steps_unlimited_label')
        : tr('steps_count_label', { n: parsed.effective });
      settingsUi.showFeedback(tr('feedback_saved', { steps: stepLabel }), true);
      renderAll();
      setTimeout(() => {
        if (state.activeDrawer === 'settings') closeDrawers();
      }, 480);
    } catch (err) {
      settingsUi.showFeedback(err.message || tr('msg_unknown_error'), false);
    }
  }

  // ── Skills Actions ──────────────────────────────────────────────────────────
  async function handleSaveSkill(draft, editingId) {
    try {
      const res = await Skills.upsertSkill(state.skills, draft, editingId, state.lang);
      if (!res.ok) {
        skillsUi.showFeedback(res.error, false);
        return;
      }
      state.skills = res.skills;
      skillsUi.closeForm();
      skillsUi.showFeedback(tr('skill_saved_toast', { name: res.saved.name }), true);
      renderAll();
    } catch (err) {
      skillsUi.showFeedback(err.message || tr('msg_unknown_error'), false);
    }
  }

  async function handleToggleSkill(skillId) {
    try {
      state.skills = await Skills.toggleSkill(state.skills, skillId);
      renderAll();
    } catch (err) {
      skillsUi.showFeedback(err.message || tr('msg_unknown_error'), false);
    }
  }

  async function handleDeleteSkill(skillId) {
    try {
      const target = state.skills.find((s) => s.id === skillId);
      state.skills = await Skills.deleteSkill(state.skills, skillId);
      if (target) skillsUi.showFeedback(tr('skill_deleted_toast', { name: target.name }), true);
      renderAll();
    } catch (err) {
      skillsUi.showFeedback(err.message || tr('msg_unknown_error'), false);
    }
  }

  function handleExportSkills() {
    if (!state.skills.length) {
      skillsUi.showFeedback(tr('skill_export_empty'), false);
      return;
    }
    const json = Skills.exportSkillsToJson(state.skills);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tabagent-skills-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    skillsUi.showFeedback(tr('skill_exported_toast', { n: state.skills.length }), true);
  }

  async function handleImportSkillsText(rawText) {
    try {
      const res = await Skills.importSkillsFromJson(rawText, state.skills, state.lang);
      if (!res.ok) {
        skillsUi.showFeedback(res.error, false);
        return;
      }
      state.skills = res.skills;
      skillsUi.showFeedback(tr('skill_imported_toast', { added: res.added, updated: res.updated }), true);
      renderAll();
    } catch (err) {
      skillsUi.showFeedback(err.message || tr('msg_unknown_error'), false);
    }
  }

  // ── Prompt Execution & Background Event Handling ────────────────────────────
  function findRunningMessage() {
    if (!state.running) return null;
    const conv = state.conversations.find((c) => c.id === state.running.conversationId);
    if (!conv) return null;
    const msg = conv.messages.find((m) => m.id === state.running.messageId);
    return msg ? { conv, msg } : null;
  }

  function finalizeRunWithError(errText) {
    const found = findRunningMessage();
    if (found) {
      found.msg.pending = false;
      found.msg.isError = true;
      found.msg.content = errText;
      found.conv.updatedAt = Date.now();
    }
    state.running = null;
    persistConversationsSafely();
    renderAll({ scrollToBottom: true });
  }

  function handleSubmitPrompt(prompt, attachedSkillNames) {
    if (state.running) return;
    if (!state.config || !state.config.apiUrl || !state.config.model) {
      state.activeDrawer = 'settings';
      renderAll();
      settingsUi.showFeedback(tr('msg_save_required'), false);
      return;
    }

    const conv = ensureActiveConversation();
    const history = Conversations.buildContextHistory(conv, 12);
    const mode = state.currentMode;

    Conversations.appendUserMessage(conv, { content: prompt, mode, skillNames: attachedSkillNames });
    const pendingMsg = Conversations.createPendingAssistantMessage(conv, mode);

    // Move active conversation to top
    state.conversations = [conv, ...state.conversations.filter((c) => c.id !== conv.id)];
    composerUi.clearInput();

    const runId = createId('run');
    state.running = {
      runId,
      conversationId: conv.id,
      messageId: pendingMsg.id,
      phase: 'connecting',
      step: 0,
      maxSteps: null,
      detail: '',
    };
    persistConversationsSafely();
    renderAll({ scrollToBottom: true });

    try {
      ensurePort().postMessage({
        type: MSG.RUN_AGENT,
        runId,
        mode,
        prompt,
        history,
        attachedSkills: attachedSkillNames,
        lang: state.lang,
      });
    } catch (err) {
      finalizeRunWithError(tr('msg_send_failed', { error: err.message }));
    }
  }

  function handleStopRun() {
    if (!state.running || !port) return;
    try {
      port.postMessage({ type: MSG.STOP_RUN, runId: state.running.runId });
    } catch (err) {
      console.warn('[TabAgent-Lite chat] Stop signal failed:', err.message);
    }
  }

  function handlePortEvent(msg) {
    if (!msg || !msg.type || msg.type === MSG.PONG) return;
    if (!state.running || (msg.runId && msg.runId !== state.running.runId)) return;

    if (msg.type === MSG.RUN_STATUS) {
      state.running = { ...state.running, phase: msg.phase, step: msg.step, maxSteps: msg.maxSteps, detail: msg.detail || '' };
      messagesUi.render(state);
      return;
    }

    const found = findRunningMessage();
    if (!found) return;

    if (msg.type === MSG.TOOL_CALL_START) {
      found.msg.steps.push({ step: msg.step, toolCallId: msg.toolCallId, name: msg.name, args: msg.args, status: 'running' });
      messagesUi.render(state, { scrollToBottom: true });
      return;
    }

    if (msg.type === MSG.TOOL_CALL_RESULT) {
      const existing = found.msg.steps.find(
        (s) => (msg.toolCallId && s.toolCallId === msg.toolCallId) || s.step === msg.step
      );
      const record = existing || { step: msg.step, toolCallId: msg.toolCallId, name: msg.name, args: msg.args };
      record.status = msg.ok ? 'ok' : 'error';
      record.ok = Boolean(msg.ok);
      record.result = msg.result;
      record.durationMs = msg.durationMs;
      if (!existing) found.msg.steps.push(record);
      messagesUi.render(state, { scrollToBottom: true });
      return;
    }

    if (msg.type === MSG.RUN_COMPLETE) {
      found.msg.pending = false;
      found.msg.isError = false;
      found.msg.content = msg.content || tr('bubble_done_fallback');
      found.conv.updatedAt = Date.now();
      state.running = null;
      persistConversationsSafely();
      renderAll({ scrollToBottom: true });
      return;
    }

    if (msg.type === MSG.RUN_ERROR) {
      finalizeRunWithError(tr('msg_run_error', { error: msg.error || tr('msg_unknown_error') }));
      return;
    }

    if (msg.type === MSG.RUN_ABORTED) {
      finalizeRunWithError(tr('msg_run_aborted'));
    }
  }

  // ── Runtime Activation Listener (from Popup) ────────────────────────────────
  chrome.runtime.onMessage.addListener((message) => {
    if (!message || message.type !== MSG.WORKBENCH_ACTIVATE) return;
    if (message.view === 'settings' || message.view === 'skills') {
      state.activeDrawer = message.view;
      renderAll();
    }
  });

  // ── Bootstrap ───────────────────────────────────────────────────────────────
  async function init() {
    ensurePort();
    try {
      const [langPref, config, skills, lastMode, convState] = await Promise.all([
        Storage.getLanguagePref(),
        Storage.getConfig(),
        Storage.getSkills(),
        Storage.getLastMode(),
        Storage.getConversationsState(),
      ]);

      state.langPref = langPref;
      state.lang = I18n.resolveLanguage(langPref);
      state.config = config;
      state.fetchedModels = Array.isArray(config.cachedModels) ? config.cachedModels : [];
      state.skills = skills;
      state.currentMode = lastMode;
      state.conversations = convState.conversations;

      if (state.conversations.length === 0) {
        const fresh = Conversations.createConversation(lastMode);
        state.conversations = [fresh];
        state.activeConversationId = fresh.id;
      } else {
        const matched = state.conversations.find((c) => c.id === convState.activeId) || state.conversations[0];
        state.activeConversationId = matched.id;
        state.currentMode = normalizeMode(matched.mode);
      }

      const view = new URLSearchParams(window.location.search).get('view');
      if (view === 'settings' || view === 'skills') {
        state.activeDrawer = view;
      }

      applyStaticI18n();
      settingsUi.hydrateForm(state);
      renderAll({ scrollToBottom: true });
    } catch (err) {
      console.error('[TabAgent-Lite chat] Bootstrap failed:', err);
      applyStaticI18n();
      renderAll();
    }
  }

  void init();
})();
