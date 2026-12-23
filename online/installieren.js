/* ============================================================================
   KABINETT – App installieren + Service Worker + "Neue Version"-Hinweis
   (window.KabinettInstall). Benötigt online.css (kn-install, kn-neuehinweis).
   Nutzung:  KabinettInstall.start();                  // SW registrieren, Hinweise vorbereiten
             KabinettInstall.knopfFuer(element);       // blendet/zeigt einen "App installieren"-Knopf
             KabinettInstall.zeigeHilfe();             // Dialog (Android/PC: echter Dialog, iPhone: Anleitung)
   ========================================================================== */
(function(){
'use strict';
let angebot = null;          // beforeinstallprompt-Ereignis (Android/Chrome/Edge)
const knoepfe = [];

function istInstalliert(){
  return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
}
function istIOS(){
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
function kannInstallieren(){ return !istInstalliert() && (!!angebot || istIOS()); }
function knoepfeAktualisieren(){
  knoepfe.forEach(function(k){ k.hidden = !kannInstallieren(); });
}
window.addEventListener('beforeinstallprompt', function(e){ e.preventDefault(); angebot = e; knoepfeAktualisieren(); });
window.addEventListener('appinstalled', function(){ angebot = null; knoepfeAktualisieren(); });

function box(html){
  const d = document.createElement('div'); d.className = 'kn-install'; d.innerHTML = html + '<div class="kn-row"><button class="kn-btn kn-2 kn-small" data-x>Schließen</button></div>';
  d.querySelector('[data-x]').onclick = function(){ d.remove(); };
  document.body.appendChild(d); return d;
}
function zeigeHilfe(){
  if(istInstalliert()){ box('✅ KABINETT ist schon als App installiert.'); return; }
  if(angebot){
    angebot.prompt();
    angebot.userChoice.then(function(){ angebot = null; knoepfeAktualisieren(); });
    return;
  }
  if(istIOS()){
    box('<b>KABINETT auf dem iPhone installieren</b><ol><li>Öffne diese Seite in <b>Safari</b> (nicht in Instagram/WhatsApp).</li>' +
        '<li>Tippe unten auf <b>Teilen</b> (Quadrat mit Pfeil nach oben).</li><li>Wähle <b>„Zum Home-Bildschirm“</b>.</li><li>Tippe auf <b>Hinzufügen</b>.</li></ol>');
    return;
  }
  box('<b>App installieren</b><br>Chrome/Edge am PC: Symbol <b>Installieren</b> rechts in der Adressleiste, oder Menü ⋮ → „App installieren“. ' +
      'Android: Menü ⋮ → „Zum Startbildschirm hinzufügen“.');
}
function knopfFuer(el){
  knoepfe.push(el); el.addEventListener('click', zeigeHilfe); el.hidden = !kannInstallieren();
}

function neueVersionHinweis(reg){
  if(document.querySelector('.kn-neuehinweis')) return;
  const d = document.createElement('div'); d.className = 'kn-neuehinweis';
  d.innerHTML = '<span>🆕 Neue Version von KABINETT verfügbar.</span><button>Neu laden</button>';
  d.querySelector('button').onclick = function(){
    if(reg.waiting) reg.waiting.postMessage('SKIP_WAITING'); else location.reload();
  };
  document.body.appendChild(d);
}
function start(optionen){
  optionen = optionen || {};
  if(!('serviceWorker' in navigator) || location.protocol === 'file:') return Promise.resolve(null);
  let neuLaden = false;
  navigator.serviceWorker.addEventListener('controllerchange', function(){
    if(neuLaden) return; neuLaden = true; location.reload();          // nach "Neu laden" die neue Version holen
  });
  return navigator.serviceWorker.register(optionen.sw || 'sw.js').then(function(reg){
    if(reg.waiting && navigator.serviceWorker.controller) neueVersionHinweis(reg);
    reg.addEventListener('updatefound', function(){
      const w = reg.installing; if(!w) return;
      w.addEventListener('statechange', function(){
        if(w.state === 'installed' && navigator.serviceWorker.controller) neueVersionHinweis(reg);
      });
    });
    setInterval(function(){ reg.update().catch(function(){}); }, 30 * 60 * 1000);   // alle 30 min nach Updates schauen
    return reg;
  }).catch(function(e){ console.warn('[KABINETT] Service Worker:', e && e.message); return null; });
}

window.KabinettInstall = {start: start, knopfFuer: knopfFuer, zeigeHilfe: zeigeHilfe, istInstalliert: istInstalliert, kannInstallieren: kannInstallieren, neueVersionHinweis: neueVersionHinweis};
})();
