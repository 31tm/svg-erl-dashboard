# SVG Erl Trainer-Dashboard – Anleitung

Diese Anleitung ist für Leute ohne Programmierkenntnisse geschrieben. Du klickst dich nur durch Webseiten, installieren musst du nichts.

**Zeitbedarf:** einmalig etwa 30–45 Minuten. Danach läuft alles von selbst.

**Was du am Ende hast:**

- Eine eigene Internetadresse (z. B. `https://deinname.github.io/svg-erl-dashboard/`), die am Laptop und am Handy funktioniert.
- Die Daten werden automatisch aktualisiert: jeden Tag ab 5 Uhr früh, an Spieltagen zusätzlich stündlich, bis das Ergebnis da ist.
- ~~Optional: deine Eingaben (Notizen, Aufstellung, Torentstehung …) werden zwischen Laptop und Handy abgeglichen und privat gesichert.~~ (veraltet, 2026-12-15: ersetzt durch das Trainer-Team, Teil T)
- Optional: **Trainer-Team** – alle Trainer sehen dieselben Eingaben (Training, Ausfälle, Aufstellung, Matchplan, Spielberichte …) auf all ihren Geräten und können sich **Aufstellungsvorschläge** schicken, mit 👍 und Kommentaren (Teil T).

**Kosten:** keine. GitHub ist für so etwas kostenlos.

> **Kurz erklärt – was ist GitHub?** Eine Webseite, auf der man Dateien ablegen kann („Repository“ = ein Ordner). GitHub kann diese Dateien als Webseite anzeigen („GitHub Pages“) und auf Zeitplan kleine Programme laufen lassen („Actions“). Genau das nutzt das Dashboard. GitHub ist auf Englisch, deshalb stehen die Knopfnamen unten im englischen Original in „Anführungszeichen“.

---

## Teil 0 – Nur am eigenen PC (ohne GitHub)

So läuft das Dashboard sofort auf einem Windows-PC, ganz ohne Konto. Voraussetzung: Python ist installiert (python.org).

1. Im Ordner `svg-erl-dashboard` die Datei **„Dashboard starten.cmd“** doppelklicken.
2. Ein schwarzes Fenster geht auf, kurz danach der Browser mit **http://localhost:8765**. Das schwarze Fenster offen lassen, solange das Dashboard benutzt wird. Zum Beenden einfach schließen.
3. **Daten vom ÖFB:** Das Fenster holt sie beim Start und dann stündlich, aber nur wenn nötig: einmal am Tag ab 5 Uhr alles, an Spieltagen stündlich bis zum Ergebnis. Der Knopf **„Jetzt aktualisieren“** holt sofort alles (dauert 3–5 Minuten).
4. **Spielberichte:** links im Menü **„Spielberichte“**. Dort steht, wie das Lesezeichen in die Leiste kommt. Danach: „Nächsten Bericht öffnen“ → auf der ÖFB-Seite das Lesezeichen anklicken → „Weiter zum nächsten Bericht“ → wieder das Lesezeichen … Etwa 15 Sekunden pro Spiel.
5. **Sicherung:** Alle Eingaben und Spielberichte werden automatisch zusätzlich in den Ordner `sicherung` geschrieben, dazu eine Kopie pro Tag. Werden die Browserdaten gelöscht, liest das Dashboard die Sicherung beim nächsten Start von selbst wieder ein.

**Wichtig:**
- Immer **denselben Browser** und dieselbe Adresse **http://localhost:8765** verwenden. Die Eingaben hängen an Browser und Adresse.
- Das funktioniert nur an diesem PC. Fürs Handy braucht es Teil A (GitHub). Beim Umzug: Einstellungen → „Sicherung herunterladen“ und auf der neuen Adresse wieder einlesen. Das Lesezeichen dort neu in die Leiste ziehen.
- Den Ordner `sicherung` **nie** auf GitHub hochladen: Darin stehen deine Notizen.
- **Nach einem Update des Dashboards** (neue Dateien im Ordner) das schwarze Fenster einmal schließen und „Dashboard starten.cmd“ neu doppelklicken. Erst dann laufen auch die neuen Teile des kleinen PC-Servers (z. B. die Sicherheits-Verbesserungen vom 15.12.2026).

---

## Teil A – Einrichtung

### Schritt 1 · GitHub-Konto anlegen und Dateien hochladen (15 Min.)

1. Auf **https://github.com** gehen → „**Sign up**“. E-Mail-Adresse, Passwort und Benutzernamen wählen.
   - Der Benutzername wird Teil der Adresse, also z. B. `svg-erl-trainer` → `https://svg-erl-trainer.github.io/…`
   - E-Mail bestätigen (GitHub schickt einen Code).
2. Oben rechts auf das **+** → „**New repository**“.
   - **Repository name:** `svg-erl-dashboard`
   - **Public** auswählen (muss öffentlich sein, damit die Webseite kostenlos funktioniert; darin liegen nur öffentliche ÖFB-Daten, keine deiner Notizen).
   - Sonst nichts anhaken → „**Create repository**“.
3. Auf der neuen, fast leeren Seite den Link „**uploading an existing file**“ anklicken.
4. Den Ordner `svg-erl-dashboard` am Computer öffnen, **alles darin markieren** (Strg + A) und in das Browserfenster ziehen.
   - Es müssen diese Dinge dabei sein: `.github`, `abruf`, `css`, `data`, `icons`, `js`, `config.json`, `index.html`, `manifest.webmanifest`, `sw.js`, `ANLEITUNG.md`.
   - **Nicht** hochladen: den Ordner `sicherung` (falls vorhanden – darin stehen deine Notizen, das Repository ist öffentlich).
5. Warten, bis alle Dateien aufgelistet sind → unten „**Commit changes**“.

