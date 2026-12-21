# 🕒 pinn. add-on "Shift plan" (`shifts`)

**English** · [Deutsch](#deutsch)

A shift plan for every profile of the family (children too). Each person creates their own shifts – name, short name, icon, kind (shift,
off / holiday, extra such as a team meeting), times, break and colour – or adds the standard shifts (early, late, night, off, holiday, sick,
on call) with one tap. The page "Shift plan" is the calendar of pinn. itself: day, week, month and year, calendar, list, timeline and split
view – only with shifts. Choose a shift and tap days to enter it (tap again removes it); without a shift chosen, a tap opens the day in a popup
to change times and notes. A **rotation** repeats a rhythm (e.g. five weeks) up to 365 days ahead – days that already have a shift are asked
about first. Below the bar: the hours of the month (breaks taken off) and, for "Everyone", the days on which everybody is free.

- **Calendar of the family:** the button 🕒 next to the view button shows the shifts of your plan and of the plans shared with you at the right
  person (timeline, split view) – with or without icon, as short name or written out (two switches). Shifts past midnight stand on the day
  they begin, or on both days.
- **Bar of the page** (since 2.1.0): folded, the shifts are coloured icon buttons in one row, with +, arrange, rotation and ⚙️ for the settings
  (“back” leads to the shift plan again); unfolded the full bar. On the phone the calendar is on top and the bar below.
- **Shortcut** (since 2.1.0): a small window with the shifts of today and tomorrow; below it you enter your own shift for today, tomorrow or the
  day after.
- **Year view** (since 2.1.0): days in the colour of the shift; with “Everyone” the shifts of the others as dots under the number.
- **Default view** (since 2.2.0): in the settings you choose whether the shift plan opens as day, week, month (default) or year – needs
  pinn. 1.190.0.
- **Changing a shift** asks which entries take over the change: past and future ones, only future, only past or only new entries.
- **Sharing:** Settings → Calendar & everyday → Calendar → Shift plan: everyone (default) or chosen people. Only the owner changes a plan.
- **Your own calendar:** the shifts can also be written into one of your calendars (iCloud, Google, CalDAV or a new calendar of pinn.) – e.g. for
  the calendar app of the phone. pinn. hides those copies and shows the plan itself, so nothing appears twice. Changes made in a calendar app
  do not come back.
- **Needs** pinn. 2.0.3 or newer (version 2.0.0). Until version 2.2.0 the add-on was called `dienstplan` and needed pinn. 1.188.0 or newer –
  the version numbers in this text up to 2.2.0 are those of `dienstplan`. pinn. 2.0.3 replaces an installed `dienstplan` by this version on
  its own – switched on or off as before, all plans stay.
- **Install:** Settings → Add-ons → switch on "Shift plan" (admins). Plans of the former private add-on (1.x, files in `pb_data/pinn_dienste`)
  are taken over at the first start. Since `dienstplan` 2.0.1 a plan that its version 2.0.0 had emptied by mistake is taken over from these files once more.
- **Data:** collection `shift_plans` (one record per profile; until `dienstplan` 2.2.0 `dienstplaene`). "Delete data" removes it (with a backup first).

Thanks to the pinn. user who built the first version of this add-on and shared it.

What the add-on needs from pinn.: [COMPATIBILITY.md](COMPATIBILITY.md).

---

## Deutsch

Ein Dienstplan für jedes Profil der Familie (auch für Kinder). Jede Person legt eigene Dienste an – Name, Kürzel, Symbol, Art (Dienst,
Frei / Urlaub, Zusatz wie eine Teamsitzung), Zeiten, Pause und Farbe – oder mit einem Tipp die Standard-Dienste (Früh, Spät, Nacht, Frei,
Urlaub, Krank, Bereitschaft). Die Seite „Dienstplan“ ist der pinn.-Kalender selbst: Tag, Woche, Monat und Jahr, Kalender, Liste, Timeline und
Split View – nur mit Diensten. Dienst wählen und Tage antippen trägt ihn ein (nochmal antippen entfernt ihn); ohne gewählten Dienst öffnet ein
Tipp den Tag in einem Fenster, um Zeiten und Notizen zu ändern. Die **Rotation** wiederholt einen Rhythmus (z. B. fünf Wochen) bis zu 365 Tage im
Voraus – bei Tagen mit schon eingetragenem Dienst fragt pinn. vorher. Unter der Leiste: die Stunden des Monats (ohne Pausen) und bei „Alle“ die
Tage, an denen alle frei haben.

- **Kalender der Familie:** Der Knopf 🕒 neben dem Ansicht-Knopf blendet die Dienste deines Plans und der mit dir geteilten Pläne bei der
  richtigen Person ein (Timeline, Split View) – mit oder ohne Symbol, als Kürzel oder ausgeschrieben (zwei Schieber). Dienste über Mitternacht
  stehen am Starttag oder an beiden Tagen.
- **Leiste der Seite** (seit 2.1.0): eingeklappt die Dienste als farbige Symbol-Knöpfe in einer Reihe, dazu +, Anpassen, Rotation und ⚙️ für die
  Einstellungen („Zurück“ führt wieder in den Dienstplan); aufgeklappt die ganze Leiste. Am Handy steht der Kalender oben, die Leiste unten.
- **Kurzbefehl** (seit 2.1.0): ein kleines Fenster mit den Schichten von heute und morgen; darunter trägst du deine Schicht für heute, morgen oder
  übermorgen ein.
- **Jahresansicht** (seit 2.1.0): Tage in der Dienstfarbe; bei „Alle“ die Dienste der anderen als Punkte unter der Zahl.
- **Standardansicht** (seit 2.2.0): in den Einstellungen wählst du, ob sich der Dienstplan als Tag, Woche, Monat (Standard) oder Jahr
  öffnet – braucht pinn. 1.190.0.
- **Dienst ändern** fragt, welche Einträge die Änderung übernehmen: vergangene und künftige, nur künftige, nur vergangene oder nur neue.
- **Teilen:** Einstellungen → Kalender & Alltag → Kalender → Dienstplan: alle (Standard) oder einzelne Personen. Ändern kann nur, wem der Plan gehört.
- **Eigener Kalender:** Die Dienste lassen sich zusätzlich in einen deiner Kalender eintragen (iCloud, Google, CalDAV oder ein neuer pinn.-Kalender)
  – z. B. für die Kalender-App am Handy. pinn. blendet diese Kopien aus und zeigt den Plan selbst, damit nichts doppelt erscheint. Änderungen in
  einer Kalender-App kommen nicht zurück.
- **Braucht** pinn. 2.0.3 oder neuer (Version 2.0.0). Bis Version 2.2.0 hieß das Add-on `dienstplan` und brauchte pinn. 1.188.0 oder neuer –
  die Versionsnummern bis 2.2.0 in diesem Text sind die von `dienstplan`. pinn. 2.0.3 ersetzt ein installiertes `dienstplan` selbst durch diese
  Version – ein- oder ausgeschaltet wie vorher, alle Pläne bleiben.
- **Einrichten:** Einstellungen → Add-ons → „Dienstplan“ einschalten (Admins). Pläne des früheren privaten Add-ons (1.x, Dateien in
  `pb_data/pinn_dienste`) werden beim ersten Start übernommen. Seit `dienstplan` 2.0.1 wird ein Plan, den dessen Version 2.0.0 versehentlich geleert
  hatte, noch einmal aus diesen Dateien übernommen.
- **Daten:** Sammlung `shift_plans` (ein Eintrag je Profil; bis `dienstplan` 2.2.0 `dienstplaene`). „Daten löschen“ entfernt sie (vorher mit Sicherung).

Danke an den pinn.-Nutzer, der die erste Fassung dieses Add-ons gebaut und geteilt hat.
