# 📍 pinn. add-on "Location" (`ortung`)

**English** · [Deutsch](#deutsch)

The family map with live locations: who shares their location (from pinn. itself or in the background with the free app "Traccar Client"),
known places (home, school, grandma …) with a push message on arrival and departure, "I'm on my way home" with a notice for the family and an
automatic end at home, "Where are you?" (ask a person for their location – they answer with one tap), GPS trackers with a SIM card (e.g. on the
dog's collar), the trail of the last hours and shops with an address: the shopping list pops up when you arrive at the shop, and a planned
shopping trip is ticked off by itself once you have been there long enough.

The **SOS stays part of pinn.** (it is a safety function): the SOS button, the alarm to the whole family and the SOS popup with map and
emergency numbers work without this add-on too – then with the location of the browser. With the add-on the family also sees the current
location of the person during an SOS, and the SOS button of "Traccar Client" and of GPS trackers works.

- **Needs** pinn. 1.175.0 or newer.
- **Install:** Settings → Add-ons → switch on "Location" (admins). Installations that already had the location before 1.175.0 keep it
  switched on – nothing to do.
- **Switch off:** Settings → Add-ons. The tab "Location" of the family page, the location in the family tile and the profiles, the way home,
  "Where are you?" and the addresses of the shops disappear; no location is stored any more. A distress call from "Traccar Client" or a GPS
  tracker still reaches the family (safety first).
- **Data:** collection `ortung` (devices, places, ways home, planned shopping trips) and files in `pb_data/` (latest positions, trails,
  "Where are you?"). "Delete data" removes the collection (with a backup first) and what the add-on kept in the browser.
- **Server part:** `pb_hooks/ortung.pb.js` + `pinn-ortung.js` (routes `/api/pinn/ortung/…`, schedule every minute), `pb_hooks/wobistdu.pb.js`
  + `pinn-wobistdu.js`. Map tiles and the address search are part of pinn. (`pb_hooks/karte.pb.js`), the SOS as well (`pb_hooks/sos.pb.js`).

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

- **Braucht** pinn. 1.175.0 oder neuer.
- **Einrichten:** Einstellungen → Add-ons → „Ortung“ einschalten (Admins). Wer vor 1.175.0 schon die Ortung hatte, behält das Add-on
  eingeschaltet – nichts zu tun.
- **Ausschalten:** Einstellungen → Add-ons. Der Reiter „Ortung“ der Familienseite, der Standort in der Familienkachel und in den Profilen, der
  Heimweg, „Wo bist du?“ und die Adressen der Läden verschwinden; es werden keine Standorte mehr gespeichert. Ein Hilferuf aus „Traccar Client“
  oder von einem GPS-Tracker kommt trotzdem bei der Familie an (Sicherheit geht vor).
- **Daten:** Sammlung `ortung` (Geräte, Orte, Heimwege, geplante Einkäufe) und Dateien in `pb_data/` (letzte Positionen, Spuren, „Wo bist du?“).
  „Daten löschen“ entfernt die Sammlung (vorher mit Sicherung) und was das Add-on im Browser gespeichert hat.
- **Server-Teil:** `pb_hooks/ortung.pb.js` + `pinn-ortung.js` (Routen `/api/pinn/ortung/…`, Zeitplan jede Minute), `pb_hooks/wobistdu.pb.js`
  + `pinn-wobistdu.js`. Kartenkacheln und Adresssuche gehören zu pinn. (`pb_hooks/karte.pb.js`), ebenso das SOS (`pb_hooks/sos.pb.js`).

Was das Add-on von pinn. braucht: [COMPATIBILITY.md](COMPATIBILITY.md).
