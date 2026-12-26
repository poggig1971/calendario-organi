'use strict';
const $ = s => document.querySelector(s), vista = $('#vista'), scheda = $('#scheda');
const LIV = { REG: 'ANCE Piemonte', NAZ: 'ANCE nazionale', CONF: 'Confindustria Piemonte' }, CARICHE = ['Componente', 'Invitato', 'Esperto', 'Presidente', 'Vice Presidente', 'Presidente Associazione Territoriale', 'Coordinatore', 'Tesoriere', 'Direttore', 'Funzionario'];
// La sessione dura i giorni previsti in configurazione, oppure fino a Esci
const mem = { get: () => { try { return localStorage.getItem('gestione'); } catch (e) { return null; } }, set: v => { try { v ? localStorage.setItem('gestione', v) : localStorage.removeItem('gestione'); } catch (e) { /* memoria non disponibile */ } } };
const S = { token: mem.get(), d: null, modo: 'organi', org: '', cerca: '', tipo: '', tutte: false, ordine: 'carica', aperti: {} };

function el(t, a, ...figli) {
  const n = document.createElement(t);
  for (const k in a || {}) { if (k.startsWith('on')) n.addEventListener(k.slice(2), a[k]); else if (a[k] === true) n.setAttribute(k, ''); else if (a[k] !== false && a[k] != null) n.setAttribute(k, a[k]); }
  n.append(...figli.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false)); return n;
}
const piano = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const trova = (p, q) => piano(q).split(/\s+/).every(w => piano(p.nome + ' ' + p.email + ' ' + p.ente).includes(w));
const di = (sigla, nome) => S.d.incarichi.find(i => i.sigla === sigla && i.nome === nome);
// Ordine degli elenchi. Chi ha piu' cariche compare nel gruppo piu' alto
const GRUPPI = ['Presidente', 'Vice Presidenti', 'Presidenti delle Associazioni Territoriali', 'Coordinatori', 'Altre cariche', 'Componenti', 'Invitati', 'Esperti', 'Direttori e funzionari'];
// Organi il cui elenco comprende per intero un altro organo, mostrato in un blocco richiudibile
const COMPRENDE = { CG: 'CP' };
// Direttori e funzionari si riconoscono dalla carica oppure dall'indirizzo e-mail dell'associazione, salvo che siano Presidenti
const UFFICI = /@(cce\.to\.it|cce\.al\.it|confindustriacuneo\.it|cnvv\.it|ancenovaravercelli\.it|ui\.asti\.it|uivco\.vb\.it|confindustria\.aosta\.it|ancebiella\.it|ancepiemonte\.it)$/i;
const ufficio = p => UFFICI.test(p.email) && !S.d.incarichi.some(i => i.nome === p.nome && /presidente/i.test(i.carica));
function gruppo(p, c) {
  if (/direttore|funzionari/i.test(c)) return 8;
  if (/invitat/i.test(c)) return ufficio(p) ? 8 : 6;
  if (/^espert/i.test(c)) return ufficio(p) ? 8 : 7;
  if (/^presidente( ance piemonte)?\s*(,|$)/i.test(c)) return 0;
  if (/^vice\s*presidente/i.test(c)) return 1;
  if (/^presidente (di )?(ance|associazione territoriale)/i.test(c)) return 2;
  if (/coordinator|^rappresentante/i.test(c)) return 3;
  if (/^(componente( elettivo)?|proboviro|effettivo|supplente)$/i.test(c)) return ufficio(p) ? 8 : 5;
  return 4;
}
// Date del foglio nel formato gg/mm/aaaa: vale la piu' recente fra dati personali e incarico
const chiave = d => /^\d{2}\/\d{2}\/\d{4}$/.test(d || '') ? d.split('/').reverse().join('') : '';
const recente = (a, b) => (chiave(b) > chiave(a) ? b : a) || '';
let tMsg; const msg = $('#messaggio');
/** Il messaggio va dentro la scheda quando e' aperta, altrimenti resterebbe coperto. */
function posa() { (scheda.open ? scheda : document.body).append(msg); }
function dire(t, annulla) { const m = msg; posa(); m.replaceChildren(el('span', {}, t), annulla ? el('button', { onclick: () => { m.classList.remove('su'); annulla(); } }, 'Annulla') : ''); m.classList.add('su'); clearTimeout(tMsg); tMsg = setTimeout(() => m.classList.remove('su'), annulla ? 9000 : 4500); }

