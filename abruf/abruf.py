#!/usr/bin/env python3
"""
Abruf-Dienst fuer das SVG-Erl-Trainer-Dashboard.

Liest die frei zugaenglichen OEFB-Vereinsseiten (Tabelle, Spielplan, Kader)
aller Teams der Liga, zieht die eingebetteten JSON-Daten aus dem Quelltext
und schreibt alles in data/data.json. Das Dashboard liest nur diese Datei.

Nur Python-Standardbibliothek, damit es ohne Installation auf GitHub Actions laeuft.

Aufruf:
  python abruf/abruf.py              # automatisch: entscheidet selbst, ob etwas zu tun ist
  python abruf/abruf.py --voll       # alles neu laden (taeglich / Button "Jetzt aktualisieren")
  python abruf/abruf.py --schnell    # nur Tabelle + geaenderte Teams

Seit 11.12.2026 schickt der OEFB-Server Tabelle, Kader oder Spielplan zeitweise leer
(ein normaler Browser bekam sie zur selben Zeit). Das Programm gibt sich bewusst NICHT als
Browser aus, sondern kommt ohne diese Bloecke aus:
- Tabelle: wird aus den Ligaergebnissen der Spielplaene selbst berechnet (tabellen_berechnen,
  am 09.12.2026 gegen alle 5 OEFB-Tabellen geprueft: identisch).
- Kader: die Zahlen vom letzten erfolgreichen Abruf bleiben stehen (meta.kaderAlt), am Ende
  des Laufs und in den Spieltag-Runden wird nachgeholt.

Wichtig: Spielberichte (/Spielbericht/) sind auf oefb.at durch einen Bot-Schutz
gesichert. Dieser Dienst ruft sie bewusst NICHT ab. Details aus Spielberichten
uebernimmt der Trainer mit einem Klick im eigenen Browser (siehe Anleitung).
"""
import itertools
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone

BASIS = "https://vereine.oefb.at"
HIER = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HIER)
CONFIG_PFAD = os.path.join(REPO, "config.json")
DATEN_PFAD = os.path.join(REPO, "data", "data.json")
PAUSE_SEK = 2.5           # Pause zwischen zwei Anfragen (hoeflich bleiben)
FENSTER_START_H = 2       # Spieltag-Fenster: ab 2 h nach Anpfiff ...
FENSTER_ENDE_H = 30       # ... bis 30 h nach Anpfiff stuendlich nachsehen
VOLL_AB_STUNDE = 5        # taeglicher Vollabruf ab 5 Uhr Wiener Zeit
VOLL_NACH_H = 30          # Sicherheitsnetz: spaetestens nach 30 h wieder ein Vollabruf
ZEIT_OFFEN_STUNDE = 14    # Anstoss "00:00" heisst: Uhrzeit noch offen -> 14 Uhr annehmen


class Gesperrt(Exception):
    """Seite liefert Bot-Schutz statt Inhalt."""


class Leer(Exception):
    """Seite kommt, aber der Datenblock (Tabelle, Kader ...) ist leer."""


APP_FUER_TYP = {"TABELLE": "vhp3_tabelle", "KADER": "vhp3_kader", "SPIELPLAN_MANNSCHAFT": "vhp3_spielplan"}
LESBAR = {"TABELLE": "die Tabelle", "KADER": "den Kader", "SPIELPLAN_MANNSCHAFT": "den Spielplan"}


def jetzt_iso():
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def iso_zu_ts(iso):
    if not iso:
        return 0
    return datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp()


def _letzter_sonntag(jahr, monat):
    from calendar import monthrange
    tag = monthrange(jahr, monat)[1]
    while datetime(jahr, monat, tag).weekday() != 6:
        tag -= 1
    return tag


def wien_zeit(ts):
    """Lokale Zeit Wien (MEZ/MESZ) ohne tzdata - der Server laeuft in UTC."""
    utc = datetime.fromtimestamp(ts, timezone.utc)
    j = utc.year
    sommer_start = datetime(j, 3, _letzter_sonntag(j, 3), 1, tzinfo=timezone.utc)
    sommer_ende = datetime(j, 10, _letzter_sonntag(j, 10), 1, tzinfo=timezone.utc)
    offset = 2 if sommer_start <= utc < sommer_ende else 1
    return datetime.fromtimestamp(ts + offset * 3600, timezone.utc).replace(tzinfo=None)


# ---------------------------------------------------------------- Abruf

class Abrufer:
    def __init__(self, user_agent):
        self.ua = user_agent
        self.anzahl = 0
        self.letzte = 0.0

    def hole(self, pfad):
        url = pfad if pfad.startswith("http") else BASIS + pfad
        warte = PAUSE_SEK - (time.time() - self.letzte)
        if warte > 0:
            time.sleep(warte)
        fehler = None
        for versuch in range(3):
            try:
                req = urllib.request.Request(url, headers={
                    "User-Agent": self.ua,
                    "Accept": "text/html",
                    "Accept-Language": "de-AT,de;q=0.9",
                })
                with urllib.request.urlopen(req, timeout=30) as r:
                    html = r.read().decode("utf-8", errors="replace")
                self.anzahl += 1
                self.letzte = time.time()
                if "anubis" in html.lower() and "appPreloads" not in html:
                    raise Gesperrt(f"Bot-Schutz der OEFB-Seite statt Inhalt ({url}) - Abruf vom Server aus derzeit nicht moeglich")
                return html
            except Gesperrt:
                raise
            except urllib.error.HTTPError as e:
                fehler = e
                if e.code in (403, 404, 410):
                    break
            except Exception as e:  # Netzwerkfehler -> nochmal versuchen
                fehler = e
            time.sleep(3 * (versuch + 1))
        raise RuntimeError(f"Abruf fehlgeschlagen: {url} ({fehler})")


