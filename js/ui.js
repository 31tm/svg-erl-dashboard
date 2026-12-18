// Kleine UI-Helfer: Elemente bauen, Formatieren, Tooltip, Dialog, Toast.

export function h(tag, attrs, ...kinder) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'html') el.replaceChildren(sicheresHtml(v));
      else if ((k === 'href' || k === 'src') && !sichereUrl(v)) continue;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
  }
  anhaengen(el, kinder);
  return el;
}

/** Wie el.append(...), aber null/false werden übersprungen (append würde „null“ als Text einfügen). */
export function anfuegen(el, ...kinder) { anhaengen(el, kinder); return el; }

function anhaengen(el, kinder) {
  for (const k of kinder) {
    if (k === null || k === undefined || k === false) continue;
    if (Array.isArray(k)) anhaengen(el, k);
    else if (k instanceof Node) el.appendChild(k);
    else el.appendChild(document.createTextNode(String(k)));
  }
}

export function svgEl(tag, attrs = {}, ...kinder) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v);
  }
  for (const k of kinder.flat()) {
    if (k === null || k === undefined || k === false) continue;
    el.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
  }
  return el;
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Sicherheit ----------
// Texte mit Formatierung (fett, Zeilenumbruch …) werden nie roh als HTML eingesetzt: Erlaubt sind nur
// einfache Auszeichnungen ohne Attribute (außer class). Alles andere wird zu reinem Text. So kann auch ein
// Name oder eine Notiz aus geteilten Daten keinen Code ins Dashboard schmuggeln.
const ERLAUBTE_TAGS = new Set(['B', 'STRONG', 'BR', 'SMALL', 'EM', 'I', 'SPAN', 'DIV', 'P', 'UL', 'OL', 'LI', 'CODE', 'SUP', 'SUB']);
export function sicheresHtml(html) {
  const tpl = document.createElement('template'); // Inhalt eines <template> ist „tot“: nichts lädt, nichts läuft
  tpl.innerHTML = String(html ?? '');
  const saeubern = (knoten) => {
    for (const k of [...knoten.childNodes]) {
      if (k.nodeType === Node.ELEMENT_NODE) {
        if (!ERLAUBTE_TAGS.has(k.tagName)) { k.replaceWith(document.createTextNode(k.textContent || '')); continue; }
        for (const a of [...k.attributes]) if (a.name !== 'class') k.removeAttribute(a.name);
        saeubern(k);
      } else if (k.nodeType !== Node.TEXT_NODE) k.remove();
    }
  };
  saeubern(tpl.content);
  return tpl.content;
}
/** Nur Adressen, die nichts ausführen können: http(s), #-Links, relative Pfade, blob: (Downloads); javascript: nur der eigene Lesezeichen-Code. */
const LESEZEICHEN_ANFANG = `javascript:${encodeURIComponent('(()=>{const Z=')}`;
export function sichereUrl(url) {
  const s = String(url ?? '').trim();
  if (!s) return false;
  let u;
  try { u = new URL(s, location.href); } catch { return false; }
  if (u.protocol === 'javascript:') return s.startsWith(LESEZEICHEN_ANFANG);
  return ['http:', 'https:', 'blob:', 'mailto:'].includes(u.protocol);
}

// ---------- Formatierung (Österreich) ----------
const TZ = 'Europe/Vienna';
export function datum(ms, opt = {}) {
  if (!ms) return '–';
  return new Intl.DateTimeFormat('de-AT', { timeZone: TZ, day: '2-digit', month: '2-digit', year: opt.jahr === false ? undefined : 'numeric', ...opt.extra }).format(new Date(ms));
}
export function wochentag(ms, lang = false) {
  return new Intl.DateTimeFormat('de-AT', { timeZone: TZ, weekday: lang ? 'long' : 'short' }).format(new Date(ms));
}
export function uhrzeit(ms) {
  return new Intl.DateTimeFormat('de-AT', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(ms));
}
export function datumZeit(iso) {
  if (!iso) return '–';
  const ms = typeof iso === 'number' ? iso : Date.parse(iso);
  return `${datum(ms)} ${uhrzeit(ms)}`;
}
export function zahl(x, stellen = 0) {
  if (x === null || x === undefined || Number.isNaN(x)) return '–';
  return new Intl.NumberFormat('de-AT', { minimumFractionDigits: stellen, maximumFractionDigits: stellen }).format(x);
}
export function prozent(x, stellen = 0) {
  if (x === null || x === undefined || !Number.isFinite(x)) return '–';
  return `${zahl(x * 100, stellen)} %`;
}
export function plural(n, ein, mehr) { return `${zahl(n)} ${n === 1 ? ein : mehr}`; }
export function vorzeichen(n) { return n > 0 ? `+${n}` : String(n); }

