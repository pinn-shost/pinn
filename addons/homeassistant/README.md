# 💡 pinn. add-on "Home Assistant" (`homeassistant`)

**English** · [Deutsch](#deutsch)

Your home from Home Assistant, in the style of pinn. – one page in the menu with your rooms, groups of devices and scenes:

- **Rooms** – every room card shows up to 3 favourites, chosen per profile. Without favourites it shows the devices you used last.
  Take the rooms over from the areas of Home Assistant with one tap, or create them yourself.
- **Groups** – a group holds devices of one kind, e.g. "Lamps living room". The group switch is on as soon as one lamp is on; switching it
  off switches all of them off. Shutters and garage doors get open / stop / close, locks "Lock all", temperature and humidity show the
  average, windows and doors what is open, smoke and water detectors raise the alarm.
- **Filter** – chips with symbols (lights, sockets, cameras, shutters …) show one kind only – on the start page across all rooms, inside a
  room for that room. Every device gets its kind automatically from Home Assistant.
- **Device window** – brightness, target temperature, position, volume, start / pause / back to base for robot vacuums and mowers, lock and
  unlock, the picture of a camera, and the star for the favourites.
- **Scenes** – scenes and scripts of Home Assistant as big buttons, per room and on the start page.
- **Long press** moves a room or a group.
- **Children and guests** see only the rooms released for them and may only switch there. Unlocking a lock is for adults only.
- **Offline** the last known state stays visible (greyed out).

The token of Home Assistant never reaches the phone: pinn. talks to Home Assistant on the server, the app asks pinn. every few seconds –
only while the page is open and in the foreground.

- **Needs** pinn. 2.0.3 or newer (version 2.0.0; version 1.0.0 needed pinn. 1.191.0) and the smart home connection to Home Assistant (Settings → Smart home → Home Assistant).
- **Install:** Settings → Add-ons → switch on "Home Assistant" (admins).
- **Set up:** open "Home Assistant" in the menu → "Take over rooms from Home Assistant" or "+ Room"; in a room "+ Group".
- **Switch off:** Settings → Add-ons. The page disappears; nothing is deleted – rooms, groups and favourites are back after switching on again.
- **Stays in pinn.:** the smart home connection itself (address and token), devices and actions for tasks, the add-on "Security".
- **Data:** collection `homeassistant` (rooms, groups, scenes, favourites per profile), browser storage `pinn.hass.` (last known state for
  offline). "Delete data" removes them (with a backup first).

What the add-on needs from pinn.: [COMPATIBILITY.md](COMPATIBILITY.md).

## Release notes

### 2.0.0
- Adapted to pinn. 2.0 (needs 2.0.3): works again after the update to pinn. 2.0. Rooms, groups, scenes and favourites stay.
- For developers: English routes, keys and kinds of devices; the addresses of 1.0.0 still work.

### 1.0.0
- New add-on "Home Assistant": rooms with 3 favourites per profile (otherwise the devices used last), groups of one kind with a group
  switch, filter chips per kind of device, scenes as big buttons, device window (brightness, temperature, position, volume, vacuum,
  locks, camera picture).
- Rooms straight from the areas of Home Assistant, one group per kind.
- Long press moves rooms and groups.
- Rooms can be released for children and guests; unlocking stays with the adults.
- Offline: last known state, greyed out. Available in all 20 languages of pinn.

---

## Deutsch

Dein Zuhause aus Home Assistant im Stil von pinn. – eine Seite im Menü mit deinen Räumen, Gerätegruppen und Szenen:

- **Räume** – jede Raumkarte zeigt bis zu 3 Favoriten, je Profil gewählt. Ohne Favoriten zeigt sie die zuletzt genutzten Geräte.
  Räume mit einem Tipp aus den Bereichen von Home Assistant übernehmen oder selbst anlegen.
- **Gruppen** – eine Gruppe enthält Geräte einer Art, z. B. „Lampen Wohnzimmer“. Der Gruppenschalter ist an, sobald eine Lampe an ist;
  ausschalten macht alle aus. Rollläden und Garagentore bekommen Auf / Stopp / Zu, Schlösser „Alle zusperren“, Temperatur und Luftfeuchte
  zeigen den Durchschnitt, Fenster und Türen was offen ist, Rauch- und Wassermelder schlagen Alarm.
- **Filter** – Chips mit Symbolen (Licht, Steckdosen, Kameras, Rollläden …) zeigen nur eine Art – auf der Startseite über alle Räume, im Raum
  nur für diesen Raum. Jedes Gerät bekommt seine Art automatisch aus Home Assistant.
- **Gerätefenster** – Helligkeit, Soll-Temperatur, Position, Lautstärke, Start / Pause / zur Station für Saug- und Mähroboter, Zu- und
  Aufsperren, das Bild einer Kamera und der Stern für die Favoriten.
- **Szenen** – Szenen und Skripte aus Home Assistant als große Knöpfe, je Raum und auf der Startseite.
- **Lange drücken** verschiebt einen Raum oder eine Gruppe.
- **Kinder und Gäste** sehen nur die für sie freigegebenen Räume und dürfen nur dort schalten. Aufsperren gibt es nur für Erwachsene.
- **Offline** bleibt der letzte bekannte Stand sichtbar (ausgegraut).

Der Token von Home Assistant kommt nie aufs Handy: pinn. spricht auf dem Server mit Home Assistant, die App fragt pinn. alle paar Sekunden –
nur solange die Seite offen und im Vordergrund ist.

- **Braucht** pinn. 2.0.3 oder neuer (Version 2.0.0; Version 1.0.0 brauchte pinn. 1.191.0) und die Smart-Home-Anbindung an Home Assistant (Einstellungen → Smart Home → Home Assistant).
- **Einrichten:** Einstellungen → Add-ons → „Home Assistant“ einschalten (Admins).
- **Loslegen:** „Home Assistant“ im Menü öffnen → „Räume aus Home Assistant übernehmen“ oder „+ Raum“; im Raum „+ Gruppe“.
- **Ausschalten:** Einstellungen → Add-ons. Die Seite verschwindet; nichts wird gelöscht – Räume, Gruppen und Favoriten sind nach dem
  Einschalten wieder da.
- **Bleibt in pinn.:** die Smart-Home-Anbindung selbst (Adresse und Token), Geräte und Aktionen für Aufgaben, das Add-on „Sicherheit“.
- **Daten:** Sammlung `homeassistant` (Räume, Gruppen, Szenen, Favoriten je Profil), Browser-Speicher `pinn.hass.` (letzter Stand für
  offline). „Daten löschen“ entfernt sie (vorher mit Sicherung).

## Versionshinweise

### 2.0.0
- An pinn. 2.0 angepasst (braucht 2.0.3): läuft nach dem Update auf pinn. 2.0 wieder. Räume, Gruppen, Szenen und Favoriten bleiben.
- Für Entwickler: Adressen, Schlüssel und Gerätearten englisch; die Adressen von 1.0.0 gelten weiter.

### 1.0.0
- Neues Add-on „Home Assistant“: Räume mit 3 Favoriten je Profil (sonst die zuletzt genutzten Geräte), Gruppen einer Art mit
  Gruppenschalter, Filter-Chips je Geräteart, Szenen als große Knöpfe, Gerätefenster (Helligkeit, Temperatur, Position, Lautstärke,
  Saugroboter, Schlösser, Kamerabild).
- Räume direkt aus den Bereichen von Home Assistant, eine Gruppe je Art.
- Lange drücken verschiebt Räume und Gruppen.
- Räume lassen sich für Kinder und Gäste freigeben; Aufsperren bleibt bei den Erwachsenen.
- Offline: letzter bekannter Stand, ausgegraut. In allen 20 Sprachen von pinn.
