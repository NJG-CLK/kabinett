/* ============================================================================
   KABINETT – Online-Schicht  (window.KabinettNetz)
   ----------------------------------------------------------------------------
   Unabhängig von der Spiellogik. Das Spiel hängt sich nur über wenige Hooks ein:
     KabinettNetz.konfig({ fuehreAus, holeZustand, setzeZustand, sichtFuer, erlaubt })

   Prinzip (host-autoritativ):
     * Der Host (Raum-Ersteller) rechnet das Spiel (dispatch) und verteilt den Zustand.
     * Mitspieler schicken nur Aktionen:  KabinettNetz.sendeAktion({typ:..., ...})
     * Jeder Spieler bekommt NUR seine eigene Sicht  (sichtFuer entfernt fremde Geheimnisse).

   Kanäle (Supabase Realtime, keine Tabellen):
     kab-<CODE>            öffentlich: Presence, Chat, Reaktionen, "Warten auf ..."
     kab-<CODE>-in-<cid>   "Postfach" je Gerät: Zustand/Anfragen/Aktionen (privat gemeint)
   Hinweis: Das ist Schutz gegen versehentliches Spicken unter Freunden, kein Schutz gegen
   Leute, die den Quellcode manipulieren (Realtime-Kanäle sind ohne Login öffentlich).

   Ausfallsicherheit:
     * Jede Aktion/Eingabe eines Mitspielers liegt in einer Ausgangsliste, bis der Host sie quittiert ('ok').
     * Der Host schickt alle 4 s einen "Puls" mit Sicht-Nummern; wer etwas verpasst hat, meldet sich ('hallo').
     * Tote Verbindungen (Handysperre) werden per Ping/Echo erkannt und hart neu aufgebaut.
     * Die zwei ältesten Nachfolger haben eine Kopie des Spielstands und übernehmen gestaffelt.

   Mehrere unabhängige Instanzen (für Tests):  KabinettNetz.neu({cid:'a', speicherPrefix:'a_'})
   ========================================================================== */
