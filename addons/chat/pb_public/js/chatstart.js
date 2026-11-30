/* pinn. add-on "chat" – registration with pinn. (js/chatstart.js, since add-on 1.0.0 / pinn. 1.172.0)
   Loaded last of the files of the add-on (order of client.js in addon.json). Until pinn. 1.171 the core called the chat by name
   (setView: chatEnter/chatLeave, the start: chatStart, the bell: chatOpenRoom/chatBadgeTick, the "discuss in chat" buttons:
   chatCanShare/pinnChat.share). Now pinn. asks the add-on through window.pinnAddon:
   - view        the page "Chat" (pinn. creates #chatSection and the menu entry from client.view in addon.json)
   - ready       menu badge and its timer once the app has started; a chat asked for by a push link before that is opened then
   - link        ?chat=<room> from a push message or the bell
   - shortcuts   the shortcut "Chat" (same id as before, so the saved choice of every profile is kept)
   - provides    "share.can" / "share.open" for the "discuss in chat" buttons of pinn. (tasks, events, documents …), "chat.open"
   window.pinnChat stays as it was for other add-ons. */

let chatPendingRoom = '';
(function chatRegisterAddon() {
  if (!window.pinnAddon || typeof window.pinnAddon.register !== 'function') return;
  window.pinnAddon.register({
    id: 'chat',
    view: {
      label: () => tk('nav.chat'),
      show: (sec) => {
        if (!document.getElementById('chatRoot')) {
          const root = document.createElement('div');
          root.id = 'chatRoot';
          root.className = 'chat-root';
          sec.appendChild(root);
        }
        chatEnter();
      },
      hide: () => chatLeave(),
    },
    ready: () => {
      chatStart();
      if (chatPendingRoom) { const room = chatPendingRoom; chatPendingRoom = ''; setTimeout(() => chatOpenRoom(room), 400); }
    },
    shortcuts: [{
      id: 'chat', legacyId: 'chat', group: 'everyday', c: ['#56BDF0', '#2582C9'], view: 'chat',
      g: '<path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-4.5 3.5V17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/>',
      label: () => tk('shortcut.app.chat'),
      available: () => chatEnabled(),
      sheet: () => `<p class="kz-hint">${escapeHtml(tk('shortcut.sheet.chatHint'))}</p>`,
    }],
    link: (p) => {
      const room = p.get('chat');
      if (!room) return false;
      try { if (isCurrentUserGuest()) return true; } catch (e) { /* not signed in yet */ }
      if (window.pinnAddon.ready()) setTimeout(() => chatOpenRoom(room), 100);
      else chatPendingRoom = room;
      return true;
    },
    provides: {
      'share.can': () => chatCanShare(),
      'share.open': (ref, onDone) => chatShare(ref, onDone),
      'chat.open': (room) => chatOpenRoom(room),
    },
  });
  // a push message came in while the app is open: refresh the number in the menu (until 1.171 js/hinweise.js did that)
  try {
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', (ev) => {
      if (ev.data && ev.data.type === 'pinn-push') setTimeout(() => { try { chatBadgeTick(); } catch (e) { /* not signed in */ } }, 800);
    });
  } catch (e) { /* no service worker */ }
})();

// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('chatstart');