def preloads(html):
    """Alle SG.container.appPreloads['...'] = [...] Bloecke als Python-Objekte."""
    daten = []
    dec = json.JSONDecoder()
    for m in re.finditer(r"SG\.container\.appPreloads\['[^']+'\]\s*=\s*", html):
        try:
            obj, _ = dec.raw_decode(html, m.end())
            daten.append(obj)
        except ValueError:
            continue
    return daten


def finde_typ(html, typ):
    for obj in preloads(html):
        if isinstance(obj, list):
            for el in obj:
                if isinstance(el, dict) and el.get("type") == typ:
                    return el
    return None


def slug_aus_url(url):
    if not url:
        return None
    m = re.search(r"vereine\.oefb\.at/([^/?#]+)", url)
    return m.group(1) if m else None


def team_pfad(slug, saison, mannschaft, seite):
    return f"/{slug}/Mannschaften/Saison-{saison}/{mannschaft}/{seite}"


def block_leer(html, typ):
    """True, wenn die Seite den Baustein (z. B. die Tabelle) enthaelt, der Server die Daten
    dazu aber leer mitschickt: appPreloads['...']=[] statt der Daten."""
    app = APP_FUER_TYP.get(typ)
    for teil in html.split("SG.container.register(")[1:] if app else []:
        kopf, _, rest = teil.partition("SG.container.i18nPerApp[")
        if not rest.startswith(f"'{app}'"):
            continue
        refs = re.findall(r"appPreloads\['([^']+)'\]\[0\]", kopf)
        return bool(refs) and all(
            re.search(re.escape(f"appPreloads['{r}']=") + r"\[\s*(\[\s*\])?\s*\]\s*;", html) for r in refs)
    return False


def hole_typ(ab, pfad, typ, versuche=3):
    """Seite holen und Datenblock suchen; der Server liefert gelegentlich eine Seite
    ohne eingebettete Daten aus -> mit wachsender Pause erneut versuchen.
    Ist der Block auf der Seite vorhanden, aber leer, hilft Warten nicht: nach einem
    zweiten Versuch -> Leer."""
    info = ""
    leer = 0
    for i in range(versuche):
        html = ab.hole(pfad)
        el = finde_typ(html, typ)
        if el is not None:
            return el
        if block_leer(html, typ):
            leer += 1
            if leer >= 2 or i == versuche - 1:
                raise Leer(f"Die OEFB-Seite schickt {LESBAR.get(typ, typ)} derzeit leer an den Abruf "
                           f"(ein normaler Browser bekommt die Daten) [{pfad}]")
            time.sleep(5)
            continue
        titel = re.search(r"<title>(.*?)</title>", html, re.S)
        info = f"{len(html)} Zeichen, {html.count('appPreloads')} Datenbloecke, Titel: {titel.group(1).strip()[:60] if titel else '-'}"
        time.sleep(8 * (i + 1))
    raise RuntimeError(f"keine Daten ({typ}) nach {versuche} Versuchen [{info}]")


# ---------------------------------------------------------------- Parsen

def parse_tabellen(el):
    namen = {"NORMAL": "gesamt", "HEIM": "heim", "AUSWAERTS": "auswaerts",
             "HERBST": "herbst", "FRUEHJAHR": "fruehjahr"}
    out = {}
    for k, t in (el.get("tabellen") or {}).items():
        zeilen = []
        for e in t.get("eintraege") or []:
            zeilen.append({
                "rang": e.get("rang"),
                "team": slug_aus_url(e.get("homepageUrl")) or e.get("mannschaftBezeichnung"),
                "name": e.get("mannschaftBezeichnung"),
                "sp": e.get("spiele"), "s": e.get("siege"), "u": e.get("unentschieden"),
                "n": e.get("niederlagen"), "tore": e.get("toreErzielt"),
                "gegentore": e.get("toreErhalten"), "diff": e.get("tordifferenz"),
                "pkt": e.get("punkte"), "tendenz": e.get("tendenz"),
                "logo": e.get("mannschaftIcon"), "homepage": e.get("homepageUrl"),
            })
        out[namen.get(k, k.lower())] = zeilen
    return out


# ---------------------------------------------------------------- Tabelle selbst berechnen

