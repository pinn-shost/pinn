# 👶 pinn. add-on "Baby" (`baby`)

**English** · [Deutsch](#deutsch)

A diary for babies and toddlers (up to 4 years): sleep with a forecast of the next nap and the bedtime, breastfeeding, bottles and solids
with a forecast of the next feed, pumping, diapers, growth with WHO percentiles (0–2 years), tummy time, temperature and notes with a photo.
Every family member can log, several children are possible, and it works offline.

- **Sleep**: "asleep" / "awake" with one tap. Above the 24-hour ring stand the times of falling asleep and waking up – tap one and set it on a
  wheel like an alarm clock to log, add later or correct. A plan for the day, a history, a weekly chart and a sleep diary.
- **Forecast**: typical values for the age are the anchor; over the first week the add-on gets to know your child from your entries of the last
  two weeks (recent days count more), so one unusual day hardly moves it. It looks at the awake time of the whole day – a long morning makes the
  evening shorter – and the next wake-up follows the latest mornings. The more steady days, the narrower the window.
- **Medicine** (1.1.0): doctors of the child (several, with phone and address) and doctor's appointments. Who drops off and who picks up
  is chosen from the family – several people – or typed in for somebody without a profile (e.g. grandma). With pinn. 1.190.0 the appointment
  goes into a calendar of the family, at the child and at everyone who drops off or picks up. "Open medication" leads to the medication of
  the child in the add-on Health; "back" returns to the baby page.
- **Bath, activities, milestones** (1.2.0): bath with one tap (full bath, sponge bath, wipe down, soap, shampoo) with "last bath" on top;
  activities (indoor, outdoor, walk, other) with a timer or added afterwards; milestones in four areas with suggestions and the age of the
  child (kept for good, not only the last 60 days). Each can be switched off per child.
- **Medicine doses** (1.2.0): in the tab "Medicine" - name, dose, unit and a minimum time between doses. "Dose" logs the same medicine again with
  one tap and shows the earliest time for the next one. The time only reminds; it never blocks an entry. Supplements (e.g. vitamin D) are marked.
- **Warnings and messages** (1.2.0): warning thresholds per child (no feeding / no diaper for x hours) as cards on the overview and as push
  (checked every 5 minutes, one message per last entry, no feeding warning while the child sleeps); push when somebody else logs something or a sleep
  starts / ends. Everybody chooses in the child popup what they get.
- **Night view for the nursery** (1.2.0): dark full-screen view with a big clock, three tiles (awake / asleep, last feeding, last diaper - red when a
  warning threshold is passed) and big buttons for feeding, pumping, diaper and sleep; the screen stays on, "Exit" needs two taps. It opens with a tap
  on the family member that is linked to the baby (tab "Settings" of the child → profile); needs pinn. 1.191.0 (interface 11, `kidpage.*`).
- **Areas**: every tab and every kind of feeding can be switched off per child (tab "Settings") – for the whole family.
- **Reminders** (push, only for whoever switches them on): before the next sleep window or bedtime, before the next feed, and shortly before the
  child is expected to wake up. Nothing is sent while the child already sleeps (bedtime, feed) or is already awake (wake-up).
- **Children of the family** under 4 years are offered with name, birthday and picture from pinn.; only girl / boy is left to choose.
- **Shortcuts** (version 1.0.2, pinn. 1.172.0 or newer): one per area – sleep, feeding, diaper, growth, tummy time, temperature, note – each with a
  small quick window (start/stop, a diaper with one tap, the forms for details). Offered only while a child has that area switched on.
- **Texts** in all 20 languages of pinn.

Switch it on in **Settings → Add-ons** (admins). It needs pinn. **2.0.3** or newer (version 2.0.0; 1.2.0 needed pinn. 1.191.0 – pinn. 2.0.3
updates it on its own, all entries stay). Switching off hides it everywhere; pinn. asks whether the
data stays (default) or goes (with a backup first).

Files: `pb_hooks/sleep.pb.js`, `pb_hooks/pinn-sleep.js` (collections `sleep_children`, `sleep_logs`, `baby_entries`, reminder push every 2 minutes),
`pb_public/js/sleep.js` (page, sleep model, offline queue), `pb_public/js/sleep-baby.js` (feeding, diapers, growth …), `pb_public/js/sleep-med.js` (medicine), `pb_public/js/sleep-more.js` (bath, activities, milestones, doses), `pb_public/js/sleep-night.js` (night view), `pb_hooks/pinn-sleepmsg.js` (messages, warnings), `pb_public/js/sleep-who.js`
(WHO tables), `pb_public/css/sleep.css`, `pb_public/i18n/sleep.<language>.js`. What it needs from pinn.: [COMPATIBILITY.md](COMPATIBILITY.md).

The forecast is only a guide. Every child is different; for health questions the paediatrician decides.

---

<a id="deutsch"></a>
# 👶 pinn.-Add-on „Baby“ (`baby`)

Ein Tagebuch für Babys und Kleinkinder (bis 4 Jahre): Schlaf mit Vorhersage des nächsten Nickerchens und der Schlafenszeit, Stillen,
Fläschchen und Beikost mit Vorhersage der nächsten Mahlzeit, Abpumpen, Windeln, Wachstum mit WHO-Perzentilen (0–2 Jahre), Bauchlage,
Temperatur und Notizen mit Foto. Alle in der Familie können eintragen, mehrere Kinder sind möglich, und es geht auch offline.

- **Schlaf**: „Schläft“ / „Wach“ mit einem Tipp. Über dem 24-Stunden-Ring stehen Einschlafen und Aufwachen – antippen und am Rädchen wie beim
  Wecker einstellen, um einzutragen, nachzutragen oder zu ändern. Tagesplan, Verlauf, Wochengrafik und Schlaftagebuch.
- **Vorhersage**: typische Werte fürs Alter sind der Anker; in der ersten Woche lernt das Add-on euer Kind aus euren Einträgen der letzten zwei
  Wochen kennen (neue Tage zählen mehr), ein einzelner ungewöhnlicher Tag verschiebt also kaum etwas. Es achtet auf die Wachzeit des ganzen Tages –
  ein langer Vormittag macht den Abend kürzer – und das nächste Aufwachen richtet sich nach den letzten Morgen. Je mehr gleichmäßige Tage, desto
  enger das Fenster.
- **Medizin** (1.1.0): Ärzte des Kindes (mehrere, mit Telefon und Adresse) und Arzttermine. Wer bringt und wer abholt, wählst du aus der
  Familie – auch mehrere – oder trägst einen Namen für jemanden ohne Profil ein (z. B. Oma). Ab pinn. 1.190.0 kommt der Termin in einen Kalender
  der Familie, beim Kind und bei allen, die bringen oder abholen. „Medikamentengabe öffnen“ führt zu den Medikamenten des Kindes im Add-on
  Gesundheit; „Zurück“ führt wieder zur Baby-Seite.
- **Baden, Aktivitäten, Meilensteine** (1.2.0): Baden mit einem Tipp (Vollbad, Waschen, Abwischen, Seife, Shampoo) mit „Letztes Bad“ oben;
  Aktivitäten (drinnen, draußen, Spaziergang, anderes) mit Stoppuhr oder nachgetragen; Meilensteine in vier Bereichen mit Vorschlägen und dem
  Alter des Kindes (bleiben für immer, nicht nur die letzten 60 Tage). Jeder Bereich lässt sich je Kind ausschalten.
- **Medizin-Gaben** (1.2.0): im Reiter „Medizin“ – Name, Dosis, Einheit und ein Mindestabstand. „Gabe“ trägt dieselbe Medizin mit einem Tipp noch
  einmal ein und zeigt, ab wann die nächste frühestens möglich ist. Der Abstand erinnert nur und sperrt nie einen Eintrag. Ergänzungen (z. B. Vitamin D) sind markiert.
- **Warnungen und Mitteilungen** (1.2.0): Warnschwellen je Kind (keine Fütterung / keine Windel seit x Stunden) als Karten auf der Übersicht und als
  Push (Prüfung alle 5 Minuten, eine Meldung je letztem Eintrag, keine Fütterungswarnung, solange das Kind schläft); Push, wenn jemand anderes etwas
  einträgt oder ein Schlaf beginnt / endet. Jede Person wählt im Kind-Popup, was sie bekommt.
- **Nachtansicht fürs Kinderzimmer** (1.2.0): dunkle Vollbildansicht mit großer Uhr, drei Kacheln (wach / schläft, letzte Fütterung, letzte Windel –
  rot, wenn eine Warnschwelle überschritten ist) und großen Knöpfen für Fütterung, Abpumpen, Windel und Schlaf; der Bildschirm bleibt an, „Beenden“
  braucht zwei Tipps. Sie öffnet sich mit einem Tipp auf das Familienmitglied, das mit dem Baby verknüpft ist (Reiter „Einstellungen“ des Kindes →
  Profil); braucht pinn. 1.191.0 (Schnittstelle 11, `kidpage.*`).
- **Bereiche**: Jeder Reiter und jede Art zu füttern lässt sich je Kind ausschalten (Reiter „Einstellungen“) – für die ganze Familie.
- **Erinnerungen** (Push, nur für alle, die sie einschalten): vor dem nächsten Schlaffenster oder der Schlafenszeit, vor der nächsten Mahlzeit und
  kurz bevor das Kind voraussichtlich aufwacht. Schläft das Kind schon (Schlafenszeit, Mahlzeit) oder ist es schon wach (Aufwachen), kommt nichts.
- **Kinder der Familie** unter 4 Jahren werden mit Name, Geburtstag und Bild aus pinn. angeboten; nur Mädchen oder Junge muss man wählen.
- **Kurzbefehle** (Version 1.0.2, pinn. 1.172.0 oder neuer): einer je Bereich – Schlaf, Füttern, Windeln, Wachstum, Bauchlage, Temperatur, Notiz –,
  jeweils mit kleinem Schnellfenster (Start/Stopp, Windel mit einem Tipp, die Formulare für Details). Nur, solange ein Kind den Bereich eingeschaltet hat.
- **Texte** in allen 20 Sprachen von pinn.

Einschalten unter **Einstellungen → Add-ons** (Admins). Braucht pinn. **2.0.3** oder neuer (Version 2.0.0; 1.2.0 brauchte pinn. 1.191.0 –
pinn. 2.0.3 aktualisiert es selbst, alle Einträge bleiben). Ausschalten blendet es überall aus; pinn. fragt, ob
die Daten bleiben (Standard) oder gehen (vorher mit Sicherung).

Die Vorhersage ist nur ein Anhaltspunkt. Jedes Kind ist anders; bei Gesundheitsfragen entscheidet der Kinderarzt.
