#!/usr/bin/env python3
"""
Lokaler Betrieb des SVG-Erl-Trainer-Dashboards am eigenen PC (statt GitHub).

- liefert das Dashboard unter http://localhost:8765 aus (nur von diesem PC erreichbar)
- holt die OEFB-Daten wie auf GitHub: beim Start und dann stuendlich im Modus "auto"
  (abruf.py entscheidet selbst: taeglicher Vollabruf ab 5 Uhr, an Spieltagen stuendlich)
- der Knopf "Jetzt aktualisieren" im Dashboard startet einen Vollabruf
- sichert alle Eingaben und Spielberichte zusaetzlich als Datei in sicherung/

Start: Doppelklick auf "Dashboard starten.cmd" oder  py abruf/lokal.py
Nur Python-Standardbibliothek.
"""
import json
import os
import socket
import subprocess
import sys
import threading
import time
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

HIER = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HIER)
ABRUF = os.path.join(HIER, "abruf.py")
SICHERUNG_ORDNER = os.path.join(REPO, "sicherung")
SICHERUNG_DATEI = os.path.join(SICHERUNG_ORDNER, "svg-erl-sicherung.json")
def _port():
    if "--port" in sys.argv:
        return int(sys.argv[sys.argv.index("--port") + 1])
    return int(os.environ.get("SVGERL_PORT") or 8765)


PORT = _port()
AUTO_ALLE_SEK = 3600          # stuendlich nachsehen (wie der Zeitplan auf GitHub)
MIN_ABSTAND_SEK = 5 * 60      # Knopf: hoechstens alle 5 Minuten ein Vollabruf (hoeflich zum OEFB)
MAX_SICHERUNG = 20 * 1024 * 1024
KENNUNG = "X-SVG-Erl"         # eigener Header: fremde Webseiten koennen die Schnittstelle so nicht ausloesen

zustand = {"laeuft": False, "modus": None, "start": None, "ende": None, "code": None, "zeilen": []}
sperre = threading.Lock()


def log(text):
    print(f"[{datetime.now():%H:%M:%S}] {text}", flush=True)


def abruf_starten(modus):
    """Startet abruf.py im Hintergrund. modus: 'auto' oder 'voll'. False, wenn schon einer laeuft."""
    with sperre:
        if zustand["laeuft"]:
            return False
        zustand.update(laeuft=True, modus=modus, start=time.time(), ende=None, code=None, zeilen=[])

    def lauf():
        args = [sys.executable, "-u", ABRUF] + (["--voll"] if modus == "voll" else [])
        log(f"Datenabruf gestartet ({'voll' if modus == 'voll' else 'automatisch'}) …")
        code = None
        try:
            p = subprocess.Popen(args, cwd=REPO, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                 text=True, encoding="utf-8", errors="replace")
            for zeile in p.stdout:
                zeile = zeile.rstrip()
                if zeile:
                    zustand["zeilen"] = (zustand["zeilen"] + [zeile])[-30:]
                    print("   " + zeile, flush=True)
            code = p.wait()
        except Exception as e:  # z. B. Python-Fehler beim Start
            zustand["zeilen"] = (zustand["zeilen"] + [f"FEHLER: {e}"])[-30:]
            code = -1
        with sperre:
            zustand.update(laeuft=False, ende=time.time(), code=code)
        log("Datenabruf fertig." if code == 0 else f"Datenabruf mit Fehler beendet (Code {code}).")

    threading.Thread(target=lauf, daemon=True).start()
    return True