**Kontrolle:** In der Dateiliste muss der Ordner `.github` stehen. Klick ihn an: darin `workflows` → `aktualisieren.yml`.
Fehlt er (manche Browser lassen Ordner mit Punkt am Anfang weg):
„**Add file**“ → „**Create new file**“ → als Name genau `.github/workflows/aktualisieren.yml` eintippen (die Schrägstriche legen die Ordner an), den Inhalt der Datei aus deinem Ordner hineinkopieren → „**Commit changes**“.

### Schritt 2 · Automatik und Webseite einschalten (5 Min.)

Im Repository oben auf „**Settings**“ (Zahnrad).

**a) Schreibrecht für den Abruf**

1. Links „**Actions**“ → „**General**“.
2. Ganz unten bei „**Workflow permissions**“: „**Read and write permissions**“ wählen → „**Save**“.

**b) Webseite einschalten**

1. Links „**Pages**“.
2. Bei „**Source**“: „**Deploy from a branch**“.
3. Bei „**Branch**“: `main` und `/ (root)` wählen → „**Save**“.
4. Nach 1–2 Minuten die Seite neu laden. Oben steht dann „Your site is live at **https://…github.io/svg-erl-dashboard/**“.

👉 **Diese Adresse ist dein Dashboard.** Gleich als Lesezeichen speichern.

### Schritt 3 · Ersten Abruf starten (5 Min.)

1. Im Repository oben auf „**Actions**“.
   - Falls ein grüner Knopf „I understand my workflows, go ahead and enable them“ erscheint: anklicken.
2. Links „**Daten aktualisieren**“ anklicken.
3. Rechts „**Run workflow**“ → im Feld steht `voll` → grüner Knopf „**Run workflow**“.
4. Nach ein paar Sekunden erscheint ein Eintrag mit gelbem Punkt (läuft). Ein Vollabruf dauert etwa 3–8 Minuten, weil das Programm absichtlich langsam und höflich abfragt.
5. **Grüner Haken** = alles gut. Dashboard öffnen. Oben rechts steht „Stand: …“ mit der aktuellen Uhrzeit.

Ab jetzt läuft das automatisch:

- **jeden Tag ab 5 Uhr** ein Vollabruf,
- **an Spieltagen ab etwa 2 Stunden nach Anpfiff** stündlich, bis das Ergebnis eingetragen ist,
- sonst nur eine kurze Prüfung pro Stunde, die nichts abruft.

GitHub startet geplante Läufe manchmal 10–30 Minuten später als angesetzt. Das ist normal.

**Roter Punkt / rotes X?** → siehe Teil C.

### Schritt 4 · Aufs Handy als App (2 Min.)

Die Dashboard-Adresse am Handy öffnen.

- **iPhone (Safari):** Teilen-Symbol (Quadrat mit Pfeil) → „**Zum Home-Bildschirm**“ → „Hinzufügen“.
- **Android (Chrome):** Menü ⋮ → „**App installieren**“ bzw. „**Zum Startbildschirm hinzufügen**“.

Jetzt gibt es ein rot-weißes SVG-Erl-Symbol am Startbildschirm. Es öffnet sich wie eine App. Ohne Netz zeigt es die zuletzt geladenen Daten mit einem Hinweis.

### Schritt 5 · Lesezeichen für Spielberichte (5 Min.)

Die ÖFB-Spielberichte (Aufstellung, Wechsel, Karten pro Spiel) sind vor automatischem Auslesen geschützt. Das Dashboard umgeht diesen Schutz nicht. Stattdessen öffnest du einen Bericht ganz normal und tippst ein Lesezeichen an. Das schickt die Daten, die du gerade siehst, an das Dashboard.

1. Im Dashboard auf **Einstellungen** (Zahnrad) → Abschnitt „**Spielberichte übernehmen (Lesezeichen)**“.
2. Dort steht für Laptop, iPhone und Android genau, was zu tun ist:
   - **Laptop:** den roten Knopf „→ SVG Erl Dashboard“ in die Lesezeichenleiste ziehen.
   - **Handy:** „Code kopieren“ und als Adresse eines Lesezeichens einfügen.
3. Ausprobieren: Im Dashboard → „**Spiel erfassen**“ → ein Spiel wählen → „**Spielbericht öffnen**“ → auf der ÖFB-Seite das Lesezeichen antippen. Es erscheint „✓ Im SVG Erl Dashboard übernommen“.

Das ist **freiwillig**. Ohne Spielberichte funktioniert alles. Mit ihnen gibt es zusätzlich Startelf, Wechsel und Jokertore, auch beim Gegner.

**Liveticker (seit 17.12.2026):** Hat der Verein während des Spiels einen Liveticker geschrieben, nimmt das Lesezeichen den Text gleich mit. Daraus zählt das Dashboard Chancen, Großchancen und Ecken für beide Seiten und erkennt, wie Tore entstanden sind (z. B. „nach einer Ecke“, „Konter“, „Kopfball“). Zu sehen unter „Eigene Mannschaft“ → Reiter **Liveticker** und bei „Spiel erfassen“ als gestrichelter Vorschlag je Tor. Berichte, die vor dem 17.12. übernommen wurden, haben den Ticker noch nicht: Seite „Spielberichte“ → „Liveticker nachholen“ → „Bericht neu laden“ → Lesezeichen. Der Ticker wird von Vereinsleuten geschrieben: nicht jede Szene steht drin, die Zahlen sind ein grober Anhaltspunkt.

### Schritt 6 · Abruf-Schlüssel (optional, nur der Betreuer, 5 Min.)

> Neu seit 15.12.2026. Der alte Schritt 6 („Laptop und Handy abgleichen“ mit **einem** Schlüssel für beide Repositories) ist veraltet und steht unten nur noch zum Nachlesen. Das Abgleichen der Eingaben macht jetzt das **Trainer-Team (Teil T)** – auch wenn du es nur für dich selbst nutzt.

