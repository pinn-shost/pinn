/* pinn. – Setup assistant loader (js/setupstart.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: the texts of the setup in twenty languages (PINN_SETUP_TEXTS, pinnSetupText) and loading and opening the assistant (loadPinnSetupScript, openPinnSetup). The assistant itself lives in pb_public/setupwizard.js and is only loaded when first opened. The notice about the open setup is in js/mainadmin.js. */

/* ==========================================================
   Setup (assistant for the main admin)
   ----------------------------------------------------------
   The assistant lives in pb_public/setupwizard.js and is only loaded when it is needed
   (own texts in German, English, French, Spanish, Italian, Portuguese, Chinese, Japanese, Korean, Russian, Dutch, Turkish and Polish). Server: pb_hooks/setupwizard.pb.js.
   - starts by itself after login as main admin as long as the setup is still open
     ("Später" holds until the app is closed)
   - reachable at any time via Main admin → ⚙︎ Einrichtung
   - on a new installation the login screen shows the way to the main admin login
   ========================================================== */
const PINN_SETUP_TEXTS = {
  de: {
    btn: '⚙︎ Einrichtung',
    open: 'Die Einrichtung von pinn. ist noch nicht abgeschlossen. Ohne sie fehlen HTTPS, Push-Nachrichten und die App auf dem Home-Bildschirm.',
    openHttps: 'Die Einrichtung von pinn. ist noch nicht abgeschlossen. HTTPS läuft schon, die übrigen Schritte sind schnell erledigt oder übersprungen.',
    resume: 'Einrichtung fortsetzen',
    restart: 'Gespeicherte Einstellungen werden erst nach einem Neustart von pinn. wirksam.',
    restartBtn: 'Jetzt übernehmen (kurzer Neustart)',
    restarting: 'pinn. startet neu …',
    loginHint: 'Neu hier? Die Ersteinrichtung startet nach der Anmeldung als Hauptadmin.',
    loginBtn: 'Als Hauptadmin anmelden',
    loginMain: 'Beim ersten Mal lautet das Passwort „Admin“ – danach legst du ein eigenes fest und die Einrichtung startet.',
    loadError: 'Die Einrichtung konnte nicht geladen werden (pb_public/setupwizard.js fehlt?).',
  },
  en: {
    btn: '⚙︎ Setup',
    open: 'The setup of pinn. is not finished yet. Without it, HTTPS, push notifications and the home screen app are missing.',
    openHttps: 'The setup of pinn. is not finished yet. HTTPS is already working, the remaining steps are quickly done or skipped.',
    resume: 'Continue setup',
    restart: 'Saved settings only take effect after pinn. restarts.',
    restartBtn: 'Apply now (short restart)',
    restarting: 'pinn. is restarting …',
    loginHint: 'New here? The initial setup starts after logging in as main admin.',
    loginBtn: 'Log in as main admin',
    loginMain: 'The first time, the password is “Admin” – then you set your own and the setup starts.',
    loadError: 'The setup could not be loaded (pb_public/setupwizard.js missing?).',
  },
  fr: {
    btn: '⚙︎ Configuration',
    open: 'La configuration de pinn. n\'est pas encore terminée. Sans elle, HTTPS, les notifications push et l\'app sur l\'écran d\'accueil manquent.',
    openHttps: 'La configuration de pinn. n\'est pas encore terminée. HTTPS fonctionne déjà, les étapes restantes sont vite faites ou passées.',
    resume: 'Poursuivre la configuration',
    restart: 'Les réglages enregistrés ne prennent effet qu\'après un redémarrage de pinn.',
    restartBtn: 'Appliquer maintenant (court redémarrage)',
    restarting: 'pinn. redémarre …',
    loginHint: 'Nouveau ? La configuration initiale démarre après la connexion en tant qu\'administrateur principal.',
    loginBtn: 'Se connecter en administrateur principal',
    loginMain: 'La première fois, le mot de passe est « Admin » – vous en définissez ensuite un vôtre et la configuration démarre.',
    loadError: 'La configuration n\'a pas pu être chargée (pb_public/setupwizard.js manquant ?).',
  },
  es: {
    btn: '⚙︎ Configuración',
    open: 'La configuración de pinn. aún no ha terminado. Sin ella faltan HTTPS, las notificaciones push y la app en la pantalla de inicio.',
    openHttps: 'La configuración de pinn. aún no ha terminado. HTTPS ya funciona; los pasos restantes se hacen o se omiten rápido.',
    resume: 'Continuar la configuración',
    restart: 'Los ajustes guardados solo se aplican tras reiniciar pinn.',
    restartBtn: 'Aplicar ahora (reinicio breve)',
    restarting: 'pinn. se está reiniciando …',
    loginHint: '¿Eres nuevo? La configuración inicial empieza al iniciar sesión como administrador principal.',
    loginBtn: 'Iniciar sesión como administrador principal',
    loginMain: 'La primera vez la contraseña es «Admin» – después eliges una propia y empieza la configuración.',
    loadError: 'No se pudo cargar la configuración (¿falta pb_public/setupwizard.js?).',
  },
  it: {
    btn: '⚙︎ Configurazione',
    open: 'La configurazione di pinn. non è ancora terminata. Senza di essa mancano HTTPS, le notifiche push e l’app nella schermata Home.',
    openHttps: 'La configurazione di pinn. non è ancora terminata. HTTPS funziona già, i passi restanti si fanno o si saltano in fretta.',
    resume: 'Continua la configurazione',
    restart: 'Le impostazioni salvate diventano attive solo dopo il riavvio di pinn.',
    restartBtn: 'Applica ora (breve riavvio)',
    restarting: 'pinn. si sta riavviando …',
    loginHint: 'Sei nuovo? La configurazione iniziale parte dopo l’accesso come amministratore principale.',
    loginBtn: 'Accedi come amministratore principale',
    loginMain: 'La prima volta la password è «Admin»: poi ne imposti una tua e parte la configurazione.',
    loadError: 'Impossibile caricare la configurazione (manca pb_public/setupwizard.js?).',
  },
  pt: {
    btn: '⚙︎ Configuração',
    open: 'A configuração do pinn. ainda não foi concluída. Sem ela, faltam HTTPS, notificações push e o app na tela de início.',
    openHttps: 'A configuração do pinn. ainda não foi concluída. O HTTPS já funciona, e os passos restantes são rápidos de fazer ou pular.',
    resume: 'Continuar a configuração',
    restart: 'As configurações salvas só passam a valer depois que o pinn. reiniciar.',
    restartBtn: 'Aplicar agora (reinício rápido)',
    restarting: 'O pinn. está reiniciando …',
    loginHint: 'É novo por aqui? A configuração inicial começa ao entrar como administrador principal.',
    loginBtn: 'Entrar como administrador principal',
    loginMain: 'Na primeira vez a senha é “Admin” – depois você define a sua e a configuração começa.',
    loadError: 'Não foi possível carregar a configuração (falta pb_public/setupwizard.js?).',
  },
  zh: {
    btn: '⚙︎ 设置向导',
    open: 'pinn. 的设置尚未完成。没有它，就缺少 HTTPS、推送通知和主屏幕上的应用。',
    openHttps: 'pinn. 的设置尚未完成。HTTPS 已经可用，剩下的步骤很快就能完成或跳过。',
    resume: '继续设置',
    restart: '保存的设置要在 pinn. 重启后才会生效。',
    restartBtn: '立即应用（短暂重启）',
    restarting: 'pinn. 正在重启 …',
    loginHint: '第一次使用？以主管理员身份登录后，初始设置就会开始。',
    loginBtn: '以主管理员身份登录',
    loginMain: '首次登录时密码是“Admin”——之后你设置自己的密码，设置向导随即开始。',
    loadError: '无法加载设置向导（缺少 pb_public/setupwizard.js？）。',
  },
  ja: {
    btn: '⚙︎ 初期設定',
    open: 'pinn. の初期設定はまだ完了していません。完了しないと、HTTPS、プッシュ通知、ホーム画面のアプリが使えません。',
    openHttps: 'pinn. の初期設定はまだ完了していません。HTTPS はすでに使えます。残りのステップはすぐに終わるか、スキップできます。',
    resume: '初期設定を続ける',
    restart: '保存した設定は pinn. の再起動後に反映されます。',
    restartBtn: '今すぐ反映（短い再起動）',
    restarting: 'pinn. を再起動中 …',
    loginHint: 'はじめての方へ：メイン管理者としてログインすると初期設定が始まります。',
    loginBtn: 'メイン管理者としてログイン',
    loginMain: '初回のパスワードは「Admin」です。そのあと自分のパスワードを設定すると、初期設定が始まります。',
    loadError: '初期設定を読み込めませんでした（pb_public/setupwizard.js がありませんか？）。',
  },
  ko: {
    btn: '⚙︎ 초기 설정',
    open: 'pinn. 초기 설정이 아직 끝나지 않았어요. 설정하지 않으면 HTTPS, 푸시 알림, 홈 화면 앱을 쓸 수 없어요.',
    openHttps: 'pinn. 초기 설정이 아직 끝나지 않았어요. HTTPS는 이미 작동하고, 남은 단계는 금방 끝내거나 건너뛸 수 있어요.',
    resume: '초기 설정 계속하기',
    restart: '저장한 설정은 pinn.을 다시 시작한 뒤에 적용돼요.',
    restartBtn: '지금 적용(잠깐 다시 시작)',
    restarting: 'pinn.을 다시 시작하는 중 …',
    loginHint: '처음이신가요? 메인 관리자로 로그인하면 초기 설정이 시작돼요.',
    loginBtn: '메인 관리자로 로그인',
    loginMain: '처음에는 비밀번호가 “Admin”이에요 – 그다음 내 비밀번호를 정하면 초기 설정이 시작돼요.',
    loadError: '초기 설정을 불러올 수 없어요(pb_public/setupwizard.js가 없나요?).',
  },
  // Russian (since 1.120.0) – still hidden in the app until all texts are translated
  ru: {
    btn: '⚙︎ Настройка',
    open: 'Настройка pinn. ещё не завершена. Без неё не будут работать HTTPS, push-уведомления и приложение на главном экране.',
    openHttps: 'Настройка pinn. ещё не завершена. HTTPS уже работает, остальные шаги можно быстро выполнить или пропустить.',
    resume: 'Продолжить настройку',
    restart: 'Сохранённые настройки вступят в силу только после перезапуска pinn.',
    restartBtn: 'Применить сейчас (короткий перезапуск)',
    restarting: 'pinn. перезапускается …',
    loginHint: 'Впервые здесь? Первоначальная настройка начнётся после входа главного администратора.',
    loginBtn: 'Войти как главный администратор',
    loginMain: 'В первый раз пароль – «Admin», затем вы зададите свой, и начнётся настройка.',
    loadError: 'Не удалось загрузить настройку (нет pb_public/setupwizard.js?).',
  },
  // Dutch (since 1.123.11, offered in the app since 1.123.12)
  nl: {
    btn: '⚙︎ Installatie',
    open: 'De installatie van pinn. is nog niet afgerond. Zonder installatie ontbreken HTTPS, pushmeldingen en de app op het beginscherm.',
    openHttps: 'De installatie van pinn. is nog niet afgerond. HTTPS werkt al, de overige stappen zijn snel gedaan of overgeslagen.',
    resume: 'Installatie voortzetten',
    restart: 'Opgeslagen instellingen gaan pas in nadat pinn. opnieuw is opgestart.',
    restartBtn: 'Nu toepassen (korte herstart)',
    restarting: 'pinn. start opnieuw op …',
    loginHint: 'Nieuw hier? De eerste installatie start nadat je als hoofdbeheerder bent ingelogd.',
    loginBtn: 'Inloggen als hoofdbeheerder',
    loginMain: 'De eerste keer is het wachtwoord “Admin” – daarna stel je je eigen wachtwoord in en begint de installatie.',
    loadError: 'De installatie kon niet worden geladen (ontbreekt pb_public/setupwizard.js?).',
  },
  // Turkish (since 1.130.12, offered in the app since 1.131.0)
  tr: {
    btn: '⚙︎ Kurulum',
    open: 'pinn. kurulumu henüz tamamlanmadı. Kurulum olmadan HTTPS, anlık bildirimler ve ana ekran uygulaması çalışmaz.',
    openHttps: 'pinn. kurulumu henüz tamamlanmadı. HTTPS zaten çalışıyor, kalan adımlar hızlıca yapılabilir veya atlanabilir.',
    resume: 'Kuruluma devam et',
    restart: 'Kaydedilen ayarlar ancak pinn. yeniden başladıktan sonra geçerli olur.',
    restartBtn: 'Şimdi uygula (kısa yeniden başlatma)',
    restarting: 'pinn. yeniden başlıyor …',
    loginHint: 'Burada yeni misin? İlk kurulum, ana yönetici olarak giriş yaptıktan sonra başlar.',
    loginBtn: 'Ana yönetici olarak giriş yap',
    loginMain: 'İlk seferde şifre “Admin” – sonra kendi şifreni belirlersin ve kurulum başlar.',
    loadError: 'Kurulum yüklenemedi (pb_public/setupwizard.js eksik mi?).',
  },
  // Polish (since 1.132.17, offered in the app since 1.133.0)
  pl: {
    btn: '⚙︎ Konfiguracja',
    open: 'Konfiguracja pinn. nie jest jeszcze zakończona. Bez niej nie działają HTTPS, powiadomienia push ani aplikacja na ekranie głównym.',
    openHttps: 'Konfiguracja pinn. nie jest jeszcze zakończona. HTTPS już działa, pozostałe kroki można szybko wykonać lub pominąć.',
    resume: 'Kontynuuj konfigurację',
    restart: 'Zapisane ustawienia zaczną obowiązywać dopiero po ponownym uruchomieniu pinn.',
    restartBtn: 'Zastosuj teraz (krótki restart)',
    restarting: 'pinn. uruchamia się ponownie …',
    loginHint: 'Jesteś tu nowy? Pierwsza konfiguracja rozpocznie się po zalogowaniu jako główny administrator.',
    loginBtn: 'Zaloguj się jako główny administrator',
    loginMain: 'Za pierwszym razem hasło to „Admin” – potem ustawisz własne i rozpocznie się konfiguracja.',
    loadError: 'Nie udało się wczytać konfiguracji (brakuje pb_public/setupwizard.js?).',
  },
  cs: {
    btn: '⚙︎ Nastavení',
    open: 'Nastavení pinn. ještě nebylo dokončeno. Bez něj nefungují HTTPS, push oznámení a aplikace na ploše.',
    openHttps: 'Nastavení pinn. ještě nebylo dokončeno. HTTPS už funguje, zbývající kroky rychle dokončíš nebo přeskočíš.',
    resume: 'Pokračovat v nastavení',
    restart: 'Uložená nastavení se projeví až po restartu pinn.',
    restartBtn: 'Použít nyní (krátký restart)',
    restarting: 'pinn. se restartuje …',
    loginHint: 'Jsi tu poprvé? První nastavení začne po přihlášení jako hlavní správce.',
    loginBtn: 'Přihlásit se jako hlavní správce',
    loginMain: 'Poprvé je heslo „Admin“ – pak si nastavíš vlastní a nastavení začne.',
    loadError: 'Nastavení se nepodařilo načíst (chybí pb_public/setupwizard.js?).',
  },
  sv: {
    btn: '⚙︎ Inställning',
    open: 'Inställningen av pinn. är inte klar än. Utan den fungerar inte HTTPS, push-notiser och appen på hemskärmen.',
    openHttps: 'Inställningen av pinn. är inte klar än. HTTPS fungerar redan, och de steg som är kvar går snabbt att göra eller hoppa över.',
    resume: 'Fortsätt inställningen',
    restart: 'De sparade inställningarna gäller först efter en omstart av pinn.',
    restartBtn: 'Tillämpa nu (kort omstart)',
    restarting: 'pinn. startar om …',
    loginHint: 'Ny här? Den första inställningen startar när du loggar in som huvudadministratör.',
    loginBtn: 'Logga in som huvudadministratör',
    loginMain: 'Första gången är lösenordet ”Admin” – sedan anger du ett eget och inställningen startar.',
    loadError: 'Inställningen kunde inte laddas (pb_public/setupwizard.js saknas?).',
  },
  // Danish (since 1.157.0)
  da: {
    btn: '⚙︎ Opsætning',
    open: 'Opsætningen af pinn. er ikke færdig endnu. Uden den virker HTTPS, push-beskeder og appen på hjemmeskærmen ikke.',
    openHttps: 'Opsætningen af pinn. er ikke færdig endnu. HTTPS virker allerede, og de resterende trin er hurtigt klaret eller sprunget over.',
    resume: 'Fortsæt opsætningen',
    restart: 'De gemte indstillinger træder først i kraft efter en genstart af pinn.',
    restartBtn: 'Anvend nu (kort genstart)',
    restarting: 'pinn. genstarter …',
    loginHint: 'Ny her? Den første opsætning starter, når du logger ind som hovedadministrator.',
    loginBtn: 'Log ind som hovedadministrator',
    loginMain: 'Første gang er adgangskoden »Admin« – derefter vælger du din egen, og opsætningen starter.',
    loadError: 'Opsætningen kunne ikke indlæses (mangler pb_public/setupwizard.js?).',
  },
  // Norwegian Bokmål (since 1.158.0)
  nb: {
    btn: '⚙︎ Oppsett',
    open: 'Oppsettet av pinn. er ikke ferdig ennå. Uten det fungerer ikke HTTPS, push-varsler og appen på hjemmeskjermen.',
    openHttps: 'Oppsettet av pinn. er ikke ferdig ennå. HTTPS virker allerede, og trinnene som gjenstår er raskt gjort eller hoppet over.',
    resume: 'Fortsett oppsettet',
    restart: 'De lagrede innstillingene trer først i kraft etter en omstart av pinn.',
    restartBtn: 'Ta i bruk nå (kort omstart)',
    restarting: 'pinn. starter på nytt …',
    loginHint: 'Ny her? Det første oppsettet starter når du logger inn som hovedadministrator.',
    loginBtn: 'Logg inn som hovedadministrator',
    loginMain: 'Første gang er passordet «Admin» – deretter velger du ditt eget, og oppsettet starter.',
    loadError: 'Oppsettet kunne ikke lastes (mangler pb_public/setupwizard.js?).',
  },
  // Finnish (since 1.159.0)
  fi: {
    btn: '⚙︎ Käyttöönotto',
    open: 'pinn.:n käyttöönotto ei ole vielä valmis. Ilman sitä HTTPS, push-ilmoitukset ja kotinäytön sovellus eivät toimi.',
    openHttps: 'pinn.:n käyttöönotto ei ole vielä valmis. HTTPS toimii jo, ja loput vaiheet voi tehdä tai ohittaa nopeasti.',
    resume: 'Jatka käyttöönottoa',
    restart: 'Tallennetut asetukset tulevat voimaan vasta pinn.:n uudelleenkäynnistyksen jälkeen.',
    restartBtn: 'Ota käyttöön nyt (lyhyt uudelleenkäynnistys)',
    restarting: 'pinn. käynnistyy uudelleen …',
    loginHint: 'Uusi täällä? Ensimmäinen käyttöönotto alkaa, kun kirjaudut sisään pääylläpitäjänä.',
    loginBtn: 'Kirjaudu sisään pääylläpitäjänä',
    loginMain: 'Ensimmäisellä kerralla salasana on ”Admin” – sen jälkeen valitset oman salasanasi ja käyttöönotto alkaa.',
    loadError: 'Käyttöönottoa ei voitu ladata (puuttuuko pb_public/setupwizard.js?).',
  },
  // Hungarian (since 1.160.0)
  hu: {
    btn: '⚙︎ Beüzemelés',
    open: 'A pinn. beüzemelése még nem fejeződött be. Enélkül a HTTPS, a push-értesítések és a kezdőképernyős alkalmazás nem működik.',
    openHttps: 'A pinn. beüzemelése még nem fejeződött be. A HTTPS már működik, a hátralévő lépések gyorsan elvégezhetők vagy kihagyhatók.',
    resume: 'Beüzemelés folytatása',
    restart: 'A mentett beállítások csak a pinn. újraindítása után lépnek életbe.',
    restartBtn: 'Alkalmazás most (rövid újraindítás)',
    restarting: 'A pinn. újraindul …',
    loginHint: 'Új vagy itt? Az első beüzemelés a főadminisztrátorként való bejelentkezés után indul.',
    loginBtn: 'Bejelentkezés főadminisztrátorként',
    loginMain: 'Első alkalommal a jelszó „Admin” – ezután megadsz egy saját jelszót, és elindul a beüzemelés.',
    loadError: 'A beüzemelést nem sikerült betölteni (hiányzik a pb_public/setupwizard.js?).',
  },
  uk: {
    btn: '⚙︎ Конфігурація',
    open: 'Конфігурацію pinn. ще не завершено. Без неї не працюють HTTPS, push-сповіщення та застосунок на головному екрані.',
    openHttps: 'Конфігурацію pinn. ще не завершено. HTTPS уже працює, решту кроків можна швидко виконати або пропустити.',
    resume: 'Продовжити конфігурацію',
    restart: 'Збережені налаштування набудуть чинності лише після перезапуску pinn.',
    restartBtn: 'Застосувати зараз (короткий перезапуск)',
    restarting: 'pinn. перезапускається …',
    loginHint: 'Ти тут уперше? Початкова конфігурація розпочнеться після входу як головний адміністратор.',
    loginBtn: 'Увійти як головний адміністратор',
    loginMain: 'Вперше пароль – «Admin», потім ти встановиш власний, і розпочнеться конфігурація.',
    loadError: 'Не вдалося завантажити конфігурацію (бракує pb_public/setupwizard.js?).',
  },
};
function pinnSetupText(key) {
  const l = (window.PINN_I18N && window.PINN_I18N.current) || 'en';
  const d = PINN_SETUP_TEXTS[l] || PINN_SETUP_TEXTS.en;
  return d[key] || PINN_SETUP_TEXTS.en[key] || key;
}
let pinnSetupLoading = null;
function loadPinnSetupScript() {
  if (window.PinnSetup) return Promise.resolve(window.PinnSetup);
  if (pinnSetupLoading) return pinnSetupLoading;
  pinnSetupLoading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'setupwizard.js?v=' + APP_VERSION;
    s.onload = () => (window.PinnSetup ? resolve(window.PinnSetup) : reject(new Error('PinnSetup missing')));
    s.onerror = () => { pinnSetupLoading = null; s.remove(); reject(new Error('setupwizard.js missing')); };
    document.head.appendChild(s);
  });
  return pinnSetupLoading;
}
async function openPinnSetup() {
  try {
    const ps = await loadPinnSetupScript();
    ps.open({ apiFetch, onClose: () => { refreshMainAdminSetupBanner(false); loadMainAdminFamilies(); } });
  } catch (e) {
    alert(pinnSetupText('loadError'));
  }
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('setupstart');
