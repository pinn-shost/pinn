# 📇 pinn. add-on "Contacts" (`contacts`)

**English** · [Deutsch](#deutsch)

The address book of the family. Everyone chooses which of their own contacts go in; what is not chosen is neither stored nor shown.

- **Needs** pinn. 2.4.0 or newer.
- **Install:** Settings → Add-ons → switch on "Contacts" (admins). Then every adult: Settings → Family → Contacts → "Choose contacts".
- **Sources:** iCloud, Google, an own CardDAV server (Baïkal, Radicale, Nextcloud …), a vCard file, or by hand. The accounts are the ones
  connected under Settings → Calendar. pinn. fetches updates every night.
- **Per person:** any number of phone numbers, addresses, email addresses, websites and important days, each with a label, plus photo, birthday,
  relations, groups, allergies and a note. Gift ideas are the gift lists under "Lists" and stay hidden from the person who gets the gift.
- **Doubles:** pinn. suggests possible doubles and asks about contradictions, it never merges on its own.
- **Changes stay in pinn.** The sync does not overwrite them. If they want, adults have family contacts written to their own account as well
  (off by default, with a preview). Deleting in pinn. never deletes there.
- **Own account as the family address book:** instead of the pinn. address book an admin can use the own iCloud, Google or CardDAV account.
  Then it is the same record: deleting in pinn. also deletes in the account. The way back is always open.
- **Birthdays:** an admin can switch the family birthdays over to the address book. Until then they come from the account of the family
  calendar as before.
- **Emergency:** numbers with the label "Emergency" stand below the SOS button, also offline.
- **Suggestions while typing** in emergency cards, pets, baby, health and the place of an appointment. Appointments get a route button.
- **On a tablet** a QR code lets you call with your own phone.
- **Rights:** children only look, guests only after an admin has allowed it.
- **Switch off:** Settings → Add-ons. The data stays; the birthdays come from the family calendar account again. Deleting only through
  "Delete data" (with a backup).

## Google

The **People API** has to be switched on in your Google project (Google Cloud console → APIs & Services → Library → "People API"). Google asks
for permission to read the contacts when you choose them for the first time. The permission to change them (`auth/contacts`) is only requested
when you switch writing on.

## Own CardDAV server

It uses the same sign-in and the same setting `PINN_CALDAV_HOSTS` as CalDAV.

What the add-on needs from pinn.: [COMPATIBILITY.md](COMPATIBILITY.md).

---

## Deutsch

Das Adressbuch der Familie. Jeder wählt selbst, welche seiner Kontakte dazukommen; was nicht gewählt ist, wird weder gespeichert noch gezeigt.

- **Braucht** pinn. 2.4.0 oder neuer.
- **Einrichten:** Einstellungen → Add-ons → „Kontakte“ einschalten (Admins). Danach jeder Erwachsene: Einstellungen → Familie → Kontakte →
  „Kontakte wählen“.
- **Quellen:** iCloud, Google, eigener CardDAV-Server (Baïkal, Radicale, Nextcloud …), vCard-Datei oder von Hand. Es sind die Konten, die unter
  Einstellungen → Kalender verbunden sind. Neues holt pinn. jede Nacht.
- **Je Person:** beliebig viele Telefonnummern, Adressen, E-Mail-Adressen, Webseiten und wichtige Tage, jeweils mit Bezeichnung, dazu Foto,
  Geburtstag, Beziehungen, Gruppen, Allergien und eine Notiz. Geschenkideen sind die Geschenklisten unter „Listen“ und bleiben vor der
  beschenkten Person verborgen.
- **Doppelte:** pinn. schlägt mögliche Doppelte vor und fragt bei Widersprüchen, zusammengeführt wird nie von selbst.
- **Änderungen bleiben in pinn.** Der Abgleich überschreibt sie nicht. Auf Wunsch lassen Erwachsene Kontakte der Familie auch in ihr eigenes
  Konto schreiben (von Anfang an aus, mit Vorschau). Löschen in pinn. löscht dort nie.
- **Eigenes Konto als Familienadressbuch:** Statt des pinn.-Adressbuchs kann ein Admin sein eigenes iCloud-, Google- oder CardDAV-Konto nehmen.
  Dann ist es derselbe Eintrag: Löschen in pinn. löscht auch im Konto. Zurück geht es jederzeit.
- **Geburtstage:** Ein Admin kann die Geburtstage der Familie auf das Adressbuch umstellen. Bis dahin kommen sie wie bisher aus dem Konto des
  Familienkalenders.
- **Notfall:** Nummern mit der Bezeichnung „Notfall“ stehen unter dem SOS-Knopf, auch offline.
- **Vorschläge beim Tippen** im Notfallpass, bei Haustieren, Baby, Gesundheit und beim Ort eines Termins. Termine bekommen einen Knopf „Route“.
- **Am Tablet** zeigt ein QR-Code die Nummer, damit du mit deinem Handy anrufen kannst.
- **Rechte:** Kinder sehen nur zu, Gäste erst nach Freigabe durch einen Admin.
- **Ausschalten:** Einstellungen → Add-ons. Die Daten bleiben; die Geburtstage kommen wieder aus dem Konto des Familienkalenders. Löschen nur
  über „Daten löschen“ (mit Sicherung).

### Google

Im Google-Projekt muss die **People API** eingeschaltet sein (Google Cloud Console → APIs & Dienste → Bibliothek → „People API“). Beim ersten
Auswählen fragt Google, ob pinn. die Kontakte lesen darf. Die Erlaubnis zum Ändern (`auth/contacts`) wird erst angefragt, wenn du das Schreiben
einschaltest.

### Eigener CardDAV-Server

Anmeldung und Einstellung `PINN_CALDAV_HOSTS` sind dieselben wie bei CalDAV.

Was das Add-on von pinn. braucht: [COMPATIBILITY.md](COMPATIBILITY.md).
