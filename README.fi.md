<p align="center">
  <img src=".github/assets/banner.png" alt="pinn. – perhesuunnittelija, joka asuu omalla NAS-laitteellasi" width="880">
</p>

<p align="center">
  <a href="https://github.com/pinn-shost/pinn/releases/latest"><img src="https://img.shields.io/github/v/release/pinn-shost/pinn?style=flat-square&color=2F4B41&label=release" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/pinn-shost/pinn?style=flat-square&color=2F4B41" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/runs%20on-Docker-2F4B41?style=flat-square&logo=docker&logoColor=white" alt="Runs on Docker">
  <img src="https://img.shields.io/badge/backend-PocketBase-2F4B41?style=flat-square" alt="PocketBase">
  <img src="https://img.shields.io/badge/iPhone%20%7C%20iPad%20%7C%20Android-installable%20web%20app-2F4B41?style=flat-square" alt="iPhone, iPad and Android">
  <a href="https://ko-fi.com/pinnapp"><img src="https://img.shields.io/badge/Ko--fi-support-C28A33?style=flat-square&logo=kofi&logoColor=white" alt="Support on Ko-fi"></a>
</p>

<p align="center">
  <a href="README.md">🇬🇧 English</a> ·
  <a href="README.de.md">🇩🇪 Deutsch</a> ·
  <a href="README.es.md">🇪🇸 Español</a> ·
  <a href="README.fr.md">🇫🇷 Français</a> ·
  <a href="README.it.md">🇮🇹 Italiano</a> ·
  <a href="README.pt.md">🇧🇷 Português</a> ·
  <a href="README.zh.md">🇨🇳 中文</a> ·
  <a href="README.ja.md">🇯🇵 日本語</a> ·
  <a href="README.ko.md">🇰🇷 한국어</a> ·
  <a href="README.ru.md">🇷🇺 Русский</a> ·
  <a href="README.nl.md">🇳🇱 Nederlands</a> ·
  <a href="README.tr.md">🇹🇷 Türkçe</a> ·
  <a href="README.pl.md">🇵🇱 Polski</a> ·
  <a href="README.uk.md">🇺🇦 Українська</a> ·
  <a href="README.cs.md">🇨🇿 Čeština</a> ·
  <a href="README.sv.md">🇸🇪 Svenska</a> ·
  <a href="README.da.md">🇩🇰 Dansk</a> ·
  <a href="README.nb.md">🇳🇴 Norsk</a> ·
  <b>🇫🇮 Suomi</b> ·
  <a href="README.hu.md">🇭🇺 Magyar</a>
</p>

---

pinn. on yksi sovellus kaikkeen, mikä pitää kodin pyörimässä: yhteinen kalenteri, viikon päivällinen, ostoslista, kuka vie roskat, viikkorahat ja vakuutus, joka pitää irtisanoa ennen maaliskuuta. Se toimii Dockerissa **omalla NAS-laitteellasi** ja asentuu oikeaksi sovellukseksi perheen jokaiseen iPhoneen, iPadiin ja Android-puhelimeen.

Ei pilvitiliä. Ei tilausta. Ei mainoksia eikä seurantaa. Perheesi tiedot eivät koskaan poistu kodistasi.

> Tämä on lyhyt esittely. Täydellisen kuvauksen UKK:ineen ja repositorion rakenteineen löydät sivuilta [English README](README.md) ja [Deutsch](README.de.md).

<a id="screenshots"></a>

## Näyttökuvat

### iPadilla

Yhteinen iPad seinällä tai keittiön pöydällä näyttää koko perheen yhdellä silmäyksellä.

<table>
  <tr>
    <td align="center" width="50%"><a href=".github/assets/screenshots/dashboard.png"><img src=".github/assets/screenshots/dashboard.png" alt="pinn.-kojelauta: valitse perheen profiilit" width="400"></a><br><sub><b>Kojelauta</b> – valitse itsesi yhdellä napautuksella</sub></td>
    <td align="center" width="50%"><a href=".github/assets/screenshots/ipad-overview.png"><img src=".github/assets/screenshots/ipad-overview.png" alt="pinn.-yleisnäkymä iPadilla sääntietoineen, kalentereineen, tehtävineen ja ruutuineen" width="400"></a><br><sub><b>Yleisnäkymä</b> – sää, kalenteri ja tehtävät yhdellä näytöllä</sub></td>
  </tr>
