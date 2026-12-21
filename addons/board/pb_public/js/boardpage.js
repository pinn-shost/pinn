/* pinn. add-on "board" – page and pop-ups (js/boardpage.js, since add-on 1.0.0 / pinn. 1.172.0; until add-on 2.0.0 js/pinnwandseite.js)
   Until pinn. 1.171 this HTML was part of index.html (src/teile/seiten/pinnwand.html and src/teile/popups/pinnwand.html).
   Loaded before js/board.js (order of client.js in addon.json): it fills the page container that pinn. creates for the
   add-on (#pinboardSection, see client.view in addon.json) and adds the pop-ups to the page, so js/board.js finds
   every element when it wires them up. The texts come from the keys of i18n/board.<language>.js (PINN_I18N.apply). */

(function pwMountHtml() {
  const PAGE = `
      <div class="px-4 sm:px-6 pt-4 pb-3 border-b border-ink/10 shrink-0">
        <div class="flex items-center justify-between gap-3">
          <h2 data-tk="nav.board" class="font-head text-lg">Board</h2>
          <div class="flex items-center gap-2 shrink-0">
            <button data-tk="board.arrange" data-tk-attr="title:board.moveNotesLongPress" id="pinboardArrangeBtn" type="button" class="px-3 py-1.5 rounded-lg border border-ink/15 text-xs font-medium hover:bg-ink/5 transition whitespace-nowrap" title="Move notes – or long-press a note">↕︎ Arrange</button>
            <button data-tk="board.note" id="openPinboardEditorBtn" type="button" class="px-3 py-1.5 rounded-lg bg-pine text-white text-xs font-medium hover:bg-pine/90 transition whitespace-nowrap">+ Note</button>
          </div>
        </div>
        <div id="pinboardChips" class="pw-chips mt-3"></div>
      </div>
      <div id="pinboardScroll" class="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-6">
        <div id="pinboardQuick" class="pw-quick">
          <input data-tk-attr="placeholder:board.quicklyPinSomethingEveryone;aria-label:board.quicklyPinSomething" id="pinboardQuickInput" type="text" enterkeyhint="send" autocomplete="off" autocapitalize="sentences" maxlength="2000" placeholder="Quickly pin something for everyone …" aria-label="Quickly pin something" />
          <button data-tk-attr="aria-label:board.pinOptions;title:board.optionsTypeColourWhom" id="pinboardQuickMore" type="button" aria-label="Pin with options" title="With options (type, colour, for whom, reminder …)">⋯</button>
          <button data-tk-attr="aria-label:board.pin;title:board.pin" id="pinboardQuickAdd" type="button" class="pw-quick-add" aria-label="Pin" title="Pin">+</button>
        </div>
        <div data-tk="board.dragReleaseNotesTap" id="pinboardArrangeHint" class="pw-arr-hint hidden">✋ Drag and release notes – tap an empty spot or “Done” to finish</div>
        <div id="pinboardBoard"></div>
      </div>
`;
  const POPUPS = `
<!-- Pin board: add / edit a note -->
<div id="pinboardEditModal" class="hidden fixed inset-0 bg-ink/30 backdrop-blur-sm z-[300] grid place-items-center p-4 sm:p-6">
  <div class="relative bg-white rounded-2xl shadow-xl max-w-md w-full p-5 max-h-[90vh] overflow-y-auto fade-in">
    <button data-tk-attr="aria-label:common.close" id="closePinboardEditBtn" type="button" class="absolute top-3 right-3 w-7 h-7 rounded-full text-ink/40 hover:text-ink hover:bg-ink/5 transition grid place-items-center text-lg leading-none select-none" aria-label="Close">×</button>
    <h3 data-tk="board.newNote" id="pinboardEditTitle" class="font-head text-lg mb-4 pr-6">New note</h3>

    <div id="pwTypePicker" class="pw-types mb-4"></div>

    <div id="pwFieldTitleWrap" class="mb-3">
      <label data-tk="board.heading" id="pwTitleLabel" class="block text-xs uppercase tracking-wide text-ink/40 mb-1" for="pwTitleInput">Heading</label>
      <input id="pwTitleInput" type="text" autocomplete="off" maxlength="120" class="w-full rounded-lg border border-ink/15 px-3 py-2 text-base" />
    </div>
    <div id="pwFieldPhotoWrap" class="hidden mb-3">
      <button id="pwPhotoPickBtn" type="button" class="pw-photo-pick"><span data-tk="board.takeChoosePhoto">📷 Take or choose photo</span></button>
      <input id="pwPhotoInput" type="file" accept="image/*" class="hidden" />
    </div>
    <div id="pwFieldDateWrap" class="hidden mb-3">
      <label data-tk="board.when" class="block text-xs uppercase tracking-wide text-ink/40 mb-1" for="pwDateInput">When is it?</label>
      <input id="pwDateInput" type="date" class="w-full rounded-lg border border-ink/15 px-3 py-2 text-base" />
    </div>
    <div id="pwFieldTextWrap" class="mb-3">
      <label data-tk="bell.hw.message" id="pwTextLabel" class="block text-xs uppercase tracking-wide text-ink/40 mb-1" for="pwTextInput">Message</label>
      <textarea id="pwTextInput" rows="4" maxlength="2000" class="w-full rounded-lg border border-ink/15 px-3 py-2 text-base"></textarea>
    </div>
    <div id="pwFieldItemsWrap" class="hidden mb-3">
      <label data-tk="board.itemsOnePerLine" class="block text-xs uppercase tracking-wide text-ink/40 mb-1" for="pwItemsInput">Items – one per line</label>
      <textarea data-tk-attr="placeholder:board.ph.listItems" id="pwItemsInput" rows="5" maxlength="4000" placeholder="Swimwear&#10;Sun cream&#10;Charging cable" class="w-full rounded-lg border border-ink/15 px-3 py-2 text-base"></textarea>
      <p data-tk="board.everyoneCanTickOff" class="text-[11px] text-ink/40 mt-1">Everyone can tick off the items on the board and add more.</p>
    </div>
    <div id="pwFieldOptionsWrap" class="hidden mb-3">
      <label data-tk="board.replies" class="block text-xs uppercase tracking-wide text-ink/40 mb-1">Replies</label>
      <div id="pwOptionsList"></div>
      <button data-tk="board.addReply" id="pwAddOptionBtn" type="button" class="text-xs text-pine font-medium mt-1">+ Add reply</button>
    </div>

    <label data-tk="lists.item.forWhom" id="pwToLabel" class="block text-xs uppercase tracking-wide text-ink/40 mb-2">For whom?</label>
    <div id="pwToPicker" class="pw-people mb-1.5"></div>
    <p id="pwToHint" class="text-[11px] text-ink/40 mb-4"></p>

    <div id="pwColorWrap">
      <label data-tk="account.dashBg.color" class="block text-xs uppercase tracking-wide text-ink/40 mb-2">Colour</label>
      <div id="pwColorPicker" class="pw-colors mb-4"></div>
    </div>

    <div class="mb-2">
      <label class="pw-switch-row"><span class="pw-switch"><input id="pwPinnedToggle" type="checkbox" /><i></i></span><span class="pw-switch-text"><span data-tk="board.pinTop">📌 Pin to top</span><small data-tk="board.staysVeryTopBoard">Stays at the very top of the board</small></span></label>
      <label class="pw-switch-row"><span class="pw-switch"><input id="pwImportantToggle" type="checkbox" /><i></i></span><span class="pw-switch-text"><span data-tk="board.important">❗ Important</span><small data-tk="board.markedRedPushNotification">Marked red – the push notification also reaches everyone who only receives notes “to me”</small></span></label>
      <label class="pw-switch-row"><span class="pw-switch"><input id="pwRemindToggle" type="checkbox" /><i></i></span><span class="pw-switch-text"><span data-tk="board.remind">⏰ Remind</span><small data-tk="board.pushNotificationChosenTime">Push notification at the chosen time (to the recipients or everyone)</small></span></label>
      <div id="pwRemindWrap" class="hidden pw-sub"><input id="pwRemindInput" type="datetime-local" class="w-full rounded-lg border border-ink/15 px-3 py-2 text-base" /></div>
      <label class="pw-switch-row"><span class="pw-switch"><input id="pwExpiresToggle" type="checkbox" /><i></i></span><span class="pw-switch-text"><span data-tk="board.takeDownAutomatically">🗓️ Take down automatically</span><small data-tk="board.afterDayNoteMoves">After this day the note moves to the archive</small></span></label>
      <div id="pwExpiresWrap" class="hidden pw-sub"><input id="pwExpiresInput" type="date" class="w-full rounded-lg border border-ink/15 px-3 py-2 text-base" /></div>
    </div>

    <p id="pwEditError" class="hidden text-xs text-red-500 mb-3"></p>
    <div class="flex items-center gap-2 mt-3">
      <button data-tk="common.delete" id="deletePinboardNoteBtn" type="button" class="hidden px-3 py-2 rounded-lg border border-red-300 text-sm text-red-500 hover:bg-red-50 transition">Delete</button>
      <div class="flex-1"></div>
      <button data-tk="common.cancel" id="cancelPinboardEditBtn" type="button" class="px-3 py-2 rounded-lg border border-ink/15 text-sm text-ink/60 hover:bg-ink/5 transition">Cancel</button>
      <button data-tk="board.pin" id="savePinboardNoteBtn" type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium hover:bg-pine/90 transition">Pin</button>
    </div>
  </div>
</div>

<!-- Pin board: view a note (replies, reactions, actions) -->
<div id="pinboardDetailModal" class="hidden fixed inset-0 bg-ink/30 backdrop-blur-sm z-[300] grid place-items-center p-4 sm:p-6">
  <div class="relative bg-white rounded-2xl shadow-xl max-w-md w-full p-5 max-h-[90vh] overflow-y-auto fade-in">
    <button data-tk-attr="aria-label:common.close" id="closePinboardDetailBtn" type="button" class="absolute top-3 right-3 w-7 h-7 rounded-full text-ink/40 hover:text-ink hover:bg-ink/5 transition grid place-items-center text-lg leading-none select-none z-10" aria-label="Close">×</button>
    <div id="pinboardDetailBody" class="pt-3"></div>
    <h4 data-tk="board.replies" class="text-xs uppercase tracking-wide text-ink/40 mb-2 mt-1">Replies</h4>
    <div id="pinboardThread" class="pw-thread"></div>
    <div id="pinboardReplyWrap" class="pw-reply">
      <textarea data-tk-attr="placeholder:board.reply" id="pinboardReplyInput" rows="1" maxlength="1000" enterkeyhint="send" placeholder="Reply …" class="rounded-lg border border-ink/15 px-3 py-2 text-base"></textarea>
      <button data-tk="board.send" id="pinboardReplyBtn" type="button" class="shrink-0 px-3 py-2 rounded-lg bg-pine text-white text-sm font-medium hover:bg-pine/90 transition">Send</button>
    </div>
    <div id="pinboardDetailActions" class="pw-actions"></div>
  </div>
</div>

<!-- Pin board: large photo -->
<div id="pinboardLightbox" class="hidden fixed inset-0">
  <button data-tk-attr="aria-label:common.close" id="pinboardLightboxClose" type="button" aria-label="Close">✕</button>
  <img id="pinboardLightboxImg" alt="" />
</div>
`;
  let sec = document.getElementById('pinboardSection');
  if (!sec) {
    // pinn. had not declared the page yet (should not happen): a container of our own, hidden until the menu opens it
    sec = document.createElement('div');
    sec.id = 'pinboardSection';
    sec.className = 'hidden flex-1 min-h-0 bg-white/40 pinn-addon-page';
    document.body.appendChild(sec);
  }
  if (!document.getElementById('pinboardBoard')) sec.innerHTML = PAGE;
  if (!document.getElementById('pinboardEditModal')) {
    const box = document.createElement('div');
    box.id = 'pwPopups';
    box.innerHTML = POPUPS;
    document.body.appendChild(box);
  }
  try { if (window.PINN_I18N && PINN_I18N.apply) { PINN_I18N.apply(sec); PINN_I18N.apply(document.getElementById('pwPopups') || document.body); } } catch (e) { /* texts stay English */ }
})();

// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('boardpage');