def _tag(ms):
    """Kalendertag (Wien, grob UTC+1) als Zahl - fuer die Spieltag-Gruppen."""
    return int((ms / 1000 + 3600) // 86400)


def _runden(spiele):
    """Spiele an aufeinanderfolgenden Tagen bilden einen Spieltag; Gruppen unter 3 Spielen
    (Nachtragsspiele) zaehlen zum naechsten Spieltag - wie im Dashboard (Tabellenverlauf)."""
    gruppen = []
    for s in spiele:
        t = _tag(s["datum"])
        if gruppen and t - gruppen[-1]["bis"] <= 1:
            gruppen[-1]["spiele"].append(s)
            gruppen[-1]["bis"] = t
        else:
            gruppen.append({"spiele": [s], "bis": t})
    runden = []
    for i, g in enumerate(gruppen):
        if len(g["spiele"]) < 3 and i < len(gruppen) - 1:
            gruppen[i + 1]["spiele"][:0] = g["spiele"]
            continue
        runden.append(g["spiele"])
    return runden


def _stand(keys, spiele, nur=None):
    st = {k: {"team": k, "sp": 0, "s": 0, "u": 0, "n": 0, "tore": 0, "gegentore": 0, "pkt": 0} for k in keys}
    for s in spiele:
        a, b = s["tore"]
        for seite, eig, geg in (("heim", a, b), ("gast", b, a)):
            if nur and nur != seite:
                continue
            z = st.get(s[seite])
            if z is None:
                continue
            z["sp"] += 1
            z["tore"] += eig
            z["gegentore"] += geg
            if eig > geg:
                z["s"] += 1
                z["pkt"] += 3
            elif eig == geg:
                z["u"] += 1
                z["pkt"] += 1
            else:
                z["n"] += 1
    return st


def _sortiert(st, namen, spiele=(), alle=(), rest=None):
    """Reihung wie beim OEFB (am 09.12.2026 an allen 5 OEFB-Tabellen nachgeprueft): Punkte; bei
    Gleichstand der direkte Vergleich (Punkte, Tordifferenz, Tore aus ALLEN Saisonduellen der
    punktgleichen Teams) - aber nur, wenn sie sich in den Spielen dieser Tabelle schon getroffen
    haben; dann Tordifferenz, dann mehr Tore; danach rest (Platz in der Gesamttabelle) bzw. Name."""
    zeilen = [dict(z, diff=z["tore"] - z["gegentore"]) for z in st.values()]
    nach_pkt = {}
    for z in zeilen:
        nach_pkt.setdefault(z["pkt"], []).append(z["team"])
    dv = {}
    for gruppe in nach_pkt.values():
        if len(gruppe) < 2:
            continue
        if not any(x["heim"] in gruppe and x["gast"] in gruppe for x in spiele):
            continue
        unter = [x for x in alle if x["heim"] in gruppe and x["gast"] in gruppe]
        for k, z in _stand(gruppe, unter).items():
            dv[k] = (z["pkt"], z["tore"] - z["gegentore"], z["tore"])
    zeilen.sort(key=lambda z: (-z["pkt"], *[-v for v in dv.get(z["team"], (0, 0, 0))], -z["diff"], -z["tore"],
                               (rest or {}).get(z["team"], 0), namen.get(z["team"], z["team"]).lower()))
    for i, z in enumerate(zeilen):
        z["rang"] = i + 1
    return zeilen


def tabellen_berechnen(spiele, info, liga=None):
    """
    Tabellen (gesamt, heim, auswaerts, herbst, fruehjahr) aus den Ligaergebnissen.
    info: {team: {"name", "logo", "homepage"}} - alle Teams der Liga.
    Herbst = erstes Duell zweier Teams, Fruehjahr = zweites (Hin-/Rueckrunde, wie beim OEFB).
    Tendenz = Platz vor dem letzten Spieltag minus Platz jetzt.
    """
    keys = list(info)
    namen = {k: (v.get("name") or k) for k, v in info.items()}
    liga_spiele = sorted([s for s in spiele if s.get("art") == "Liga" and not s.get("abgesagt") and s.get("datum")
                          and s["heim"] in info and s["gast"] in info and (not liga or s.get("bewerb") == liga)],
                         key=lambda s: (s["datum"], s["id"]))
    halbzeit = {}
    duelle = {}
    for s in liga_spiele:
        paar = frozenset((s["heim"], s["gast"]))
        n = duelle.get(paar, 0)
        duelle[paar] = n + 1
        halbzeit[s["id"]] = "herbst" if n == 0 else "fruehjahr"
    gespielt = [s for s in liga_spiele if s.get("beendet") and s.get("tore")]
    arten = {
        "gesamt": (lambda s: True, None),
        "heim": (lambda s: True, "heim"),
        "auswaerts": (lambda s: True, "gast"),
        "herbst": (lambda s: halbzeit[s["id"]] == "herbst", None),
        "fruehjahr": (lambda s: halbzeit[s["id"]] == "fruehjahr", None),
    }
    out = {}
    rest = None
    for art, (filt, nur) in arten.items():
        auswahl = [s for s in gespielt if filt(s)]
        jetzt = _sortiert(_stand(keys, auswahl, nur), namen, auswahl, gespielt, rest)
        vorher = {}
        runden = _runden(auswahl) if art == "gesamt" else []
        if len(runden) > 1:
            ohne = [s for r in runden[:-1] for s in r]
            vorher = {z["team"]: z["rang"] for z in _sortiert(_stand(keys, ohne, nur), namen, ohne, ohne)}
        for z in jetzt:
            i = info[z["team"]]
            z.update({"name": i.get("name"), "logo": i.get("logo"), "homepage": i.get("homepage"),
                      "tendenz": (vorher[z["team"]] - z["rang"]) if z["team"] in vorher else 0})
        if art == "gesamt":
            rest = {z["team"]: z["rang"] for z in jetzt}
        out[art] = [{k: z[k] for k in ("rang", "team", "name", "sp", "s", "u", "n", "tore", "gegentore",
                                       "diff", "pkt", "tendenz", "logo", "homepage")} for z in jetzt]
    return out


def zahl(x):
    try:
        return int(str(x).strip())
    except (TypeError, ValueError):
        return None


def parse_ergebnis(s):
    """' (1:0)' -> HZ 1:0 ; ' i.E. (2:2, 0:2)' -> Elfmeterschiessen, regulär 2:2, HZ 0:2."""
    s = s or ""
    paare = [(int(a), int(b)) for a, b in re.findall(r"(\d+)\s*:\s*(\d+)", s)]
    info = {"halbzeit": None, "regulaer": None, "ie": "i.E." in s, "nv": "n.V." in s}
    if info["ie"] or info["nv"]:
        if len(paare) >= 2:
            info["regulaer"], info["halbzeit"] = paare[0], paare[1]
        elif paare:
            info["regulaer"] = paare[0]
    elif paare:
        info["halbzeit"] = paare[0]
    return info


def parse_minute(m):
    m = str(m or "").strip()
    r = re.match(r"^(\d+)(?:\s*\+\s*(\d+))?", m)
    if not r:
        return None
    return {"txt": m, "basis": int(r.group(1)), "nachspiel": int(r.group(2) or 0)}


def parse_spiel(s):
    url = s.get("spielUrl") or ""
    mid = re.search(r":s=(\d+)", url)
    if not mid:
        return None
    erg = parse_ergebnis(s.get("ergebnis"))
    heim_t, gast_t = zahl(s.get("heimTore")), zahl(s.get("gastTore"))
    beendet = bool(s.get("abgeschlossen")) and heim_t is not None and gast_t is not None
    tore = None
    elfer = None
    if beendet:
        if erg["ie"] and erg["regulaer"]:
            tore = list(erg["regulaer"])
            elfer = [heim_t - erg["regulaer"][0], gast_t - erg["regulaer"][1]]
        else:
            tore = [heim_t, gast_t]
    datum = s.get("datum")
    zeit_offen = False
    if datum:
        d = wien_zeit(datum / 1000)
        zeit_offen = d.hour == 0 and d.minute == 0
    ereignisse = []
    if beendet:
        for seite, feld in (("heim", "toreHeim"), ("gast", "toreGast")):
            for t in s.get(feld) or []:
                mi = parse_minute(t.get("minute"))
                if mi and str(t.get("minute")).strip().lower().startswith("i"):
                    continue  # Elfmeterschiessen nie als Tor zaehlen
                ereignisse.append({
                    "min": mi["txt"] if mi else None,
                    "basis": mi["basis"] if mi else None,
                    "nachspiel": mi["nachspiel"] if mi else 0,
                    "spieler": (t.get("spielerName") or "").strip(),
                    "gelistet": seite,   # bei welchem Team der OEFB-Spielplan das Tor fuehrt
                    "team": seite,       # wem das Tor zaehlt (nach Eigentor-Pruefung)
                    "eigentor": False,
                    "unsicher": False,
                })
    return {
        "id": mid.group(1),
        "datum": datum,
        "zeitOffen": zeit_offen,
        "art": s.get("art") or "",
        "bewerb": s.get("bewerbBezeichnung") or "",
        "heim": slug_aus_url(s.get("heimUrl")) or s.get("heimName"),
        "gast": slug_aus_url(s.get("gastUrl")) or s.get("gastName"),
        "heimName": s.get("heimName"),
        "gastName": s.get("gastName"),
        "heimLogo": s.get("heimLogo"),
        "gastLogo": s.get("gastLogo"),
        "beendet": beendet,
        "abgesagt": bool(s.get("abgesagt")),
        "tore": tore,
        "halbzeit": list(erg["halbzeit"]) if erg["halbzeit"] and beendet else None,
        "verlaengerung": erg["nv"],
        "elfmeterschiessen": elfer,
        "ereignisse": ereignisse,
        "ort": s.get("spielort"),
        "url": url,
        "letzterTicker": s.get("ticker") if beendet else None,
    }


def parse_kader(el):
    out = []
    for p in (el or {}).get("kader") or []:
        out.append({
            "name": (p.get("spielerName") or "").strip(),
            "nr": (p.get("rueckenNummer") or "").lstrip("0") or None,
            "pos": p.get("position") or "",
            "einsaetze": p.get("einsaetze") or 0,
            "tore": p.get("tore") or 0,
            "gelb": p.get("kartenGelb") or 0,
            "gelbrot": p.get("kartenGelbRot") or 0,
            "rot": p.get("kartenRot") or 0,
            "profil": p.get("spielerProfilUrl"),
        })
    return out


# ---------------------------------------------------------------- Eigentore

def erste_haelfte(e):
    return e["basis"] is not None and e["basis"] <= 45


def eigentore_aufloesen(spiele, teams, warnungen):
    """
    Der OEFB-Spielplan fuehrt ein Eigentor beim Team des Spielers, der es
    verursacht hat. Passt die Zahl der gelisteten Tore nicht zum Ergebnis,
    werden die Eigentore so bestimmt, dass (1) der Halbzeitstand stimmt und
    (2) moeglichst Spieler gewaehlt werden, die laut Kader weniger Tore haben
    als im Spielplan gelistet (Eigentore zaehlen im Kader nicht).
    """
    # gelistete Ligatore je (Team, Spieler)
    gelistet = {}
    for sp in spiele:
        if sp["art"] != "Liga" or not sp["beendet"]:
            continue
        for e in sp["ereignisse"]:
            key = (sp[e["gelistet"]], e["spieler"])
            gelistet[key] = gelistet.get(key, 0) + 1
    ueberschuss = {}
    for (team, name), n in gelistet.items():
        kader = {p["name"]: p for p in teams.get(team, {}).get("kader", [])}
        if name in kader:
            ueberschuss[(team, name)] = n - kader[name]["tore"]

    for sp in spiele:
        if not sp["beendet"] or not sp["tore"]:
            continue
        H, G = sp["tore"]
        hl = [e for e in sp["ereignisse"] if e["gelistet"] == "heim"]
        gl = [e for e in sp["ereignisse"] if e["gelistet"] == "gast"]
        dh, dg = len(hl) - H, len(gl) - G
        if dh == 0 and dg == 0:
            continue
        if dh > 0 and dg == -dh:
            kandidaten, k, nutzniesser = hl, dh, "gast"
        elif dg > 0 and dh == -dg:
            kandidaten, k, nutzniesser = gl, dg, "heim"
        else:
            # Tore fehlen im Spielplan (oder zu viele): fehlende als "unbekannt" ergaenzen
            for seite, fehlt in (("heim", H - len(hl)), ("gast", G - len(gl))):
                for _ in range(max(0, fehlt)):
                    sp["ereignisse"].append({"min": None, "basis": None, "nachspiel": 0,
                                             "spieler": "", "gelistet": seite, "team": seite,
                                             "eigentor": False, "unsicher": True})
            if dh > 0 or dg > 0:
                warnungen.append(f"Spiel {sp['id']}: mehr Torschuetzen gelistet als Tore gefallen")
            continue
        hz = sp.get("halbzeit")
        beste, beste_wert, gleichwertig = None, None, 0
        for kombi in itertools.combinations(range(len(kandidaten)), k):
            gewaehlt = [kandidaten[i] for i in kombi]
            ids = {id(e) for e in gewaehlt}
            if hz:
                def zaehlt_fuer(e):
                    return nutzniesser if id(e) in ids else e["gelistet"]
                h1 = sum(1 for e in sp["ereignisse"] if erste_haelfte(e) and zaehlt_fuer(e) == "heim")
                g1 = sum(1 for e in sp["ereignisse"] if erste_haelfte(e) and zaehlt_fuer(e) == "gast")
                if [h1, g1] != list(hz):
                    continue
            wert = sum(1 for e in gewaehlt
                       if ueberschuss.get((sp[e["gelistet"]], e["spieler"]), 0) > 0)
            if beste_wert is None or wert > beste_wert:
                beste, beste_wert, gleichwertig = gewaehlt, wert, 1
            elif wert == beste_wert:
                gleichwertig += 1
        if beste is None:
            beste = kandidaten[-k:]
            gleichwertig = 2
        for e in beste:
            e["team"] = nutzniesser
            e["eigentor"] = True
            e["unsicher"] = gleichwertig > 1
            key = (sp[e["gelistet"]], e["spieler"])
            if key in ueberschuss:
                ueberschuss[key] -= 1


# ---------------------------------------------------------------- Hauptablauf

def lade_json(pfad, standard):
    try:
        with open(pfad, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return standard


def vollabruf_faellig(alt):
    """Einmal pro Tag ab 5 Uhr (Wien) - oder wenn der letzte Vollabruf zu alt ist."""
    if not alt:
        return True
    letzte = iso_zu_ts(alt.get("meta", {}).get("letzteVollabfrage"))
    jetzt = time.time()
    if jetzt - letzte > VOLL_NACH_H * 3600:
        return True
    w_jetzt, w_letzte = wien_zeit(jetzt), wien_zeit(letzte)
    return w_jetzt.date() > w_letzte.date() and w_jetzt.hour >= VOLL_AB_STUNDE


def spiele_im_fenster(alt):
    """Ligaspiele, die vor 2-30 h angepfiffen wurden und noch kein Ergebnis haben."""
    jetzt = time.time()
    out = []
    for sp in alt.get("spiele", []):
        if sp.get("beendet") or sp.get("abgesagt") or not sp.get("datum"):
            continue
        start = sp["datum"] / 1000
        if sp.get("zeitOffen"):
            start += ZEIT_OFFEN_STUNDE * 3600
        if start + FENSTER_START_H * 3600 <= jetzt <= start + FENSTER_ENDE_H * 3600:
            out.append(sp)
    return out


def spieltag_fenster_aktiv(alt):
    return bool(spiele_im_fenster(alt))


def karten_historie(alt_team, neuer_kader, letztes_spiel, zeit):
    hist = dict((alt_team or {}).get("kartenHistorie") or {})
    alt_kader = {p["name"]: p for p in (alt_team or {}).get("kader") or []}
    for p in neuer_kader:
        eintraege = list(hist.get(p["name"]) or [])
        a = alt_kader.get(p["name"])
        neu = {"gelb": p["gelb"], "gelbrot": p["gelbrot"], "rot": p["rot"]}
        if not eintraege:
            eintraege.append({"t": zeit, "nachSpiel": None, "basis": True, **neu})
        elif a and (a["gelb"], a["gelbrot"], a["rot"]) != (p["gelb"], p["gelbrot"], p["rot"]):
            eintraege.append({"t": zeit, "nachSpiel": letztes_spiel, **neu})
        hist[p["name"]] = eintraege
    return hist


def main():
    args = sys.argv[1:]
    cfg = lade_json(CONFIG_PFAD, {})
    verein = cfg.get("verein", "SvgInnPackErl")
    saison = cfg.get("saison", "2026-27")
    mannschaft = cfg.get("mannschaft", "KM")
    ua = os.environ.get("ABRUF_USER_AGENT") or cfg.get("userAgent") or "SVG-Erl-Trainerdashboard/1.0"

    alt = lade_json(DATEN_PFAD, {})
    alt_meta = alt.get("meta") or {}
    gleiche_saison = (alt_meta.get("saison"), alt_meta.get("mannschaft"), alt_meta.get("verein")) == (saison, mannschaft, verein)
    if not gleiche_saison:
        alt = {}

    modus = "voll" if "--voll" in args else "schnell" if "--schnell" in args else "auto"
    if modus == "auto":
        if vollabruf_faellig(alt):
            modus = "voll"
        elif spieltag_fenster_aktiv(alt):
            modus = "schnell"
        else:
            print("Nichts zu tun (kein Spiel im Zeitfenster, Vollabruf noch aktuell).")
            return 0

    print(f"Modus: {modus} | {verein} {mannschaft} Saison {saison}")
    ab = Abrufer(ua)
    zeit = jetzt_iso()
    warnungen = []
    meta = dict(alt.get("meta") or {})
    meta.update({"verein": verein, "saison": saison, "mannschaft": mannschaft,
                 "teamKey": verein, "anzeigeName": cfg.get("anzeigeName"),
                 "letzterVersuch": zeit, "kurznamen": cfg.get("kurznamen", {})})

    try:
        # 1) Tabelle (5 Ansichten) -> Liste aller Teams. Kommt sie leer, wird sie am Ende
        #    aus den Ergebnissen berechnet; die Teams kommen dann aus der letzten Tabelle
        #    bzw. aus dem eigenen Spielplan.
        tabellen = None
        try:
            tab_el = hole_typ(ab, team_pfad(verein, saison, mannschaft, "Tabellen"), "TABELLE")
            tabellen = parse_tabellen(tab_el)
            meta["liga"] = tab_el.get("bezeichnung")
            meta["tabelleBerechnet"] = False
        except (Leer, RuntimeError) as e:
            meta["tabelleBerechnet"] = True
            warnungen.append(f"Tabelle aus den Spielergebnissen berechnet: {e}")
        basis = tabellen["gesamt"] if tabellen else ((alt.get("tabellen") or {}).get("gesamt") or [])
        liga_teams = [z["team"] for z in basis]

        alt_teams = alt.get("teams") or {}
        alt_spiele = {s["id"]: s for s in alt.get("spiele") or []}
        alt_gespielt = {z["team"]: z["sp"] for z in (alt.get("tabellen") or {}).get("gesamt", [])}

        teams = {}
        spiele = {}
        fehlgeschlagen = []
        kader_leer = []   # Teams, deren Kader diesmal leer kam (alte Zahlen bleiben)
        leer_folge = [0]  # leere Kader hintereinander: ab 3 nicht weiter anfragen
        plan_ok = [0]     # wie viele Spielplaene kamen diesmal wirklich (direkt) herein

        for zeile in basis:
            key = zeile["team"]
            teams[key] = dict(alt_teams.get(key) or {})
            teams[key].update({"name": zeile["name"], "logo": zeile["logo"],
                               "homepage": zeile["homepage"], "slug": slug_aus_url(zeile["homepage"])})

        # alte Spiele behalten (falls ein Team diesmal nicht neu geladen wird)
        for sid, sp in alt_spiele.items():
            spiele[sid] = sp

        def lade_team(key, nur_spiele=False, nachholen=False):
            slug = teams[key].get("slug")
            if not slug:
                warnungen.append(f"Keine Vereinsseite fuer {teams[key]['name']}")
                return
            if nachholen:
                return lade_kader(key, slug, nachholen=True)
            # a) Spielplan. Manche Vereinsseiten laden ihn erst im Browser nach (ueber eine
            #    Schnittstelle, die laut robots.txt fuer Programme gesperrt ist). Dann kommen die
            #    Spiele dieses Teams ueber die Spielplaene seiner Gegner herein.
            try:
                plan = hole_typ(ab, team_pfad(slug, saison, mannschaft, "Spiele"), "SPIELPLAN_MANNSCHAFT",
                                versuche=3 if key == verein else 2)
                for s in plan.get("spiele") or []:
                    sp = parse_spiel(s)
                    if not sp:
                        continue
                    ist_liga = sp["art"] == "Liga" and sp["bewerb"] == meta.get("liga")
                    if key == verein or ist_liga:
                        sp["eigenesSpiel"] = verein in (sp["heim"], sp["gast"])
                        alt_sp = spiele.get(sp["id"])
                        if alt_sp and alt_sp.get("beendet") and not sp["beendet"]:
                            continue  # nie ein bekanntes Ergebnis durch "offen" ersetzen
                        spiele[sp["id"]] = sp
                teams[key]["spielplanStand"] = zeit
                teams[key]["spielplanDirekt"] = True
                plan_ok[0] += 1
            except Exception as e:
                teams[key]["spielplanDirekt"] = False
                if key == verein:
                    raise
                warnungen.append(f"{teams[key]['name']}: Spielplan nicht direkt lesbar, Spiele kommen ueber die Gegner ({str(e)[:60]})")
            # b) Kader (Einsaetze, Tore, Karten)
            if not nur_spiele:
                lade_kader(key, slug)

        def lade_kader(key, slug, nachholen=False):
            if leer_folge[0] >= 3:
                if key not in kader_leer:
                    kader_leer.append(key)
                return
            try:
                kader = parse_kader(hole_typ(ab, team_pfad(slug, saison, mannschaft, "Kader/"), "KADER",
                                             versuche=1 if nachholen else 3))
                team_spiele = sorted([s for s in spiele.values()
                                      if s["beendet"] and key in (s["heim"], s["gast"])
                                      and s["art"] == "Liga"], key=lambda s: s["datum"] or 0)
                letztes = team_spiele[-1]["id"] if team_spiele else None
                teams[key]["kartenHistorie"] = karten_historie(alt_teams.get(key), kader, letztes, zeit)
                teams[key]["kader"] = kader
                teams[key]["kaderStand"] = zeit
                leer_folge[0] = 0
                if key in kader_leer:
                    kader_leer.remove(key)
            except Leer:
                leer_folge[0] += 1
                if key not in kader_leer:
                    kader_leer.append(key)
            except Exception as e:
                fehlgeschlagen.append(teams[key]["name"])
                warnungen.append(f"{teams[key]['name']}: Kader nicht lesbar ({e})")

        # eigenes Team immer zuerst und immer komplett
        if verein not in teams:
            teams[verein] = {"name": cfg.get("anzeigeName"), "slug": verein}
        try:
            lade_team(verein)
        except Leer as e:
            # Eigener Spielplan kam leer (seit 12.12.2026 beobachtet): nicht abbrechen, wenn die Teams der Liga
            # bekannt sind - die eigenen Spiele stehen auch in den Spielplaenen der Gegner. Ohne jede Teamliste
            # (erster Abruf und Tabelle ebenfalls leer) geht es nicht.
            if not basis:
                raise
            teams[verein]["spielplanDirekt"] = False
            warnungen.append(f"Eigener Spielplan kam leer vom OEFB-Server - die Spiele kommen diesmal ueber die Spielplaene der Gegner ({str(e)[:90]})")
            lade_kader(verein, teams[verein].get("slug") or verein)
        except Exception as e:
            if tabellen is None:
                raise RuntimeError(f"Weder Tabelle noch Spielplan gefunden - stimmen Saison und Mannschaft in config.json? ({e})")
            raise
        if tabellen is None:
            eigene = [s for s in spiele.values() if s["art"] == "Liga" and verein in (s["heim"], s["gast"])]
            if not meta.get("liga") and eigene:
                meta["liga"] = max({s["bewerb"] for s in eigene}, key=lambda b: sum(s["bewerb"] == b for s in eigene))
            for s in eigene:
                if s["bewerb"] != meta.get("liga"):
                    continue
                for seite in ("heim", "gast"):
                    key = s[seite]
                    t = teams.setdefault(key, {})
                    slug = t.get("slug") or (key if re.fullmatch(r"[A-Za-z0-9]+", key or "") else None)
                    if not t.get("name") or t["name"] == cfg.get("anzeigeName"):
                        t["name"] = s[seite + "Name"]
                    t["slug"] = slug
                    t["logo"] = t.get("logo") or s[seite + "Logo"]
                    t["homepage"] = t.get("homepage") or (f"{BASIS}/{slug}/News/" if slug else None)
                    if key not in liga_teams:
                        liga_teams.append(key)
            if verein not in liga_teams:
                liga_teams.insert(0, verein)
        im_fenster = {k for sp in spiele_im_fenster(alt) for k in (sp["heim"], sp["gast"])}
        for key in liga_teams:
            if key == verein:
                continue
            if tabellen:
                geaendert = alt_gespielt.get(key) != next((z["sp"] for z in tabellen["gesamt"] if z["team"] == key), None)
            else:
                geaendert = key in im_fenster   # ohne Tabelle: Teams mit offenem Spiel im Spieltag-Fenster
            if modus == "voll" or geaendert or not alt_teams.get(key, {}).get("kader"):
                lade_team(key)
            elif key in (alt_meta.get("kaderAlt") or []):
                lade_team(key, nachholen=True)

        # Ohne Tabelle und ohne einen einzigen Spielplan ist nichts Neues da: lieber die alten Daten mit
        # Hinweis behalten, als einen neuen "Stand" vorzutaeuschen.
        if tabellen is None and plan_ok[0] == 0:
            raise RuntimeError("Weder die Tabelle noch ein Spielplan kamen diesmal vom OEFB-Server - "
                               "es bleiben die Daten vom letzten erfolgreichen Abruf (spaeter erneut versuchen)")

        # leer gekommene Kader am Ende noch einmal versuchen (der OEFB-Server liefert sie zeitweise leer)
        if kader_leer:
            leer_folge[0] = 0
            for key in list(kader_leer):
                lade_team(key, nachholen=True)
        if kader_leer:
            namen = ", ".join(teams[k]["name"] for k in kader_leer)
            warnungen.append(f"Kader (Einsaetze, Tore, Karten) kam leer vom OEFB-Server - es bleiben (falls vorhanden) "
                             f"die Zahlen vom letzten erfolgreichen Abruf: {namen}")

        # 2) direkter Vergleich aus frueheren Saisonen (aendert sich nicht -> nur einmal laden)
        frueher = dict(alt.get("frueher") or {})
        try:
            jahr = int(saison[:4])
            for i in range(1, int(cfg.get("vergleichSaisons", 3)) + 1):
                s_alt = f"{jahr - i}-{str(jahr - i + 1)[2:]}"
                if s_alt in frueher:
                    continue
                try:
                    plan = hole_typ(ab, team_pfad(verein, s_alt, mannschaft, "Spiele"), "SPIELPLAN_MANNSCHAFT", versuche=2)
                    liste = []
                    for s in (plan or {}).get("spiele") or []:
                        sp = parse_spiel(s)
                        if sp and sp["beendet"]:
                            sp["ereignisse"] = []
                            liste.append(sp)
                    frueher[s_alt] = liste
                except Exception as e:
                    warnungen.append(f"Saison {s_alt}: {e}")
                    frueher[s_alt] = []
        except ValueError:
            pass

        spiel_liste = sorted(spiele.values(), key=lambda s: (s["datum"] or 0, s["id"]))
        # Eigentore neu bestimmen (immer vom Original-Spielplan aus)
        for sp in spiel_liste:
            sp["ereignisse"] = [e for e in sp["ereignisse"] if e.get("spieler") or e.get("min")]
            for e in sp["ereignisse"]:
                e["team"], e["eigentor"], e["unsicher"] = e["gelistet"], False, False
        eigentore_aufloesen(spiel_liste, teams, warnungen)

        if tabellen is None:
            info = {k: {"name": teams[k].get("name"), "logo": teams[k].get("logo"), "homepage": teams[k].get("homepage")}
                    for k in liga_teams if k in teams}
            tabellen = tabellen_berechnen(spiel_liste, info, meta.get("liga"))
            if not any(z["sp"] for z in tabellen["gesamt"]) and any(z.get("sp") for z in basis):
                raise RuntimeError("Tabelle konnte nicht aus den Ergebnissen berechnet werden")

        if len(fehlgeschlagen) == len(liga_teams):
            raise RuntimeError("Keine einzige Vereinsseite konnte geladen werden.")

        meta.update({
            "stand": zeit,
            "letzterFehler": None,
            "modus": modus,
            "anfragen": ab.anzahl,
            "warnungen": warnungen,
            "unvollstaendig": fehlgeschlagen,
            "kaderAlt": kader_leer,
        })
        if modus == "voll":
            meta["letzteVollabfrage"] = zeit
        daten = {"version": 1, "meta": meta, "tabellen": tabellen, "teams": teams,
                 "spiele": spiel_liste, "frueher": frueher}
    except Exception as e:
        # Fehlschlag: alte Daten behalten, aber klar markieren
        print(f"FEHLER: {e}", file=sys.stderr)
        if not alt:
            alt = {"version": 1, "tabellen": {}, "teams": {}, "spiele": [], "frueher": {}}
        meta["letzterFehler"] = str(e)
        meta["anfragen"] = ab.anzahl
        alt["meta"] = meta
        daten = alt

    os.makedirs(os.path.dirname(DATEN_PFAD), exist_ok=True)
    tmp = DATEN_PFAD + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(daten, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, DATEN_PFAD)
    print(f"Fertig: {ab.anzahl} Anfragen, {len(daten.get('spiele', []))} Spiele, "
          f"{len(daten.get('teams', {}))} Teams, Warnungen: {len(warnungen)}")
    for w in warnungen:
        print("  Warnung:", w)
    return 1 if daten["meta"].get("letzterFehler") else 0


if __name__ == "__main__":
    sys.exit(main())
