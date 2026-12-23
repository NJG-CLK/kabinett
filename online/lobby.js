/* ============================================================================
   KABINETT – Online-Lobby, Chat, Warten-Leiste  (window.KabinettLobby)
   Benötigt netz.js (KabinettNetz) und online.css.
   ========================================================================== */
(function(){
'use strict';
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
const GERAET = {iphone: '📱', android: '📱', tablet: '📲', pc: '💻'};
const NAME_KEY = 'kabinett_online_name';

// Raumcode aus dem Einladungslink (?raum=ABCD) lesen
function codeAusLink(){
  try{ return (new URLSearchParams(location.search).get('raum') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); }catch(e){ return ''; }
}
function gespeicherterName(){ try{ return localStorage.getItem(NAME_KEY) || ''; }catch(e){ return ''; } }
function merkeName(n){ try{ localStorage.setItem(NAME_KEY, n); }catch(e){} }

/* ----------------------------------------------------------------- Lobby */
/* zeige(container, {net, mindestSpieler, onStart(spielerListe), onZurueck, onBeigetreten})
   Gibt {schliessen()} zurück. Zeigt Startansicht (Erstellen/Beitreten) oder Wartezimmer. */
function zeige(container, o){
  o = o || {};
  const net = o.net || window.KabinettNet || window.KabinettNetz;
  const minSp = o.mindestSpieler || 3;
  let ansicht = net.imRaum() ? 'lobby' : 'start';
  let fehler = '', laedt = false;
  const abos = [];
  const vorCode = codeAusLink();

  function zeichne(){
    container.innerHTML = '<div class="kn">' + (ansicht === 'lobby' ? lobbyHTML() : startHTML()) + '</div>';
    binden();
  }
  function startHTML(){
    const alt = net.gespeicherteSitzung && net.gespeicherteSitzung();
    return '<div class="kn-card kn-gold kn-stack"><div class="kn-kicker">Online spielen</div><h2>Mit Freunden spielen</h2>' +
      '<p class="kn-sub">Jeder spielt auf dem eigenen Handy oder PC. Einer erstellt einen Raum, die anderen geben den Code ein.</p>' +
      '<input id="kn-name" class="kn-input" maxlength="16" placeholder="Dein Name" autocomplete="off" value="' + esc(gespeicherterName()) + '">' +
      (alt ? '<button class="kn-btn kn-2" data-kn="zurueck">↩ Zurück in Raum ' + esc(alt.code) + '</button>' : '') +
      '<button class="kn-btn" data-kn="erstellen"' + (laedt ? ' disabled' : '') + '>Neuen Raum erstellen</button>' +
      '</div>' +
      '<div class="kn-card kn-stack"><div class="kn-kicker">Raum beitreten</div>' +
      '<input id="kn-code" class="kn-input kn-code-input" maxlength="4" placeholder="CODE" autocomplete="off" autocapitalize="characters" value="' + esc(vorCode) + '">' +
      '<button class="kn-btn kn-2" data-kn="beitreten"' + (laedt ? ' disabled' : '') + '>Beitreten</button>' +
      '<div class="kn-fehler" id="kn-fehler">' + esc(fehler) + (laedt ? 'Verbinde …' : '') + '</div></div>' +
      (o.onZurueck ? '<button class="kn-btn kn-2" data-kn="zurueckmenue">Zurück zum Hauptmenü</button>' : '');
  }
  function lobbyHTML(){
    const info = net.info() || {}, liste = net.spielerListe();
    const onl = liste.filter(function(p){ return p.online; }).length;
    const istHost = net.istHost();
    const zeilen = liste.map(function(p){
      return '<li><span class="kn-punkt ' + (p.online ? 'on' : '') + '"></span><span class="kn-name">' + esc(p.name) + (p.ich ? ' (du)' : '') + '</span>' +
        (p.host ? '<span class="kn-tag gold">👑 Host</span>' : '') +
        '<span class="kn-tag">' + (GERAET[p.geraet] || '📱') + ' ' + (p.online ? 'online' : 'offline') + '</span></li>';
    }).join('');
    return '<div class="kn-card kn-gold kn-stack"><div class="kn-kicker">Raumcode</div><div class="kn-code">' + esc(info.code) + '</div>' +
      '<div class="kn-row"><button class="kn-btn kn-2 kn-small" data-kn="teilen">📤 Link teilen</button>' +
      '<button class="kn-btn kn-2 kn-small" data-kn="kopieren">📋 Code kopieren</button></div>' +
      '<div class="kn-status"><span class="kn-punkt ' + (info.verbunden ? 'on' : '') + '"></span>' + (info.verbunden ? 'Verbunden' : 'Verbindung wird wiederhergestellt …') + '</div></div>' +
      '<div class="kn-card"><div class="kn-kicker">Spieler · ' + onl + ' online</div><ul class="kn-liste">' + zeilen + '</ul></div>' +
      (istHost
        ? '<div class="kn-card kn-stack"><label class="kn-schalter"><span>🤫 Leise-Modus<br><span class="kn-sub">Kein Reden nötig – nur Text und Emojis (ideal für Bus &amp; Schule)</span></span>' +
          '<input type="checkbox" data-kn="leise"' + (net.istLeise() ? ' checked' : '') + '></label></div>' +
          '<button class="kn-btn" data-kn="start"' + (onl < minSp ? ' disabled' : '') + '>Spiel starten (' + onl + ' Spieler)</button>' +
          (onl < minSp ? '<p class="kn-sub" style="text-align:center">Es braucht mindestens ' + minSp + ' Spieler.</p>' : '')
        : '<div class="kn-card kn-gold" style="text-align:center"><div class="kn-kicker">Bitte warten</div><p class="kn-sub">Der Host startet gleich das Spiel …</p></div>') +
      '<button class="kn-btn kn-2" data-kn="verlassen">Raum verlassen</button><div class="kn-fehler">' + esc(fehler) + '</div>';
  }

  function binden(){
    container.querySelectorAll('[data-kn]').forEach(function(el){
      const a = el.getAttribute('data-kn');
      if(a === 'leise') el.addEventListener('change', function(){ net.setLeise(el.checked); });
      else el.addEventListener('click', function(){ aktion(a); });
    });
    const code = container.querySelector('#kn-code');
    if(code) code.addEventListener('input', function(){ code.value = code.value.toUpperCase().replace(/[^A-Z]/g, ''); });
  }
  function lies(id){ const e = container.querySelector(id); return e ? e.value : ''; }
  async function aktion(a){
    fehler = '';
    try{
      if(a === 'erstellen' || a === 'beitreten'){
        const name = lies('#kn-name'); const codeEingabe = lies('#kn-code'); const pn = net.filter.pruefeName(name);
        if(!pn.ok){ fehler = pn.grund; return zeichne(); }
        merkeName(pn.name); laedt = true; zeichne();
        if(a === 'erstellen') await net.raumErstellen(pn.name); else await net.beitreten(codeEingabe, pn.name);
        laedt = false; ansicht = 'lobby'; zeichne();
        if(o.onBeigetreten) o.onBeigetreten(net.info());
      }else if(a === 'zurueck'){
        laedt = true; zeichne(); const c = await net.wiederverbinden(); laedt = false;
        if(c){ ansicht = 'lobby'; zeichne(); if(o.onBeigetreten) o.onBeigetreten(net.info()); } else { fehler = 'Der alte Raum ist nicht mehr da.'; zeichne(); }
      }else if(a === 'start'){
        if(o.onStart) o.onStart(net.spielerListe().filter(function(p){ return p.online; }));
      }else if(a === 'verlassen'){
        await net.verlassen(); ansicht = 'start'; zeichne();
      }else if(a === 'zurueckmenue'){
        if(o.onZurueck) o.onZurueck();
      }else if(a === 'teilen'){
        const link = net.einladungsLink(), info = net.info();
        if(navigator.share){ try{ await navigator.share({title: 'KABINETT', text: 'Komm in meinen KABINETT-Raum! Code: ' + info.code, url: link}); }catch(e){} }
        else { await kopiere(link); fehler = 'Link kopiert.'; zeichne(); }
      }else if(a === 'kopieren'){
        await kopiere(net.info().code); fehler = 'Code kopiert.'; zeichne();
      }
    }catch(e){
      laedt = false; fehler = (e && e.message) || 'Das hat nicht geklappt.'; zeichne();
    }
  }
  async function kopiere(t){ try{ await navigator.clipboard.writeText(t); }catch(e){} }

  abos.push(net.onSpieler(function(){ if(ansicht === 'lobby' && !container.querySelector('#kn-name')) zeichne(); }));
  abos.push(net.onStatus(function(){ if(ansicht === 'lobby') zeichne(); }));
  zeichne();
  return {schliessen: function(){ abos.forEach(function(f){ f(); }); container.innerHTML = ''; }, neuZeichnen: zeichne};
}

/* ----------------------------------------------------------------- Chat-Leiste */
/* chatLeiste({net}) hängt Knopf + Chatfenster + fliegende Emoji-Reaktionen an die Seite. Gibt {entfernen()} zurück. */
function chatLeiste(o){
  o = o || {};
  const net = o.net || window.KabinettNet || window.KabinettNetz;
  const knopf = document.createElement('button');
  knopf.className = 'kn-chatknopf'; knopf.setAttribute('aria-label', 'Chat öffnen');
  knopf.innerHTML = '💬<span class="kn-badge"></span>';
  const box = document.createElement('div'); box.className = 'kn-chat';
  box.innerHTML = '<div class="kn-chat-kopf"><span>Chat</span><button data-c="zu" aria-label="Schließen">✕</button></div>' +
    '<div class="kn-chat-liste"></div><div class="kn-chips"></div><div class="kn-react"></div>' +
    '<form class="kn-chat-eingabe"><input maxlength="200" placeholder="Nachricht …" autocomplete="off"><button type="submit">Senden</button></form>';
  document.body.appendChild(knopf); document.body.appendChild(box);
  const liste = box.querySelector('.kn-chat-liste'), badge = knopf.querySelector('.kn-badge');
  let ungelesen = 0;

  box.querySelector('.kn-react').innerHTML = net.REAKTIONEN.map(function(e){ return '<button data-r="' + e + '">' + e + '</button>'; }).join('');
  box.querySelector('.kn-chips').innerHTML = net.SPRUECHE.map(function(s){ return '<button class="kn-chip" data-s="' + esc(s) + '">' + esc(s) + '</button>'; }).join('');

  function offen(){ return box.classList.contains('an'); }
  function auf(){ box.classList.add('an'); ungelesen = 0; badge.classList.remove('an'); liste.scrollTop = liste.scrollHeight; }
  function zu(){ box.classList.remove('an'); }
  knopf.addEventListener('click', function(){ offen() ? zu() : auf(); });
  box.querySelector('[data-c=zu]').addEventListener('click', zu);
  box.addEventListener('click', function(e){
    const r = e.target.closest('[data-r]'); if(r){ net.sendeReaktion(r.getAttribute('data-r')); return; }
    const s = e.target.closest('[data-s]'); if(s){ net.sendeChat(s.getAttribute('data-s'), true); }
  });
  const form = box.querySelector('form'), inp = form.querySelector('input');
  form.addEventListener('submit', function(e){ e.preventDefault(); if(net.sendeChat(inp.value)) inp.value = ''; });

  function zeile(m){
    const d = document.createElement('div'); d.className = 'kn-msg' + (m.ich ? ' ich' : '');
    d.innerHTML = '<small>' + esc(m.name) + '</small>' + esc(m.text);
    liste.appendChild(d); liste.scrollTop = liste.scrollHeight;
  }
  net.chatVerlauf().forEach(zeile);
  const abos = [];
  abos.push(net.onChat(function(m){
    zeile(m);
    if(!offen() && !m.ich){ ungelesen++; badge.textContent = ungelesen > 9 ? '9+' : ungelesen; badge.classList.add('an'); }
  }));
  abos.push(net.onReaktion(function(r){
    const f = document.createElement('div'); f.className = 'kn-flieg';
    f.style.left = (10 + Math.random() * 70) + '%';
    f.innerHTML = esc(r.emoji) + '<small>' + esc(r.name) + '</small>';
    document.body.appendChild(f); setTimeout(function(){ f.remove(); }, 2300);
  }));
  function leiseAnpassen(){ inp.maxLength = net.istLeise() ? 80 : 200; inp.placeholder = net.istLeise() ? 'Leise-Modus: kurz schreiben …' : 'Nachricht …'; }
  abos.push(net.onZustand(leiseAnpassen)); abos.push(net.onSpieler(leiseAnpassen));
  return {entfernen: function(){ abos.forEach(function(f){ f(); }); knopf.remove(); box.remove(); }, oeffnen: auf, schliessen: zu};
}

/* ----------------------------------------------------------------- Warten-Leiste */
/* "Warten auf: Ben, Cleo" – erscheint am unteren Rand, solange Eingaben fehlen. */
function wartenLeiste(o){
  o = o || {};
  const net = o.net || window.KabinettNet || window.KabinettNetz;
  const el = document.createElement('div'); el.className = 'kn-warten'; el.setAttribute('role', 'status');
  document.body.appendChild(el);
  const ab = net.onWarten(function(info){
    if(!info || !info.ausstehend || !info.ausstehend.length){ el.classList.remove('an'); return; }
    el.innerHTML = '⏳ Warten auf: <b>' + info.ausstehend.map(esc).join(', ') + '</b>';
    el.classList.add('an');
  });
  return {entfernen: function(){ ab(); el.remove(); }};
}

window.KabinettLobby = {zeige: zeige, chatLeiste: chatLeiste, wartenLeiste: wartenLeiste, codeAusLink: codeAusLink, esc: esc};
})();