// ---------- Icons (eigene, schlichte Linien-Icons) ----------
const P = {
  uebersicht: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  team: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.2c3 .2 5.5 2.6 5.5 5.8"/>',
  kader: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  gegner: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8" fill="currentColor"/>',
  liga: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  erfassen: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  einstellungen: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  drucken: '<path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2"/><rect x="6" y="14" width="12" height="7"/>',
  teilen: '<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13"/>',
  link: '<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
  bericht: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
  speichern: '<path d="M5 3h11l4 4v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M8 3v5h7M8 21v-7h8v7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  zurueck: '<path d="M15 18l-6-6 6-6"/>',
  ball: '<circle cx="12" cy="12" r="9"/><path d="M12 7l4 3-1.5 4.5h-5L8 10z"/>',
  karte: '<rect x="7" y="3" width="10" height="16" rx="2"/>',
  pfeil: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  warn: '<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.5v.5"/>',
};
export function icon(name, extra = '') {
  const span = document.createElement('span');
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${P[name] || ''}</svg>`;
  return span.firstElementChild;
}

// ---------- Toast ----------
let toastTimer;
export function toast(text, ms = 2600) {
  const t = document.getElementById('toast');
  t.textContent = text;
  t.classList.add('zeigen');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('zeigen'), ms);
}

// ---------- Tooltip (Hover + Fokus + Tippen) ----------
const tip = () => document.getElementById('tooltip');
export function tooltipAn(el, inhalt) {
  const zeigen = (ev) => {
    const t = tip();
    t.replaceChildren(sicheresHtml(typeof inhalt === 'function' ? inhalt() : inhalt));
    t.hidden = false;
    positioniere(ev, el);
  };
  const weg = () => { tip().hidden = true; };
  el.addEventListener('pointerenter', zeigen);
  el.addEventListener('pointermove', (ev) => positioniere(ev, el));
  el.addEventListener('pointerleave', weg);
  el.addEventListener('focus', zeigen);
  el.addEventListener('blur', weg);
  el.addEventListener('click', zeigen);
  if (!el.hasAttribute('tabindex') && !['A', 'BUTTON'].includes(el.tagName)) el.setAttribute('tabindex', '0');
}
function positioniere(ev, el) {
  const t = tip();
  if (t.hidden) return;
  let x, y;
  if (ev && ev.clientX !== undefined && ev.type !== 'focus') { x = ev.clientX; y = ev.clientY; }
  else { const r = el.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top; }
  const b = t.offsetWidth, hh = t.offsetHeight;
  let left = x + 14, top = y - hh - 12;
  if (left + b > window.innerWidth - 8) left = x - b - 14;
  if (left < 8) left = 8;
  if (top < 8) top = y + 18;
  t.style.left = `${left}px`;
  t.style.top = `${top}px`;
}
document.addEventListener('scroll', () => { const t = document.getElementById('tooltip'); if (t) t.hidden = true; }, { passive: true });

// ---------- Dialog ----------
export function dialog({ titel, inhalt, knoepfe = [{ text: 'Schließen', wert: null }] }) {
  return new Promise((resolve) => {
    const d = document.getElementById('dialog');
    d.innerHTML = '';
    const kopf = h('div', { class: 'dlg-kopf' }, h('h2', null, titel),
      h('button', { class: 'knopf text', type: 'button', 'aria-label': 'Schließen', onclick: () => d.close('') }, '✕'));
    const body = h('div', { class: 'dlg-inhalt' }, inhalt);
    const fuss = h('div', { class: 'dlg-fuss' }, knoepfe.map((k) =>
      h('button', { class: `knopf ${k.primaer ? 'primaer' : ''}`, type: 'button', onclick: () => { d.close(JSON.stringify(k.wert ?? null)); } }, k.text)));
    d.append(kopf, body, fuss);
    d.onclose = () => {
      let wert = null;
      try { wert = d.returnValue ? JSON.parse(d.returnValue) : null; } catch { wert = null; }
      resolve(wert);
    };
    d.showModal();
  });
}

// ---------- Segment-Steuerung ----------
export function segment(optionen, aktiv, onWahl, label) {
  const wrap = h('div', { class: 'segment', role: 'group', 'aria-label': label || '' });
  for (const o of optionen) {
    wrap.appendChild(h('button', { type: 'button', 'aria-pressed': String(o.wert === aktiv), onclick: () => onWahl(o.wert), title: o.titel || null }, o.text));
  }
  return wrap;
}

export function schalter(text, an, onWechsel, titel) {
  const inp = h('input', { type: 'checkbox', role: 'switch' });
  inp.checked = !!an;
  inp.addEventListener('change', () => onWechsel(inp.checked));
  return h('label', { class: 'schalter', title: titel || null }, inp, text);
}

// ---------- Sortierbare Tabelle ----------
// spalten: [{key, titel, r (rechts), wert: (zeile)=>sortwert, zelle: (zeile)=>Node|string, titelLang}]
export function sortierTabelle(spalten, zeilen, { start, absteigend = true, zeilenKlasse } = {}) {
  let sortKey = start || spalten[0].key;
  let ab = absteigend;
  const tbody = h('tbody');
  const kopfzeile = h('tr');
  const ths = spalten.map((s) => {
    const th = h('th', { class: `${s.r ? 'r' : ''} ${s.c ? 'c' : ''} ${s.sortierbar === false ? '' : 'sortierbar'}`, scope: 'col', title: s.titelLang || null, tabindex: s.sortierbar === false ? null : '0' }, s.titel);
    if (s.sortierbar !== false) {
      const sortiere = () => {
        if (sortKey === s.key) ab = !ab; else { sortKey = s.key; ab = s.r !== false; }
        zeichne();
      };
      th.addEventListener('click', sortiere);
      th.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sortiere(); } });
    }
    kopfzeile.appendChild(th);
    return th;
  });
  function zeichne() {
    const sp = spalten.find((s) => s.key === sortKey);
    const wert = sp.wert || ((z) => z[sp.key]);
    const sortiert = [...zeilen].sort((a, b) => {
      const x = wert(a), y = wert(b);
      if (typeof x === 'string' || typeof y === 'string') return (ab ? -1 : 1) * String(y ?? '').localeCompare(String(x ?? ''), 'de');
      return ab ? (y ?? -1e9) - (x ?? -1e9) : (x ?? 1e9) - (y ?? 1e9);
    });
    tbody.innerHTML = '';
    for (const z of sortiert) {
      const tr = h('tr', { class: zeilenKlasse ? zeilenKlasse(z) : null });
      for (const s of spalten) {
        const inhalt = s.zelle ? s.zelle(z) : s.wert ? s.wert(z) : z[s.key];
        tr.appendChild(h('td', { class: `${s.r ? 'r' : ''} ${s.c ? 'c' : ''}` }, inhalt ?? '–'));
      }
      tbody.appendChild(tr);
    }
    ths.forEach((th, i) => th.setAttribute('aria-sort', spalten[i].key === sortKey ? (ab ? 'descending' : 'ascending') : 'none'));
  }
  zeichne();
  return h('div', { class: 'tabelle-wrap' }, h('table', null, h('thead', null, kopfzeile), tbody));
}

// ---------- Unterseiten (Reiter) ----------
/** Welcher Reiter ist aktiv? Aus der Adresse, sonst der zuletzt benutzte, sonst der erste. */
export function waehleReiter(seite, reiter, param) {
  const ids = reiter.map((r) => r.id);
  let id = ids.includes(param) ? param : sessionStorage.getItem(`svgerl.reiter.${seite}`);
  if (!ids.includes(id)) id = ids[0];
  sessionStorage.setItem(`svgerl.reiter.${seite}`, id);
  return id;
}
/** Reiter-Leiste unter dem Seitenkopf. basis: Adresse ohne Reiter, z. B. 'kader' oder 'gegner/SvStumm'. */
export function reiterLeiste(basis, reiter, aktiv) {
  return h('nav', { class: 'reiter keindruck', 'aria-label': 'Bereiche dieser Seite' },
    reiter.map((r) => h('a', { href: `#/${basis}/${r.id}`, 'aria-current': r.id === aktiv ? 'page' : null, title: r.titel || null }, r.text, r.zahl ? h('span', { class: 'reiter-zahl' }, r.zahl) : null)));
}