(function(){
'use strict';

/* ---------------------------------------------------------------- Hilfsfunktionen */
const ALPHABET = 'ABCDEFGHKLMNPRSTUVWXYZ';           // ohne I, J, O, Q (verwechselbar)
function zufallsText(n, abc){
  const a = abc || 'abcdefghijkmnpqrstuvwxyz23456789';
  let s = '';
  const buf = new Uint32Array(n);
  (window.crypto || window.msCrypto).getRandomValues(buf);
  for(let i = 0; i < n; i++) s += a[buf[i] % a.length];
  return s;
}
function zufallsCode(){ return zufallsText(4, ALPHABET); }
function normCode(c){ return String(c || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); }
function geraetTyp(){
  const ua = navigator.userAgent || '';
  if(/iPhone|iPod/.test(ua)) return 'iphone';
  if(/iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'tablet';
  if(/Android/.test(ua)) return /Mobile/.test(ua) ? 'android' : 'tablet';
  return 'pc';
}
function ls(k, v){            // localStorage sicher lesen (v undefined) / schreiben / löschen (v === null)
  try{
    if(v === undefined){ const r = localStorage.getItem(k); return r ? JSON.parse(r) : null; }
    if(v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v));
  }catch(e){}
  return null;
}
function warte(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
function klon(o){ return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }

/* ---------------------------------------------------------------- Packen (gzip + Base64, in Stücken) */
const STUECK = 40000;   // Zeichen je Nachricht (Realtime-Limit liegt weit darüber, das ist sicher)
function bytesZuB64(bytes){
  let s = '';
  for(let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function b64ZuBytes(b64){
  const s = atob(b64); const b = new Uint8Array(s.length);
  for(let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
}
async function packen(obj){
  const json = JSON.stringify(obj);
  if(typeof CompressionStream === 'function'){
    try{
      const st = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
      const buf = await new Response(st).arrayBuffer();
      return 'z:' + bytesZuB64(new Uint8Array(buf));
    }catch(e){}
  }
  return 'j:' + json;
}
async function entpacken(text){
  if(text.slice(0, 2) === 'j:') return JSON.parse(text.slice(2));
  const st = new Blob([b64ZuBytes(text.slice(2))]).stream().pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(await new Response(st).text());
}

/* ---------------------------------------------------------------- Wortfilter (Namen + Chat) */
// Wörter, die ab Wortanfang gesperrt sind (längere, eindeutige Stämme)
const FILTER_STAMM = ['arschloch','arschgeige','hurensohn','wichser','wixer','fotze','schlampe','scheiss','scheisse','scheiße',
  'fick','ficke','kackbratze','spast','behindert','schwuchtel','nutte','pisser','vollidiot','missgeburt','drecksau',
  'fuck','shit','bitch','asshole','bastard','cunt','whore','slut','nigg','faggot','retard','motherf','dickhead','pussy',
  'nazi','hitler','kanake','neger','zigeuner','judensau'];
// Wörter, die nur exakt gesperrt sind (kurz, sonst Fehlalarme)
const FILTER_EXAKT = ['mongo','arsch','hure','dick','cock','kacke','piss','pimmel','schwanz','titten','fotz','pfosten','depp','idiot','trottel','lappen','wix','ass','nazis'];
function normWort(w){
  w = w.toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss');
  w = w.replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't')
       .replace(/@/g, 'a').replace(/\$/g, 's').replace(/!/g, 'i');
  return w.replace(/(.)\1+/g, '$1');      // "fuuuck" -> "fuck"
}
const NORM_STAMM = FILTER_STAMM.map(normWort), NORM_EXAKT = FILTER_EXAKT.map(normWort);
function wortSchlecht(w){
  const n = normWort(w);
  if(!n) return false;
  return NORM_EXAKT.indexOf(n) !== -1 || NORM_STAMM.some(function(s){ return n.indexOf(s) === 0 || (s.length >= 5 && n.indexOf(s) !== -1); });
}
const WORT_RE = /[A-Za-zÄÖÜäöüß0-9@$!]+/g;
const Filter = {
  // Ersetzt unpassende Wörter durch Sternchen
  maskiere: function(text){
    text = String(text == null ? '' : text);
    let r = text.replace(WORT_RE, function(w){ return wortSchlecht(w) ? new Array(w.length + 1).join('*') : w; });
    // zusätzlich: getrennte Buchstaben ("f u c k") und Lücken-Tricks
    const kompakt = normWort(text.replace(/[^A-Za-zÄÖÜäöüß0-9@$!]+/g, ''));
    if(kompakt.length <= 24 && NORM_STAMM.some(function(s){ return s.length >= 4 && kompakt.indexOf(s) !== -1; }) && r === text){
      r = new Array(text.length + 1).join('*');
    }
    return r;
  },
  istSauber: function(text){ return Filter.maskiere(text) === String(text); },
  // Prüft einen Spielernamen: {ok, name, grund}
  pruefeName: function(name){
    name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 16);
    if(name.length < 2) return {ok: false, name: name, grund: 'Der Name ist zu kurz (mindestens 2 Zeichen).'};
    if(!Filter.istSauber(name)) return {ok: false, name: name, grund: 'Dieser Name ist nicht erlaubt. Such dir einen anderen aus.'};
    return {ok: true, name: name, grund: ''};
  }
};

/* ---------------------------------------------------------------- Standard-Sicht (Geheimnisse entfernen) */
// Passt zum Aufbau von state in index.html. Das Spiel kann konfig({sichtFuer}) setzen, um es anzupassen.
function standardSicht(state, spielerId){
  if(!state) return state;
  const s = klon(state);
  delete s.rng; delete s.seed;                          // Zufall bleibt beim Host (sonst vorhersagbar)
  (s.spieler || []).forEach(function(p){
    if(p.id !== spielerId && p.geheim) p.geheim = {id: '?', name: 'Geheimauftrag', ziel: '', verdeckt: true};
  });
  const r = s.regieren;
  if(r){
    if(Array.isArray(r.stimmen) && !r.ergebnis){        // Stimmen anderer bleiben bis zur Auswertung geheim
      r.stimmen = r.stimmen.map(function(x){ return x.id === spielerId ? x : {id: x.id, ja: null, verdeckt: true}; });
    }
  }
  if(s.lobbyOffen && s.lobbyOffen.spielerId !== spielerId && !s.lobbyOffen.aufgedeckt){
    s.lobbyOffen = {spielerId: s.lobbyOffen.spielerId, aufgedeckt: false, verdeckt: true, angebot: null, bonus: null, wirdEnthuellt: null};
  }
  // Verräter-Modus: Verräter-Identität und Aufgaben nur für Verräter sichtbar (BAUAUFTRAG-7, Abschnitt C)
  if(s.verraeter && s.verraeter.spielerId && s.verraeter.spielerId !== spielerId){
    // Verräter-Aufgaben verbergen
    s.verraeter.aufgaben = [];
    // Verräter-ID nur in Verdachtsrunden/Enthüllung sichtbar
    if(s.phase !== 'verraeter_vermutung1' && s.phase !== 'verraeter_vermutung2' && s.phase !== 'verraeter_enthuellung'){
      s.verraeter.spielerId = null;
    }
  }
  return s;
}

/* ---------------------------------------------------------------- Supabase laden */
let sbModul = null;
function sbLaden(){
  const C = window.KABINETT_SB;
  if(!C) return Promise.reject(new Error('online/config.js fehlt'));
  if(!sbModul) sbModul = import(C.esm);
  return sbModul;
}

/* ---------------------------------------------------------------- Zeiten (ms) */
const ZEIT = {
  tick: 500,            // Takt der Überwachung
  puls: 4000,           // Host -> alle
  stumm: 12500,         // so lange nichts vom Host -> Verbindung prüfen
  pruefFrist: 2500,     // Antwortfrist für Ping/Echo
  hostSelbst: 10000,    // Host prüft seine Verbindung
  gnade: 8000,          // Host weg -> Nachfolger wartet so lange
  staffel: 2500,        // ... jeder weitere Nachfolger zusätzlich
  wiederholen: [1500, 3000, 5000],
  aufgeben: 60000,
  stueckAlt: 20000,
  aussetzer: 3000       // kürzere Aussetzer werden nicht als "offline" gemeldet
};
function mitFrist(p, ms, ersatz){
  return new Promise(function(res){
    const t = setTimeout(function(){ res(ersatz); }, ms);
    Promise.resolve(p).then(function(v){ clearTimeout(t); res(v); }, function(){ clearTimeout(t); res(ersatz); });
  });
}
function sichtbar(){ return typeof document === 'undefined' || document.visibilityState !== 'hidden'; }

/* ============================================================================
   Instanz erzeugen
   ========================================================================== */
function erzeugeNetz(opt){
  opt = opt || {};
  const PRE = opt.speicherPrefix || '';
  const K_CID = PRE + 'kabinett_netz_cid', K_SITZ = PRE + 'kabinett_netz_sitzung', K_BACKUP = PRE + 'kabinett_netz_backup';
  const cid = opt.cid || ls(K_CID) || ('c' + zufallsText(10));
  ls(K_CID, cid);

  const SITZUNGS_NR = zufallsText(4);
  const N = {};
  let cfg = {fuehreAus: null, holeZustand: null, setzeZustand: null, sichtFuer: standardSicht, erlaubt: null};
  let R = null;                      // Raum-Zustand (null = in keinem Raum)
  const hoerer = {};

  function emit(ev){
    const a = Array.prototype.slice.call(arguments, 1);
    (hoerer[ev] || []).slice().forEach(function(f){ try{ f.apply(null, a); }catch(e){ console.error('[KabinettNetz] Hörer-Fehler', ev, e); } });
  }
  N.on = function(ev, f){
    (hoerer[ev] = hoerer[ev] || []).push(f);
    return function(){ hoerer[ev] = (hoerer[ev] || []).filter(function(x){ return x !== f; }); };
  };
  // Ereignisse: zustand(view, meta) · spieler(liste) · status(text) · chat(nachricht) · reaktion(r)
  //             warten(info|null) · anfrage(a) · host(info) · fehler(text) · abgelehnt(info)
  //             ausgang(anzahlOffen) · version({host, ich})
  N.onZustand = function(f){ return N.on('zustand', f); };
  N.onSpieler = function(f){ return N.on('spieler', f); };
  N.onChat = function(f){ return N.on('chat', f); };
  N.onReaktion = function(f){ return N.on('reaktion', f); };
  N.onWarten = function(f){ return N.on('warten', f); };
  N.onAnfrage = function(f){ return N.on('anfrage', f); };
  N.onStatus = function(f){ return N.on('status', f); };
  N.onHost = function(f){ return N.on('host', f); };
  N.onFehler = function(f){ return N.on('fehler', f); };
  N.onAusgang = function(f){ return N.on('ausgang', f); };
  N.onVersion = function(f){ return N.on('version', f); };

  N.filter = Filter;
  N.standardSicht = standardSicht;
  N.neu = erzeugeNetz;
  N.cid = cid;
  N.version = null;

  N.konfig = function(c){
    cfg = Object.assign(cfg, c || {});
    if(c && c.version !== undefined){ N.version = c.version; if(R && R.bereit){ tracken(); versionPruefen(presenceListe()); } }
    return N;
  };

  /* ------------------------------------------------------------ Sitzung (localStorage) */
  function sitzungSpeichern(){
    if(!R) return;
    let z = null;
    if(R.host){ try{ z = cfg.holeZustand ? cfg.holeZustand() : R.zustand; }catch(e){} }
    ls(K_SITZ, {code: R.code, name: R.name, host: R.host, epoche: R.epoche, seit: R.seit, v: R.v,
      zustand: z, zuordnung: R.zuordnung, leise: R.leise, aids: R.host ? R.aids.slice(-100) : [], zeit: Date.now()});
  }
  N.gespeicherteSitzung = function(){
    const s = ls(K_SITZ);
    return (s && s.code && Date.now() - (s.zeit || 0) < 12 * 3600 * 1000) ? {code: s.code, name: s.name, host: !!s.host} : null;
  };

  /* ------------------------------------------------------------ Presence-Auswertung */
  function eigeneMeta(){
    return {id: cid, name: R.name, wunsch: R.wunsch, geraet: geraetTyp(), seit: R.seit, host: R.host, epoche: R.epoche, leise: R.leise,
      ver: cfg.version === undefined ? null : cfg.version, t: Date.now()};
  }
  function tracken(){
    if(!R || !R.pub) return Promise.resolve();
    try{ return mitFrist(R.pub.track(eigeneMeta()), 4000, 'timed out'); }catch(e){ return Promise.resolve('error'); }
  }
  function presenceListe(){      // alle gerade online
    if(!R || !R.pub) return [];
    const st = R.pub.presenceState(), out = [];
    Object.keys(st).forEach(function(k){
      const m = st[k]; if(!m || !m.length) return;
      // nach einem Neuaufbau kann die alte Verbindung noch kurz mit drinstehen: die neueste Meta zählt
      out.push(m.reduce(function(a, b){ return (b.t || 0) >= (a.t || 0) ? b : a; }));
    });
    return out;
  }
  function sortAlter(a, b){ return (a.seit - b.seit) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); }

  function presenceSync(){
    if(!R || !R.pub || R.beendet) return;
    const online = presenceListe(), ids = {};
    online.forEach(function(p){
      ids[p.id] = true;
      const alt = R.spieler[p.id];
      R.spieler[p.id] = {id: p.id, name: p.name, wunsch: p.wunsch, geraet: p.geraet, seit: p.seit, host: !!p.host, epoche: p.epoche || 0, online: true, offlineSeit: null};
      if(p.host && p.leise !== undefined && p.id !== cid) R.leise = !!p.leise;
      if(R.host && p.id !== cid && (!alt || !alt.online)) R.neuOnline[p.id] = true;   // frisch (wieder) da -> Sicht schicken
    });
    Object.keys(R.spieler).forEach(function(k){
      const p = R.spieler[k];
      if(!ids[k] && p.online){ p.online = false; p.offlineSeit = Date.now(); p.gemeldet = false; }
    });
    R.syncGesehen = true;
    if(R.syncWarter){ const f = R.syncWarter; R.syncWarter = null; f(); }
    hostPruefen();
    versionPruefen(online);
    if(R.host){ autoZuordnen(); planeSenden(false); sendeBackup(); }
    emit('spieler', N.spielerListe());
  }
  function versionPruefen(online){
    if(!R || R.host || !R.bereit || cfg.version === undefined) return;
    const h = online.find(function(p){ return p.id === R.hostCid && p.host; });
    if(!h) return;
    const hv = h.ver === undefined ? null : h.ver;
    if(hv === cfg.version) return;
    const schluessel = h.id + '|' + hv + '|' + cfg.version;
    if(R.versionGemeldet === schluessel) return;
    R.versionGemeldet = schluessel;
    emit('version', {host: hv, ich: cfg.version});
  }

  N.spielerListe = function(){
    if(!R) return [];
    const jetzt = Date.now();
    return Object.keys(R.spieler).map(function(k){
      const p = R.spieler[k];
      const weg = !p.online && p.offlineSeit && jetzt - p.offlineSeit >= ZEIT.aussetzer;
      return {id: p.id, name: p.name, geraet: p.geraet, online: !!p.online || !weg, offlineSeit: weg ? p.offlineSeit : null,
        host: R.hostCid === p.id, ich: p.id === cid, spielerId: R.zuordnung[p.id] || null, seit: p.seit};
    }).sort(sortAlter);
  };

  /* ------------------------------------------------------------ Host-Verwaltung */
  function hostAbgeben(hostId, hostName){          // jemand mit neuerer Epoche ist jetzt Host
    if(!R || !R.host) return;
    R.host = false; R.backup = null;
    Object.keys(R.warten).forEach(function(k){ clearTimeout(R.warten[k].timer); });
    R.warten = {};
    tracken(); sitzungSpeichern();
    emit('host', {ich: false, hostId: hostId, name: hostName, verloren: true});
  }
  function neuerHost(hostId, name, epoche){
    const erster = !R.hostCid;
    R.hostCid = hostId; R.epoche = Math.max(R.epoche, epoche || 0);
    R.lebtUm = Date.now(); R.stummRunden = 0;
    if(!erster || !R.host) emit('host', {ich: hostId === cid, hostId: hostId, name: name});
    if(!R.host){ hallo(true, false, true); ausgangNeu(); }      // neuer Host soll mir meine Sicht schicken
  }
  function hostPruefen(){
    if(!R || R.beendet) return;
    const online = presenceListe();
    const hosts = online.filter(function(p){ return p.host; })
      .sort(function(a, b){ return (b.epoche || 0) - (a.epoche || 0) || sortAlter(a, b); });
    if(hosts.length){
      const h = hosts[0];
      // ein Host-Eintrag mit älterer Epoche als schon bekannt ist ein Nachzügler: nicht darauf zurückspringen
      if(!R.host && h.id !== R.hostCid && (h.epoche || 0) < R.epoche) return;
      R.hostWegSeit = 0;
      if(R.host && h.id !== cid){
        const e = h.epoche || 0;
        if(e > R.epoche || (e === R.epoche && h.id < cid)) hostAbgeben(h.id, h.name);
        else return;                                             // ich bleibe Host, der andere gibt ab
      }
      if(R.hostCid !== h.id) neuerHost(h.id, h.name, h.epoche);
      return;
    }
    // Kein Host online: nach der Gnadenfrist übernehmen die Ältesten (gestaffelt), geprüft im Takt
    if(!R.host && !R.hostWegSeit && R.syncGesehen && R.bereit){ R.hostWegSeit = Date.now(); R.fehlerGemeldet = false; }
  }
  function passendeKopie(){
    const bk = R.backup || ls(K_BACKUP);
    return (bk && bk.code === R.code && (bk.epoche || 0) >= R.epoche) ? bk : null;
  }
  function uebernahmePruefen(){
    if(!R || R.host || !R.hostWegSeit || R.getrennt || R.baut || R.uebernimmt) return;
    const online = presenceListe();
    if(online.some(function(p){ return p.host && (p.epoche || 0) >= R.epoche; })){ R.hostWegSeit = 0; return; }
    const rest = online.filter(function(p){ return !p.host; }).sort(sortAlter);
    const platz = rest.findIndex(function(p){ return p.id === cid; });
    if(platz < 0) return;
    const weg = Date.now() - R.hostWegSeit;
    if(weg < ZEIT.gnade + ZEIT.staffel * platz) return;
    const bk = passendeKopie();
    if(bk){ hostUebernahme(bk); return; }
    if(weg >= ZEIT.gnade + ZEIT.staffel * rest.length + 1000 && !R.fehlerGemeldet){
      R.fehlerGemeldet = true;
      emit('fehler', 'Der Host ist weg und es gibt keinen Spielstand zum Übernehmen.');
    }
  }
  async function hostUebernahme(bk){
    const r = R; r.uebernimmt = true;
    r.host = true; r.epoche = Math.max(bk.epoche || 0, r.epoche) + 1; r.v = bk.v || 0; r.hostCid = cid;
    r.zuordnung = bk.zuordnung || {}; r.zustand = bk.zustand || null; r.leise = !!bk.leise;
    r.aids = (bk.aids || []).slice(); r.gesendet = {}; r.letzteHash = {}; r.sicherHash = {}; r.sicherNr = {};
    r.hostWegSeit = 0; r.hostWechselNr++;
    if(bk.zustand && cfg.setzeZustand) cfg.setzeZustand(bk.zustand);
    fehlendeSpieler();
    await tracken();
    r.uebernimmt = false;
    if(R !== r || !r.host) return;
    sitzungSpeichern();
    emit('host', {ich: true, hostId: cid, name: r.name, uebernommen: true});
    ausgangSelbst();
    planeSenden(true); sendeBackup();
    r.pulsUm = 0;
  }
  // Spieler, die im Spiel zugeordnet, aber hier noch unbekannt sind, als "offline" führen
  function fehlendeSpieler(){
    const sp = spielerListeImSpiel();
    Object.keys(R.zuordnung).forEach(function(k){
      if(R.spieler[k] || k === cid) return;
      const t = sp.find(function(p){ return p.id === R.zuordnung[k]; });
      if(t) R.spieler[k] = {id: k, name: t.name, geraet: 'pc', seit: Date.now(), host: false, epoche: 0, online: false, offlineSeit: Date.now(), gemeldet: false};
    });
  }

  /* ------------------------------------------------------------ Kanäle */
  // Abonniert einen Kanal. "verloren(status)" wird bei Fehlern NACH dem erfolgreichen Verbinden gerufen.
  function abonnieren(ch, ms, verloren, wieder){
    return new Promise(function(res, rej){
      let fertig = false;
      const t = setTimeout(function(){ if(!fertig){ fertig = true; rej(new Error('Zeitüberschreitung beim Verbinden (Realtime)')); } }, ms || 10000);
      ch.subscribe(function(status, err){
        if(status === 'SUBSCRIBED'){
          if(!fertig){ fertig = true; clearTimeout(t); res(ch); }
          else if(wieder) wieder();
        }
        else if(status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED'){
          if(!fertig){ fertig = true; clearTimeout(t); rej(new Error('Realtime-Fehler: ' + status + (err && err.message ? ' – ' + err.message : ''))); }
          else if(verloren) verloren(status);
        }
      });
    });
  }
  // Alte Verbindung samt Kanälen wegwerfen (auch wenn sie tot ist: nie länger als 1,5 s warten)
  async function trenne(sb){
    if(!sb) return;
    try{ await mitFrist(sb.removeAllChannels(), 1500); }catch(e){}
    try{ sb.realtime.disconnect(); }catch(e){}
  }

  // Baut eine komplett neue Verbindung auf. Rückrufe älterer Generationen werden ignoriert.
  async function kanaeleAufbauen(r){
    const mod = await sbLaden();
    const C = window.KABINETT_SB;
    const gen = ++r.gen;
    const alt = r.sb;
    r.pubBereit = false; r.pub = null; r.inbox = {}; r.inboxBereit = {}; r.abbau = {}; r.syncGesehen = false; r.sb = null;
    await trenne(alt);
    function aktuell(){ return R === r && !r.beendet && r.gen === gen; }
    if(!aktuell()) throw new Error('abgebrochen');
    const sb = mod.createClient(C.url, C.anonKey, {auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'kab-' + zufallsText(8)}, realtime: {params: {eventsPerSecond: 20}}});
    r.sb = sb;
    const verloren = function(status){ if(aktuell()) verbindungVerloren(status); };
    const wieder = function(){ if(aktuell() && r.getrennt && !r.baut && r.pub && r.pub.state === 'joined' && r.inbox[cid] && r.inbox[cid].state === 'joined') wiederHergestellt(); };
    // öffentlicher Kanal
    const pub = sb.channel('kab-' + r.code, {config: {broadcast: {self: false, ack: false}, presence: {key: cid}}});
    r.pub = pub;
    pub.on('presence', {event: 'sync'}, function(){ if(aktuell()) presenceSync(); });
    pub.on('broadcast', {event: 'm'}, function(m){ if(aktuell()) oeffentlichEin(m.payload); });
    // eigenes Postfach (self: true für das Echo, mit dem die eigene Verbindung geprüft wird)
    const post = sb.channel('kab-' + r.code + '-in-' + cid, {config: {broadcast: {self: true, ack: false}}});
    r.inbox[cid] = post;
    post.on('broadcast', {event: 'm'}, function(m){ if(aktuell()) postfachEin(m.payload); });
    r.inboxBereit[cid] = abonnieren(post, 10000, verloren, wieder);
    r.inboxBereit[cid].catch(function(){});
    await abonnieren(pub, 10000, verloren, wieder);
    await r.inboxBereit[cid];
    if(!aktuell()) throw new Error('abgebrochen');
    r.pubBereit = true; r.lebtUm = Date.now();
  }

  // Postfach eines anderen Geräts (nur zum Senden) – wird bei Bedarf geöffnet
  async function fremdPostfach(ziel){
    const r = R;
    if(r.abbau[ziel]) await r.abbau[ziel];
    if(R !== r || !r.sb) throw new Error('keine Verbindung');
    if(!r.inboxBereit[ziel]){
      const ch = r.sb.channel('kab-' + r.code + '-in-' + ziel, {config: {broadcast: {self: false, ack: false}}});
      const weg = function(){                                 // nur DIESES Postfach neu öffnen, kein eigener Verbindungsverlust
        if(r.inbox[ziel] !== ch) return;
        delete r.inbox[ziel]; delete r.inboxBereit[ziel];
        const sb = r.sb;
        if(sb){ const p = mitFrist(sb.removeChannel(ch), 1500).then(function(){ if(r.abbau[ziel] === p) delete r.abbau[ziel]; }); r.abbau[ziel] = p; }
      };
      r.inbox[ziel] = ch;
      r.inboxBereit[ziel] = abonnieren(ch, 8000, weg).catch(function(e){ weg(); throw e; });
    }
    return r.inboxBereit[ziel];
  }
  // Einzige Stelle, an der gesendet wird. Liefert 'ok' | 'timed out' | 'error'.
  async function kanalSende(ch, payload){
    if(N._stoerung){ const x = N._stoerung(payload); if(x) return x; }        // nur für Tests
    try{ return await mitFrist(ch.send({type: 'broadcast', event: 'm', payload: payload}), 8000, 'timed out'); }
    catch(e){ console.warn('[KabinettNetz] Senden fehlgeschlagen', e && e.message); return 'error'; }
  }
  async function sendeAnPostfach(ziel, payload){
    if(!R || R.beendet || !R.pubBereit) return 'error';
    try{ return await kanalSende(await fremdPostfach(ziel), payload); }
    catch(e){ console.warn('[KabinettNetz] Senden fehlgeschlagen', e && e.message); return 'error'; }
  }
  function sendeAnHost(payload){
    if(!R || !R.hostCid || R.hostCid === cid) return Promise.resolve('error');
    payload.von = cid;
    return sendeAnPostfach(R.hostCid, payload);
  }
  async function sendeOeffentlich(payload){
    if(!R || !R.pub || !R.pubBereit) return 'error';
    payload.von = cid;
    return kanalSende(R.pub, payload);
  }
  async function sendeGepackt(ziel, art, daten){
    const text = await packen(daten);
    const id = zufallsText(8), n = Math.max(1, Math.ceil(text.length / STUECK));
    for(let i = 0; i < n; i++){
      const e = await sendeAnPostfach(ziel, {t: 'stueck', art: art, id: id, i: i, n: n, d: text.slice(i * STUECK, (i + 1) * STUECK), von: cid});
      if(e !== 'ok') return e;
    }
    return 'ok';
  }

  /* ------------------------------------------------------------ Verbindung verloren / wieder da */
  function verbindungVerloren(grund){
    if(!R || R.beendet || R.getrennt) return;
    R.getrennt = true; emit('status', 'getrennt');
    neuVersuch(1000);
  }
  function neuVersuch(ms){
    const r = R;
    if(!r || r.beendet || r.baut) return;                     // nur ein Aufbau gleichzeitig
    clearTimeout(r.retryTimer);
    r.retryTimer = setTimeout(async function(){
      r.retryTimer = null;
      if(R !== r || r.beendet || !r.getrennt || r.baut) return;
      r.baut = true;
      let ok = false;
      try{ await kanaeleAufbauen(r); await tracken(); ok = true; }catch(e){}
      r.baut = false;
      if(R !== r || r.beendet) return;
      if(ok) wiederHergestellt(); else neuVersuch(Math.min(Math.max(ms, 500) * 2, 15000));
    }, ms);
  }
  function hartNeu(){
    if(!R || R.beendet || R.baut) return;
    if(!R.getrennt){ R.getrennt = true; emit('status', 'getrennt'); }
    neuVersuch(0);
  }
  function wiederHergestellt(){
    if(!R || R.beendet) return;
    clearTimeout(R.retryTimer); R.retryTimer = null;
    R.getrennt = false; emit('status', 'online');
    R.letzteHash = {}; R.sicherHash = {}; R.lebtUm = Date.now(); R.pulsUm = 0;
    if(R.hostWegSeit) R.hostWegSeit = Date.now();             // nach eigenem Ausfall erst in Ruhe nach dem Host schauen
    tracken();
    if(R.host) planeSenden(true); else { hallo(true, false, true); ausgangNeu(); }
  }

  /* ------------------------------------------------------------ Verbindung prüfen (Ping / Echo) */
  function pingSenden(p){
    const n = zufallsText(6);
    p.ids[n] = Date.now();
    if(p.hostId && p.hostId !== cid) sendeAnPostfach(p.hostId, {t: 'ping', n: n, von: cid});
    if(R && R.inbox[cid] && R.pubBereit) kanalSende(R.inbox[cid], {t: 'echo', n: n, von: cid});
  }
  function pruefeVerbindung(){
    const r = R;
    if(!r || r.beendet || r.getrennt || r.baut || r.pruefung || !r.bereit) return;
    const p = {ids: {}, hostId: r.host ? null : r.hostCid, echo: false, pong: false};
    r.pruefung = p;
    pingSenden(p);
    setTimeout(function(){ if(R === r && r.pruefung === p && !p.echo && !p.pong) pingSenden(p); }, 900);
    p.timer = setTimeout(function(){
      if(R !== r || r.pruefung !== p) return;
      r.pruefung = null;
      if(p.pong || (r.host && p.echo)){ r.stummRunden = 0; return; }
      if(!p.echo){ hartNeu(); return; }                      // eigene Verbindung ist tot
      // Eigene Verbindung lebt, nur der Host schweigt: dafür ist der Host-Wechsel zuständig.
      r.lebtUm = Date.now() - ZEIT.stumm + 6000;             // in 6 s nochmal schauen
      if(!r.hostWegSeit && ++r.stummRunden >= r.stummGrenze){ r.stummRunden = 0; r.stummGrenze *= 2; hartNeu(); }
    }, ZEIT.pruefFrist);
  }
  function antwortAuf(p, art){
    const q = R.pruefung;
    let t0 = q && q.ids[p.n];
    if(t0){ q[art] = true; }
    else if(R.messung && R.messung.n === p.n) t0 = R.messung.t0;
    if(t0 && (art === 'pong' || R.host)) R.pingMs = Date.now() - t0;
  }

  function umgebungGeaendert(){
    if(!R || R.beendet) return;
    wachHalten();
    if(R.getrennt){ neuVersuch(200); return; }
    pruefeVerbindung();
    if(!R.host) ausgangNeu();
  }
  if(typeof window !== 'undefined'){
    window.addEventListener('online', umgebungGeaendert);
    window.addEventListener('pageshow', umgebungGeaendert);
    document.addEventListener('visibilitychange', function(){ if(document.visibilityState === 'visible') umgebungGeaendert(); });
  }

  /* ------------------------------------------------------------ Bildschirm wach halten */
  let wachSperre = null, wachLaeuft = false;
  function wachHalten(){
    try{
      if(!R || !navigator.wakeLock || wachLaeuft || !sichtbar()) return;
      if(wachSperre && !wachSperre.released) return;
      wachLaeuft = true;
      navigator.wakeLock.request('screen').then(function(s){
        wachLaeuft = false;
        if(!R){ s.release().catch(function(){}); return; }
        wachSperre = s;
      }).catch(function(){ wachLaeuft = false; });
    }catch(e){ wachLaeuft = false; }
  }
  function wachFreigeben(){
    try{ if(wachSperre) wachSperre.release().catch(function(){}); }catch(e){}
    wachSperre = null;
  }

  /* ------------------------------------------------------------ Takt */
  function takt(){
    const r = R;
    if(!r || r.beendet) return;
    const jetzt = Date.now();
    // alte, unvollständige Stücke wegräumen
    Object.keys(r.stuecke).forEach(function(k){ if(jetzt - r.stuecke[k].zeit > ZEIT.stueckAlt) delete r.stuecke[k]; });
    // wer länger als 3 s weg ist, wird jetzt als offline gemeldet
    let melden = false;
    Object.keys(r.spieler).forEach(function(k){
      const p = r.spieler[k];
      if(!p.online && p.offlineSeit && !p.gemeldet && jetzt - p.offlineSeit >= ZEIT.aussetzer){ p.gemeldet = true; melden = true; }
    });
    if(melden) emit('spieler', N.spielerListe());
    if(!r.bereit) return;
    ausgangPruefen();
    if(r.getrennt && !r.baut && !r.retryTimer) neuVersuch(1000);      // Sicherheitsnetz: nie ohne neuen Versuch bleiben
    if(r.getrennt || r.baut || !r.pubBereit) return;
    // bin ich in der Presence noch richtig eingetragen?
    if(r.syncGesehen && jetzt - r.trackUm > 3000){
      const ich = presenceListe().find(function(p){ return p.id === cid; });
      if(!ich || !!ich.host !== r.host){ r.trackUm = jetzt; tracken(); }
    }
    if(r.host){
      if(jetzt - r.pulsUm >= ZEIT.puls){
        r.pulsUm = jetzt;
        sendeOeffentlich({t: 'puls', epoche: r.epoche, v: r.gesendet, s: r.sicherNr});
        anfragenNachreichen(null);
        if(Object.keys(r.warten).length) wartenMelden();
      }
      sendeBackup();
      if(sichtbar() && jetzt - r.selbstUm >= ZEIT.hostSelbst){ r.selbstUm = jetzt; pruefeVerbindung(); }
    }else{
      hostPruefen();
      uebernahmePruefen();
      if(!sichtbar()) return;
      if(jetzt - r.lebtUm >= ZEIT.stumm) pruefeVerbindung();
      else if(r.hostCid && jetzt - r.messUm >= 10000){          // gelegentlich die Laufzeit messen
        r.messUm = jetzt;
        r.messung = {n: zufallsText(6), t0: jetzt};
        sendeAnHost({t: 'ping', n: r.messung.n});
      }
    }
  }

  /* ------------------------------------------------------------ Raum öffnen */
  function neuerRaum(code, name){
    return {code: code, name: name, wunsch: name, host: false, epoche: 0, seit: Date.now(), sb: null, pub: null, inbox: {}, inboxBereit: {}, abbau: {},
      spieler: {}, hostCid: null, v: 0, zustand: null, zuordnung: {}, backup: null, stuecke: {}, warten: {}, chat: [],
      leise: false, beendet: false, getrennt: false, baut: false, gen: 0, aids: [], sendeTimer: null, retryTimer: null, taktTimer: null,
      letzteHash: {}, neuOnline: {}, syncGesehen: false, syncWarter: null, bereit: false, hostWechselNr: 0, sichtEpoche: 0,
      // Zustellung
      ausgang: [], sichtNr: 0, sichtZaehler: 0, gesendet: {}, laeuft: {}, nochmal: {}, sicherHash: {}, sicherNr: {}, sicherKette: null,
      gesehenAnfragen: {}, halloUm: 0,
      // Überwachung
      lebtUm: Date.now(), pulsUm: 0, selbstUm: Date.now(), messUm: 0, messung: null, pruefung: null, pingMs: null,
      stummRunden: 0, stummGrenze: 3, hostWegSeit: 0, uebernimmt: false, fehlerGemeldet: false, trackUm: 0, versionGemeldet: ''};
  }
  // Wartet, bis Presence geladen ist. Der erste "sync" ist oft noch leer, die Mitspieler kommen
  // einen Moment später per "join" – deshalb nach dem ersten sync noch ca. 1 s Nachlauf, außer es sind schon andere da.
  function warteAufSync(ms){
    return new Promise(function(res){
      const t0 = Date.now(); let ersterSync = 0;
      (function schleife(){
        if(!R) return res();
        if(R.syncGesehen && !ersterSync) ersterSync = Date.now();
        const andere = R.pub ? presenceListe().filter(function(p){ return p.id !== cid; }).length : 0;
        if(andere > 0 && ersterSync) return setTimeout(res, 200);
        if(ersterSync && Date.now() - ersterSync > 1100) return res();
        if(Date.now() - t0 > ms) return res();
        setTimeout(schleife, 80);
      })();
    });
  }
  function nameEindeutig(name){
    const belegt = presenceListe().filter(function(p){ return p.id !== cid; }).map(function(p){ return p.name; });
    let n = name, i = 2;
    while(belegt.indexOf(n) !== -1) n = name.slice(0, 14) + ' ' + (i++);
    return n;
  }
  async function oeffne(code, name){
    if(R) await N.verlassen(true);
    R = neuerRaum(code, name);
    const r = R;
    try{
      r.baut = true;
      await kanaeleAufbauen(r);
      r.baut = false;
      await warteAufSync(3500);
    }catch(e){
      r.beendet = true; await trenne(r.sb); if(R === r) R = null; throw e;
    }
    r.taktTimer = setInterval(function(){ if(R === r){ try{ takt(); }catch(e){ console.error('[KabinettNetz] Takt', e); } } }, ZEIT.tick);
    wachHalten();
  }

  N.raumErstellen = async function(name){
    const pn = Filter.pruefeName(name);
    if(!pn.ok) throw new Error(pn.grund);
    for(let versuch = 0; versuch < 6; versuch++){
      await oeffne(zufallsCode(), pn.name);
      if(presenceListe().filter(function(p){ return p.id !== cid; }).length === 0){
        R.host = true; R.epoche = 1; R.hostCid = cid; R.bereit = true;
        await tracken();
        sitzungSpeichern(); emit('host', {ich: true, hostId: cid, name: R.name, neu: true}); emit('status', 'online');
        return R.code;
      }
      await N.verlassen(true);                                    // Code schon belegt -> neuer Versuch
    }
    throw new Error('Kein freier Raumcode gefunden, bitte nochmal versuchen.');
  };

  N.beitreten = async function(code, name){
    code = normCode(code);
    if(code.length !== 4) throw new Error('Der Raumcode hat 4 Buchstaben.');
    const pn = Filter.pruefeName(name);
    if(!pn.ok) throw new Error(pn.grund);
    const alt = ls(K_SITZ);
    await oeffne(code, pn.name);
    // Presence kann bei langsamer Verbindung etwas später eintreffen: bis zu 6 s auf den Host warten
    for(let i = 0; i < 30 && !presenceListe().some(function(p){ return p.id !== cid && p.host; }); i++) await warte(200);
    const andere = presenceListe().filter(function(p){ return p.id !== cid; });
    const hosts = andere.filter(function(p){ return p.host; });
    if(alt && alt.code === code){ R.seit = alt.seit || R.seit; }
    if(!hosts.length){
      if(alt && alt.code === code && alt.host){ await alsHostFortsetzen(alt); return code; }
      if(!andere.length){ await N.verlassen(true); throw new Error('Raum ' + code + ' nicht gefunden (oder der Host ist nicht mehr online).'); }
      // Es sind Leute da, aber gerade kein Host: Host-Wechsel läuft -> als Spieler beitreten
    }
    R.name = nameEindeutig(pn.name); R.bereit = true;
    await tracken();
    presenceSync();
    hallo(true, false, true);
    sitzungSpeichern(); emit('status', 'online');
    return code;
  };

  async function alsHostFortsetzen(alt){
    const online = presenceListe().filter(function(p){ return p.id !== cid; });
    const maxEp = online.reduce(function(m, p){ return Math.max(m, p.epoche || 0); }, 0);
    R.host = true; R.epoche = Math.max(alt.epoche || 0, maxEp) + 1; R.hostCid = cid; R.bereit = true;
    R.v = alt.v || 0; R.zuordnung = alt.zuordnung || {}; R.leise = !!alt.leise; R.seit = alt.seit || R.seit;
    R.zustand = alt.zustand || null; R.aids = (alt.aids || []).slice();
    if(alt.zustand && cfg.setzeZustand) cfg.setzeZustand(alt.zustand);
    fehlendeSpieler();
    await tracken();
    sitzungSpeichern(); emit('host', {ich: true, hostId: cid, name: R.name, wiederhergestellt: true}); emit('status', 'online');
    presenceSync(); planeSenden(true);
  }

  // Nach Neuladen der Seite: zurück in den letzten Raum (null, wenn es keinen gibt)
  N.wiederverbinden = async function(){
    const alt = ls(K_SITZ);
    if(!alt || !alt.code || Date.now() - (alt.zeit || 0) > 12 * 3600 * 1000) return null;
    await oeffne(alt.code, alt.name);
    R.seit = alt.seit || R.seit;
    const andere = presenceListe().filter(function(p){ return p.id !== cid; });
    const hosts = andere.filter(function(p){ return p.host && (p.epoche || 0) >= (alt.epoche || 0) && p.id !== cid; });
    if(alt.host && !hosts.length){ await alsHostFortsetzen(alt); return alt.code; }
    if(!alt.host && !andere.length){ await N.verlassen(true); return null; }
    R.bereit = true; R.name = nameEindeutig(alt.name);
    await tracken(); presenceSync(); hallo(true, false, true); sitzungSpeichern(); emit('status', 'online');
    return alt.code;
  };

  function timerStoppen(r){
    clearInterval(r.taktTimer); clearTimeout(r.sendeTimer); clearTimeout(r.retryTimer);
    if(r.pruefung) clearTimeout(r.pruefung.timer);
    Object.keys(r.warten).forEach(function(k){ clearTimeout(r.warten[k].timer); });
  }
  N.verlassen = async function(still){
    if(!R) return;
    const r = R;
    if(!still){ try{ await mitFrist(sendeOeffentlich({t: 'tschuess'}), 1000); }catch(e){} }
    r.beendet = true;
    timerStoppen(r);
    try{ await trenne(r.sb); }catch(e){}
    if(!still){ ls(K_SITZ, null); ls(K_BACKUP, null); }
    if(R !== r) return;
    R = null;
    wachFreigeben();
    if(r.ausgang.length) emit('ausgang', 0);
    if(!still){ emit('status', 'getrennt'); emit('spieler', []); }
  };

  /* ------------------------------------------------------------ Zustand verteilen (Host) */
  function standHash(view){
    if(view && view.timer && typeof view.timer === 'object'){ view = Object.assign({}, view, {timer: Object.assign({}, view.timer, {rest: 0})}); }
    return JSON.stringify(view);
  }
  function planeSenden(force){
    if(!R || !R.host) return;
    if(force) R.erzwingen = true;
    if(R.sendeTimer) return;
    R.sendeTimer = setTimeout(function(){
      if(!R) return; R.sendeTimer = null;
      const f = R.erzwingen; R.erzwingen = false;
      sendeAlleJetzt(f);
    }, force ? 20 : 90);
  }
  function sendeAlleJetzt(force){
    if(!R || !R.host) return;
    try{ R.zustand = cfg.holeZustand ? cfg.holeZustand() : R.zustand; }catch(e){ R.zustand = R.zustand || null; }
    sitzungSpeichern();
    presenceListe().forEach(function(p){             // alle gleichzeitig: ein langsames Gerät bremst die anderen nicht
      if(p.id === cid) return;
      const frisch = !!R.neuOnline[p.id]; delete R.neuOnline[p.id];
      sendeSicht(p.id, force || frisch);
    });
    sendeBackup();
  }
  // Pro Gerät nie zwei Sendungen gleichzeitig; kommt währenddessen Neues, wird nur der neueste Stand nachgereicht.
  async function sendeSicht(ziel, force){
    const r = R;
    if(!r || !r.host) return;
    if(r.laeuft[ziel]){ r.nochmal[ziel] = {force: force || !!(r.nochmal[ziel] && r.nochmal[ziel].force)}; return; }
    r.laeuft[ziel] = true;
    try{ await sichtSenden(r, ziel, force); }
    catch(e){ console.warn('[KabinettNetz] Sicht', e && e.message); }
    r.laeuft[ziel] = false;
    const n = r.nochmal[ziel]; delete r.nochmal[ziel];
    if(n && R === r && !r.beendet) sendeSicht(ziel, n.force);
  }
  async function sichtSenden(r, ziel, force){
    const spielerId = r.zuordnung[ziel] || null;
    let view = null;
    if(r.zustand){ try{ view = cfg.sichtFuer(r.zustand, spielerId, ziel); }catch(e){ console.error('sichtFuer', e); return; } }
    const h = standHash(view) + '|' + r.leise + '|' + spielerId;
    if(!force && r.letzteHash[ziel] === h) return;
    const nr = ++r.sichtZaehler, epoche = r.epoche;
    const erg = await sendeGepackt(ziel, 'sicht', {zustand: view, spielerId: spielerId, v: r.v, nr: nr, epoche: epoche, leise: r.leise, hostName: r.name});
    if(R !== r || r.epoche !== epoche) return;
    if(erg === 'ok'){ r.letzteHash[ziel] = h; r.gesendet[ziel] = nr; }
    else { delete r.letzteHash[ziel]; setTimeout(function(){ if(R === r) planeSenden(false); }, 1000); }
  }
  // Kopie des Spielstands an die zwei ältesten Nachfolger (nacheinander, damit nichts überholt)
  function sendeBackup(){
    const r = R;
    if(!r || !r.host) return Promise.resolve();
    r.sicherKette = (r.sicherKette || Promise.resolve()).then(function(){ return sicherungSenden(r); })
      .catch(function(e){ console.warn('[KabinettNetz] Sicherung', e && e.message); });
    return r.sicherKette;
  }
  async function sicherungSenden(r){
    if(R !== r || !r.host || r.beendet || r.getrennt) return;
    const nachfolger = presenceListe().filter(function(p){ return p.id !== cid && !p.host; }).sort(sortAlter).slice(0, 2);
    const h = r.epoche + '|' + r.v + '|' + JSON.stringify(r.zuordnung) + '|' + r.leise;
    const offen = nachfolger.filter(function(p){ return r.sicherHash[p.id] !== h; });
    if(!offen.length) return;
    try{ r.zustand = cfg.holeZustand ? cfg.holeZustand() : r.zustand; }catch(e){}
    const nr = ++r.sichtZaehler;
    const daten = klon({code: r.code, v: r.v, nr: nr, epoche: r.epoche, zustand: r.zustand, zuordnung: r.zuordnung, leise: r.leise, aids: r.aids.slice(-100)});
    await Promise.all(offen.map(async function(p){
      if(await sendeGepackt(p.id, 'backup', daten) === 'ok'){ r.sicherHash[p.id] = h; r.sicherNr[p.id] = nr; }
    }));
  }
  // Das Spiel ruft das nach JEDER lokalen Änderung am Host auf (z. B. nach dispatch im Host-Fenster).
  N.hostAenderung = function(){ if(R && R.host){ R.v++; planeSenden(false); } };
  N.sendeJetzt = function(){ if(R && R.host){ R.v++; planeSenden(true); } };

  /* ------------------------------------------------------------ Zuordnung Gerät -> Spieler im Spiel */
  function spielerListeImSpiel(){
    const z = R.zustand || (cfg.holeZustand ? cfg.holeZustand() : null);
    return (z && z.spieler) || [];
  }
  function autoZuordnen(){          // gleicher Name = gleicher Spieler (auch nach Wiederverbinden oder mit neuem Gerät)
    if(!R || !R.host) return;
    const sp = spielerListeImSpiel(); if(!sp.length) return;
    const halter = {}; Object.keys(R.zuordnung).forEach(function(k){ halter[R.zuordnung[k]] = k; });
    // 1. Durchgang: angezeigter Name. 2. Durchgang: eingetippter Name – falls das alte Gerät beim Beitritt noch
    // kurz als online galt, heißt das neue "Ben 2" und bekommt den Platz, sobald das alte verschwunden ist.
    ['name', 'wunsch'].forEach(function(feld){ Object.keys(R.spieler).forEach(function(k){
      const d = R.spieler[k];
      if(R.zuordnung[k] || !d.online) return;
      const t = sp.find(function(p){
        if(p.name !== d[feld]) return false;
        const alt = halter[p.id];
        return !alt || (alt !== cid && !(R.spieler[alt] && R.spieler[alt].online));      // Platz frei oder Gerät offline
      });
      if(!t) return;
      const alt = halter[t.id];
      if(alt){ delete R.zuordnung[alt]; delete R.spieler[alt]; delete R.gesendet[alt]; }
      R.zuordnung[k] = t.id; halter[t.id] = k;
    }); });
  }
  N.setzeZuordnung = function(map){ if(R && R.host){ R.zuordnung = Object.assign({}, map); R.letzteHash = {}; planeSenden(true); } };
  N.zuordnenNachNamen = function(){ if(R && R.host){ R.zustand = cfg.holeZustand ? cfg.holeZustand() : R.zustand; autoZuordnen(); R.letzteHash = {}; planeSenden(true); } };
  N.meineSpielerId = function(){ return R ? (R.host ? (R.zuordnung[cid] || null) : (R.meineSpielerId || null)) : null; };

  /* ------------------------------------------------------------ Aktionen */
  function neueAid(){    // SITZUNGS_NR: pro Seitenaufruf neu, sonst verwirft der Host nach einem Neuladen die ersten Aktionen als Duplikate
    return cid + ':' + SITZUNGS_NR + ':' + (R.aktionsNr = (R.aktionsNr || 0) + 1);
  }
  N.sendeAktion = function(aktion){
    if(!R) return false;
    if(R.host){ verarbeiteAktion(cid, aktion, neueAid()); return true; }
    einreihen({aid: neueAid(), art: 'aktion', aktion: klon(aktion)});
    return true;
  };
  /* Ausgangsliste (Mitspieler): immer nur die vorderste Nachricht ist unterwegs, so bleibt die Reihenfolge erhalten */
  function ausgangMelden(){ emit('ausgang', R ? R.ausgang.length : 0); }
  function einreihen(e){
    e.versuch = 0; e.erst = 0; e.naechster = 0;
    R.ausgang.push(e); ausgangMelden();
    ausgangPruefen();
  }
  function ausgangPruefen(){
    const r = R;
    if(!r || r.host || !r.ausgang.length || !r.bereit) return;
    const e = r.ausgang[0], jetzt = Date.now();
    if(e.erst && jetzt - e.erst >= ZEIT.aufgeben && e.versuch >= 6){
      r.ausgang.shift(); ausgangMelden();
      emit('fehler', 'Eine Eingabe konnte nicht zum Host übertragen werden. Bitte nochmal antippen.');
      ausgangPruefen();
      return;
    }
    if(jetzt < e.naechster || r.getrennt || !r.pubBereit || !r.hostCid) return;
    if(!e.erst) e.erst = jetzt;
    e.naechster = jetzt + ZEIT.wiederholen[Math.min(e.versuch, ZEIT.wiederholen.length - 1)];
    e.versuch++;
    const nachricht = e.art === 'aktion' ? {t: 'aktion', aid: e.aid, aktion: e.aktion} : {t: 'eingabe', aid: e.aid, id: e.id, wert: e.wert};
    sendeAnHost(nachricht);
    setTimeout(function(){ if(R === r && r.ausgang[0] === e) ausgangPruefen(); }, e.naechster - jetzt + 5);
  }
  function ausgangNeu(){                       // nach Wiederverbinden / Host-Wechsel sofort nachsenden
    if(!R || !R.ausgang.length) return;
    const e = R.ausgang[0];
    e.naechster = 0; if(e.erst) e.erst = Date.now();
    ausgangPruefen();
  }
  function ausgangSelbst(){                    // ich bin selbst Host geworden: offene Nachrichten direkt ausführen
    if(!R || !R.ausgang.length) return;
    const offen = R.ausgang; R.ausgang = [];
    offen.forEach(function(e){
      if(e.art === 'aktion') verarbeiteAktion(cid, e.aktion, e.aid); else eingabeEin(cid, e.id, e.wert);
    });
    ausgangMelden();
  }
  function quittiert(aid){
    if(!R || !R.ausgang.length || R.ausgang[0].aid !== aid) return;
    const e = R.ausgang.shift();
    if(e.versuch === 1) R.pingMs = Date.now() - e.erst;
    ausgangMelden();
    ausgangPruefen();
  }
  N.ausgangOffen = function(){ return R ? R.ausgang.length : 0; };

  function schonDa(aid){
    if(!aid) return false;
    if(R.aids.indexOf(aid) !== -1) return true;
    R.aids.push(aid); if(R.aids.length > 300) R.aids.shift();
    return false;
  }
  function verarbeiteAktion(von, aktion, aid){
    if(!R || !R.host || schonDa(aid)) return;
    const spielerId = R.zuordnung[von] || null;
    if(cfg.erlaubt){
      let ok = true; try{ ok = cfg.erlaubt(aktion, spielerId, von) !== false; }catch(e){ ok = false; }
      if(!ok){ emit('abgelehnt', {aktion: aktion, von: von}); return; }
    }
    try{
      if(cfg.fuehreAus){ const neu = cfg.fuehreAus(aktion, spielerId, von); if(neu !== undefined) R.zustand = neu; }
    }catch(e){ console.error('[KabinettNetz] fuehreAus', e); emit('fehler', 'Aktion fehlgeschlagen: ' + (e && e.message)); return; }
    N.hostAenderung();
    emit('hostzustand', R.zustand);
  }
  // Jede Nachricht eines Mitspielers wird quittiert (auch Duplikate und abgelehnte).
  // Vorher geht die Sicherung raus, damit ein Host-Absturz nichts verschluckt.
  function quittiere(ziel, aid){
    const r = R;
    if(!r || !r.host || !aid) return;
    mitFrist(sendeBackup(), 1500).then(function(){ if(R === r && r.host) sendeAnPostfach(ziel, {t: 'ok', aid: aid, von: cid}); });
  }

  /* ------------------------------------------------------------ Eingaben sammeln ("Warten auf: Ben, Cleo") */
  // Nur Host. Fragt mehrere Spieler gleichzeitig; Promise liefert {spielerId: wert}, sobald alle geantwortet haben.
  //   opt: {id, titel, typ, spielerIds:[...], daten:{...}, timeoutSek, ersatz:(spielerId)=>wert}
  N.sammeln = function(o){
    if(!R || !R.host) return Promise.reject(new Error('Nur der Host kann Eingaben sammeln.'));
    return new Promise(function(res){
      const id = o.id || zufallsText(6);
      const w = {id: id, lauf: zufallsText(5), titel: o.titel || '', typ: o.typ || '', erwartet: (o.spielerIds || []).slice(), werte: {}, res: res, o: o};
      R.warten[id] = w;
      anfragenNachreichen(null, w);
      const inv = {}; Object.keys(R.zuordnung).forEach(function(k){ inv[R.zuordnung[k]] = k; });
      w.erwartet.forEach(function(pid){
        if(inv[pid] === cid) emit('anfrage', {id: id, typ: w.typ, titel: w.titel, daten: (o.datenFuer ? o.datenFuer(pid) : o.daten) || {}});
      });
      if(o.timeoutSek){ w.timer = setTimeout(function(){ sammelnAbschliessen(id, true); }, o.timeoutSek * 1000); }
      wartenMelden();
      sammelnPruefen(id);
    });
  };
  // Offene Anfragen (nochmal) an alle schicken, die noch nicht geantwortet haben; das Gerät zeigt jede nur einmal.
  function anfragenNachreichen(nurZiel, nurW){
    if(!R || !R.host) return;
    const liste = nurW ? [nurW] : Object.keys(R.warten).map(function(k){ return R.warten[k]; });
    if(!liste.length) return;
    const inv = {}; Object.keys(R.zuordnung).forEach(function(k){ inv[R.zuordnung[k]] = k; });
    liste.forEach(function(w){
      w.erwartet.forEach(function(pid){
        const ziel = inv[pid];
        if(pid in w.werte || !ziel || ziel === cid || (nurZiel && ziel !== nurZiel)) return;
        sendeAnPostfach(ziel, {t: 'anfrage', id: w.id, lauf: w.lauf, typ: w.typ, titel: w.titel, daten: (w.o.datenFuer ? w.o.datenFuer(pid) : w.o.daten) || {}, von: cid});
      });
    });
  }
  function namenZu(pid){
    const k = Object.keys(R.zuordnung).find(function(x){ return R.zuordnung[x] === pid; });
    if(k && R.spieler[k]) return R.spieler[k].name;
    const sp = spielerListeImSpiel().find(function(p){ return p.id === pid; });
    return sp ? sp.name : pid;
  }
  function wartenMelden(){
    const ids = Object.keys(R.warten);
    if(!ids.length){ sendeOeffentlich({t: 'warten', info: null}); emit('warten', null); return; }
    const w = R.warten[ids[ids.length - 1]];
    const aus = w.erwartet.filter(function(p){ return !(p in w.werte); }).map(namenZu);
    const info = {id: w.id, titel: w.titel, ausstehend: aus};
    sendeOeffentlich({t: 'warten', info: info}); emit('warten', info);
  }
  function sammelnPruefen(id){
    const w = R.warten[id]; if(!w) return;
    if(w.erwartet.every(function(p){ return p in w.werte; })) sammelnAbschliessen(id, false);
  }
  function sammelnAbschliessen(id, mitErsatz){
    const w = R.warten[id]; if(!w) return;
    if(mitErsatz){
      w.erwartet.forEach(function(p){ if(!(p in w.werte)) w.werte[p] = w.o.ersatz ? w.o.ersatz(p) : null; });
    }
    clearTimeout(w.timer); delete R.warten[id]; wartenMelden(); w.res(w.werte);
  }
  N.sammelnUeberspringen = function(id){ if(R && R.host) sammelnAbschliessen(id, true); };
  // Mitspieler (und Host) antwortet auf eine Anfrage
  N.sendeEingabe = function(id, wert){
    if(!R) return;
    if(R.host){ eingabeEin(cid, id, wert); return; }
    einreihen({aid: neueAid(), art: 'eingabe', id: id, wert: klon(wert)});
  };
  function eingabeEin(von, id, wert){
    const w = R.warten[id]; if(!w) return;
    const pid = R.zuordnung[von]; if(!pid || w.erwartet.indexOf(pid) === -1) return;
    w.werte[pid] = wert; wartenMelden(); sammelnPruefen(id);
  }

  /* ------------------------------------------------------------ Eingehende Nachrichten */
  function hallo(sicht, sicherung, sofort){
    if(!R || R.host || !R.bereit) return;
    const jetzt = Date.now();
    if(!sofort && jetzt - R.halloUm < 2000) return;
    R.halloUm = jetzt;
    sendeAnHost({t: 'hallo', name: R.name, sicht: sicht, sicherung: sicherung});
  }
  function lebenszeichen(von){
    if(R && !R.host && von === R.hostCid){ R.lebtUm = Date.now(); R.stummRunden = 0; R.stummGrenze = 3; }
  }
  function postfachEin(p){
    if(!p || !R) return;
    if(p.t !== 'echo') lebenszeichen(p.von);
    switch(p.t){
      case 'aktion': if(R.host){ verarbeiteAktion(p.von, p.aktion, p.aid); quittiere(p.von, p.aid); } break;
      case 'eingabe':
        if(R.host){ if(!schonDa(p.aid)) eingabeEin(p.von, p.id, p.wert); quittiere(p.von, p.aid); }
        break;
      case 'ok': quittiert(p.aid); break;
      case 'ping': if(R.host) sendeAnPostfach(p.von, {t: 'pong', n: p.n, von: cid}); break;
      case 'pong': antwortAuf(p, 'pong'); break;
      case 'echo': if(p.von === cid) antwortAuf(p, 'echo'); break;
      case 'hallo':
        if(R.host){
          if(R.spieler[p.von]) R.spieler[p.von].name = R.spieler[p.von].name || p.name;
          autoZuordnen();
          if(p.sicherung){ delete R.sicherHash[p.von]; sendeBackup(); }
          if(p.sicht !== false){ delete R.letzteHash[p.von]; sendeSicht(p.von, true); anfragenNachreichen(p.von); }
        }
        break;
      case 'anfrage': {
        const k = p.id + '|' + p.lauf;
        if(R.gesehenAnfragen[k]) break;
        R.gesehenAnfragen[k] = true;
        emit('anfrage', {id: p.id, typ: p.typ, titel: p.titel, daten: p.daten}); break;
      }
      case 'stueck': stueckEin(p); break;
    }
  }
  function stueckEin(p){
    const r = R;
    let s = r.stuecke[p.id];
    if(!s){ s = r.stuecke[p.id] = {n: p.n, teile: [], got: 0, art: p.art, zeit: Date.now()}; }
    if(s.teile[p.i] === undefined){ s.teile[p.i] = p.d; s.got++; }
    if(s.got < s.n) return;
    delete r.stuecke[p.id];
    entpacken(s.teile.join('')).then(function(daten){
      if(R !== r) return;
      if(s.art === 'sicht') sichtEin(daten);
      else if(s.art === 'backup'){
        const alt = r.backup;
        if(r.host || (alt && alt.code === daten.code && (alt.epoche > daten.epoche || (alt.epoche === daten.epoche && alt.nr > daten.nr)))) return;
        r.backup = daten; ls(K_BACKUP, daten);
      }
    }).catch(function(e){ console.error('[KabinettNetz] Entpacken', e); });
  }
  function sichtEin(d){
    if(R.host) return;
    if(d.epoche < R.sichtEpoche || (d.epoche === R.sichtEpoche && (d.nr || 0) < R.sichtNr)) return;       // veraltet
    R.sichtEpoche = d.epoche; R.sichtNr = d.nr || 0; R.v = d.v; R.leise = !!d.leise; R.meineSpielerId = d.spielerId || null;
    R.zustand = d.zustand;
    emit('zustand', d.zustand, {v: d.v, epoche: d.epoche, spielerId: d.spielerId, hostName: d.hostName, empfangenUm: Date.now(), leise: R.leise});
  }
  // Puls des Hosts: fehlt mir etwas?
  function pulsEin(p){
    if(R.host){
      if(p.epoche > R.epoche || (p.epoche === R.epoche && p.von < cid)){
        const d = R.spieler[p.von];
        hostAbgeben(p.von, d ? d.name : ''); neuerHost(p.von, d ? d.name : '', p.epoche);
      }
      return;
    }
    if(p.epoche < R.epoche) return;                                     // alter Host, der noch nichts gemerkt hat
    if(p.von !== R.hostCid){ const d = R.spieler[p.von]; neuerHost(p.von, d ? d.name : '', p.epoche); }
    R.epoche = p.epoche; R.hostWegSeit = 0;
    lebenszeichen(p.von);
    const nr = (p.v || {})[cid], bnr = (p.s || {})[cid];
    const sichtFehlt = !nr || p.epoche > R.sichtEpoche || (p.epoche === R.sichtEpoche && nr > R.sichtNr);
    const bk = R.backup;
    const kopieFehlt = !!bnr && !(bk && bk.code === R.code && bk.epoche === p.epoche && bk.nr >= bnr);
    if(sichtFehlt || kopieFehlt) hallo(sichtFehlt, kopieFehlt, false);
    ausgangPruefen();
  }
  function oeffentlichEin(p){
    if(!p || !R) return;
    switch(p.t){
      case 'puls': pulsEin(p); break;
      case 'chat': {
        const m = {id: p.id, von: p.von, name: String(p.name || '?').slice(0, 16), text: Filter.maskiere(String(p.text || '').slice(0, 200)), zeit: p.zeit || Date.now(), ich: false, spruch: !!p.spruch};
        R.chat.push(m); if(R.chat.length > 100) R.chat.shift(); emit('chat', m); break;
      }
      case 'reaktion': emit('reaktion', {von: p.von, name: String(p.name || '?').slice(0, 16), emoji: String(p.emoji || '').slice(0, 4), ich: false}); break;
      case 'warten': if(!R.host) emit('warten', p.info || null); break;
      case 'tschuess': delete R.spieler[p.von]; delete R.gesendet[p.von]; delete R.sicherNr[p.von]; emit('spieler', N.spielerListe()); break;
    }
  }

  /* ------------------------------------------------------------ Chat + Reaktionen */
  const REAKTIONEN = ['👏', '😂', '🤡', '🔥', '👎'];
  const SPRUECHE = ['Das war stark!', 'Skandal!', 'Unmöglich!', 'Ich bin dafür.', 'Ich bin dagegen.', 'Neuwahl!', 'Rücktritt!', 'Wer hat das gewählt?', 'Gut gespielt.', 'Haha, ehrlich?', 'Moment, ich überlege.', 'Los, weiter!'];
  N.REAKTIONEN = REAKTIONEN; N.SPRUECHE = SPRUECHE;
  N.sendeChat = function(text, istSpruch){
    if(!R) return false;
    text = String(text || '').trim().slice(0, R.leise ? 80 : 200);
    if(!text) return false;
    const m = {id: cid + ':' + Date.now() + ':' + zufallsText(3), von: cid, name: R.name, text: Filter.maskiere(text), zeit: Date.now(), ich: true, spruch: !!istSpruch};
    R.chat.push(m); if(R.chat.length > 100) R.chat.shift();
    emit('chat', m);
    sendeOeffentlich({t: 'chat', id: m.id, name: m.name, text: m.text, zeit: m.zeit, spruch: m.spruch});
    return true;
  };
  N.sendeReaktion = function(emoji){
    if(!R || REAKTIONEN.indexOf(emoji) === -1) return false;
    emit('reaktion', {von: cid, name: R.name, emoji: emoji, ich: true});
    sendeOeffentlich({t: 'reaktion', name: R.name, emoji: emoji});
    return true;
  };
  N.chatVerlauf = function(){ return R ? R.chat.slice() : []; };
  N.setLeise = function(an){
    if(!R || !R.host) return;
    R.leise = !!an; tracken(); R.letzteHash = {}; planeSenden(true); sitzungSpeichern();
  };
  N.istLeise = function(){ return !!(R && R.leise); };

  /* ------------------------------------------------------------ Abfragen */
  N.info = function(){
    return R ? {code: R.code, name: R.name, cid: cid, host: R.host, hostId: R.hostCid, epoche: R.epoche, v: R.v,
      verbunden: !R.getrennt && !!R.pubBereit, leise: R.leise, spielerId: N.meineSpielerId(), geraet: geraetTyp()} : null;
  };
  N.imRaum = function(){ return !!R; };
  N.istHost = function(){ return !!(R && R.host); };
  N.einladungsLink = function(){
    if(!R) return '';
    const u = new URL(location.href); u.search = ''; u.hash = '';
    u.searchParams.set('raum', R.code);
    return u.toString();
  };
  // Verbleibende Sekunden eines Timers auf einem Mitspieler-Gerät (Host zählt per dispatch 'tick')
  N.timerRest = function(view, meta){
    if(!view || !view.timer) return null;
    const vergangen = meta && meta.empfangenUm ? Math.floor((Date.now() - meta.empfangenUm) / 1000) : 0;
    return Math.max(0, (view.timer.rest || 0) - vergangen);
  };
  N.pingMs = function(){ return R ? R.pingMs : null; };
  // Nur für Tests: aktuelles Host-Wissen
  N._intern = function(){ return R; };
  N._stoerung = null;                       // Test: function(payload) -> 'ok'/'error' = Nachricht verschlucken, sonst null
  N.testHostAusfall = async function(){     // simuliert abstürzendes Gerät ohne "tschuess"
    if(!R) return;
    const r = R;
    r.beendet = true; timerStoppen(r);
    try{ await mitFrist(r.pub.untrack(), 1500); }catch(e){}
    await trenne(r.sb);
    if(R === r){ R = null; wachFreigeben(); }
  };

  return N;
}

window.KabinettNetz = erzeugeNetz();
})();
