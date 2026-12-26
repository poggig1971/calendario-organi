'use strict';
const $ = s => document.querySelector(s), vista = $('#vista'), scheda = $('#scheda');
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
const LIV = { REG: 'ANCE Piemonte', NAZ: 'ANCE nazionale', CONF: 'Confindustria Piemonte' }, NOV = { NUOVO: 'Nuovo', MODIFICATO: 'Modificato', ANNULLATO: 'Annullato', DOCUMENTI: 'Nuovi documenti' };
const mem = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* memoria non disponibile */ } }, del: k => { try { localStorage.removeItem(k); } catch (e) { /* idem */ } } };
const S = { token: mem.get('token'), dati: mem.get('dati'), modo: mem.get('modo') || 'prossimi', giorno: oggi(), liv: '', org: '', senzaLinea: false };

function el(t, a, ...figli) {
  const n = document.createElement(t);
  for (const k in a || {}) { if (k.startsWith('on')) n.addEventListener(k.slice(2), a[k]); else if (a[k] === true) n.setAttribute(k, ''); else if (a[k] !== false && a[k] != null) n.setAttribute(k, a[k]); }
  n.append(...figli.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false)); return n;
}
// Le date sono sempre ore italiane, qualunque sia il fuso del telefono
function oggi() { return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date()); }
const gg = s => new Date(s.slice(0, 10) + 'T12:00:00Z'), iso = d => d.toISOString().slice(0, 10);
const piu = (s, n) => { const d = gg(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const lun = s => piu(s, -((gg(s).getUTCDay() + 6) % 7));
const lungo = s => { const d = gg(s); return GIORNI[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MESI[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
const maiu = s => s[0].toUpperCase() + s.slice(1);

let tMsg; function dire(t) { const m = $('#messaggio'); m.textContent = t; m.classList.add('su'); clearTimeout(tMsg); tMsg = setTimeout(() => m.classList.remove('su'), 4500); }

async function api(azione, dati) {
  let r;
  try { r = await (await fetch(self.APP_API, { method: 'POST', body: JSON.stringify({ azione, token: S.token, ...dati }) })).json(); }
  catch (e) { const x = new Error('Connessione non disponibile. Riprovare fra poco.'); x.rete = true; throw x; }
  if (!r.ok) { if (r.uscita) { pulisci(); ingresso(); } throw new Error(r.errore); }
  return r;
}
function dbToken(v) { try { const r = indexedDB.open('organi', 1); r.onupgradeneeded = () => r.result.createObjectStore('dati'); r.onsuccess = () => { const o = r.result.transaction('dati', 'readwrite').objectStore('dati'); v ? o.put(v, 'token') : o.delete('token'); }; } catch (e) { /* solo per il testo degli avvisi */ } }
function pulisci() { S.token = S.dati = null; mem.del('token'); mem.del('dati'); dbToken(null); if (scheda.open) scheda.close(); }

// ---------- Accesso ----------
function modulo(titolo, testo, campo, bottone, invia, sotto) {
  const err = el('p', { class: 'errore', role: 'alert' }), b = el('button', { class: 'pieno', type: 'submit' }, bottone);
  $('#apriMenu').hidden = true;
  vista.replaceChildren(el('form', { class: 'ingresso', novalidate: true, onsubmit: async e => {
    e.preventDefault(); err.textContent = ''; b.disabled = true; b.textContent = 'Attendere…';
    try { await invia(campo.value.trim()); } catch (x) { err.textContent = x.message; } finally { b.disabled = false; b.textContent = bottone; }
  } }, el('h2', {}, titolo), el('p', { class: 'tenue' }, testo), el('label', { for: campo.id }, campo.dataset.nome), campo, err, b, sotto));
  campo.focus();
}
function ingresso() {
  const c = el('input', { id: 'email', type: 'email', autocomplete: 'email', inputmode: 'email', autocapitalize: 'none', 'data-nome': 'Indirizzo e-mail' });
  modulo('Accesso', 'Inserire l\'indirizzo e-mail comunicato ad ANCE Piemonte. Si riceverà un codice di accesso.', c, 'Invia il codice', async v => { await api('codice', { email: v }); codice(v); });
}
function codice(email) {
  const c = el('input', { id: 'cod', class: 'codice', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, 'data-nome': 'Codice di 6 cifre' });
  modulo('Codice di accesso', 'Se l\'indirizzo ' + email + ' è abilitato, il codice arriverà entro qualche minuto. Controllare anche la posta indesiderata.', c, 'Accedi',
    async v => { const r = await api('entra', { email, codice: v }); S.token = r.token; mem.set('token', r.token); dbToken(r.token); try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* facoltativo */ } await carica(); },
    el('button', { type: 'button', class: 'largo', onclick: ingresso }, 'Cambia indirizzo o richiedi un altro codice'));
}

// ---------- Risposte ----------
const RISP = { SI: ['Sì', 'Partecipa in presenza', 'M4 12.5l5.5 5.5L20 6.5'], VIDEO: ['Video', 'Partecipa in video', 'M3 6.5h12v11H3zM15 10.5l6-3.5v10l-6-3.5'], NO: ['No', 'Non partecipa', 'M5.5 5.5l13 13M18.5 5.5l-13 13'] };
function simbolo(k) {
  const n = 'http://www.w3.org/2000/svg', s = document.createElementNS(n, 'svg'), p = document.createElementNS(n, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'sim'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', RISP[k][2]); s.append(p); return s;
}

// ---------- Colori ----------
const COLORI = { nv: 'ANCE nazionale: Presidenza, Consiglio, Assemblea', nc: 'ANCE nazionale: Commissioni', pv: 'ANCE Piemonte: Presidenza, Consiglio, Assemblea', pc: 'ANCE Piemonte: Commissioni', gi: 'Giovani', fo: 'Formedil', ma: 'Accademia e Banca d\'Italia', co: 'Confindustria Piemonte', al: 'Altri appuntamenti' };
const VERTICI = ['CPN', 'CGN', 'CREGN', 'CP', 'CG'];
/** Prima l'organo riconosciuto, poi la sigla o le parole del titolo. */
function colore(e) {
  const t = e.titolo, s = e.sigle;
  if (e.livello === 'CONF') return 'co';
  if (s.some(x => x === 'GIO' || x === 'GION')) return 'gi';
  if (s.length) return (e.livello === 'NAZ' ? 'n' : 'p') + (s.some(x => VERTICI.includes(x)) ? 'v' : 'c');
  if (/^BDI\b|banca d.italia/i.test(t) || /^ACCA\b|\baccademia\b/i.test(t)) return 'ma';
  if (/^FOR\b/.test(t) || /\bformedil\b/i.test(t)) return 'fo';
  if (/\b(GION?|GIE|CNGIE)\b/.test(t) || /giovani imprenditori|ance giovani/i.test(t)) return 'gi';
  if (e.livello === 'NAZ') return /^ASSN\b/.test(t) ? 'nv' : /commissione referente/i.test(t) ? 'nc' : 'al';
  if (/^ASS\b|^proposta (di )?data consiglio/i.test(t)) return 'pv';
  return 'al';
}
function legenda() {
  const usati = new Set(S.dati.eventi.map(colore));
  return el('details', { class: 'legenda', open: S.legenda, ontoggle: x => { S.legenda = x.target.open; } }, el('summary', {}, 'Legenda dei colori'), el('ul', {}, Object.keys(COLORI).filter(k => usati.has(k)).map(k => el('li', {}, el('i', { class: 'punto k-' + k }), COLORI[k]))));
}

// ---------- Agenda ----------
let ultimo = 0;
async function carica() {
  if (!S.dati) vista.replaceChildren(el('p', { class: 'vuoto' }, 'Caricamento degli appuntamenti…'));
  try { S.dati = await api('agenda'); S.senzaLinea = false; ultimo = Date.now(); mem.set('dati', S.dati); }
  catch (e) { if (!S.token) return; S.senzaLinea = true; if (!S.dati) { vista.replaceChildren(el('p', { class: 'vuoto' }, e.message), el('button', { class: 'pieno', onclick: carica }, 'Riprova')); return; } }
  disegna(); daIndirizzo();
}
function filtrati() { return S.dati.eventi.filter(e => (!S.liv || e.livello === S.liv) && (!S.org || e.sigle.includes(S.org))); }
const nelGiorno = (e, g) => { const a = e.inizio.slice(0, 10); let b = e.fine.slice(0, 10); if (b > a && (e.giornata || e.fine.slice(11) === '00:00')) b = piu(b, -1); return g >= a && g <= b; };

function riga(e) {
  return el('button', { class: 'ev k-' + colore(e) + (e.annullato ? ' via' : ''), onclick: () => apri(e) },
    el('time', {}, e.giornata ? 'Giorno' : e.inizio.slice(11)),
    el('span', {}, el('strong', {}, e.titolo), el('small', {}, organi(e)), e.luogo && el('small', {}, e.luogo),
      e.novita && el('span', { class: 'et ' + e.novita }, NOV[e.novita]), RISP[e.risposta] && !e.annullato && el('span', { class: 'et r-' + e.risposta, 'aria-label': RISP[e.risposta][1] }, simbolo(e.risposta), RISP[e.risposta][0])));
}
function organi(e) { return e.livello === 'CONF' ? LIV.CONF : e.sigle.map(s => S.dati.organi[s] || s).join(', ') || 'Senza organo, visibile solo alla Direzione'; }
function gruppi(lista, vuoto) {
  if (!lista.length) return [el('p', { class: 'vuoto' }, vuoto)];
  const out = []; let g = '';
  lista.forEach(e => { const d = e.inizio.slice(0, 10); if (d !== g) { g = d; out.push(el('h3', { class: 'giorno' }, (d === oggi() ? 'Oggi, ' : '') + (d === oggi() ? lungo(d) : maiu(lungo(d))))); } out.push(riga(e)); });
  return out;
}
function disegna() {
  if (!S.dati) return;
  $('#apriMenu').hidden = false;
  const tutti = filtrati(), livelli = [...new Set(S.dati.eventi.map(e => e.livello))], sigle = Object.keys(S.dati.organi).filter(s => s !== 'CONF' && S.dati.eventi.some(e => e.sigle.includes(s) && (!S.liv || e.livello === S.liv)));
  const modi = { prossimi: 'Prossimi', giorno: 'Giorno', settimana: 'Settimana', mese: 'Mese' };
  const scegli = (id, nome, v, opz, f) => el('div', {}, el('label', { for: id }, nome), (() => { const s = el('select', { id, onchange: x => f(x.target.value) }, opz.map(o => el('option', { value: o[0], selected: o[0] === v }, o[1]))); return s; })());
  const nav = (t, a, b) => el('div', { class: 'navi' }, el('button', { 'aria-label': 'Precedente', onclick: () => { S.giorno = a; disegna(); } }, '‹'), el('h2', { 'aria-live': 'polite' }, t), el('button', { 'aria-label': 'Successivo', onclick: () => { S.giorno = b; disegna(); } }, '›'));
  let corpo;
  if (S.modo === 'giorno') corpo = [nav(maiu(lungo(S.giorno)), piu(S.giorno, -1), piu(S.giorno, 1)), ...(l => l.length ? l.map(riga) : [el('p', { class: 'vuoto' }, 'Nessun appuntamento in questa giornata.')])(tutti.filter(e => nelGiorno(e, S.giorno)))];
  else if (S.modo === 'settimana') { const a = lun(S.giorno), b = piu(a, 6), da = gg(a), al = gg(b);
    corpo = [nav('Dal ' + da.getUTCDate() + ' ' + (da.getUTCMonth() !== al.getUTCMonth() ? MESI[da.getUTCMonth()] + ' ' : '') + 'al ' + al.getUTCDate() + ' ' + MESI[al.getUTCMonth()] + ' ' + al.getUTCFullYear(), piu(a, -7), piu(a, 7)), ...gruppi(tutti.filter(e => e.inizio.slice(0, 10) >= a && e.inizio.slice(0, 10) <= b), 'Nessun appuntamento in questa settimana.')]; }
  else if (S.modo === 'mese') { const p = S.giorno.slice(0, 8) + '01', d = gg(p), fine = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(), mm = n => iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1, 12)));
    const g = el('div', { class: 'mese' }, ['L', 'M', 'M', 'G', 'V', 'S', 'D'].map(x => el('span', { 'aria-hidden': 'true' }, x)));
    for (let i = (d.getUTCDay() + 6) % 7; i > 0; i--) g.append(el('span'));
    for (let i = 1; i <= fine; i++) { const x = p.slice(0, 8) + String(i).padStart(2, '0'), l = tutti.filter(e => nelGiorno(e, x) && !e.annullato), n = l.length;
      g.append(el('button', { class: (n ? 'pieni ' : '') + (x === oggi() ? 'oggi' : ''), 'aria-pressed': String(x === S.giorno), 'aria-label': lungo(x) + ', ' + (n === 1 ? '1 appuntamento' : n + ' appuntamenti'), onclick: () => { S.giorno = x; disegna(); } }, String(i), n ? el('i', { class: 'punti' }, l.slice(0, n > 4 ? 3 : 4).map(e => el('i', { class: 'punto k-' + colore(e) })), n > 4 ? '+' + (n - 3) : null) : null)); }
    corpo = [nav(maiu(MESI[d.getUTCMonth()]) + ' ' + d.getUTCFullYear(), mm(-1), mm(1)), g, el('h3', { class: 'giorno' }, maiu(lungo(S.giorno))), ...(l => l.length ? l.map(riga) : [el('p', { class: 'vuoto' }, 'Nessun appuntamento in questa giornata.')])(tutti.filter(e => nelGiorno(e, S.giorno)))]; }
  else corpo = gruppi(tutti.filter(e => (e.giornata ? e.inizio.slice(0, 10) : e.fine.slice(0, 10)) >= oggi()), 'Nessun appuntamento in programma.');
  vista.replaceChildren(
    S.senzaLinea ? el('div', { class: 'avvisoBox' }, el('p', {}, 'Connessione assente. Dati aggiornati al ' + S.dati.aggiornato.slice(8, 10) + '/' + S.dati.aggiornato.slice(5, 7) + ' alle ' + S.dati.aggiornato.slice(11) + '.')) : '', invito() || '',
    el('div', { class: 'schede', role: 'group', 'aria-label': 'Vista' }, Object.keys(modi).map(m => el('button', { 'aria-pressed': String(S.modo === m), onclick: () => { S.modo = m; mem.set('modo', m); if (m !== 'prossimi' && S.giorno < oggi()) S.giorno = oggi(); disegna(); } }, modi[m]))),
    livelli.length > 1 || sigle.length > 1 ? el('div', { class: 'filtri' }, scegli('fl', 'Livello', S.liv, [['', 'Tutti'], ...livelli.map(l => [l, LIV[l]])], v => { S.liv = v; S.org = ''; disegna(); }), scegli('fo', 'Organo', S.org, [['', 'Tutti'], ...sigle.map(s => [s, S.dati.organi[s]])], v => { S.org = v; disegna(); })) : '',
    ...corpo, S.dati.eventi.length ? legenda() : '');
}

// ---------- Scheda della riunione ----------
function mostra(titolo, ...c) { scheda.replaceChildren(el('div', { class: 'dentro' }, el('div', { class: 'testa' }, el('h2', {}, titolo), el('button', { 'aria-label': 'Chiudi', onclick: () => scheda.close() }, '×')), ...c)); if (!scheda.open) scheda.showModal(); scheda.scrollTop = 0; }
scheda.addEventListener('click', e => { if (e.target === scheda) scheda.close(); });
function apri(e) {
  const voce = (t, d) => d ? el('div', {}, el('dt', {}, t), el('dd', {}, d)) : null, stesso = e.inizio.slice(0, 10) === e.fine.slice(0, 10);
  const passato = e.fine.slice(0, 10) < oggi();
  const ris = v => async x => { const b = x.currentTarget; b.disabled = true; try { await api('rispondi', { id: e.id, risposta: v }); e.risposta = v; mem.set('dati', S.dati); dire('Risposta registrata.'); disegna(); apri(e); } catch (y) { b.disabled = false; dire(y.message); } };
  mostra(e.titolo,
    e.novita && el('span', { class: 'et ' + e.novita }, NOV[e.novita]),
    el('dl', {}, voce('Data', maiu(lungo(e.inizio))), voce('Orario', e.giornata ? 'Intera giornata' : e.inizio.slice(11) + (e.fine > e.inizio && stesso ? ' - ' + e.fine.slice(11) : '')), voce('Organo', organi(e)), e.livello !== 'CONF' && e.sigle.length ? voce('Livello', LIV[e.livello]) : null, voce('Luogo', e.luogo || (e.link ? 'Videoconferenza' : '')), voce('ID riunione', e.idRiunione), voce('Codice d\'accesso', e.codice),
      e.adesioni ? voce('Risposte ricevute', e.adesioni.si + ' in presenza, ' + (e.adesioni.video || 0) + ' in video, ' + e.adesioni.no + ' assenti') : null),
    e.annullato ? el('p', { class: 'errore' }, 'La riunione è stata annullata.') : el('div', { class: 'pila' },
      /^https:\/\//.test(e.link) && !passato ? el('a', { class: 'bottone pieno', href: e.link, target: '_blank', rel: 'noopener noreferrer' }, 'Collegati alla riunione') : null,
      passato ? null : el('div', { class: 'tre', role: 'group', 'aria-label': 'Partecipazione' }, el('p', {}, 'Partecipazione'), Object.keys(RISP).map(k => el('button', { class: 'r-' + k, 'aria-label': RISP[k][1], 'aria-pressed': String(e.risposta === k), onclick: ris(k) }, simbolo(k), RISP[k][0]))),
      passato ? null : el('button', { onclick: () => ics(e) }, 'Aggiungi al mio calendario')),
    e.documenti.length ? el('h3', {}, 'Documenti') : null,
    e.documenti.length ? el('div', { class: 'pila' }, e.documenti.map(d => el('button', { class: 'doc', onclick: x => scarica(e, d, x.currentTarget) }, d.nome))) : null);
}
async function salva(blob, nome) {
  const f = new File([blob], nome, { type: blob.type });
  // iPhone: dall'app installata il file si apre dal menu di condivisione
  if (/iP(hone|ad|od)/.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const u = URL.createObjectURL(f), a = el('a', { href: u, download: nome }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
}
async function scarica(e, d, b) {
  const t = b.textContent; b.disabled = true; b.textContent = 'Apertura in corso…';
  try {
    const r = await api('documento', { id: e.id, documento: d.id }), s = atob(r.dati), v = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) v[i] = s.charCodeAt(i);
    const f = new Blob([v], { type: r.tipo });
    if (navigator.userActivation && !navigator.userActivation.isActive && /iP(hone|ad|od)/.test(navigator.userAgent)) { b.disabled = false; b.textContent = 'Documento pronto: toccare per aprire'; b.replaceWith(el('button', { class: 'pieno', onclick: () => salva(f, r.nome) }, 'Documento pronto: toccare per aprire')); return; }
    await salva(f, r.nome);
  } catch (x) { dire(x.message); }
  b.disabled = false; b.textContent = t;
}
function ics(e) {
  const p = s => String(s).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n'), t = s => s.replace(/[-:]/g, '') + '00', g = s => s.slice(0, 10).replace(/-/g, '');
  const fine = e.fine > e.inizio ? e.fine : e.inizio, dt = e.giornata ? ['DTSTART;VALUE=DATE:' + g(e.inizio), 'DTEND;VALUE=DATE:' + g(fine)] : ['DTSTART;TZID=Europe/Rome:' + t(e.inizio), 'DTEND;TZID=Europe/Rome:' + t(fine)];
  const righe = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ANCE Piemonte//Calendario Organi//IT', 'BEGIN:VTIMEZONE', 'TZID:Europe/Rome', 'BEGIN:DAYLIGHT', 'DTSTART:19810329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'END:DAYLIGHT', 'BEGIN:STANDARD', 'DTSTART:19961027T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'END:STANDARD', 'END:VTIMEZONE', 'BEGIN:VEVENT',
    'UID:' + e.id.replace(/[^\w@.-]/g, '') + '@organi-ance-piemonte', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''), ...dt, 'SUMMARY:' + p(e.titolo), 'LOCATION:' + p(e.luogo || e.link), e.link ? 'DESCRIPTION:' + p('Collegamento: ' + e.link + (e.idRiunione ? '\nID riunione: ' + e.idRiunione : '') + (e.codice ? '\nCodice: ' + e.codice : '')) : '', 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean);
  salva(new Blob([righe.join('\r\n')], { type: 'text/calendar' }), 'riunione-' + e.inizio.slice(0, 10) + '.ics');
}

// ---------- Installazione, avvisi, impostazioni ----------
const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), installata = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let proposta = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); proposta = e; disegna(); });
function invito() {
  if (ios && !installata) return el('div', { class: 'avvisoBox' }, el('p', {}, 'Per ricevere gli avvisi è necessario aggiungere l\'app alla schermata Home.'), el('button', { onclick: guidaIos }, 'Come fare'));
  if (proposta && !installata) return el('div', { class: 'avvisoBox' }, el('p', {}, 'L\'app può essere aggiunta alla schermata Home.'), el('button', { onclick: async () => { const p = proposta; proposta = null; await p.prompt(); disegna(); } }, 'Installa l\'app'));
  if (S.dati.alert && 'Notification' in self && 'PushManager' in self && Notification.permission === 'default') return el('div', { class: 'avvisoBox' }, el('p', {}, 'Gli avvisi per nuovi appuntamenti, modifiche e annullamenti non sono ancora attivi.'), el('button', { onclick: attiva }, 'Attiva gli avvisi'));
  return null;
}
function guidaIos() { mostra('Aggiungere l\'app alla schermata Home', el('ol', {}, el('li', {}, 'Aprire questa pagina con Safari.'), el('li', {}, 'Toccare il pulsante Condividi, il quadrato con la freccia verso l\'alto.'), el('li', {}, 'Scegliere «Aggiungi alla schermata Home» e confermare.'), el('li', {}, 'Aprire l\'app dalla nuova icona, accedere e toccare «Attiva gli avvisi».')), el('p', { class: 'tenue' }, 'È richiesto iOS 16.4 o successivo.')); }
async function attiva() {
  try {
    if (await Notification.requestPermission() !== 'granted') { dire('Avvisi non autorizzati. Possono essere abilitati dalle impostazioni del telefono.'); disegna(); return; }
    await iscrivi(); dire('Avvisi attivi su questo dispositivo.');
  } catch (e) { dire(e.message || 'Attivazione non riuscita.'); }
  disegna();
}
async function iscrivi() {
  const r = await navigator.serviceWorker.ready; let s = await r.pushManager.getSubscription();
  if (!s) { const k = (await api('config')).chiave.replace(/-/g, '+').replace(/_/g, '/'); s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(k), c => c.charCodeAt(0)) }); }
  await api('dispositivo', { endpoint: s.endpoint }); mem.set('iscritto', Date.now());
}
$('#apriMenu').addEventListener('click', () => {
  const n = !('Notification' in self) ? 'Non disponibili su questo dispositivo' : !S.dati.alert ? 'Non abilitati dalla segreteria' : Notification.permission === 'granted' ? 'Attivi su questo dispositivo' : Notification.permission === 'denied' ? 'Bloccati nelle impostazioni del telefono' : 'Da attivare';
  mostra('Impostazioni', el('dl', {}, el('div', {}, el('dt', {}, 'Utente'), el('dd', {}, S.dati.nome)), el('div', {}, el('dt', {}, 'Avvisi'), el('dd', {}, n))),
    el('div', { class: 'pila' }, S.dati.alert && 'Notification' in self && Notification.permission === 'default' ? el('button', { onclick: () => { scheda.close(); attiva(); } }, 'Attiva gli avvisi') : null, ios && !installata ? el('button', { onclick: guidaIos }, 'Aggiungi alla schermata Home') : null,
      el('button', { onclick: () => { scheda.close(); carica(); } }, 'Aggiorna ora'),
      el('button', { onclick: async () => { try { await api('esci'); } catch (e) { if (e.rete) { dire(e.message); return; } } try { const s = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (s) await s.unsubscribe(); } catch (e) { /* nessuna iscrizione */ } pulisci(); ingresso(); } }, 'Esci da questo dispositivo')));
});
function daIndirizzo(id) { const x = id || decodeURIComponent(location.hash.slice(1)); if (!x || !S.dati) return; if (location.hash) history.replaceState(null, '', location.pathname); const e = S.dati.eventi.find(y => y.id === x); if (e) apri(e); }

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* l'app funziona anche senza */ });
  navigator.serviceWorker.addEventListener('message', async e => { if (S.token) { await carica(); if (e.data.apri) daIndirizzo(e.data.apri); } });
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.token && Date.now() - ultimo > 60000 && !scheda.open) carica(); });
if (!/^https?:\/\//.test(self.APP_API)) vista.replaceChildren(el('p', { class: 'vuoto' }, 'Configurazione incompleta: inserire l\'indirizzo del servizio nel file config.js.'));
else if (S.token) { if (S.dati) disegna(); carica().then(() => { if ('Notification' in self && Notification.permission === 'granted' && S.dati && S.dati.alert && Date.now() - (mem.get('iscritto') || 0) > 864e5) iscrivi().catch(() => { /* nuovo tentativo al prossimo avvio */ }); }); }
else ingresso();