async function api(azione, dati) {
  let r;
  try { r = await (await fetch(self.APP_API, { method: 'POST', body: JSON.stringify({ azione, ambito: 'gestione', token: S.token, ...dati }) })).json(); }
  catch (e) { throw new Error('Connessione non disponibile. La modifica potrebbe non essere stata salvata: aggiornare la pagina.'); }
  if (!r.ok) { if (r.uscita) { fuori(); ingresso(); } throw new Error(r.errore); }
  return r;
}
let coda = Promise.resolve();
/** Le modifiche partono una alla volta e la pagina si aggiorna con i dati riletti dal foglio. */
function salva(azione, dati, ok, annulla, riga) {
  if (riga) riga.classList.add('salva');
  dire('Salvataggio in corso…');
  const p = coda.then(() => api(azione, dati)).then(r => { S.d = r; if (ok) dire(ok, annulla); disegna(); return true; }, e => { dire(e.message); if (S.token) disegna(); return false; });
  coda = p; return p;
}
function fuori() { S.token = S.d = null; mem.set(null); if (scheda.open) scheda.close(); $('#esci').hidden = true; }

function modulo(titolo, testo, campo, bottone, invia, sotto) {
  const err = el('p', { class: 'errore', role: 'alert' }), b = el('button', { class: 'pieno', type: 'submit' }, bottone);
  vista.replaceChildren(el('form', { class: 'ingresso', novalidate: true, onsubmit: async e => { e.preventDefault(); err.textContent = ''; b.disabled = true; try { await invia(campo.value.trim()); } catch (x) { err.textContent = x.message; } b.disabled = false; } },
    el('h2', {}, titolo), el('p', { class: 'tenue' }, testo), el('label', { for: campo.id }, campo.dataset.nome), campo, err, b, sotto));
  campo.focus();
}
function ingresso() {
  const c = el('input', { id: 'email', type: 'email', autocomplete: 'email', 'data-nome': 'Indirizzo e-mail' });
  modulo('Accesso riservato', 'Pagina riservata all\'ufficio. Un codice verrà inviato all\'indirizzo, se autorizzato.', c, 'Invia il codice', async v => { await api('codice', { email: v }); codice(v); });
}
function codice(email) {
  const c = el('input', { id: 'cod', class: 'codice', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, 'data-nome': 'Codice di 6 cifre' });
  modulo('Codice di accesso', 'Se ' + email + ' è autorizzato, il codice arriverà entro qualche minuto.', c, 'Accedi', async v => { S.token = (await api('entra', { email, codice: v })).token; mem.set(S.token); await carica(); }, el('button', { type: 'button', class: 'largo', onclick: ingresso }, 'Cambia indirizzo o richiedi un altro codice'));
}
async function carica() {
  vista.replaceChildren(el('p', { class: 'vuoto' }, 'Caricamento dei componenti…'));
  try { S.d = await api('gestione'); } catch (e) { if (S.token) vista.replaceChildren(el('p', { class: 'vuoto' }, e.message), el('button', { class: 'pieno', onclick: carica }, 'Riprova')); return; }
  if (!S.org) S.org = S.d.organi[0].sigla;
  disegna();
}

// ---------- Azioni ----------
function metti(p, o, carica, conferma) {
  const gia = di(o.sigla, p.nome);
  if (o.livello === 'CONF' && !gia && !conferma) {
    if (!confirm('Gli appuntamenti di Confindustria sono riservati alla Presidente. Consentirne la vista anche a ' + p.nome + '?')) { disegna(); return Promise.resolve(false); }
    conferma = true;
  }
  return salva('gestioneIncarico', { nome: p.nome, sigla: o.sigla, carica, attivo: true, conferma }, gia ? 'Carica aggiornata.' : 'Aggiunto a ' + o.nome + ': ' + p.nome + '.');
}
function togli(p, o) { const c = di(o.sigla, p.nome).carica; return salva('gestioneIncarico', { nome: p.nome, sigla: o.sigla, attivo: false }, 'Tolto da ' + o.nome + ': ' + p.nome + '.', () => metti(p, o, c, true)); }
function persona(p, cambi, ok) { return salva('gestionePersona', { prima: p.nome, nome: p.nome, email: p.email, ente: p.ente, alert: p.alert, ...cambi }, ok); }