</table>

### Puhelimella

Aina mukanasi: pinn. asentuu jokaiseen iPhoneen ja Android-puhelimeen oikeana sovelluksena.

<table>
  <tr>
    <td align="center" width="33%"><a href=".github/assets/screenshots/home.png"><img src=".github/assets/screenshots/home.png" alt="Etusivu, jossa pikakuvakkeet, perheenjäsenet, ilmoitustaulu ja viikon suunnitelma" width="240"></a><br><sub><b>Koti</b> – päivä yhdellä silmäyksellä</sub></td>
    <td align="center" width="33%"><a href=".github/assets/screenshots/calendar.png"><img src=".github/assets/screenshots/calendar.png" alt="Perheen kalenteri päivänäkymässä tapaamisineen ja aterioineen" width="240"></a><br><sub><b>Kalenteri</b> – iCloud, Google ja CalDAV samassa näkymässä</sub></td>
    <td align="center" width="33%"><a href=".github/assets/screenshots/chat.png"><img src=".github/assets/screenshots/chat.png" alt="Perhechat viestin, jaetun sijainnin ja ääniviestin kanssa" width="240"></a><br><sub><b>Chat</b> – päästä päähän salattu, ääniviestein ja sijainnein</sub></td>
  </tr>
  <tr>
    <td align="center" width="33%"><a href=".github/assets/screenshots/meals.png"><img src=".github/assets/screenshots/meals.png" alt="Omien ja julkisten reseptien kokoelma" width="240"></a><br><sub><b>Ateriat</b> – suunnittele viikko, osta yhdellä napautuksella</sub></td>
    <td align="center" width="33%"><a href=".github/assets/screenshots/lists.png"><img src=".github/assets/screenshots/lists.png" alt="Kauppojen mukaan lajiteltu ostoslista" width="240"></a><br><sub><b>Listat</b> – ostokset, ruokakomero, pakkauslistat</sub></td>
    <td align="center" width="33%"><a href=".github/assets/screenshots/finance.png"><img src=".github/assets/screenshots/finance.png" alt="Budjetin yleiskatsaus ja kuukausien kehitys" width="240"></a><br><sub><b>Talous</b> – budjetti, säästöt, viikkorahat</sub></td>
  </tr>
</table>

### Lisää näyttöjä

Napauta kuvaa avataksesi sen täysikokoisena.

<details>
<summary><b>Näytä lisää näyttökuvia</b></summary>

<br>

