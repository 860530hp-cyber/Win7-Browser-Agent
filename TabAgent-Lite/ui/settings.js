/**
 * TabAgent-Lite Collapsible Settings Drawer UI Module (v1.3.0)
 * Pure DOM rendering & form bindings for model config, presets & /models selection.
 * Dependencies: protocol.js, i18n.js
 */
(function (globalScope) {
  'use strict';

  const root = globalScope.TabAgent || (globalScope.TabAgent = {});
  const { PRESETS, parseMaxStepsSetting } = root.Protocol;
  const I18n = globalScope.TabAgentI18n;

  function createSettingsController(handlers) {
    const drawerEl = document.getElementById('settings-drawer');
    const btnClose = document.getElementById('btn-close-settings');
    const languageEl = document.getElementById('language-select');
    const presetEl = document.getElementById('preset-select');
    const apiUrlEl = document.getElementById('api-url');
    const apiKeyEl = document.getElementById('api-key');
    const btnToggleKey = document.getElementById('btn-toggle-key');
    const modelSelectEl = document.getElementById('model-select');
    const btnFetchModels = document.getElementById('btn-fetch-models');
    const modelNameEl = document.getElementById('model-name');
    const modelsFeedbackEl = document.getElementById('models-feedback');
    const maxStepsEl = document.getElementById('max-steps');
    const maxStepsHintEl = document.getElementById('max-steps-hint');
    const btnSave = document.getElementById('btn-save-config');
    const configFeedbackEl = document.getElementById('config-feedback');

    let latestLang = 'en';
    let feedbackTimer = null;

    function updateMaxStepsHint() {
      const parsed = parseMaxStepsSetting(maxStepsEl.value);
      maxStepsHintEl.textContent = parsed.unlimited
        ? I18n.t(latestLang, 'max_steps_hint_unlimited')
        : I18n.t(latestLang, 'max_steps_hint_limited', { n: parsed.effective });
    }

    function syncModelSelectValue() {
      const current = modelNameEl.value.trim();
      const matched = Array.from(modelSelectEl.options).some((opt) => opt.value && opt.value === current);
      modelSelectEl.value = matched ? current : '';
    }

    function renderModelOptions(models, lang) {
      modelSelectEl.innerHTML = '';
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = I18n.t(lang, 'model_select_placeholder');
      modelSelectEl.appendChild(placeholder);

      const list = Array.isArray(models) ? models : [];
      for (const id of list) {
        const opt = document.createElement('option');
        opt.value = id;
        opt.textContent = id;
        modelSelectEl.appendChild(opt);
      }
      modelSelectEl.disabled = list.length === 0;
      syncModelSelectValue();
    }

    function renderModelsStatus(modelsStatus, lang) {
      if (!modelsStatus || modelsStatus.state === 'idle') {
        modelsFeedbackEl.hidden = true;
        btnFetchModels.disabled = false;
        btnFetchModels.textContent = I18n.t(lang, 'btn_fetch_models');
        return;
      }
      if (modelsStatus.state === 'loading') {
        btnFetchModels.disabled = true;
        btnFetchModels.textContent = I18n.t(lang, 'btn_fetching_models');
        modelsFeedbackEl.hidden = true;
        return;
      }

      btnFetchModels.disabled = false;
      btnFetchModels.textContent = I18n.t(lang, 'btn_fetch_models');
      modelsFeedbackEl.hidden = false;

      if (modelsStatus.state === 'ok') {
        modelsFeedbackEl.className = 'inline-hint hint-ok';
        const key = modelsStatus.source === 'ollama_tags' ? 'models_status_loaded_ollama' : 'models_status_loaded';
        modelsFeedbackEl.textContent = I18n.t(lang, key, { n: modelsStatus.count || 0 });
      } else {
        modelsFeedbackEl.className = 'inline-hint hint-warn';
        modelsFeedbackEl.textContent = modelsStatus.message || I18n.t(lang, 'models_status_fallback', { error: '' });
      }
    }

    function triggerAutoFetch(trigger) {
      const apiUrl = apiUrlEl.value.trim();
      const apiKey = apiKeyEl.value.trim();
      if (!apiUrl) return;
      handlers.onFetchModels({ apiUrl, apiKey, trigger });
    }

    // Event bindings
    btnClose.addEventListener('click', () => handlers.onClose());

    languageEl.addEventListener('change', () => {
      handlers.onLanguageChange(languageEl.value);
    });

    presetEl.addEventListener('change', () => {
      const preset = PRESETS[presetEl.value];
      if (!preset) return;
      apiUrlEl.value = preset.apiUrl;
      modelNameEl.value = preset.model;
      syncModelSelectValue();
      triggerAutoFetch('preset');
    });

    apiUrlEl.addEventListener('blur', () => triggerAutoFetch('blur'));
    apiKeyEl.addEventListener('blur', () => triggerAutoFetch('blur'));

    btnFetchModels.addEventListener('click', () => {
      handlers.onFetchModels({
        apiUrl: apiUrlEl.value.trim(),
        apiKey: apiKeyEl.value.trim(),
        trigger: 'manual',
      });
    });

    modelSelectEl.addEventListener('change', () => {
      if (modelSelectEl.value) {
        modelNameEl.value = modelSelectEl.value;
      }
    });

    modelNameEl.addEventListener('input', syncModelSelectValue);
    maxStepsEl.addEventListener('input', updateMaxStepsHint);

    btnToggleKey.addEventListener('click', () => {
      const isPwd = apiKeyEl.type === 'password';
      apiKeyEl.type = isPwd ? 'text' : 'password';
      btnToggleKey.textContent = I18n.t(latestLang, isPwd ? 'btn_hide' : 'btn_show');
    });

    btnSave.addEventListener('click', () => {
      handlers.onSaveConfig({
        apiUrl: apiUrlEl.value.trim(),
        apiKey: apiKeyEl.value.trim(),
        model: modelNameEl.value.trim(),
        maxSteps: maxStepsEl.value,
      });
    });

    function hydrateForm(state) {
      const cfg = state.config || {};
      const fallback = state.lang === 'zh' ? PRESETS.deepseek : PRESETS.openai;
      languageEl.value = state.langPref || 'auto';
      apiUrlEl.value = cfg.apiUrl || fallback.apiUrl;
      apiKeyEl.value = cfg.apiKey || '';
      modelNameEl.value = cfg.model || fallback.model;
      maxStepsEl.value = cfg.maxSteps != null ? String(cfg.maxSteps) : '50';
      presetEl.value = '';
      updateMaxStepsHint();
      renderModelOptions(state.fetchedModels, state.lang);
    }

    function render(state) {
      latestLang = state.lang;
      const isOpen = state.activeDrawer === 'settings';
      const wasHidden = drawerEl.hidden;
      drawerEl.hidden = !isOpen;
      if (isOpen && wasHidden) {
        hydrateForm(state);
      }
      languageEl.value = state.langPref || 'auto';
      btnToggleKey.textContent = I18n.t(latestLang, apiKeyEl.type === 'password' ? 'btn_show' : 'btn_hide');
      updateMaxStepsHint();
      renderModelOptions(state.fetchedModels, latestLang);
      renderModelsStatus(state.modelsStatus, latestLang);
    }

    function showFeedback(text, ok) {
      if (feedbackTimer) clearTimeout(feedbackTimer);
      configFeedbackEl.textContent = text;
      configFeedbackEl.className = `feedback ${ok ? 'ok' : 'err'}`;
      configFeedbackEl.hidden = false;
      feedbackTimer = setTimeout(() => {
        configFeedbackEl.hidden = true;
      }, 3200);
    }

    function setModelIfEmpty(modelId) {
      if (!modelNameEl.value.trim() && modelId) {
        modelNameEl.value = modelId;
        syncModelSelectValue();
      }
    }

    return { render, hydrateForm, showFeedback, setModelIfEmpty };
  }

  root.UiSettings = Object.freeze({ create: createSettingsController });
})(typeof self !== 'undefined' ? self : window);