/** Casella della carica: se il testo non ci sta, viene riportato per intero sotto la casella. */
function casella(classe, i, etichetta, cambia) {
  return el('div', { class: classe }, el('input', { list: 'cariche', value: i.carica, title: i.carica, 'aria-label': etichetta, onchange: e => { const v = e.target.value.trim(); if (v && v !== i.carica) cambia(v); else e.target.value = i.carica; } }), el('small', { class: 'intera', 'aria-hidden': 'true' }, i.carica));
}
function intere() { const t = [...document.querySelectorAll('.intera')].map(n => [n, n.previousSibling.scrollWidth > n.previousSibling.clientWidth + 1]); t.forEach(([n, su]) => n.classList.toggle('su', su)); }
addEventListener('resize', intere);

function riga(p, o) {
  const i = o && di(o.sigla, p.nome), n = S.d.incarichi.filter(x => x.nome === p.nome).length, r = el('div', { class: 'r' + (o ? i ? '' : ' fuori' : ' pers'), role: 'group', 'aria-label': p.nome });
  const blocca = f => { r.classList.add('salva'); return f; };
  r.append(
    o ? el('input', { type: 'checkbox', checked: !!i, 'aria-label': p.nome + ' in ' + o.nome, onchange: e => blocca(e.target.checked ? metti(p, o, { Invitati: 'Invitato', Esperti: 'Esperto', 'Direttori e funzionari': 'Funzionario' }[S.tipo] || 'Componente') : togli(p, o)) }) : el('span'),
    el('div', {}, el('strong', {}, p.nome), el('small', {}, [p.ente, o ? '' : n === 1 ? '1 organo' : n + ' organi'].filter(Boolean).join(', ')),
      el('small', { class: 'agg', title: 'Dati personali: ' + (p.data || 'data non indicata') + (i && i.data ? '. Incarico: ' + i.data : '') }, 'Aggiornato il ' + (recente(p.data, i && i.data) || '(data non indicata)')), i && i.stato === 'DA VERIFICARE' ? el('div', {}, el('span', { class: 'et MODIFICATO', title: i.note }, 'Da verificare'), ' ', el('button', { class: 'conf', title: i.note, onclick: () => blocca(metti(p, o, i.carica, true)) }, 'Conferma')) : null),
    i ? casella('c', i, 'Carica di ' + p.nome, v => blocca(metti(p, o, v))) : el('span', { class: 'c' + (o ? '' : ' elencati') }, o ? '' : S.d.organi.filter(x => di(x.sigla, p.nome)).map(x => x.nome).join(', ')),
    el('input', { class: 'm' + (p.email ? '' : ' manca'), type: 'email', value: p.email, placeholder: 'E-mail mancante', 'aria-label': 'E-mail di ' + p.nome, onchange: e => blocca(persona(p, { email: e.target.value.trim(), alert: p.alert && !!e.target.value.trim() }, 'E-mail di ' + p.nome + ' aggiornata.')) }),
    el('label', { class: 'avv' }, el('input', { type: 'checkbox', checked: p.alert, 'aria-label': 'Avvisi a ' + p.nome, onchange: e => blocca(persona(p, { alert: e.target.checked }, 'Avvisi ' + (e.target.checked ? 'attivati' : 'disattivati') + ' per ' + p.nome + '.')) }), 'Avvisi'),
    el('button', { class: 'sch', onclick: () => apri(p.nome) }, 'Scheda'));
  return r;
}