<table>
  <tr>
    <td align="center" width="20%"><a href=".github/assets/screenshots/tasks.png"><img src=".github/assets/screenshots/tasks.png" alt="Tehtävälista ajoneuvojen automaattisine muistutuksineen" width="160"></a><br><sub><b>Tehtävät</b> – automaattiset muistutukset, esim. katsastus ja rengasvaihto, pikavalinnalla</sub></td>
    <td align="center" width="20%"><a href=".github/assets/screenshots/board.png"><img src=".github/assets/screenshots/board.png" alt="Ilmoitustaulu, jossa lähtölaskenta, kiitoslappu ja äänestys" width="160"></a><br><sub><b>Ilmoitustaulu</b> – laput, lähtölaskennat, kiitokset ja äänestykset</sub></td>
    <td align="center" width="20%"><a href=".github/assets/screenshots/family.png"><img src=".github/assets/screenshots/family.png" alt="Perhesivu profiileineen ja ruutuineen terveydelle, sijainnille, koululle ja lemmikeille" width="160"></a><br><sub><b>Perhe</b> – profiilit, terveys, koulu, lemmikit ja sijainti</sub></td>
    <td align="center" width="20%"><a href=".github/assets/screenshots/kids.png"><img src=".github/assets/screenshots/kids.png" alt="Lastensivu päivittäisine rutiineineen" width="160"></a><br><sub><b>Lapset</b> – päivittäiset rutiinit leikillisesti</sub></td>
    <td align="center" width="20%"><a href=".github/assets/screenshots/home_darkmode.png"><img src=".github/assets/screenshots/home_darkmode.png" alt="Etusivu tummassa tilassa" width="160"></a><br><sub><b>Tumma tila</b> – automaattisesti tai milloin haluat</sub></td>
  </tr>
  <tr>
    <td align="center" width="20%"><a href=".github/assets/screenshots/pantry.png"><img src=".github/assets/screenshots/pantry.png" alt="Ruokavarasto luokittain parasta ennen -varoituksin ja vähimmäismäärin" width="160"></a><br><sub><b>Ruokavarasto</b> – varasto, vähimmäismäärät ja parasta ennen</sub></td>
    <td align="center" width="20%"><a href=".github/assets/screenshots/pantry_scan.png"><img src=".github/assets/screenshots/pantry_scan.png" alt="Ruokakomeron viivakoodiskanneri nimen, luokan, säilytyspaikan ja parasta ennen -päivän kanssa" width="160"></a><br><sub><b>Skannaa ruokakomero</b> – skannaa koodi, lisää komeroon tai käytä loppuun</sub></td>
    <td align="center" width="20%"><a href=".github/assets/screenshots/house.png"><img src=".github/assets/screenshots/house.png" alt="Kotisivu asuntoineen, kuukausikustannuksineen, lainoineen ja ostotietoineen" width="160"></a><br><sub><b>Koti</b> – asunto, kustannukset, lainat, viat ja puutteet sekä mittarilukemat yhdessä paikassa</sub></td>
    <td align="center" width="20%"><a href=".github/assets/screenshots/vehicles.png"><img src=".github/assets/screenshots/vehicles.png" alt="Ajoneuvosivu rekisterikilven, muistutusten ja sopimusten kanssa" width="160"></a><br><sub><b>Ajoneuvot</b> – katsastus, renkaat, polttoaine ja lataus</sub></td>
    <td align="center" width="20%"><a href=".github/assets/screenshots/documents.png"><img src=".github/assets/screenshots/documents.png" alt="Asiakirjat luokittain takuu- ja voimassaolopäivineen" width="160"></a><br><sub><b>Asiakirjat</b> – kuitit, takuut ja sopimukset määräaikoineen</sub></td>
  </tr>
</table>

</details>

<sub>📁 <a href=".github/assets/screenshots">Kaikki kuvat yhdessä kansiossa</a></sub>

## Mitä pinn. osaa

