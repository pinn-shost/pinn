# 🛡️ pinn. add-on "Security" (`security`)

**English** · [Deutsch](#deutsch)

Windows, doors, locks, cameras, smoke and water detectors, the alarm system and motion sensors from Home Assistant at a glance. A family admin
puts the devices into named groups (e.g. "Windows ground floor", "Front door", "Cameras"); pinn. then shows per group a short sentence such as
"All closed", "Kitchen window is open", "1 camera is on" or "Smoke alarm: Hallway":

- the tile "Security" on the overview – adults can lock an unlocked door lock from there (unlocking is never offered),
- the bar at the bottom of the family dashboard (display only),
- an optional evening check: at a time you choose, every family admin gets a push if something is still open, unlocked or disarmed.

- **Needs** pinn. 2.0.3 or newer (version 2.0.0; until version 1.0.0 the add-on was called `sicherheit` and needed pinn. 1.180.0) and the
  smart home connection to Home Assistant (Settings → Smart home). pinn. replaces an installed `sicherheit` by this version on its own –
  switched on or off as before, all groups and settings stay.
- **Install:** Settings → Add-ons → switch on "Security" (admins). Installations that already ran pinn. 1.179 or older get it set up and
  switched on with the update – nothing to do.
- **Set up:** Settings → Admin → Security: "+ Add group", pick the kind, the symbol and the devices; choose where the groups appear
  (dashboard, overview) and whether the evening check runs.
- **Switch off:** Settings → Add-ons. The tile, the dashboard bar and the card in the settings disappear, and no evening check is sent. Nothing is
  deleted: groups and settings stay stored and are back after switching on again.
- **Stays in pinn.:** the smart home connection itself (address and token of Home Assistant, devices and actions for tasks), the texts of the push
  messages, and the warnings about suspicious sign-in attempts (error log, area "Security") – those have nothing to do with Home Assistant.
- **Data:** collection `security` (groups, where to show them, evening check; until version 1.0.0 `sicherheit`). "Delete data" removes it (with a backup first).

What the add-on needs from pinn.: [COMPATIBILITY.md](COMPATIBILITY.md).

---

## Deutsch

Fenster, Türen, Schlösser, Kameras, Rauch- und Wassermelder, Alarmanlage und Bewegungsmelder aus Home Assistant auf einen Blick. Ein
Familien-Admin fasst die Geräte in benannte Gruppen zusammen (z. B. „Fenster Erdgeschoss“, „Haustür“, „Kameras“); pinn. zeigt dann je Gruppe einen
kurzen Satz wie „Alles zu“, „Küchenfenster ist offen“, „1 Kamera ist an“ oder „Rauchmelder: Flur“:

- die Kachel „Sicherheit“ in der Übersicht – Erwachsene können von dort ein offenes Türschloss zusperren (Aufsperren gibt es nie),
- die Leiste unten am Familien-Dashboard (nur Anzeige),
- auf Wunsch einen Abend-Check: zur gewählten Uhrzeit bekommt jeder Familien-Admin eine Push-Mitteilung, wenn noch etwas offen, nicht
  abgeschlossen oder unscharf ist.

- **Braucht** pinn. 2.0.3 oder neuer (Version 2.0.0; bis Version 1.0.0 hieß das Add-on `sicherheit` und brauchte pinn. 1.180.0) und die
  Smart-Home-Anbindung an Home Assistant (Einstellungen → Smart Home). pinn. ersetzt ein installiertes `sicherheit` selbst durch diese
  Version – ein- oder ausgeschaltet wie vorher, alle Gruppen und Einstellungen bleiben.
- **Einrichten:** Einstellungen → Add-ons → „Sicherheit“ einschalten (Admins). Wer pinn. 1.179 oder älter schon genutzt hat, bekommt das Add-on
  mit dem Update eingerichtet und eingeschaltet – nichts zu tun.
- **Gruppen anlegen:** Einstellungen → Admin → Sicherheit: „+ Gruppe hinzufügen“, Art, Symbol und Geräte wählen; festlegen, wo die Gruppen
  erscheinen (Dashboard, Übersicht) und ob der Abend-Check läuft.
- **Ausschalten:** Einstellungen → Add-ons. Kachel, Dashboard-Leiste und Karte in den Einstellungen verschwinden, ein Abend-Check kommt nicht mehr.
  Nichts wird gelöscht: Gruppen und Einstellungen bleiben gespeichert und sind nach dem Einschalten wieder da.
- **Bleibt in pinn.:** die Smart-Home-Anbindung selbst (Adresse und Token von Home Assistant, Geräte und Aktionen bei Aufgaben), die Texte der
  Push-Mitteilungen und die Warnungen bei verdächtigen Anmeldeversuchen (Fehlerprotokoll, Bereich „Sicherheit“) – die haben mit Home Assistant
  nichts zu tun.
- **Daten:** Sammlung `security` (Gruppen, Anzeige, Abend-Check; bis Version 1.0.0 `sicherheit`). „Daten löschen“ entfernt sie (vorher mit Sicherung).

Was das Add-on von pinn. braucht: [COMPATIBILITY.md](COMPATIBILITY.md).