// ---------- Vista ----------
function disegna() {
  const y = scrollY, attivo = document.activeElement && document.activeElement.id, pos = attivo === 'cerca' ? document.activeElement.selectionStart : 0, nav = $('nav.elenco'), ny = nav ? nav.scrollTop : 0;
  $('#esci').hidden = false;
  const modi = { organi: 'Per organo', persone: 'Per persona' };
  vista.replaceChildren(
    el('datalist', { id: 'cariche' }, CARICHE.map(c => el('option', { value: c }))),
    el('div', { class: 'barra' }, el('div', { class: 'schede due2', role: 'group', 'aria-label': 'Vista' }, Object.keys(modi).map(m => el('button', { 'aria-pressed': String(S.modo === m), onclick: () => { S.modo = m; S.cerca = ''; S.tipo = ''; disegna(); } }, modi[m]))), el('button', { onclick: () => apri(null) }, 'Nuova persona')),
    S.modo === 'organi' ? perOrgano() : perPersona());
  if (attivo === 'cerca') { const c = $('#cerca'); c.focus(); c.setSelectionRange(pos, pos); }
  if ($('nav.elenco')) $('nav.elenco').scrollTop = ny;
  scrollTo(0, y); intere();
  if (scheda.open && scheda.dataset.nome) { if (S.d.persone.some(p => p.nome === scheda.dataset.nome)) apri(scheda.dataset.nome); else scheda.close(); }
}
function campoCerca(nome) { return el('div', {}, el('label', { for: 'cerca' }, nome), el('input', { id: 'cerca', type: 'search', value: S.cerca, autocomplete: 'off', placeholder: 'Nome, e-mail o territoriale', oninput: e => { S.cerca = e.target.value; disegna(); } })); }
function perOrgano() {
  const o = S.d.organi.find(x => x.sigla === S.org) || S.d.organi[0], num = s => S.d.incarichi.filter(i => i.sigla === s).length, vai = s => { S.org = s; S.cerca = ''; S.tipo = ''; S.tutte = false; disegna(); };
  const gruppi = Object.keys(LIV).map(l => [LIV[l], S.d.organi.filter(x => x.livello === l)]);
  const g = p => gruppo(p, di(o.sigla, p.nome).carica), alfa = (a, b) => a.nome.localeCompare(b.nome, 'it'), supplente = p => /supplente/i.test(di(o.sigla, p.nome).carica) ? 1 : 0;
  const modi = { carica: (a, b) => g(a) - g(b) || supplente(a) - supplente(b) || alfa(a, b), nome: alfa, ente: (a, b) => (a.ente || 'zzz').localeCompare(b.ente || 'zzz', 'it') || alfa(a, b) };
  const dentro = S.d.persone.filter(p => di(o.sigla, p.nome)).sort(modi[S.ordine]);
  const visti = dentro.filter(p => (!S.tipo || GRUPPI[g(p)] === S.tipo) && trova(p, S.cerca)), altri = S.cerca.trim().length > 1 || S.tutte ? S.d.persone.filter(p => !di(o.sigla, p.nome) && trova(p, S.cerca)).sort(alfa) : [];
  const presenti = GRUPPI.filter(n => dentro.some(p => GRUPPI[g(p)] === n));
  const mail = visti.filter(p => p.email).map(p => p.email);
  return el('div', { class: 'colonne' },
    el('nav', { class: 'elenco', 'aria-label': 'Organi' }, gruppi.map(g => [el('h3', {}, g[0]), ...g[1].map(x => el('button', { 'aria-current': String(x === o), onclick: () => vai(x.sigla) }, x.nome, el('b', {}, String(num(x.sigla)))))])),
    el('section', { class: 'pannello' },
      el('div', { class: 'solo' }, el('label', { for: 'so' }, 'Organo'), el('select', { id: 'so', onchange: e => vai(e.target.value) }, gruppi.map(g => el('optgroup', { label: g[0] }, g[1].map(x => el('option', { value: x.sigla, selected: x === o }, x.nome + ' (' + num(x.sigla) + ')')))))),
      el('h2', {}, o.nome), el('p', { class: 'conta' }, dentro.length === 1 ? '1 persona' : dentro.length + ' persone'),
      el('div', { class: 'strumenti' }, campoCerca('Cerca, anche per aggiungere'), el('div', {}, el('label', { for: 'ft' }, 'Mostra'), el('select', { id: 'ft', onchange: e => { S.tipo = e.target.value; disegna(); } }, ['', ...presenti].map(t => el('option', { value: t, selected: t === S.tipo }, t || 'Tutti')))),
        el('div', {}, el('label', { for: 'or' }, 'Ordina'), el('select', { id: 'or', onchange: e => { S.ordine = e.target.value; disegna(); } }, [['carica', 'Per carica'], ['nome', 'Per nome'], ['ente', 'Per territoriale']].map(t => el('option', { value: t[0], selected: t[0] === S.ordine }, t[1])))),
        el('button', { disabled: !mail.length, onclick: async () => { try { await navigator.clipboard.writeText(mail.join('; ')); dire(mail.length + ' indirizzi copiati. Per l\'invio usare la copia nascosta.'); } catch (e) { dire('Copia non riuscita.'); } } }, 'Copia e-mail')),
      visti.length ? elencoOrgano(o, visti, g) : el('p', { class: 'vuoto' }, dentro.length ? 'Nessun nominativo corrisponde alla ricerca.' : 'Nessuna persona in questo organo.'),
      altri.length ? [el('h3', { class: 'giorno' }, 'Non presenti in questo organo: mettere il segno di spunta per aggiungere'), ...altri.map(p => riga(p, o))] : null,
      el('button', { class: 'largo', onclick: () => { S.tutte = !S.tutte; disegna(); } }, S.tutte ? 'Nascondi chi non è nell\'organo' : 'Mostra anche chi non è nell\'organo')));
}
/** Per carica: gruppi con titolo. Se l'organo ne comprende un altro, quelle persone stanno in un blocco che si apre con la freccia. */
function elencoOrgano(o, visti, g) {
  const righe = l => l.map(p => riga(p, o));
  if (S.ordine !== 'carica') return righe(visti);
  const gruppi = l => GRUPPI.map((n, k) => { const x = l.filter(p => g(p) === k); return x.length ? [el('h3', { class: 'gruppo' }, n, el('b', {}, String(x.length))), righe(x)] : null; });
  const sotto = S.d.organi.find(x => x.sigla === COMPRENDE[o.sigla]), suoi = sotto ? visti.filter(p => di(sotto.sigla, p.nome)) : [];
  if (!suoi.length) return gruppi(visti);
  const aperto = !!(S.aperti[o.sigla] || S.cerca.trim() || S.tipo);
  return [el('button', { id: 'blocco', class: 'blocco', 'aria-expanded': String(aperto), onclick: () => { S.aperti[o.sigla] = !aperto; disegna(); $('#blocco').focus(); } }, el('span', { class: 'freccia', 'aria-hidden': 'true' }), sotto.nome, el('b', {}, String(suoi.length))),
    aperto ? el('div', { class: 'interno' }, gruppi(suoi)) : null, gruppi(visti.filter(p => !suoi.includes(p)))];
}
function perPersona() {
  const l = S.d.persone.filter(p => trova(p, S.cerca) && (!S.tipo || (S.tipo === 'si' ? p.alert : !p.email))).sort((a, b) => a.nome.localeCompare(b.nome, 'it'));
  return el('section', { class: 'pannello' }, el('div', { class: 'strumenti' }, campoCerca('Cerca una persona'), el('div', {}, el('label', { for: 'ft' }, 'Mostra'), el('select', { id: 'ft', onchange: e => { S.tipo = e.target.value; disegna(); } }, [['', 'Tutte'], ['si', 'Con avvisi attivi'], ['no', 'Senza e-mail']].map(t => el('option', { value: t[0], selected: t[0] === S.tipo }, t[1]))))),
    el('p', { class: 'conta' }, l.length + ' persone'), l.map(p => riga(p, null)));
}

