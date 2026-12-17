/**
 * TabAgent-Lite Popup Launcher (v1.3.0)
 * Opens/focuses the AI Workbench or jumps directly to Settings / Skills drawers.
 * Dependencies: protocol.js, i18n.js, storage.js
 */
(function () {
  'use strict';

  const { MSG } = self.TabAgent.Protocol;
  const I18n = self.TabAgentI18n;
  const Storage = self.TabAgent.Storage;

  const configStatusEl = document.getElementById('config-status');
  const skillsStatusEl = document.getElementById('skills-status');
  const btnOpenChat = document.getElementById('btn-open-chat');
  const btnOpenSkills = document.getElementById('btn-open-skills');
  const btnOpenSettings = document.getElementById('btn-open-settings');

  let currentLang = I18n.detectBrowserLanguage();

  function applyPopupLanguage(lang) {
    currentLang = lang === 'zh' ? 'zh' : 'en';
    document.documentElement.lang = currentLang === 'zh' ? 'zh-CN' : 'en';
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = I18n.t(currentLang, key);
    });
  }

  async function init() {
    applyPopupLanguage(currentLang);
    try {
      const [langPref, cfg, skills] = await Promise.all([
        Storage.getLanguagePref(),
        Storage.getConfig(),
        Storage.getSkills(),
      ]);

      applyPopupLanguage(I18n.resolveLanguage(langPref));

      if (cfg.apiUrl && cfg.model) {
        configStatusEl.textContent = cfg.model;
        configStatusEl.className = 'badge badge-ok';
      } else {
        configStatusEl.textContent = I18n.t(currentLang, 'popup_not_configured');
        configStatusEl.className = 'badge badge-warn';
      }

      const enabledCount = skills.filter((s) => s.enabled).length;
      skillsStatusEl.textContent = I18n.t(currentLang, 'popup_skills_count', { n: enabledCount });
    } catch (err) {
      configStatusEl.textContent = I18n.t(currentLang, 'popup_read_failed');
      configStatusEl.className = 'badge badge-warn';
      console.error('[TabAgent-Lite popup]', err);
    }
  }

  async function openWorkbench(view) {
    const baseChatUrl = chrome.runtime.getURL('chat.html');
    const targetUrl = view ? `${baseChatUrl}?view=${encodeURIComponent(view)}` : baseChatUrl;

    try {
      const allTabs = await chrome.tabs.query({});
      const existing = allTabs.find((t) => typeof t.url === 'string' && t.url.startsWith(baseChatUrl));

      if (existing) {
        await chrome.windows.update(existing.windowId, { focused: true }).catch((err) => {
          console.warn('[TabAgent-Lite popup] Window focus skipped:', err.message);
        });
        await chrome.tabs.update(existing.id, { active: true });
        if (view) {
          await chrome.runtime.sendMessage({ type: MSG.WORKBENCH_ACTIVATE, view }).catch((err) => {
            console.warn('[TabAgent-Lite popup] Workbench activation notice skipped:', err.message);
          });
        }
      } else {
        await chrome.tabs.create({ url: targetUrl, active: true });
      }
    } catch (err) {
      console.error('[TabAgent-Lite popup] Failed to open workbench:', err);
    }

    window.close();
  }

  btnOpenChat.addEventListener('click', () => { void openWorkbench(null); });
  btnOpenSkills.addEventListener('click', () => { void openWorkbench('skills'); });
  btnOpenSettings.addEventListener('click', () => { void openWorkbench('settings'); });

  void init();
})();
