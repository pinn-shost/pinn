# 📍 pinn. add-on "Location" (`location`)

**English** · [Deutsch](#deutsch)

The family map with live locations: who shares their location (from pinn. itself or in the background with the free app "Traccar Client"),
known places (home, school, grandma …) with a push message on arrival and departure, "I'm on my way home" with a notice for the family and an
automatic end at home, "Where are you?" (ask a person for their location – they answer with one tap), GPS trackers with a SIM card (e.g. on the
dog's collar), the trail of the last hours and shops with an address: the shopping list pops up when you arrive at the shop, and a planned
shopping trip is ticked off by itself once you have been there long enough.

The **SOS stays part of pinn.** (it is a safety function): the SOS button, the alarm to the whole family and the SOS popup with map and
emergency numbers work without this add-on too – then with the location of the browser. With the add-on the family also sees the current
location of the person during an SOS, and the SOS button of "Traccar Client" and of GPS trackers works.

- **Needs** pinn. 2.0.4 or newer (version 2.0.0; until version 1.0.1 the add-on was called `ortung` and needed pinn. 1.175.0). pinn. replaces
  an installed `ortung` by this version on its own – switched on or off as before; devices, places, trails and shops stay.
- **"Traccar Client" on the phones:** nothing to change – the address `<pinn.>/api/pinn/ortung/osmand` entered there keeps working for good.
- **Install:** Settings → Add-ons → switch on "Location" (admins). Installations that already had the location before 1.175.0 keep it
  switched on – nothing to do.
- **Switch off:** Settings → Add-ons. The tab "Location" of the family page, the location in the family tile and the profiles, the way home,
  "Where are you?" and the addresses of the shops disappear; no location is stored any more. A distress call from "Traccar Client" or a GPS
  tracker still reaches the family (safety first).
- **Data:** collection `locations` (until version 1.0.1 `ortung`; devices, places, ways home, planned shopping trips) and files in `pb_data/` (latest positions, trails,
  "Where are you?"). "Delete data" removes the collection (with a backup first) and what the add-on kept in the browser.
- **Server part:** `pb_hooks/location.pb.js` + `pinn-location.js` (routes `/api/pinn/location/…`, schedule every minute), `pb_hooks/whereareyou.pb.js`
  + `pinn-whereareyou.js`. Map tiles and the address search are part of pinn. (`pb_hooks/map.pb.js`), the SOS as well (`pb_hooks/sos.pb.js`).

- **Other add-ons** (since 2.0.1, with pinn. 2.7.1): an add-on with the permission "location" can use the shared locations and the places. pinn. shows this
  before you switch it on. Anyone who is not sharing stays invisible there too. How it works: [addons/README.md](../README.md), part 5.

What the add-on needs from pinn.: [COMPATIBILITY.md](COMPATIBILITY.md).

---

## Deutsch

Die Familienkarte mit Live-Standorten: wer seinen Standort teilt (aus pinn. selbst oder im Hintergrund mit der kostenlosen App „Traccar
Client“), bekannte Orte (Zuhause, Schule, Oma …) mit Push bei Ankunft und Abfahrt, „Ich bin unterwegs nach Hause“ mit Hinweis für die Familie
und automatischem Ende zu Hause, „Wo bist du?“ (eine Person nach ihrem Standort fragen – sie antwortet mit einem Tipp), GPS-Tracker mit
SIM-Karte (z. B. am Hundehalsband), die Spur der letzten Stunden und Läden mit Adresse: Beim Ankommen im Laden erscheint die Einkaufsliste,
und ein geplanter Einkauf wird von selbst abgehakt, wenn man lange genug dort war.

**SOS bleibt in pinn.** (Sicherheitsfunktion): Der SOS-Knopf, der Alarm an die ganze Familie und das SOS-Fenster mit Karte und Notrufnummern
funktionieren auch ohne dieses Add-on – dann mit dem Standort des Browsers. Mit dem Add-on sieht die Familie während eines SOS außerdem den
aktuellen Standort der Person, und der SOS-Knopf von „Traccar Client“ und von GPS-Trackern funktioniert.

- **Braucht** pinn. 2.0.4 oder neuer (Version 2.0.0; bis Version 1.0.1 hieß das Add-on `ortung` und brauchte pinn. 1.175.0). pinn. ersetzt ein
  installiertes `ortung` selbst durch diese Version – ein- oder ausgeschaltet wie vorher; Geräte, Orte, Spuren und Läden bleiben.
- **„Traccar Client“ auf den Handys:** nichts zu ändern – die dort eingetragene Adresse `<pinn.>/api/pinn/ortung/osmand` gilt dauerhaft weiter.
- **Einrichten:** Einstellungen → Add-ons → „Ortung“ einschalten (Admins). Wer vor 1.175.0 schon die Ortung hatte, behält das Add-on
  eingeschaltet – nichts zu tun.
- **Ausschalten:** Einstellungen → Add-ons. Der Reiter „Ortung“ der Familienseite, der Standort in der Familienkachel und in den Profilen, der
  Heimweg, „Wo bist du?“ und die Adressen der Läden verschwinden; es werden keine Standorte mehr gespeichert. Ein Hilferuf aus „Traccar Client“
  oder von einem GPS-Tracker kommt trotzdem bei der Familie an (Sicherheit geht vor).
- **Daten:** Sammlung `locations` (bis Version 1.0.1 `ortung`; Geräte, Orte, Heimwege, geplante Einkäufe) und Dateien in `pb_data/` (letzte Positionen, Spuren, „Wo bist du?“).
  „Daten löschen“ entfernt die Sammlung (vorher mit Sicherung) und was das Add-on im Browser gespeichert hat.
- **Server-Teil:** `pb_hooks/location.pb.js` + `pinn-location.js` (Routen `/api/pinn/location/…`, Zeitplan jede Minute), `pb_hooks/whereareyou.pb.js`
  + `pinn-whereareyou.js`. Kartenkacheln und Adresssuche gehören zu pinn. (`pb_hooks/map.pb.js`), ebenso das SOS (`pb_hooks/sos.pb.js`).

- **Andere Add-ons** (seit 2.0.1, mit pinn. 2.7.1): Ein Add-on mit dem Recht „Standorte“ kann die geteilten Standorte und die Orte nutzen. pinn. zeigt das vor
  dem Einschalten an. Wer nicht teilt, bleibt auch dort unsichtbar. So geht es: [addons/README.md](../README.md), Teil 5.

Was das Add-on von pinn. braucht: [COMPATIBILITY.md](COMPATIBILITY.md).