// ---------- Scheda della persona ----------
/** Prima gli organi di cui la persona fa parte, con la carica; poi, in forma compatta, quelli in cui aggiungerla. */
function organiDi(p) {
  const suoi = S.d.organi.filter(o => di(o.sigla, p.nome)), altri = S.d.organi.filter(o => !di(o.sigla, p.nome));
  const spunta = (o, si) => el('input', { type: 'checkbox', id: 'x' + o.sigla, checked: si, onchange: e => e.target.checked ? metti(p, o, 'Componente') : togli(p, o) });
  const perLivello = (l, f) => Object.keys(LIV).map(k => { const x = l.filter(o => o.livello === k); return x.length ? [el('p', { class: 'livello' }, LIV[k]), f(x)] : null; });
  return el('section', { class: 'suoi' },
    el('h3', {}, 'Fa parte di ' + (suoi.length === 1 ? '1 organo' : suoi.length + ' organi')),
    suoi.length ? perLivello(suoi, l => el('div', { class: 'orgs' }, l.map(o => { const i = di(o.sigla, p.nome); return el('div', { class: 'o' }, spunta(o, true), el('label', { for: 'x' + o.sigla }, o.nome, i.data ? el('small', { class: 'agg' }, 'Aggiornato il ' + i.data) : null), casella('ca', i, 'Carica in ' + o.nome, v => metti(p, o, v))); }))) : el('p', { class: 'tenue' }, 'Nessun organo.'),
    altri.length ? [el('h3', {}, 'Aggiungi ad altri organi'), perLivello(altri, l => el('div', { class: 'altri' }, l.map(o => el('div', { class: 'a' }, spunta(o, false), el('label', { for: 'x' + o.sigla }, o.nome)))))] : null);
}
function apri(nome) {
  const p = nome ? S.d.persone.find(x => x.nome === nome) : { nome: '', email: '', ente: '', alert: false }, y = scheda.open && scheda.dataset.nome === nome ? scheda.scrollTop : 0;
  const c = (id, t, v, extra) => [el('label', { for: id }, t), el('input', { id, value: v, ...extra })], err = el('p', { class: 'errore', role: 'alert' });
  scheda.dataset.nome = nome || '';
  const al = el('input', { type: 'checkbox', id: 'pa', checked: p.alert });
  scheda.replaceChildren(el('div', { class: 'dentro' }, el('div', { class: 'testa' }, el('h2', {}, nome || 'Nuova persona'), el('button', { 'aria-label': 'Chiudi', onclick: () => scheda.close() }, '×')),
    el('div', { class: nome ? 'affianca' : '' }, el('section', { class: 'dati' }, nome ? el('h3', {}, 'Dati personali', el('small', { class: 'agg' }, 'Aggiornati il ' + (p.data || '(data non indicata)'))) : null, ...c('pn', 'Cognome e nome', p.nome, { autocomplete: 'off' }), ...c('pe', 'E-mail', p.email, { type: 'email', autocomplete: 'off' }), ...c('pt', 'Territoriale o ente', p.ente, { autocomplete: 'off' }),
    el('label', { class: 'avv' }, al, 'Riceve gli avvisi sull\'app'), err,
    el('button', { class: 'pieno', onclick: async e => {
      const v = { prima: nome || '', nome: $('#pn').value.trim().replace(/\s+/g, ' '), email: $('#pe').value.trim(), ente: $('#pt').value.trim(), alert: al.checked }; e.target.disabled = true; err.textContent = '';
      try { await (coda = coda.then(() => api('gestionePersona', v)).then(r => { S.d = r; })); scheda.dataset.nome = v.nome; disegna(); dire('Dati salvati.'); } catch (x) { coda = Promise.resolve(); err.textContent = x.message; e.target.disabled = false; }
    } }, nome ? 'Salva i dati' : 'Crea la persona'),
    nome ? el('div', { class: 'elimina' }, el('button', { class: 'largo rosso', onclick: async () => { if (confirm('Eliminare ' + nome + ' dall\'elenco e da tutti gli organi?') && await salva('gestioneElimina', { nome }, 'Eliminazione effettuata: ' + nome + '.')) scheda.close(); } }, 'Elimina dall\'elenco')) : el('p', { class: 'tenue' }, 'Dopo il salvataggio sarà possibile scegliere gli organi.')),
    nome ? organiDi(p) : null)));
  if (!scheda.open) scheda.showModal();
  scheda.scrollTop = y; intere(); posa();
}
scheda.addEventListener('close', () => { scheda.dataset.nome = ''; posa(); });
$('#esci').addEventListener('click', async () => { try { await api('esci'); } catch (e) { /* il gettone viene comunque dimenticato */ } fuori(); ingresso(); });
if (!/^https?:\/\//.test(self.APP_API)) vista.replaceChildren(el('p', { class: 'vuoto' }, 'Configurazione incompleta: inserire l\'indirizzo del servizio nel file config.js.'));
else if (S.token) carica(); else ingresso();
