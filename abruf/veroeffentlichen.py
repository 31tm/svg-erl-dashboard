"""Neue Version des Dashboards auf GitHub veroeffentlichen.

Gestartet von "Neue Version veroeffentlichen.cmd". Ablauf:
1. Beim ersten Mal: nach der Adresse des GitHub-Speichers fragen und eine Arbeitskopie anlegen
   (im Benutzerordner unter .svg-erl-veroeffentlichen, NICHT im Dashboard-Ordner).
2. Die Arbeitskopie auf den Stand von GitHub bringen (dort schreibt der automatische Abruf data/data.json).
3. Nur die Programmdateien hineinkopieren. Nie dabei: sicherung/ (private Notizen),
   data/ und config.json (pflegt GitHub selbst; nur beim allerersten Mal werden sie mitgeschickt).
4. version.json und den Cache-Namen in sw.js erneuern -> alle Geraete laden die neue Version von selbst.
5. Hochladen (git commit + push). Die Anmeldung bei GitHub macht beim ersten Mal ein Browserfenster.
"""
import datetime
import json
import os
import re
import shutil
import subprocess
import sys

QUELLE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KOPIE = os.path.join(os.path.expanduser("~"), ".svg-erl-veroeffentlichen")

# Ordner/Dateien, die nie aus dem Dashboard-Ordner hochgeladen werden
NIE = {"sicherung", ".git", "__pycache__", ".claude"}
NIE_ENDUNG = (".tmp", ".pyc", ".bak")
NIE_ORDNER_MUSTER = re.compile(r"^alt-bis-")  # alte Icons usw.
# Pflegt GitHub selbst (nur beim ersten Hochladen mitschicken, wenn sie dort noch fehlen)
VON_GITHUB = {"data", "config.json"}
PFLICHT = ["index.html", "sw.js", "js/app.js", "manifest.webmanifest"]


def git(*args, pruefen=True, leise=False):
    r = subprocess.run(["git", "-c", "core.quotepath=false", "-C", KOPIE, *args], capture_output=True, text=True, encoding="utf-8", errors="replace")
    if pruefen and r.returncode != 0:
        raise Fehler("git " + " ".join(args) + " ging nicht:\n" + (r.stderr or r.stdout).strip())
    if not leise and r.stdout.strip() and args[0] not in ("status", "rev-parse", "config", "ls-files", "diff"):
        print(r.stdout.strip())
    return r


class Fehler(Exception):
    pass


def frage(text):
    try:
        return input(text).strip()
    except EOFError:
        return ""


def programmdateien():
    """Alle Dateien im Dashboard-Ordner, die zur Webseite gehoeren (relativ, mit /)."""
    liste = []
    for wurzel, ordner, dateien in os.walk(QUELLE):
        rel_wurzel = os.path.relpath(wurzel, QUELLE).replace("\\", "/")
        rel_wurzel = "" if rel_wurzel == "." else rel_wurzel + "/"
        ordner[:] = [o for o in ordner if o not in NIE and not NIE_ORDNER_MUSTER.match(o) and not (rel_wurzel == "" and o in VON_GITHUB)]
        for d in dateien:
            if d.endswith(NIE_ENDUNG) or (rel_wurzel == "" and d in VON_GITHUB):
                continue
            liste.append(rel_wurzel + d)
    return sorted(liste)


def arbeitskopie_holen():
    if os.path.isdir(os.path.join(KOPIE, ".git")):
        url = git("remote", "get-url", "origin").stdout.strip()
        print("Ziel:", url)
        return
    print("Erstes Mal: Wohin soll das Dashboard?")
    print("Adresse deines GitHub-Speichers, z. B.  https://github.com/DEINNAME/svg-erl-dashboard")
    url = frage("Adresse: ").rstrip("/")
    if url.endswith(".git"):
        url = url[:-4]
    m = re.match(r"^https://github\.com/([A-Za-z0-9-]+)/([A-Za-z0-9._-]+)$", url)
    if not m:
        raise Fehler("Das sieht nicht nach einer GitHub-Adresse aus (https://github.com/NAME/svg-erl-dashboard).")
    if m.group(2) == "svg-erl-notizen":
        raise Fehler("Das ist der private Team-Speicher. Hier gehoert der oeffentliche Speicher svg-erl-dashboard hin.")
    if os.path.exists(KOPIE):
        shutil.rmtree(KOPIE)
    print("Lege Arbeitskopie an (beim ersten Mal fragt GitHub evtl. im Browser nach deiner Anmeldung) ...")
    r = subprocess.run(["git", "clone", url + ".git", KOPIE], text=True)
    if r.returncode != 0:
        raise Fehler("Herunterladen von GitHub ging nicht. Stimmt die Adresse? Bist du angemeldet?")
    # Name fuer die Eintraege im Verlauf (keine private E-Mail: GitHubs Platzhalter-Adresse)
    if not git("config", "user.email", pruefen=False).stdout.strip():
        git("config", "user.name", "SVG Erl Dashboard")
        git("config", "user.email", m.group(1) + "@users.noreply.github.com")


