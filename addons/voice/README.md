# 🎙️ pinn. add-on "Voice & widgets" (`voice`)

**English** · [Deutsch](#deutsch)

Voice control and widgets through a personal, secret link: a Siri shortcut on iPhone and iPad (on Android "HTTP Shortcuts") sends the
spoken sentence to pinn. – "milk and two packs of eggs on the shopping list", "what's on the shopping list?", "remind me about the bins
tomorrow", "what's on today?" – in 14 languages. The same link feeds widgets for the iPhone (Scriptable), Android and the Apple Watch, where
tasks and shopping items can be ticked off.

- **Needs** pinn. 2.0.3 or newer (version 2.0.1; until version 1.0.0 the add-on was called `sprache` and needed pinn. 1.172.0 or newer).
  pinn. replaces an installed `sprache` by this version on its own. **All personal links, Siri shortcuts and widget scripts keep
  working unchanged** – new ones use the English addresses (`/api/pinn/voice`, `view=`, `/api/pinn/widget/tick`).
- **Install:** Settings → Add-ons → switch on "Voice & widgets" (admins). Installations that had voice control before 1.172.0 keep it, and all
  personal links keep working.
- **Set up:** Settings → Voice control & widgets (every profile for itself; not for guests; profiles with the child lock can only ask).
- **Switch off:** Settings → Add-ons. The links stay but answer "switched off" until the add-on is on again. Deleting only through
  "Delete data" (with a backup).
- **Data:** collection `voice_access` (one secret link per profile; locked, only reachable through the routes; until version 1.0.0
  `sprache_zugaenge`).

What the add-on needs from pinn.: [COMPATIBILITY.md](COMPATIBILITY.md).

---

## Deutsch

Sprachsteuerung und Widgets über einen persönlichen, geheimen Link: Ein Siri-Kurzbefehl auf iPhone und iPad (unter Android „HTTP Shortcuts“)
schickt den gesprochenen Satz an pinn. – „Milch und zwei Packungen Eier auf die Einkaufsliste“, „Was steht auf der Einkaufsliste?“,
„Erinnere mich morgen an den Müll“, „Was steht heute an?“ – in 14 Sprachen. Derselbe Link versorgt Widgets für das iPhone (Scriptable),
Android und die Apple Watch, in denen sich Aufgaben und Einkäufe abhaken lassen.

- **Braucht** pinn. 2.0.3 oder neuer (Version 2.0.1; bis Version 1.0.0 hieß das Add-on `sprache` und brauchte pinn. 1.172.0 oder neuer).
  pinn. ersetzt ein installiertes `sprache` selbst durch diese Version. **Alle persönlichen Links, Siri-Kurzbefehle und Widget-Skripte
  funktionieren unverändert weiter** – neue nutzen die englischen Adressen (`/api/pinn/voice`, `view=`, `/api/pinn/widget/tick`).
- **Einrichten:** Einstellungen → Add-ons → „Sprache & Widgets“ einschalten (Admins). Wer die Sprachsteuerung vor 1.172.0 hatte, behält sie –
  alle persönlichen Links funktionieren weiter.
- **Link anlegen:** Einstellungen → Sprachsteuerung & Widgets (jedes Profil für sich; nicht für Gäste; mit Kindersicherung nur Fragen).
- **Ausschalten:** Einstellungen → Add-ons. Die Links bleiben, antworten aber „ausgeschaltet“, bis das Add-on wieder an ist. Löschen nur über
  „Daten löschen“ (mit Sicherung).
- **Daten:** Sammlung `voice_access` (ein geheimer Link je Profil; gesperrt, nur über die Routen erreichbar; bis Version 1.0.0
  `sprache_zugaenge`).

Was das Add-on von pinn. braucht: [COMPATIBILITY.md](COMPATIBILITY.md).