Ohne diesen Schritt holt GitHub die ÖFB-Daten trotzdem jede Stunde von selbst. Der Abruf-Schlüssel ist nur für zwei Extras: Der Knopf **„Jetzt aktualisieren“** startet sofort einen echten Abruf, und **„Verein und Saison“** lässt sich direkt im Dashboard ändern. **Nur der Betreuer** des Dashboards braucht ihn – die Trainer-Kollegen nicht.

1. GitHub → Profilbild → „**Settings**“ → „**Developer settings**“ → „**Personal access tokens**“ → „**Fine-grained tokens**“ → „**Generate new token**“.
2. Ausfüllen:
   - **Token name:** `Dashboard Abruf`
   - **Expiration:** 1 Jahr (oder die längste angebotene Dauer)
   - **Repository access:** „**Only select repositories**“ → **nur** `svg-erl-dashboard`
   - **Permissions** → „Repository permissions“: **Contents:** „Read and write“ und **Actions:** „Read and write“ („Metadata“ kommt automatisch dazu).
3. „**Generate token**“ → Schlüssel kopieren.
4. Dashboard → **Einstellungen** → Karte „**Abruf auf GitHub**“ → „Abruf-Schlüssel eintragen“ → Benutzername, `svg-erl-dashboard` und den Schlüssel → „**Speichern und testen**“.

**Diesen Schlüssel nie weitergeben** und nie als Team-Schlüssel verwenden: Wer ihn hat, könnte die Webseite selbst verändern.

<details>
<summary><s>Schritt 6 (alt) · Laptop und Handy abgleichen</s> (veraltet, 2026-12-15)</summary>

### ~~Schritt 6 · Laptop und Handy abgleichen (optional, 10 Min.)~~

Ohne diesen Schritt bleiben deine Eingaben **auf dem jeweiligen Gerät**: Was du am Handy erfasst, siehst du am Laptop nicht. Mit diesem Schritt werden sie in einem **privaten** Repository gesichert und auf allen Geräten gleich gehalten.

Gesichert werden: Notizen, Aufstellung, Verletzungen, Training, Torentstehung, Spielberichte.

Außerdem startet der Knopf „**Jetzt aktualisieren**“ dann sofort einen echten Abruf. Ohne diesen Schritt lädt er nur die zuletzt abgerufene Datei neu.

**a) Privates Notiz-Repository anlegen**

1. Auf GitHub oben rechts **+** → „**New repository**“.
2. **Repository name:** `svg-erl-notizen`
3. Unbedingt **Private** wählen.
4. Den Haken bei „**Add a README file**“ setzen (wichtig, sonst ist das Repository ganz leer) → „**Create repository**“.

**b) Schlüssel („Token“) erstellen**

1. Oben rechts auf dein Profilbild → „**Settings**“ → links ganz unten „**Developer settings**“.
2. „**Personal access tokens**“ → „**Fine-grained tokens**“ → „**Generate new token**“.
3. Ausfüllen:
   - **Token name:** z. B. `Dashboard Laptop`
   - **Expiration:** die längste angebotene Dauer. Wenn der Schlüssel abläuft, meldet das Dashboard „Token ungültig“ – dann einfach einen neuen erstellen.
   - **Repository access:** „**Only select repositories**“ → `svg-erl-dashboard` **und** `svg-erl-notizen` auswählen.
   - **Permissions** → „Repository permissions“:
     - **Contents:** „Read and write“
     - **Actions:** „Read and write“
     - „Metadata“ wird automatisch dazugenommen, das ist richtig.
4. „**Generate token**“ → den Schlüssel (beginnt mit `github_pat_`) **kopieren**. GitHub zeigt ihn nur dieses eine Mal.

**c) Im Dashboard eintragen**

1. Dashboard → **Einstellungen** → „**Laptop und Handy abgleichen**“.
2. Benutzername und Dashboard-Repository sind meist schon ausgefüllt. Notiz-Repository: `svg-erl-notizen`.
3. Schlüssel einfügen → „**Speichern und testen**“.
4. Es muss stehen: „✓ svg-erl-notizen ist privat“ und „✓ svg-erl-dashboard erreichbar“.

**Am Handy wiederholen.** Am einfachsten erstellst du am Handy einen **eigenen** Schlüssel, z. B. `Dashboard Handy`: wie in b), auf github.com im Handy-Browser. Dann musst du nichts abtippen, und bei Verlust des Handys löschst du nur diesen einen Schlüssel.

**Sicherheit:**

- Der Schlüssel wird **nur im Browser des jeweiligen Geräts** gespeichert, nie auf GitHub und nie im Programmcode.
- Er gibt nur Zugriff auf diese zwei Repositories.
- Handy verloren? GitHub → Settings → Developer settings → Fine-grained tokens → den Schlüssel löschen.

</details>

### Schritt 7 · Saisonwechsel (1× im Jahr, 2 Min.)

Im Sommer, sobald der ÖFB die neue Saison anzeigt:

- **Mit Abruf-Schlüssel (Schritt 6):** Dashboard → Einstellungen → „**Verein und Saison**“ → Saison z. B. auf `2027-28` ändern → „**Speichern und neu abrufen**“. Nach etwa 5 Minuten „Jetzt aktualisieren“ drücken.
- **Ohne Abruf-Schlüssel:** Auf GitHub im Repository `svg-erl-dashboard` die Datei `config.json` öffnen → Stift-Symbol (Bearbeiten). In der Zeile `"saison": "2026-27"` die Jahreszahl ändern → „**Commit changes**“. Der nächste Abruf (spätestens am nächsten Morgen) holt die neue Saison. Sofort geht es über Actions → „Daten aktualisieren“ → „Run workflow“.

Was dabei passiert:

- Liga, Gegner und Kader erkennt das Programm selbst, auch nach einem Auf- oder Abstieg.
- Die direkten Vergleiche der letzten Jahre werden automatisch mitgeladen.
- Deine alten Notizen bleiben erhalten.

**Andere Mannschaft** (z. B. Reserve): im selben Feld „Mannschaft“ `RES` statt `KM` eintragen. **Anderer Verein:** bei „Verein“ einfach die ÖFB-Vereinsadresse einfügen.

---

## Teil U – Neue Version veröffentlichen (seit 18.12.2026)

Wenn am Dashboard etwas geändert wurde (neue Funktion, Fehler behoben), muss die neue Version nur **einmal** auf GitHub. Alle Geräte holen sie sich dann von selbst. **Niemand muss etwas neu installieren**, und die Eingaben bleiben erhalten.

**So geht's (1 Min.):**

1. Im Ordner `svg-erl-dashboard` die Datei **„Neue Version veröffentlichen.cmd“** doppelklicken.
2. **Nur beim ersten Mal:** Die Adresse des Speichers eintippen, z. B. `https://github.com/DEINNAME/svg-erl-dashboard`. Danach öffnet sich evtl. ein Fenster „Sign in with your browser“: anklicken und bei GitHub anmelden. Windows merkt sich das.
3. Das Fenster zeigt, welche Dateien sich geändert haben. Bei „**Was ist neu?**“ kurz hinschreiben, was anders ist (z. B. `Scorer-Tabelle`). Das sehen die Kollegen als Hinweis. Enter.
4. „**Fertig!**“ → nach 1–2 Minuten ist die neue Version online.

**Was dabei hochgeladen wird:** nur die Programmdateien (`js`, `css`, `icons`, `index.html`, `sw.js` …).
**Nie** hochgeladen wird der Ordner `sicherung` (deine Notizen). `data` und `config.json` pflegt GitHub selbst; sie werden nur beim allerersten Hochladen mitgeschickt. Gibt es eine Datei im Ordner nicht mehr, fragt das Fenster, ob sie auch auf GitHub weg soll.

**Was die anderen merken:**

- Wer das Dashboard neu öffnet, hat sofort die neue Version.
- Wer die App am Handy im Hintergrund offen hatte, bekommt sie beim Zurückholen automatisch (kurzes Neuladen, dann unten der Hinweis „Neue Version des Dashboards geladen: …“).
- Tippt jemand gerade etwas ein, wird nicht einfach neu geladen. Stattdessen erscheint unten „**Neue Version verfügbar** → Jetzt neu laden“.
- Ausnahme: Ein **neues App-Symbol** erscheint am iPhone erst, wenn man die App vom Home-Bildschirm entfernt und neu hinzufügt. Das kommt fast nie vor.