export function einfacheTabelle(kopf, zeilen, klassen = []) {
  return h('table', null,
    h('thead', null, h('tr', null, kopf.map((k, i) => h('th', { class: klassen[i] || '' }, k)))),
    h('tbody', null, zeilen.map((z) => h('tr', null, z.map((c, i) => h('td', { class: klassen[i] || '' }, c ?? '–'))))));
}

export function karte({ titel, unter, aktionen, klasse = '', id }, ...inhalt) {
  return h('section', { class: `karte ${klasse}`, id: id || null },
    (titel || aktionen) ? h('header', null, h('div', null, titel ? h('h2', null, titel) : null, unter ? h('p', { class: 'unterzeile' }, unter) : null), aktionen ? h('div', { class: 'aktionen' }, aktionen) : null) : null,
    ...inhalt);
}

export function bedeutung(text) { return h('p', { class: 'bedeutung', html: text }); }
export function fuerTraining(text) { return h('div', { class: 'fuer-training', html: `<div><strong>Für Training/Aufstellung:</strong> ${text}</div>` }); }
export function hilfe(text) { const s = h('span', { class: 'hilfe', 'aria-label': 'Erklärung' }, '?'); tooltipAn(s, esc(text)); return s; }
export function leer(titel, text, ...extra) { return h('div', { class: 'leer' }, h('strong', null, titel), text ? h('p', null, text) : null, ...extra); }

