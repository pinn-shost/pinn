/* pinn. – Data export (js/export.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: the data export of the whole family as a ZIP (PINN_EXPORT_TEXTS, pinnExportText, loadPinnExportScript, openPinnExport, exportRefreshSub). The export module itself lives in pb_public/dataexport.js and is only loaded when first opened. */

/* ==========================================================
   Data export (whole family as a ZIP – data + documents)
   ----------------------------------------------------------
   The module lives in pb_public/dataexport.js and is only loaded when first opened
   (own texts in fourteen languages). The browser builds the ZIP; the server only delivers collections
   and files (pb_hooks/export.pb.js + pinn-export.js).
   - Settings → System → Data: "Export family" (admins, not with child lock)
   - Main admin → Families: "📦 Export" per family (complete, e.g. for moving)
   ========================================================== */
const PINN_EXPORT_TEXTS = {
  de: { btn: '📦 {F} exportieren', short: '📦 Export', text: 'Alle Daten {Fd} als ZIP-Datei – mit Dokumenten, Belegen und Bildern. Zum Beispiel für den Umzug auf ein anderes NAS oder als eigene Sicherung.', loadError: 'Der Export konnte nicht geladen werden (pb_public/dataexport.js fehlt?).', F: 'Familie', FW: 'WG', Fd: 'der Familie', FWd: 'der WG' },
  en: { btn: '📦 Export {F}', short: '📦 Export', text: 'All data {Fd} as a ZIP file – including documents, receipts and pictures. For example to move to another NAS or as your own backup.', loadError: 'The export could not be loaded (pb_public/dataexport.js missing?).', F: 'family', FW: 'flatshare', Fd: 'of your family', FWd: 'of your flatshare' },
  fr: { btn: '📦 Exporter la {F}', short: '📦 Export', text: 'Toutes les données {Fd} dans un fichier ZIP – avec documents, justificatifs et images. Par exemple pour déménager sur un autre NAS ou comme sauvegarde personnelle.', loadError: 'L\'export n\'a pas pu être chargé (pb_public/dataexport.js manquant ?).', F: 'famille', FW: 'colocation', Fd: 'de la famille', FWd: 'de la colocation' },
  es: { btn: '📦 Exportar {F}', short: '📦 Exportar', text: 'Todos los datos {Fd} en un archivo ZIP – con documentos, recibos e imágenes. Por ejemplo para mudarse a otro NAS o como copia de seguridad propia.', loadError: 'No se pudo cargar la exportación (¿falta pb_public/dataexport.js?).', F: 'familia', FW: 'piso compartido', Fd: 'de la familia', FWd: 'del piso compartido' },
  it: { btn: '📦 Esporta {F}', short: '📦 Esporta', text: 'Tutti i dati {Fd} in un file ZIP, con documenti, ricevute e immagini. Ad esempio per passare a un altro NAS o come backup personale.', loadError: 'Impossibile caricare l’esportazione (manca pb_public/dataexport.js?).', F: 'famiglia', FW: 'casa condivisa', Fd: 'della famiglia', FWd: 'della casa condivisa' },
  pt: { btn: '📦 Exportar {F}', short: '📦 Exportar', text: 'Todos os dados {Fd} em um arquivo ZIP – com documentos, comprovantes e imagens. Por exemplo, para mudar para outro NAS ou como backup próprio.', loadError: 'Não foi possível carregar a exportação (falta pb_public/dataexport.js?).', F: 'família', FW: 'casa compartilhada', Fd: 'da família', FWd: 'da casa compartilhada' },
  zh: { btn: '📦 导出{F}', short: '📦 导出', text: '将{Fd}的全部数据导出为一个 ZIP 文件——包含文档、凭证和图片。例如用于迁移到另一台 NAS，或作为你自己的备份。', loadError: '无法加载导出功能（缺少 pb_public/dataexport.js？）。', F: '家庭', FW: '合租', Fd: '你的家庭', FWd: '你的合租' },
  ja: { btn: '📦 {F}をエクスポート', short: '📦 エクスポート', text: '{Fd}のすべてのデータを1つの ZIP ファイルに。書類、領収書、画像も含みます。別の NAS への引っ越しや、自分用のバックアップなどに。', loadError: 'エクスポートを読み込めませんでした（pb_public/dataexport.js がありませんか？）。', F: '家族', FW: 'ルームシェア', Fd: '家族', FWd: 'ルームシェア' },
  ko: { btn: '📦 {F} 내보내기', short: '📦 내보내기', text: '{Fd}의 모든 데이터를 ZIP 파일 하나로 – 문서, 영수증, 사진까지 포함해요. 다른 NAS로 옮기거나 개인 백업용으로 쓸 수 있어요.', loadError: '내보내기를 불러올 수 없어요(pb_public/dataexport.js가 없나요?).', F: '가족', FW: '셰어하우스', Fd: '가족', FWd: '셰어하우스' },
  // Russian (since 1.120.0, still hidden in the app): {F} is used in the accusative ("export the family")
  ru: { btn: '📦 Экспортировать {F}', short: '📦 Экспорт', text: 'Все данные {Fd} одним ZIP-файлом – вместе с документами, чеками и изображениями. Например, для переезда на другой NAS или как собственная резервная копия.', loadError: 'Не удалось загрузить экспорт (нет pb_public/dataexport.js?).', F: 'семью', FW: 'квартиру', Fd: 'вашей семьи', FWd: 'вашей квартиры' },
  // Dutch (since 1.123.11, offered in the app since 1.123.12): {F} is the bare noun ("export the family" = "gezin exporteren")
  nl: { btn: '📦 {F} exporteren', short: '📦 Export', text: 'Alle gegevens {Fd} als ZIP-bestand – inclusief documenten, bonnetjes en afbeeldingen. Bijvoorbeeld voor de verhuizing naar een andere NAS of als eigen back-up.', loadError: 'De export kon niet worden geladen (ontbreekt pb_public/dataexport.js?).', F: 'gezin', FW: 'woongroep', Fd: 'van je gezin', FWd: 'van je woongroep' },
  // Turkish (since 1.130.12, offered in the app since 1.131.0): {F} is the bare noun ("export: family" = "Dışa aktar: aile")
  tr: { btn: '📦 Dışa aktar: {F}', short: '📦 Dışa aktar', text: 'ZIP dosyası olarak {Fd} tüm verileri – belgeler, fişler ve resimler dahil. Örneğin başka bir NAS\'a taşınmak veya kendi yedeğin için.', loadError: 'Dışa aktarım yüklenemedi (pb_public/dataexport.js eksik mi?).', F: 'aile', FW: 'ortak ev', Fd: 'ailenin', FWd: 'ortak evin' },
  // Polish (since 1.132.17, offered in the app since 1.133.0): {F} is the bare noun ("export: family" = "Eksport: rodzina")
  pl: { btn: '📦 Eksport: {F}', short: '📦 Eksport', text: 'Wszystkie dane {Fd} jako plik ZIP – razem z dokumentami, paragonami i obrazami. Na przykład do przeniesienia na inny NAS albo jako własna kopia zapasowa.', loadError: 'Nie udało się wczytać eksportu (brakuje pb_public/dataexport.js?).', F: 'rodzina', FW: 'wspólne mieszkanie', Fd: 'rodziny', FWd: 'wspólnego mieszkania' },
  // Ukrainian (since 1.135.17, offered in the app since the release that enables it): {F} is the bare noun ("export: family" = "Експорт: сім’я"), {Fd} the genitive form
  uk: { btn: '📦 Експорт: {F}', short: '📦 Експорт', text: 'Усі дані {Fd} як файл ZIP – разом із документами, чеками та зображеннями. Наприклад, щоб перенести на інший NAS або як власну резервну копію.', loadError: 'Не вдалося завантажити експорт (бракує pb_public/dataexport.js?).', F: 'сім’я', FW: 'спільна квартира', Fd: 'сім’ї', FWd: 'спільної квартири' },
  cs: { btn: '📦 Export: {F}', short: '📦 Export', text: 'Všechna data {Fd} jako soubor ZIP – včetně dokumentů, účtenek a obrázků. Například pro přechod na jiný NAS nebo jako vlastní záloha.', loadError: 'Export se nepodařilo načíst (chybí pb_public/dataexport.js?).', F: 'rodina', FW: 'společná domácnost', Fd: 'rodiny', FWd: 'společné domácnosti' },
  // Swedish (since 1.156.0): {F} is the bare noun ("export: family" = "Export: familj"), {Fd} the definite form
  sv: { btn: '📦 Export: {F}', short: '📦 Export', text: 'Alla data för {Fd} som en ZIP-fil – inklusive dokument, kvitton och bilder. Till exempel för att flytta till en annan NAS eller som egen säkerhetskopia.', loadError: 'Exporten kunde inte laddas (pb_public/dataexport.js saknas?).', F: 'familj', FW: 'hushåll', Fd: 'familjen', FWd: 'hushållet' },
  // Danish (since 1.157.0): {F} is the bare noun ("Eksport: familie"), {Fd} the definite form
  da: { btn: '📦 Eksport: {F}', short: '📦 Eksport', text: 'Alle data for {Fd} som en ZIP-fil – inklusive dokumenter, kvitteringer og billeder. For eksempel til flytning til en anden NAS eller som egen sikkerhedskopi.', loadError: 'Eksporten kunne ikke indlæses (mangler pb_public/dataexport.js?).', F: 'familie', FW: 'husstand', Fd: 'familien', FWd: 'husstanden' },
  // Norwegian Bokmål (since 1.158.0): {F} is the bare noun ("Eksporter: familie"), {Fd} the definite form
  nb: { btn: '📦 Eksporter: {F}', short: '📦 Eksporter', text: 'Alle data for {Fd} som en ZIP-fil – inkludert dokumenter, kvitteringer og bilder. For eksempel for flytting til en annen NAS eller som egen sikkerhetskopi.', loadError: 'Eksporten kunne ikke lastes (mangler pb_public/dataexport.js?).', F: 'familie', FW: 'husstand', Fd: 'familien', FWd: 'husstanden' },
  // Finnish (since 1.159.0): {F} is the bare noun ("Vie: perhe"), {Fd} the possessive form
  fi: { btn: '📦 Vie: {F}', short: '📦 Vie', text: 'Kaikki {Fd} tiedot ZIP-tiedostona – myös asiakirjat, kuitit ja kuvat. Esimerkiksi siirtoa varten toiselle NAS-laitteelle tai omana varmuuskopiona.', loadError: 'Vientiä ei voitu ladata (puuttuuko pb_public/dataexport.js?).', F: 'perhe', FW: 'kotitalous', Fd: 'perheesi', FWd: 'kotitaloutesi' },
  // Hungarian (since 1.160.0): {F} is the bare noun ("Család exportálása" is built from titel in the module), {Fd} the possessive form
  hu: { btn: '📦 {F} exportálása', short: '📦 Exportálás', text: 'A(z) {Fd} összes adata ZIP-fájlként – a dokumentumokat, blokkokat és képeket is beleértve. Például másik NAS-ra költözéshez vagy saját biztonsági mentésként.', loadError: 'Az exportot nem sikerült betölteni (hiányzik a pb_public/dataexport.js?).', F: 'család', FW: 'háztartás', Fd: 'családod', FWd: 'háztartásod' },
};
function pinnExportText(key) {
  const l = (window.PINN_I18N && window.PINN_I18N.current) || 'en';
  const d = PINN_EXPORT_TEXTS[l] || PINN_EXPORT_TEXTS.en;
  const wg = typeof householdType !== 'undefined' && householdType === 'shared_flat';
  return String(d[key] || PINN_EXPORT_TEXTS.en[key] || key)
    .replace(/\{Fd\}/g, wg ? d.FWd : d.Fd).replace(/\{F\}/g, wg ? d.FW : d.F);
}
let pinnExportLoading = null;
function loadPinnExportScript() {
  if (window.PinnExport) return Promise.resolve(window.PinnExport);
  if (pinnExportLoading) return pinnExportLoading;
  pinnExportLoading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'dataexport.js?v=' + APP_VERSION;
    s.onload = () => (window.PinnExport ? resolve(window.PinnExport) : reject(new Error('PinnExport missing')));
    s.onerror = () => { pinnExportLoading = null; s.remove(); reject(new Error('dataexport.js missing')); };
    document.head.appendChild(s);
  });
  return pinnExportLoading;
}
async function openPinnExport(familyId) {
  try {
    const px = await loadPinnExportScript();
    px.open({ apiFetch, family: familyId || '', wg: typeof householdType !== 'undefined' && householdType === 'shared_flat' });
  } catch (e) {
    alert(pinnExportText('loadError'));
  }
}
// Settings → System → Data: export only for admins (not for guests and child lock)
function exportRefreshSub() {
  const sub = document.getElementById('dataExportSub');
  if (!sub) return;
  const show = (isCurrentUserAdmin() || isCurrentUserMainAdmin()) && !isCurrentUserGuest()
    && !(typeof childLockActive === 'function' && childLockActive());
  sub.classList.toggle('hidden', !show);
  if (!show) return;
  document.getElementById('dataExportText').textContent = pinnExportText('text');
  const b = document.getElementById('dataExportBtn');
  b.textContent = pinnExportText('btn');
  b.onclick = () => openPinnExport('');
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('export');