**Tipp für das erste Hochladen (Schritt 1):** Statt alle Dateien in den Browser zu ziehen, kann man auch gleich diese Datei verwenden: In Schritt 1 nur das leere Repository anlegen (Punkte 1–2), dann „Neue Version veröffentlichen.cmd“ starten. So kann der Ordner `sicherung` nicht aus Versehen mit hochgehen. Voraussetzung: Git ist installiert (https://git-scm.com, alle Fragen mit „Next“ bestätigen).

**Hinweis:** Das Fenster arbeitet mit einer eigenen Kopie im Benutzerordner (`.svg-erl-veroeffentlichen`). Die darf man löschen; beim nächsten Mal wird sie neu angelegt.

---

## Teil T – Trainer-Team: gemeinsame Daten für alle Trainer

Damit alle Trainer der Mannschaft **dieselben Eingaben** sehen (Training, Ausfälle, Positionen, Aufstellung, Aufstellungsvorschläge, Matchplan, Torentstehung, Spielberichte). Jede Änderung trägt den Namen dessen, der sie gemacht hat. Neue Eingaben der Kollegen erscheinen nach spätestens etwa 2 Minuten, beim Öffnen der App sofort.

**So funktioniert es:** Die Eingaben liegen in einem **privaten** GitHub-Repository. Ein **Team-Schlüssel**, der nur dieses eine Repository lesen und schreiben darf, steckt in einem **Einladungslink**. Wer den Link öffnet und seinen Namen einträgt, ist im Team. Ein eigenes GitHub-Konto brauchen die Kollegen **nicht**.

Voraussetzung: Teil A (Schritte 1–4) ist erledigt, das Dashboard läuft unter `https://…github.io/svg-erl-dashboard/`.

### T1 · Privates Repository anlegen (nur der Betreuer, 2 Min.)

1. GitHub → oben rechts **+** → „**New repository**“.
2. **Repository name:** `svg-erl-notizen`
3. Unbedingt **Private** wählen.
4. Haken bei „**Add a README file**“ setzen → „**Create repository**“.

(Gibt es `svg-erl-notizen` schon vom alten Schritt 6: einfach weiterverwenden.)

### T2 · Team-Schlüssel erstellen (nur der Betreuer, 3 Min.)

1. Profilbild → „**Settings**“ → „**Developer settings**“ → „**Personal access tokens**“ → „**Fine-grained tokens**“ → „**Generate new token**“.
2. Ausfüllen:
   - **Token name:** `Trainer-Team`
   - **Expiration:** 1 Jahr. Kurz vor Ablauf schickt GitHub eine E-Mail – dann T7.
   - **Repository access:** „**Only select repositories**“ → **nur** `svg-erl-notizen` (**nicht** das Dashboard-Repository!)
   - **Permissions** → „Repository permissions“ → **Contents:** „Read and write“. Sonst nichts („Metadata“ kommt automatisch dazu).
3. „**Generate token**“ → Schlüssel kopieren (beginnt mit `github_pat_`).

### T3 · Team im Dashboard einrichten (nur der Betreuer, 2 Min.)

1. Das Dashboard **unter der GitHub-Adresse** öffnen → **Einstellungen** → Karte „**Trainer-Team**“.
2. Bei „**Dein Name**“ den eigenen Namen eintragen (z. B. `Tobi`).
3. „**Team selbst einrichten**“ aufklappen → Benutzername, `svg-erl-notizen`, Team-Schlüssel → „**Speichern und testen**“.
4. Es muss stehen: „✓ Eingerichtet“. Das Dashboard prüft dabei, dass das Repository **privat** ist – ein öffentliches lehnt es ab.

**Alte Eingaben vom PC (localhost:8765) mitnehmen:** Die Adresse am PC und die GitHub-Adresse haben getrennte Speicher. Am PC das Dashboard mit „Dashboard starten.cmd“ öffnen und dort dieselben Schritte 1–3 machen (gleicher Team-Schlüssel). Dann landen auch die bisherigen Eingaben (Training, Ausfälle, Aufstellung, Spielberichte …) beim Team. Den PC kann man danach normal weiterverwenden – er gleicht mit.

### T4 · Kollegen einladen (1 Min. pro Person)

1. Einstellungen → Trainer-Team → „**Kollegen einladen**“.
2. Den Link **im WhatsApp-Einzelchat** schicken („Teilen …“ oder „Link kopieren“) – **nicht** in die Mannschaftsgruppe.
3. Der Kollege öffnet den Link am Handy, trägt seinen Namen ein → „**Beitreten**“. Fertig.
4. Danach am besten aufs Handy als App legen (Schritt 4).

Der Kollege muss den Link nur einmal öffnen. Auf einem zweiten Gerät (z. B. Laptop) den Link dort auch einmal öffnen.

### T5 · Aufstellungsvorschläge

„**Kader & Spieler**“ → Reiter **Vorschläge**:

- **Neuer Vorschlag:** startet mit der aktuellen Aufstellung – dann nur ändern, was anders sein soll (System, Positionen, Bank). Titel und Idee („Warum so?“) dazuschreiben.
- Die Kollegen sehen den Vorschlag sofort. **Blau hinterlegt** ist, was sich gegenüber der aktuellen Aufstellung ändert; darunter steht es in Worten („Neu in der Startelf: …“).
- **👍** = gefällt mir (mit Namen), **Kommentare** zum Vorschlag darunter.
- **Übernehmen** macht den Vorschlag zur Aufstellung fürs nächste Spiel (Druckansicht, Check, „Wer war dabei?“). Die bisherige Aufstellung geht dabei nicht verloren: Sie wird vorher als Vorschlag „Bisherige Aufstellung“ gesichert.
- Vorschläge anderer kann man nicht ändern, aber „**Als eigene Kopie bearbeiten**“.
- Bei der Aufstellung selbst steht, wer sie zuletzt geändert hat und auf welchem Vorschlag sie beruht.

### T6 · Wer hat was geändert?

- Einstellungen → „**Letzte Änderungen**“: die neuesten Eingaben aller Trainer mit Zeit und Name.
- Beim Training: „Zuletzt geändert von …“. Bei Ausfällen: „eingetragen von …“.
- Training dürfen zwei Trainer **gleichzeitig** abhaken – das Dashboard führt das pro Spieler zusammen. Ändern zwei Trainer gleichzeitig **dasselbe** andere Ding (z. B. denselben Ausfall), gilt die spätere Änderung.

### T7 · Jemand hört auf, Handy verloren, Schlüssel läuft ab

1. GitHub → Settings → Developer settings → Fine-grained tokens → `Trainer-Team` → **löschen** (damit funktioniert der alte Link nicht mehr).
2. Neuen Team-Schlüssel nach T2 erstellen.
3. Einstellungen → Trainer-Team → „Team selbst einrichten“ → neuen Schlüssel eintragen → „Speichern und testen“.
4. Die übrigen Kollegen mit „Kollegen einladen“ neu einladen. Ihre Eingaben bleiben erhalten.

### Spielregeln im Team

- **Keine Diagnosen** bei Ausfällen eintragen. „verletzt, ca. 3 Wochen“ oder „Lauftraining ab Dienstag“ reicht – alle Trainer sehen es.
- **Den Link nur an Trainer** schicken. Wer ihn hat, kann alle Eingaben des Teams lesen und ändern.
- Der Name ist selbst eingetragen (kein Passwort) – das Team vertraut sich gegenseitig.
- An einem **fremden oder gemeinsam genutzten Gerät** nach der Benutzung: Einstellungen → Trainer-Team → „**Trennen**“.

---

## Teil B – Im Alltag

| Wann | Was | Dauer |
|---|---|---|
| **Nach dem Spiel** (Handy) | „Spiel erfassen“ → Spiel ist schon gewählt → bei jedem Tor antippen, wie es entstanden ist (Standard, Konter, Flanke …) und wer vorgelegt hat. Ecken/Freistöße mit + zählen. Zwei Sätze zu „Was war gut / schlecht“. | 3–5 Min. |
| **Nach dem Spiel: Wer war dabei?** | Gleiche Seite, Karte „Wer war dabei?“: Spieler 1× antippen = Startelf (S), 2× = Bank/eingewechselt (B), 3× = nicht dabei. Schneller: „Aus geplanter Aufstellung übernehmen“ und nur Änderungen antippen. Daraus entstehen Anwesenheit und Startelf-Auswertung. Entfällt, wenn der Spielbericht per Lesezeichen übernommen wurde. | 1 Min. |
| **Vorlagen & Scorer-Tabelle** | „Kader & Spieler“ → Reiter **Scorer**: oben die **Scorer-Tabelle** (Scorerpunkte = Tore + Vorlagen, mit „Minuten je Scorerpunkt“, wenn alle Spielberichte da sind) und „Beste Verbindungen“ (wer legt wem auf). Darunter **„Vorlagen eintragen“**: alle Tore der Saison, neueste Spiele oben. Pro Tor im Feld auswählen, wer die Vorlage gab. Mit Spielbericht stehen oben die Spieler, die beim Tor auf dem Platz waren. Keine Vorlage (Solo, direkter Freistoß): „Ohne Vorlage“. Elfmeter zählen automatisch als „ohne Vorlage“. „Nur offene“ zeigt nur Tore ohne Eintrag. Geht auch einzeln pro Spiel unter „Spiel erfassen“, beides ist derselbe Eintrag. Mit Trainer-Team sehen alle die Vorlagen. | 2 Min. |
| **Optional** | „Spielbericht öffnen“ → Lesezeichen antippen. Dann kennt das Dashboard Aufstellung, Wechsel, **Spielminuten** und Karten. | 20 Sek. |
| **Banner „Spielberichte fehlen“** | Fehlt der Bericht irgendeines Spiels (eigene Spiele und alle Ligaspiele), steht oben auf jeder Seite ein blaues Banner. „Jetzt hinzufügen“ öffnet den ersten fehlenden Bericht (eigene Spiele zuerst, dann der nächste Gegner, dann der Rest der Liga) → auf der ÖFB-Seite das Lesezeichen antippen → „Weiter zum nächsten Bericht“. „Später“ blendet es auf diesem Gerät aus, bis ein weiterer Bericht fehlt. **Am Handy** geht das genauso, aber im Browser (Safari bzw. Chrome), nicht in der App vom Home-Bildschirm: Dort gibt es keine Lesezeichen. Das Lesezeichen muss auf jedem Gerät einmal eingerichtet werden (Schritt 5). Mit Trainer-Team reicht es, wenn **einer** den Bericht übernimmt – danach haben ihn alle. | 1 Min. |
| **Vor dem Training** | „Eigene Mannschaft“ → Reiter **Auf einen Blick**: „Stärken und Baustellen“ fasst zusammen, was gut läuft und wo Punkte verloren gehen, jeweils mit Vorschlag. „Wo stehen wir in der Liga?“ zeigt für jede Kennzahl den Platz unter allen Teams (grün = oberes Drittel, rot = unteres). Die anderen Reiter gehen ins Detail: **Ergebnisse** (gegen welche Gegner ihr punktet, daheim/auswärts, alle Spiele), **Tore** (wann, 1./2. Halbzeit, was nach einem Tor passiert, wie Tore entstehen), **Spielverlauf**, **Spieler & Wechsel** (mit wem in der Startelf es besser läuft, Jokertore, Karten), **Liveticker**. Jede Karte endet mit „Für Training/Aufstellung“. | 2 Min. |
| **Im Training** | „Kader & Spieler“ → Reiter **Training & Anwesenheit** → Karte „Training erfassen“: Tag wählen, Anwesende antippen. Wer abgemeldet ist, kann auch eingetragen werden: oben bei „Antippen bedeutet“ z. B. „Entschuldigt“ oder „Verletzt“ wählen, dann den Spieler antippen. Verletzte, Kranke oder länger Abwesende trägst du unter **Ausfälle** ein (nächste Zeile). | 1 Min. |
| **Ausfälle** | „Kader & Spieler“ → Reiter **Spieler** → Karte **„Ausfälle auf einen Blick“** → **„Ausfall eintragen“**: Spieler suchen, Grund wählen (verletzt, krank, angeschlagen, gesperrt, Urlaub / kurz weg oder **dauerhaft abwesend**), „Seit“ und – wenn bekannt – „Voraussichtlich zurück am“ (Schnellknöpfe „+ 2 Wochen“ usw.; bei dauerhaft Abwesenden leer lassen). Die Karte zeigt alle Ausfälle nach Grund, wie lange schon und bis wann, und ob der Spieler beim nächsten Spiel fehlt. „✓ Wieder fit“ meldet ihn zurück. Ist das Rückkehrdatum vorbei, fragt das Dashboard nach. Auf der **Übersicht** stehen die Ausfälle im Kasten „Nächstes Spiel“. Gelbsperren erkennt das Dashboard selbst. | 1 Min. |
| **Trainings-Übersicht** | Gleicher Reiter, ganz oben: wie viele Trainings es gab, Ø Spieler pro Training, wer am öftesten da war. Darunter die Rangliste „Wer war am öftesten im Training?“, Spieler pro Training mit Monatsübersicht und die **Trainingsliste** (wie eine Excel-Liste: ● = da, E/V/K/U = abgemeldet). Zeitraum oben umschalten (ganze Saison, Herbst, Frühjahr, letzte 10). Ein Datum in der Liste antippen = diesen Tag bearbeiten. „Für Excel herunterladen“ speichert die Liste als Datei, die sich in Excel öffnet. | 2 Min. |
| **Training aus Excel übernehmen** | Gleicher Reiter → Karte **„Aus Excel übernehmen“**: „Excel-Datei auswählen“ (.xlsx oder .csv) oder in Excel die Liste markieren, Strg + C, ins Feld klicken, Strg + V. Das Dashboard erkennt die Liste selbst (Spieler untereinander und Trainingstage nebeneinander ist am einfachsten; mehrere Blätter gehen auch). In der Vorschau prüfen: 1. was die Zeichen bedeuten (x = da, E = entschuldigt …), 2. welcher Name zu welchem Spieler gehört (gelb = bitte prüfen), 3. welche Tage übernommen werden. Tage, die schon erfasst sind, werden standardmäßig **ergänzt** (nichts geht verloren). Danach „Übernehmen“. Falsch übernommen? Gleich danach „Rückgängig machen“. Eine fertige Vorlage gibt es über „Vorlage für Excel herunterladen“. | 3 Min. |
| **Vor dem Spiel** | „Gegneranalyse“ zeigt automatisch den nächsten Gegner, aufgeteilt in Reiter: **Überblick** („Kurz gesagt“: Vorsicht – darin ist der Gegner stark / Chancen für uns; „Wir gegen sie“: beide Teams Wert für Wert nebeneinander, ▲ = besser), **Spieler & Aufstellung** (Torschützen, Stammspieler, wahrscheinliche Startelf, Spielminuten, „Wie wichtig ist wer?“), **Ergebnisse** (direkter Vergleich, gegen wen der Gegner punktet, **gemeinsame Gegner**), **Matchplan** (Notizen zu den Spielphasen). „Steckbrief“ → drucken oder als Bild in die Mannschafts-WhatsApp. | 10 Min. |
| **Gegner-Aufstellung** | Gegneranalyse → Spieler & Aufstellung → ganz unten „Spielberichte des Gegners“ → „Bericht öffnen“ → Lesezeichen. Ab etwa 3 Berichten sieht man, wie oft der Gegner mit derselben Startelf spielt, wer neu dazukam und wer die meisten Minuten hat. | je 20 Sek. |
| **Aufstellung** | „Kader & Spieler“ → Reiter **Aufstellung**: System wählen, Spieler auf die Positionen tippen. Ausfälle sind markiert: **graues Trikot mit rotem Ring = fehlt** beim nächsten Spiel, **gelber Ring = fraglich** (angeschlagen oder kommt bis dahin zurück), das kleine Zeichen zeigt den Grund (+ verletzt, K krank, – dauerhaft weg …). In der Spielerauswahl stehen sie ganz unten. Das Dashboard warnt außerdem bei Spielern, die selten im Training waren. Auch die Druckansicht markiert sie. „Als Text“ für die Gruppe. | 5 Min. |
| **Tabellenverlauf** | „Liga-Vergleich“ → Reiter **Tabellenverlauf** (oder auf der Übersicht „Tabellenverlauf ansehen“): Platz von Erl nach jedem Spieltag, zum Vergleich ein zweites Team (am Anfang der nächste Gegner). Einen Spieltag antippen oder mit ‹ › blättern → die ganze Tabelle von damals mit den Spielen dieses Spieltags. Darunter Erl Spieltag für Spieltag mit Abstand zu den Abstiegsplätzen. | 1 Min. |
| **Spielplanung drucken** | Bei der Aufstellung „Druckansicht“ → eine A4-Seite mit Aufstellung auf dem Spielfeld, Ersatzbank, Ausfällen, Aufgaben (Kapitän, Elfmeter, Ecken …), Matchplan und dem Wichtigsten zum Gegner. „Drucken / als PDF“ → im Druckfenster „Als PDF speichern“ wählen, um sie per WhatsApp zu schicken. Leere Positionen bleiben zum Handschreiben frei. | 1 Min. |

**Reiter:** Die großen Seiten (Eigene Mannschaft, Kader & Spieler, Gegneranalyse, Liga-Vergleich) sind oben in Reiter aufgeteilt. Das Dashboard merkt sich den zuletzt offenen Reiter.

**Spielminuten:** Der ÖFB-Kader zählt nur Einsätze, keine Minuten. Minuten gibt es nur aus Spielberichten (Lesezeichen). Ohne Bericht zählt das Dashboard Startelf- und Bankeinsätze aus „Wer war dabei?“.

**Farben:** Grün = Sieg / in Führung, Grau = Unentschieden, Rot = Niederlage / Rückstand. Blau = eigene Tore.

**Gelbsperren:** Das Dashboard rechnet nach ÖFB-Regel und warnt rechtzeitig, wer „1 vor Sperre“ steht. Die Regeln lassen sich in den Einstellungen anpassen. Im Zweifel gilt der offizielle Bescheid.

---

## Teil C – Wenn etwas nicht klappt

**„Daten werden geladen …“ bleibt stehen (am PC).** Die Datei `index.html` wurde per Doppelklick geöffnet. Das blockiert der Browser. Stattdessen im Ordner `svg-erl-dashboard` die Datei **„Dashboard starten.cmd“** doppelklicken. Das Dashboard öffnet sich dann unter `http://localhost:8765`. Das schwarze Fenster offen lassen, solange das Dashboard benutzt wird. Am Handy gilt immer die Adresse von GitHub Pages.

**Oben erscheint ein Hinweisband („Der letzte automatische Abruf … ist fehlgeschlagen“ oder „Die Daten sind älter als …“).**
Das Dashboard zeigt dann die letzten guten Daten. Im Repository auf „Actions“ klicken und den roten Lauf öffnen. Die letzte Zeile sagt meist, was los ist:

- ~~*„Keine Tabelle gefunden – stimmen Saison und Mannschaft?“* → `config.json` prüfen (Schritt 7).~~ (veraltet, 2026-12-11: Diese Meldung gibt es nicht mehr. Fehlt die Tabelle, rechnet das Dashboard sie selbst aus.)
- *„Weder Tabelle noch Spielplan gefunden – stimmen Saison und Mannschaft?“* → `config.json` prüfen (Schritt 7).
- *„Die OEFB-Seite schickt den Spielplan derzeit leer …“* → Die ÖFB-Seite schickt manche Daten zeitweise leer (seit Dezember 2026). Einfach später noch einmal „Jetzt aktualisieren“ drücken.
- **Gelbes Band „Einsätze, Tore und Karten der Spieler sind vom …“** → Der Kader kam beim Abruf leer, nach dem letzten Spiel fehlen die Zahlen noch. Später „Jetzt aktualisieren“ drücken. Bis dahin Gelbsperren selbst im Blick behalten.
- **Bei der Tabelle steht „Selbst aus den Ergebnissen berechnet“** → kein Fehler. Die ÖFB-Seite hat die Tabelle leer geschickt, das Dashboard hat sie aus den Ergebnissen gerechnet. Reihenfolge wie beim ÖFB: Punkte, direkter Vergleich, Tordifferenz, Tore.
- *„Bot-Schutz der OEFB-Seite statt Inhalt“* → Die ÖFB-Seite lässt den GitHub-Server gerade nicht zu. Meist ist das nach ein paar Stunden von selbst vorbei. Bleibt es tagelang so, bitte Tobi Bescheid geben: Dann muss der Abruf von einem eigenen Rechner aus laufen. Das Programm ist dafür vorbereitet (`python abruf/abruf.py`).
- *Zeitüberschreitung / Netzwerkfehler* → einfach den nächsten Lauf abwarten.

**GitHub schickt E-Mails „Run failed“.** Ein einzelner Fehlschlag ist harmlos, der nächste Lauf versucht es erneut. Nur wenn es über einen Tag so bleibt, nachsehen (siehe oben).

**„Scheduled workflow disabled“ / es kommen keine neuen Daten mehr.**
GitHub schaltet Zeitpläne ab, wenn sich 60 Tage lang nichts im Repository tut. Das sollte nicht passieren, weil der tägliche Abruf jedes Mal speichert. Falls doch: Actions → „Daten aktualisieren“ → „**Enable workflow**“.

**„Token ungültig oder abgelaufen (401)“ / „keine Berechtigung (403)“.**
~~Schlüssel abgelaufen oder ohne die richtigen Rechte erstellt. Neuen Schlüssel nach Schritt 6 b erstellen und in den Einstellungen eintragen.~~ (veraltet, 2026-12-15)
Beim **Abruf-Schlüssel**: neuen nach Schritt 6 erstellen und in Einstellungen → „Abruf auf GitHub“ eintragen. Beim **Team-Schlüssel** (Meldung „Der Team-Schlüssel ist abgelaufen oder wurde gelöscht“): Teil T7.

**Der Liveticker kommt nicht an** (Seite „Spielberichte“ zeigt „ohne Ticker“, obwohl auf der ÖFB-Seite einer steht). Das echte Ticker-Format des ÖFB konnte vorab nicht getestet werden. Direkt nach dem Lesezeichen auf „Spielberichte“ → Karte „Liveticker“ → „Rohdaten des letzten Berichts speichern“ und die Datei Tobi geben. Dann lässt sich das Einlesen anpassen.

**Am Handy fehlen Eingaben vom Laptop.**
~~Schritt 6 wurde auf einem der Geräte nicht gemacht. Einstellungen → „Laptop und Handy abgleichen“ → Status prüfen.~~ (veraltet, 2026-12-15)
Auf einem der Geräte wurde der Einladungslink noch nicht geöffnet. Einstellungen → „Trainer-Team“: Dort muss „✓ Verbunden“ stehen. Sonst den Link (Teil T4) auf diesem Gerät öffnen.

**„Abgleich fehlgeschlagen: Das Team-Repository ist ÖFFENTLICH“.**
Jemand hat `svg-erl-notizen` auf GitHub öffentlich gestellt. Das Dashboard lädt dann nichts mehr hoch. Repository → „Settings“ → ganz unten „Change visibility“ → „Private“. Danach gleicht es von selbst wieder ab.

**Der Einladungslink öffnet nur die normale Übersicht.**
Der Link wurde unvollständig kopiert (WhatsApp schneidet manchmal ab). Einstellungen → „Mit Einladung beitreten“ → den Code (beginnt mit `SVGERL1.`) einfügen. Den Code gibt es beim Einladen über „Nur den Code kopieren“.

**Ich habe Angst, dass Eingaben verloren gehen.**

- Einstellungen → „**Sicherung herunterladen**“ legt eine Datei mit allen Eingaben ab.
- Beim Einspielen wird zusammengeführt, es wird nichts überschrieben.
- Mit Schritt 6 liegt ohnehin alles zusätzlich im privaten Repository.

**Ein Spiel taucht doppelt auf oder ein Ergebnis fehlt.**
Doppelt kann ein Spiel nicht auftauchen: Jedes ÖFB-Spiel hat eine eindeutige Nummer, und das Dashboard zählt es nur einmal. Fehlt ein Ergebnis, ist es beim ÖFB noch nicht eingetragen. An Spieltagen schaut das Programm stündlich nach.

**Spielbericht-Lesezeichen „tut nichts“.**

- Das Dashboard sollte in einem anderen Tab offen sein.
- Wenn nicht: Das Lesezeichen kopiert die Daten in die Zwischenablage. Dann im Dashboard unter „Spiel erfassen“ → „Bericht über die Zwischenablage einfügen“.

---

## Datenschutz und Fairness

- **Öffentliches Repository (`svg-erl-dashboard`):** nur Daten, die ohnehin öffentlich auf vereine.oefb.at stehen. Die Webseite ist für Suchmaschinen gesperrt („noindex“). Teile die Adresse trotzdem nur mit Leuten, die sie brauchen.
- **Deine Eingaben** (Notizen, Verletzungen, Matchplan): nur im Browser deiner Geräte und, falls eingerichtet, im **privaten** Repository `svg-erl-notizen`. Mit dem Trainer-Team sehen sie alle eingeladenen Trainer – deshalb bei Ausfällen **keine Diagnosen**.
- **Schlüssel** stehen nur im Browser des jeweiligen Geräts, nie im öffentlichen Repository. Der Team-Schlüssel darf nur das private Notiz-Repository ändern, nicht die Webseite.
- **Der Abruf ist höflich:**
  - höchstens stündlich,
  - Pausen zwischen den Anfragen,
  - ehrliche Kennung,
  - Spielberichte werden wegen des Bot-Schutzes nie automatisch geholt.
- **Ligaportal** erlaubt kein automatisches Auslesen und wird deshalb nur verlinkt.
- Nur für den privaten Gebrauch als Trainer. Bitte die Auswertungen nicht öffentlich weiterverbreiten.