def zeitplan():
    """Beim Start und dann stuendlich: abruf.py im Auto-Modus (macht nur etwas, wenn es noetig ist)."""
    while True:
        abruf_starten("auto")
        time.sleep(AUTO_ALLE_SEK)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=REPO, **k)

    def end_headers(self):
        # nie aus dem Browser-Zwischenspeicher: Aenderungen sind sofort sichtbar
        self.send_header("Cache-Control", "no-cache")
        # Schutz: nicht in fremde Seiten einbetten, Dateityp nicht raten lassen
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        super().end_headers()

    # ---- Schutz vor fremden Webseiten ("DNS-Rebinding"): nur Anfragen an localhost/127.0.0.1 annehmen.
    # Eine boese Seite koennte sonst ihren eigenen Namen auf 127.0.0.1 umbiegen und die Sicherung lesen.
    def _host_ok(self):
        host = (self.headers.get("Host") or "").strip().lower()
        return host in {f"localhost:{PORT}", f"127.0.0.1:{PORT}", f"[::1]:{PORT}"}

    def _origin_ok(self):
        origin = (self.headers.get("Origin") or "").strip().lower()
        return not origin or origin in {f"http://localhost:{PORT}", f"http://127.0.0.1:{PORT}", f"http://[::1]:{PORT}"}

    def _gesperrt(self, pfad_url):
        """Private Ordner (sicherung, abruf) nie ausliefern - geprueft am echten Dateipfad,
        damit auch /Sicherung/, //sicherung/ oder %73icherung nicht durchrutschen (Windows kennt keine Gross/Klein-Unterschiede)."""
        echt = os.path.normcase(os.path.realpath(self.translate_path(pfad_url)))
        for ordner in (SICHERUNG_ORDNER, HIER, os.path.join(REPO, ".git")):
            o = os.path.normcase(os.path.realpath(ordner))
            if echt == o or echt.startswith(o + os.sep):
                return True
        return False

    def list_directory(self, path):  # keine Ordner-Listen (zeigt sonst z. B. den Ordner "sicherung")
        self.send_error(404, "nicht gefunden")
        return None

    def log_message(self, *a):  # keine Zeile pro Datei im Fenster
        pass

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _erlaubt(self):
        # nur Anfragen vom Dashboard selbst (eigener Header erzwingt bei fremden Seiten eine CORS-Pruefung,
        # die dieser Server nie beantwortet)
        return self.headers.get(KENNUNG) == "1"

    def do_HEAD(self):
        if not self._host_ok() or self._gesperrt(self.path):
            self.send_error(404, "nicht gefunden")
            return
        return super().do_HEAD()

    def do_GET(self):
        if not self._host_ok():
            return self._json(403, {"fehler": "Bitte das Dashboard ueber http://localhost:%d/ oeffnen." % PORT})
        pfad = self.path.split("?")[0]
        if pfad == "/__lokal/status":
            if not self._erlaubt():
                return self._json(403, {"fehler": "nicht erlaubt"})
            s = dict(zustand)
            s["lokal"] = True
            s["sicherung"] = os.path.getmtime(SICHERUNG_DATEI) if os.path.exists(SICHERUNG_DATEI) else None
            return self._json(200, s)
        if pfad == "/__lokal/sicherung":
            if not self._erlaubt():
                return self._json(403, {"fehler": "nicht erlaubt"})
            if not os.path.exists(SICHERUNG_DATEI):
                self.send_response(204)  # noch keine Sicherung
                self.end_headers()
                return
            with open(SICHERUNG_DATEI, "rb") as f:
                body = f.read()
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if pfad.startswith("/__lokal/") or self._gesperrt(self.path):
            return self._json(404, {"fehler": "nicht gefunden"})
        return super().do_GET()

    def do_POST(self):
        pfad = self.path.split("?")[0]
        if not self._host_ok() or not self._origin_ok() or not self._erlaubt():
            return self._json(403, {"fehler": "nicht erlaubt"})
        if pfad == "/__lokal/aktualisieren":
            ende = zustand.get("ende")
            if zustand["laeuft"]:
                return self._json(200, {"gestartet": False, "laeuft": True})
            if zustand.get("modus") == "voll" and ende and time.time() - ende < MIN_ABSTAND_SEK:
                return self._json(200, {"gestartet": False, "laeuft": False, "grund": "Die Daten wurden gerade erst geholt – in ein paar Minuten noch einmal versuchen."})
            return self._json(202, {"gestartet": abruf_starten("voll"), "laeuft": True})
        if pfad == "/__lokal/sicherung":
            laenge = int(self.headers.get("Content-Length") or 0)
            if not 0 < laenge <= MAX_SICHERUNG:
                return self._json(413, {"fehler": "Groesse ungueltig"})
            roh = self.rfile.read(laenge)
            try:
                j = json.loads(roh.decode("utf-8"))
                if j.get("app") != "svg-erl-dashboard":
                    raise ValueError("keine Dashboard-Sicherung")
            except ValueError as e:
                return self._json(400, {"fehler": str(e)})
            os.makedirs(SICHERUNG_ORDNER, exist_ok=True)
            tmp = SICHERUNG_DATEI + ".tmp"
            with open(tmp, "wb") as f:
                f.write(roh)
            os.replace(tmp, SICHERUNG_DATEI)
            # zusaetzlich eine Kopie pro Tag (die letzten Tage bleiben erhalten)
            tageskopie = os.path.join(SICHERUNG_ORDNER, f"svg-erl-sicherung-{datetime.now():%Y-%m-%d}.json")
            with open(tageskopie, "wb") as f:
                f.write(roh)
            return self._json(200, {"gespeichert": True})
        return self._json(404, {"fehler": "nicht gefunden"})


class Server(ThreadingHTTPServer):
    # Windows erlaubt sonst zwei Server auf demselben Port (dann antwortet mal der eine, mal der andere)
    allow_reuse_address = False
    daemon_threads = True

    def server_bind(self):
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def main():
    try:
        server = Server(("127.0.0.1", PORT), Handler)
    except OSError:
        print(f"Port {PORT} ist schon belegt – laeuft das Dashboard schon in einem anderen Fenster?")
        return 1
    print()
    print(f"  SVG Erl Trainer-Dashboard laeuft unter http://localhost:{PORT}/")
    print("  Dieses Fenster offen lassen. Zum Beenden einfach schliessen.")
    print("  Daten vom OEFB: beim Start und dann stuendlich automatisch (nur wenn noetig).")
    print(f"  Sicherung der Eingaben und Spielberichte: {SICHERUNG_DATEI}")
    print()
    threading.Thread(target=zeitplan, daemon=True).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