- 📅 **Kalenteri** – yhteinen perhekalenteri, omat kalenterit vain sinulle tai valituille henkilöille, iCloud-, Google- ja oma CalDAV-yhteys (Baïkal, Nextcloud …), pyhäpäivät ja koululomat. Päivämääräkyselyt: ehdota useita päiviä, jokainen profiili vastaa Kyllä / Ei / Ehkä, ja voittanut päivä tulee kalenterimerkinnäksi. Näkymät: kalenteri, lista, aikajana (rivi henkilöä kohden) ja jaettu näkymä (sarake henkilöä kohden) – nykyisen ajan viivalla ja ”Seuraavaksi”.
- ✅ **Tehtävät ja kotityöt** – tehtävät, vuorottelu, jäte, siivous, ”Kuka tekee paljonko?”. Lainalista kirjaa, kuka on lainannut mitä keneltä (kämppikset tai ulkopuoliset), ja muistuttaa push-ilmoituksin, kunnes tavara on palautettu.
- 🍽️ **Ateriat** – viikon ruokalista, reseptien tuonti, ruokakomero skannerilla, ostoslista. Sähköiset kuitit (PDF) merkitsevät ostokset, täydentävät varaston ja kirjautuvat raha-asioihin. Kokkaustila ajastimilla ja puheella, arviot, muistiinpanot, allergiavaroitukset, annoshinta, kokoelmat, tulostus.
- 💶 **Talous** – menot, budjetti, kassat tilityksineen, sopimukset irtisanomisaikoineen, viikkorahat. Tiliotteet voi tuoda CSV-tiedostona: tulot ja menot tunnistetaan ja luokitellaan automaattisesti; jo kirjatut samankaltaiset tapahtumat (sama summa 7 päivän sisällä) näytetään, jotta voit tuoda tai ohittaa ne, ja tiedostosta voi valita ajanjakson.
- 👨‍👩‍👧 **Perhe** – hätäkortit, sijainti, SOS, ”Matkalla kotiin”, lemmikit, koulu ja päiväkoti
- 🏠 **Koti ja ajoneuvot** – mittarilukemat, kustannukset, viat ja puutteet, autot polttoaineineen ja katsastuksineen, älykoti
- 📇 **Yhteystiedot** 🔌 – yksi osoitekirja koko perheelle: jokainen valitsee itse, mitkä yhteystiedot iCloudista, Googlesta, CardDAVista tai tiedostosta lisätään. Mukana kaksoiskappaleiden tarkistus, allergiat, lahjaideat ja hätänumerot SOS-painikkeen alla. Aikuiset voivat halutessaan synkronoida myös omaan tiliinsä
- 🎙️ **Äänohjaus** 🔌 – ”Hei Siri, pinn”: lisää jotain ostoslistalle, lue lista ääneen, luo tehtäviä, kuule päivän ohjelma (Siri vastaa toistaiseksi englanniksi)
- 💬 **Chat** 🔌 – perhe- ja yksityischat päästä päähän salattuna, push-ilmoituksin ja lukukuittauksin
- 🔔 **Ilmoitukset** – henkilökohtaiset push-ilmoitukset iPhonella, iPadilla ja Androidilla sekä kello, joka kokoaa kaikki perheen muutokset
- 🔌 **Lisäosat** – lisätoimintoja, jotka otat käyttöön kohdassa Asetukset → Lisäosat. Ylläpitäjät valitsevat koko asennukselle; lisäosat ladataan tarkistettuina GitHubista, ne voivat päivittyä itse, ja poiskytkettäessä pinn. kysyy, jäävätkö tiedot vai poistetaanko ne (ensin varmuuskopio). Myös ilmoitustaulu, chat, vuoden kooste, puheohjaus ja widgetit, koulu ja päiväkoti, lemmikit, ajoneuvot, sijainti, lainat, päivämääräkyselyt, lastensivu ja tähdet, terveys, koti, turvallisuus, vuorolista, vauva sekä Home Assistant ovat lisäosia – kytke pois se, mitä et tarvitse. Yhteisön lisäosat löytyvät [keskusteluista](https://github.com/pinn-shost/pinn/discussions/categories/add-ons), ja ne asennetaan ZIP-tiedostona. Haluatko tehdä oman? → [lisäosaopas](addons/README.md) (englanniksi)
- 🔒 Yksittäiset valikot voi lukita Face ID:llä, sormenjäljellä tai PIN-koodilla.

pinn. puhuu **🇬🇧 English, 🇩🇪 Deutsch, 🇪🇸 Español, 🇫🇷 Français, 🇮🇹 Italiano, 🇧🇷 Português, 🇨🇳 中文, 🇯🇵 日本語, 🇰🇷 한국어, 🇷🇺 Русский, 🇳🇱 Nederlands, 🇹🇷 Türkçe, 🇵🇱 Polski, 🇺🇦 Українська, 🇨🇿 Čeština, 🇸🇪 Svenska, 🇩🇰 Dansk, 🇳🇴 Norsk, 🇫🇮 Suomi ja 🇭🇺 Magyar**, mukauttaa valuutan ja hätänumerot alueellesi ja vaihtaa käsitteiden **perhe** ja **kotitalous** välillä. Yksi palvelin voi sisältää useita perheitä, joilla kullakin on omat ylläpitäjänsä.

## Vaatimukset

- NAS tai minitietokone, johon on asennettu **Docker** ja **Docker Compose** (esim. Synology, UGREEN, QNAP tai tavallinen Linux-palvelin)
- SSH-yhteys
- käyttöön kodin ulkopuolelta: VPN (WireGuard tai Tailscale) tai oma verkkotunnus HTTPS:llä

## Asennus

1. Lataa ja pura [uusimman version](https://github.com/pinn-shost/pinn/releases/latest) ZIP-tiedosto.
2. Luo NAS-laitteelle kansio, esim. `/volume1/docker/Pocketbase`, ja siirrä purettu kansio (esim. `pinn-1.161.0` tai `pinn-main`) siihen muuttamattomana.
3. Yhdistä SSH:lla ja suorita:
   ```sh
   cd /volume1/docker/Pocketbase && sudo sh pinn-*/pinn-setup.sh
   ```
4. Avaa `http://<NAS-laitteen IP-osoite>:8090` → **Kirjaudu pääylläpitäjänä** → salasana `Admin` → valitse oma salasanasi.
5. **Käyttöönottoavustaja** opastaa sinut loppuun vaihe vaiheelta – HTTPS, käyttö kodin ulkopuolelta, Google, tekoäly, sijainti ja Home Assistant – 20 kielellä.
6. Avaa pinn. jokaisessa puhelimessa HTTPS-osoitteella ja lisää se kotinäytölle:
   - **iPhone/iPad (Safari):** ”Jaa” → *Lisää Koti-valikkoon* (ilmoituksiin vaaditaan iOS 16.4 tai uudempi)
   - **Android (Chrome):** Asetukset → Ilmoitukset → *asenna pinn. sovelluksena* tai Chromen valikko ⋮ → *Asenna sovellus*

**Päivitys:** lataa uusi ZIP-tiedosto, siirrä purettu kansio samaan kansioon ja suorita `sudo sh pinn-*/pinn-setup.sh` uudelleen. Muuttuneet tiedostot siirtyvät kansioon `_alt/`, tietosi säilyvät koskemattomina. **Varmuuskopiot** luodaan joka yö kansioon `./backups` ja säilytetään 14 päivää.

### Portainer-stack (ilman skriptiä)

Haluatko mieluummin Portainerin? Silloin et tarvitse SSH:ta etkä asennusskriptiä:

1. Avaa Portainerissa **Stacks → Add stack**, anna nimeksi `pinn` ja valitse **Web editor**.
2. Liitä tiedoston [`docker/docker-compose.portainer.yaml`](docker/docker-compose.portainer.yaml) sisältö.
3. Valinnaisesti: muuta porttia kohdassa **Environment variables** (`PINN_PORT`, oletus 8090) tai lukitse versio (`PINN_IMAGE_TAG`, esim. `1.151.0`). Napsauta **Deploy the stack**.
4. Avaa `http://<NAS-IP>:8090` → **Kirjaudu pääylläpitäjänä** → käyttöönottoavustaja kuten yllä vaiheissa 4–6.

Valmis levykuva haetaan osoitteesta `ghcr.io/pinn-shost/pinn` (amd64 ja arm64). Tiedot tallennetaan taltioihin, kansioita ei tarvita. Stack ei käytä kiinteitä konttien nimiä, joten se ei ole ristiriidassa olemassa olevien kanssa. Jos Tailscale on jo käynnissä NAS-laitteellasi, poista lohko `tailscale`; omalla HTTPS-osoitteella tai käänteisellä välityspalvelimella poista myös `caddy` ja `duckdns`.

**Päivitys:** Stack → Editor → *Update the stack*, *Re-pull image and redeploy* päällä. **Varmuuskopiot:** stackin lohko `wartung` ottaa kopion joka yö (säilyttää 7 päivää + 4 viikkoa) ja on pinn.:n painikkeiden ”Ota varmuuskopio nyt” ja ”Palauta” takana kohdassa Asetukset → Järjestelmä. Kopiot ovat taltiossa `backups` – tai NAS-kansiossa, jos asetat `PINN_BACKUP_DIR` (esim. `/volume1/docker/pinn-backups`). Palautusta varten sillä on oltava Docker-oikeudet pinn.:n pysäyttämiseksi hetkeksi; jos varmuuskopioit taltiot itse, poista lohko. Päivitykset tehdään Portainerissa, ei painikkeella.

**Ilman rootia (valinnainen):** Kun asetat `PUID` ja `PGID` (esim. `1000`), pinn. toimii tänä käyttäjänä ja tiedostotkin kuuluvat sille. Tyhjä = root. Palvelu `wartung` pysyy rootina.

### Käyttö internetistä oman käänteisen välityspalvelimen kautta

Eikö perhe halua käyttää Tailscalea? Silloin asetat pinn.:n käänteisen välityspalvelimen taakse: se vastaanottaa kutsut internetistä, hoitaa verkkotunnuksesi HTTPS:n ja välittää eteenpäin pinn.:lle.

1. Osoita välityspalvelin osoitteeseen `http://<NAS-IP>:8090` (Portainer-stack: portti `PINN_PORT`). Reaaliaikaiset päivitykset kulkevat tavallisella HTTP:llä – websocketeja ei tarvita, kytke vain vastausten puskurointi pois. Salli latauksia 70 Mt asti (videot chatissa).
   - **Nginx Proxy Manager:** *Hosts → Proxy Hosts → Add*: verkkotunnuksesi, skeema `http`, NAS-IP, portti `8090`; välilehti *SSL*: uusi varmenne, *Force SSL* päällä.
   - **Cloudflare Tunnel:** porttiohjausta ei tarvita – *Public hostname* → palvelu `http://<NAS-IP>:8090`.
   - **Traefik, Caddy ym.:** reititin/isäntä verkkotunnuksellesi, joka välittää osoitteeseen `http://<NAS-IP>:8090`.
2. Avaa `https://<verkkotunnus>` jokaisessa puhelimessa, kirjaudu sisään, lisää uudelleen kotinäytölle ja kytke ilmoitukset uudelleen päälle (sovellus on sidottu osoitteeseensa).
3. Google-yhteystiedot (valinnainen): lisää `https://<verkkotunnus>/api/pinn/google/callback` sallituksi uudelleenohjaus-URI:ksi Google Cloud Consolessa.
4. Valitse pinn.:n käyttöönotossa ”Minulla on jo oma osoite” ja anna `https://<verkkotunnus>`. DuckDNS ja reitittimen vaiheet ohitetaan silloin.

Mitä pinn. itse tekee: se luottaa kävijän osoitteeseen välityspalvelimelta (`X-Forwarded-For`) vain, jos kutsu tuli kotiverkosta, Docker-verkosta tai Tailscalesta – väärän salasanan jälkeistä estoa ei siis voi kiertää. Internetistä PocketBase-hallinta (`/_/`) on suljettu eikä aloitussalasana `Admin` toimi. Onko välityspalvelin muualla (vuokrattu palvelin tai Cloudflaren oranssi pilvi välityspalvelimesi edessä)? Silloin määrität `PINN_PROXY_NETZE` (tiedostossa `.env` tai stackin ympäristömuuttujissa), esim. `privat, cloudflare` tai `privat, 203.0.113.5`.

**Tärkeää:** pinn. on silloin koko internetin tavoitettavissa. Anna jokaiselle profiilille pitkä oma salasana, pidä välityspalvelin ajan tasalla äläkä koskaan avaa porttia 8090 suoraan reitittimessä – vain välityspalvelimen kautta HTTPS:llä.

## Tietosuoja

Kaikki tiedot pysyvät NAS-laitteellasi yhdessä PocketBase-tietokannassa. Ei ole pinn.-palvelinta eikä telemetriaa. Kaikki koodi ja kirjastot tulevat omalta NAS-laitteeltasi. Push-ilmoitukset eivät sisällä mitään: Apple, Google ja Mozilla välittävät vain tyhjän signaalin, ja laite hakee varsinaisen viestin NAS-laitteeltasi. Lisäosat ladataan GitHubista vain, kun ylläpitäjä ottaa ne käyttöön tai päivittää ne.

## Tue pinn.:iä

pinn. on ilmainen ja avoin. Jos siitä on sinulle hyötyä, voit tukea projektia [Ko-fin](https://ko-fi.com/pinnapp) kautta.

## Lisenssi

[MIT](LICENSE)