def zweig():
    r = git("rev-parse", "--abbrev-ref", "HEAD", pruefen=False)
    if r.returncode != 0 or r.stdout.strip() == "HEAD":
        git("symbolic-ref", "HEAD", "refs/heads/main")  # noch leerer Speicher
        return "main", True
    return r.stdout.strip(), False


def main():
    for p in PFLICHT:
        if not os.path.isfile(os.path.join(QUELLE, p)):
            raise Fehler("Im Dashboard-Ordner fehlt " + p + " - falscher Ordner?")
    if shutil.which("git") is None:
        raise Fehler("Git ist nicht installiert (https://git-scm.com).")

    arbeitskopie_holen()
    name, leer = zweig()
    if not leer:
        print("Hole den aktuellen Stand von GitHub ...")
        git("fetch", "origin")
        git("reset", "--hard", "origin/" + name)  # Arbeitskopie = GitHub (hier wird nie direkt gearbeitet)

    dateien = programmdateien()
    # Beim allerersten Mal auch Daten und Einstellungen mitschicken
    for extra in ("config.json", "data/data.json"):
        if not os.path.exists(os.path.join(KOPIE, extra)) and os.path.exists(os.path.join(QUELLE, extra)):
            dateien.append(extra)

    # Dateien, die es im Dashboard-Ordner nicht mehr gibt, auch auf GitHub entfernen
    vorhanden = [z for z in git("ls-files", "-z", leise=True).stdout.split("\0") if z]
    weg = [z for z in vorhanden if z not in dateien and z.split("/")[0] not in VON_GITHUB]
    if weg:
        print("Diese", len(weg), "Datei(en) gibt es im Dashboard-Ordner nicht mehr und wuerden auf GitHub geloescht:")
        for z in weg[:20]:
            print("  -", z)
        if frage("Wirklich loeschen? (j/n): ").lower() != "j":
            weg = []

    for rel in dateien:
        ziel = os.path.join(KOPIE, rel)
        os.makedirs(os.path.dirname(ziel), exist_ok=True)
        shutil.copy2(os.path.join(QUELLE, rel), ziel)
    for rel in weg:
        git("rm", "-q", "--", rel)

    git("add", "-A")
    if not git("status", "--porcelain", leise=True).stdout.strip():
        print("\nKeine Aenderungen - auf GitHub ist schon die neueste Version.")
        return

    print("\nGeaendert:")
    print(git("status", "--short", leise=True).stdout.rstrip())
    neu = frage("\nWas ist neu? (kurz, fuer den Hinweis auf den Geraeten - Enter = nichts): ")[:140]

    # Versionsnummer + Cache-Name in sw.js erneuern (im Dashboard-Ordner UND in der Kopie)
    jetzt = datetime.datetime.now()
    version = jetzt.strftime("%Y-%m-%d-%H%M%S")
    vdaten = {
        "_hinweis": "Wird von 'Neue Version veroeffentlichen.cmd' automatisch geschrieben. Das Dashboard laedt neu, wenn sich 'version' aendert.",
        "version": version,
        "neu": neu,
    }
    for ordner in (QUELLE, KOPIE):
        with open(os.path.join(ordner, "version.json"), "w", encoding="utf-8", newline="\n") as f:
            json.dump(vdaten, f, ensure_ascii=False, indent=2)
            f.write("\n")
        sw = os.path.join(ordner, "sw.js")
        with open(sw, encoding="utf-8") as f:
            inhalt = f.read()
        inhalt2 = re.sub(r"const CACHE = '[^']*';", "const CACHE = 'svgerl-%s';" % version, inhalt, count=1)
        with open(sw, "w", encoding="utf-8", newline="") as f:
            f.write(inhalt2)

    git("add", "-A")
    git("commit", "-q", "-m", "Neue Version " + version + ((": " + neu) if neu else ""))
    print("Lade hoch ...")
    for versuch in range(3):
        r = git("push", "-u", "origin", "HEAD:" + name, pruefen=False)
        if r.returncode == 0:
            break
        # Inzwischen hat der automatische Abruf neue Daten gespeichert -> erst holen, dann nochmal
        if versuch < 2 and not leer:
            git("pull", "--rebase", "origin", name, pruefen=False)
            continue
        raise Fehler("Hochladen ging nicht:\n" + (r.stderr or r.stdout).strip()
                     + "\n\nOft hilft: im Browser bei github.com anmelden und nochmal starten.")
    print("\nFertig! Version", version, "ist hochgeladen.")
    print("In 1-2 Minuten ist sie online. Jedes Geraet holt sie sich beim naechsten Oeffnen von selbst.")
    if leer:
        print("\nErstes Hochladen: Jetzt in der ANLEITUNG mit Teil A, Schritt 2 weitermachen.")


if __name__ == "__main__":
    try:
        main()
    except Fehler as e:
        print("\nFEHLER:", e)
        sys.exit(1)
    except KeyboardInterrupt:
        print("\nAbgebrochen.")
        sys.exit(1)
