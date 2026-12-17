/**
 * TabAgent-Lite Sidebar UI Module (v1.3.0)
 * Pure DOM rendering & event delegation for conversation history & drawer entries.
 * Dependencies: protocol.js, i18n.js
 */
(function (globalScope) {
  'use strict';

  const root = globalScope.TabAgent || (globalScope.TabAgent = {});
  const { MODES } = root.Protocol;
  const I18n = globalScope.TabAgentI18n;

  function formatRelativeTime(ts, lang) {
    if (!ts) return '';
    const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
    if (diffMin < 1) return lang === 'zh' ? '刚刚' : 'now';
    if (diffMin < 60) return lang === 'zh' ? `${diffMin}分钟前` : `${diffMin}m`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return lang === 'zh' ? `${diffHr}小时前` : `${diffHr}h`;
    const diffDay = Math.floor(diffHr / 24);
    return lang === 'zh' ? `${diffDay}天前` : `${diffDay}d`;
  }

  function createSidebarController(handlers) {
    const appEl = document.getElementById('app');
    const btnNewChat = document.getElementById('btn-new-chat');
    const convListEl = document.getElementById('conv-list');
    const btnOpenSkills = document.getElementById('btn-open-skills');
    const btnOpenSettings = document.getElementById('btn-open-settings');
    const skillsCountEl = document.getElementById('sidebar-skills-count');
    const settingsDotEl = document.getElementById('sidebar-settings-dot');
    const btnCollapse = document.getElementById('btn-collapse-sidebar');
    const btnToggle = document.getElementById('btn-toggle-sidebar');

    btnNewChat.addEventListener('click', () => handlers.onNewChat());
    btnOpenSkills.addEventListener('click', () => handlers.onOpenDrawer('skills'));
    btnOpenSettings.addEventListener('click', () => handlers.onOpenDrawer('settings'));
    btnCollapse.addEventListener('click', () => handlers.onToggleSidebar());
    btnToggle.addEventListener('click', () => handlers.onToggleSidebar());

    convListEl.addEventListener('click', (e) => {
      const delBtn = e.target.closest('.conv-delete-btn');
      if (delBtn) {
        e.stopPropagation();
        const id = delBtn.getAttribute('data-conv-id');
        if (id) handlers.onDeleteConversation(id);
        return;
      }
      const item = e.target.closest('.conv-item');
      if (item) {
        const id = item.getAttribute('data-conv-id');
        if (id) handlers.onSelectConversation(id);
      }
    });

    convListEl.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const item = e.target.closest('.conv-item');
      if (!item || e.target.closest('.conv-delete-btn')) return;
      e.preventDefault();
      const id = item.getAttribute('data-conv-id');
      if (id) handlers.onSelectConversation(id);
    });

    function buildConversationNode(conv, isActive, isRunning, lang) {
      const item = document.createElement('div');
      item.className = `conv-item${isActive ? ' active' : ''}`;
      item.setAttribute('data-conv-id', conv.id);
      item.setAttribute('role', 'button');
      item.setAttribute('tabindex', '0');

      const main = document.createElement('div');
      main.className = 'conv-main';

      const title = document.createElement('div');
      title.className = 'conv-title';
      title.textContent = conv.title || I18n.t(lang, 'conv_untitled');
      main.appendChild(title);

      const meta = document.createElement('div');
      meta.className = 'conv-meta';
      const badge = document.createElement('span');
      badge.className = `conv-mode-tag ${conv.mode === MODES.CHAT ? 'tag-chat' : 'tag-control'}`;
      badge.textContent = I18n.t(lang, conv.mode === MODES.CHAT ? 'mode_chat' : 'mode_control');
      meta.appendChild(badge);

      const time = document.createElement('span');
      time.className = 'conv-time';
      time.textContent = formatRelativeTime(conv.updatedAt, lang);
      meta.appendChild(time);
      main.appendChild(meta);
      item.appendChild(main);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'conv-delete-btn';
      delBtn.setAttribute('data-conv-id', conv.id);
      delBtn.title = I18n.t(lang, 'btn_delete_conv_title');
      delBtn.textContent = '×';
      delBtn.disabled = isRunning;
      item.appendChild(delBtn);
      return item;
    }

    function render(state) {
      appEl.classList.toggle('sidebar-collapsed', Boolean(state.sidebarCollapsed));

      const enabledCount = (state.skills || []).filter((s) => s.enabled).length;
      skillsCountEl.textContent = String(enabledCount);
      skillsCountEl.hidden = enabledCount === 0;

      const isConfigured = Boolean(state.config && state.config.apiUrl && state.config.model);
      settingsDotEl.className = `nav-dot ${isConfigured ? 'dot-ok' : 'dot-warn'}`;

      btnOpenSkills.classList.toggle('active', state.activeDrawer === 'skills');
      btnOpenSettings.classList.toggle('active', state.activeDrawer === 'settings');

      convListEl.innerHTML = '';
      const list = state.conversations || [];
      if (list.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'sidebar-empty';
        empty.textContent = I18n.t(state.lang, 'sidebar_history_empty');
        convListEl.appendChild(empty);
        return;
      }

      const runningConvId = state.running ? state.running.conversationId : null;
      const frag = document.createDocumentFragment();
      for (const conv of list) {
        frag.appendChild(
          buildConversationNode(conv, conv.id === state.activeConversationId, conv.id === runningConvId, state.lang)
        );
      }
      convListEl.appendChild(frag);
    }

    return { render };
  }

  root.UiSidebar = Object.freeze({ create: createSidebarController });
})(typeof self !== 'undefined' ? self : window);