export function ergebnisPunkt(sp, klein = false) {
  const el = h('span', { class: `ergebnis-punkt ${sp ? sp.erg : 'offen'} ${klein ? 'k' : ''}`, role: 'img', 'aria-label': sp ? `${langErg(sp.erg)} ${sp.tf}:${sp.tg} gegen ${sp.gegnerKurz}` : 'offen' }, sp ? sp.erg : '–');
  if (sp) tooltipAn(el, () => `<b>${langErg(sp.erg)} ${sp.tf}:${sp.tg}</b><br>${sp.heim ? 'Heim' : 'Auswärts'} gegen ${esc(sp.gegnerName)}<br>${datum(sp.datum)}`);
  return el;
}
export const langErg = (e) => ({ S: 'Sieg', U: 'Remis', N: 'Niederlage' }[e] || e);

export function logo(url, name, groesse = 52) {
  if (url) {
    const src = url.startsWith('//') ? `https:${url}` : url.startsWith('/') ? `https://vereine.oefb.at${url}` : url;
    const img = h('img', { src, alt: '', width: groesse, height: groesse, loading: 'lazy', referrerpolicy: 'no-referrer' });
    img.addEventListener('error', () => img.replaceWith(logoErsatz(name, groesse)));
    return img;
  }
  return logoErsatz(name, groesse);
}
function logoErsatz(name, g) {
  const k = (name || '?').replace(/^(SVG|SV|FC|SC|SK|SPG)\s+/i, '').slice(0, 2).toUpperCase();
  return h('span', { class: 'logo-ersatz', style: { width: `${g}px`, height: `${g}px` } }, k);
}
