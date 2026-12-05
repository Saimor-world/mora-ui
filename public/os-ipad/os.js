/* SAIMÔR OS iPad-Prototyp — Optik aus Richtung B Runde 5, nur ohne den dunklen Kreis um MÔRA. Demo-Inhalte. */
(function(){
'use strict';
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const stage=$('.stage');
let scale=1, win=null, nabla=null;

function fit(){
  const cs=getComputedStyle($('#safe'));
  const st=parseFloat(cs.paddingTop)||0, sr=parseFloat(cs.paddingRight)||0,
        sb=parseFloat(cs.paddingBottom)||0, sl=parseFloat(cs.paddingLeft)||0;
  const vw=window.innerWidth, vh=window.innerHeight;
  const aw=Math.max(1,vw-sl-sr), ah=Math.max(1,vh-st-Math.max(sb,6));
  scale=Math.min(aw/1920, ah/1080);
  const x=sl+(aw-1920*scale)/2, y=st+(ah-1080*scale); // unten bündig
  stage.style.transform=`translate(${x}px,${y}px) scale(${scale})`;
}

/* ---- Dock aktiv: Klasse, Füllung, 6px angehoben, Wellenringe im Bach-SVG ---- */
function setDock(label){
  $$('.pb').forEach(pb=>{
    const on=pb.querySelector('.lb')?.textContent.trim()===label;
    const was=pb.classList.contains('on');
    if(on===was) return;
    pb.classList.toggle('on', on);
    const path=pb.querySelector('svg.p > path');
    if(path && path.getAttribute('fill')?.startsWith('url')){
      path.setAttribute('fill', on?'url(#pbf-on)':'url(#pbf)');
      path.setAttribute('stroke', on?'var(--tileon-line)':'var(--tile-line)');
    }
    const st=pb.style; const top=parseFloat(st.top);
    if(!Number.isNaN(top)) st.top=(on?top-6:top+6)+'px';
  });
  // Ringe unter dem aktiven Stein
  const pb=$$('.pb').find(p=>p.querySelector('.lb')?.textContent.trim()===label);
  const svg=$('.dkn svg.layer');
  if(!svg||!pb) return;
  $$('ellipse',svg).forEach(e=>e.remove());
  const left=parseFloat(pb.style.left), top=parseFloat(pb.style.top);
  // Stein sitzt bei (left, top) = (cx, cy-6); Ringe bei (cx, cy+31) = (left, top+37)
  const cx=left, cy=top+37;
  const ns='http://www.w3.org/2000/svg';
  [[46,9,1.2,.7],[62,13,1,.35]].forEach(([rx,ry,sw,op])=>{
    const e=document.createElementNS(ns,'ellipse');
    e.setAttribute('cx',cx.toFixed(1)); e.setAttribute('cy',cy.toFixed(1));
    e.setAttribute('rx',rx); e.setAttribute('ry',ry);
    e.setAttribute('fill','none'); e.setAttribute('stroke','var(--act)');
    e.setAttribute('stroke-width',sw); e.setAttribute('opacity',op);
    svg.appendChild(e);
  });
}
function setEbene(which){
  $$('.seg > span').forEach(s=>s.classList.toggle('on', s.textContent.trim()===which));
}

/* ---- Fenster ---- */
const POND_SHAPE = ($('.pond') && $('.pond').innerHTML) || '';
function ic(n,s=18,w=1.6){
  // icons already in the page as SVG; we reuse inline paths from existing ones when possible
  const src=document.querySelector(`.ic`); // fallback empty
  return `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${IC[n]||''}</svg>`;
}
const IC={}; // filled below from first occurrence if needed — we inlined content with text only for extra windows

function head(ey,title,lead){return `<div class="eyb">${ey}</div><h2>${title}</h2>${lead?`<div class="lead">${lead}</div>`:''}`;}

const APPS={
  post:()=>null, // existing pond HTML already in the page — opened as-is
  today:()=>head('Heute','Frei bis 15:00.','Samstag, 5. Dezember · Demo-Termine')+
    `<div class="cols"><div><div class="ct"><span>Tagesbogen 6–22 Uhr</span></div><div class="em">13:37 · der Punkt im Ring um MÔRA zeigt jetzt.</div>
      <div class="lr" style="margin-top:14px"><span>Fokus 25 min</span><small>tippen startet im Prototyp nicht den echten Timer</small></div></div>
      <div><div class="ct"><span>Termine</span><a>Kalender-Fäden</a></div>
      <div class="lr"><span>Lieferung Dinkelmehl</span><small>08:30 · erledigt</small></div>
      <div class="lr" style="margin-top:10px"><span>Lieferantengespräch Mühle Korn (fiktiv)</span><small>15:00</small></div>
      <div class="lr" style="margin-top:10px"><span>Teamessen</span><small>18:30</small></div></div></div>`,
  finance:()=>head('Finance','Liquidität fließt ruhig.','Demo-Zahlen · keine Bank verbunden.')+
    `<div class="cols"><div><div class="ct"><span>Überblick</span></div>
      <div class="lr"><span>Liquiditätsreserve</span><small>68 %</small></div>
      <div class="lr" style="margin-top:10px"><span>Reichweite</span><small>41 Tage</small></div>
      <div class="lr" style="margin-top:10px"><span>offene Posten</span><small>23 %</small></div></div>
      <div><div class="ct"><span>Treasury &amp; Quellen</span></div><div class="em">Noch keine Bank verbunden. Echte Quellen verbindest du hier.</div></div></div>`,
  knowledge:()=>head('Wissen','Was der Betrieb weiß.','Ordner, Handbuch und Rezepturen · Demo-Bestand')+
    `<div class="cols"><div><div class="ct"><span>Ordner</span></div>
      <div class="lr"><span>Verträge</span><small>24</small></div>
      <div class="lr" style="margin-top:10px"><span>Rezepturen</span><small>41</small></div>
      <div class="lr" style="margin-top:10px"><span>Lieferanten</span><small>18</small></div></div>
      <div><div class="ct"><span>Zuletzt</span></div>
      <div class="lr"><span>Rezeptur Dinkel-Sauerteig v3</span><small>heute</small></div>
      <div class="lr" style="margin-top:10px"><span>Rahmenvertrag Mühle Korn</span><small>Mi</small></div></div></div>`,
  settings:()=>head('Einstellungen','Was ruht, bleibt ruhig.','Konto, Identität, Quellen, Berechtigungen, System')+
    `<div class="cols"><div><div class="ct"><span>Konto</span></div>
      <div class="lr"><span>Testbetrieb Lindenhof</span><small>Bäckerei · Demo</small></div>
      <div class="lr" style="margin-top:10px"><span>Tageszusammenfassung</span><small>an · 7:00</small></div></div>
      <div><div class="ct"><span>Quellen</span></div>
      <div class="lr"><span>Gmail</span><small>Quelle offen</small></div>
      <div class="lr" style="margin-top:10px"><span>Google Kalender</span><small>Quelle offen</small></div>
      <div class="lr" style="margin-top:10px"><span>Bank</span><small>nicht verbunden</small></div></div></div>`,
  search:()=>head('Suche','Wohin willst du?','')+
    `<div class="cols"><div><div class="ct"><span>Bereiche</span></div>
      ${['Heute','Post','Finance','Wissen','Einstellungen','Labs & System'].map(n=>`<div class="lr go" data-go="${goOf(n)}" style="margin-top:8px;min-height:44px;align-items:center"><span>${n}</span></div>`).join('')}</div>
      <div><div class="ct"><span>MÔRA</span></div>
      <div class="lr go" data-go="mora" style="min-height:44px;align-items:center"><span>Frag MÔRA</span></div>
      <div class="ct" style="margin-top:16px"><span>Planeten</span></div>
      ${['Wache','Wissen','Markt','General','Post & Termine','Finanzen','Werkstatt'].map(n=>`<div class="lr" style="margin-top:8px"><span>${n}</span></div>`).join('')}</div></div>`,
  cc:()=>head('Control Center','Licht, Fokus, Klang.','Szene · Tag · auto')+
    `<div class="cols"><div><div class="ct"><span>Szene</span></div>
      <div class="em">Auto, Morgen, Tag, Abend, Nacht — im Prototyp bleibt der Himmel der Runde 5.</div>
      <div class="lr" style="margin-top:14px"><span>Fokus 25 min</span><small>bereit</small></div></div>
      <div><div class="ct"><span>Ambient</span></div>
      <div class="lr"><span>Ambient-Klang</span><small>aus</small></div>
      <div class="lr" style="margin-top:10px"><span>Nicht stören</span><small>aus</small></div></div></div>`,
  bell:()=>head('Hinweise','3 Dinge für dich.','')+
    `<div class="cols" style="grid-template-columns:1fr"><div>
      <div class="lr"><span>Neue Nachricht von Mühle Korn</span><small>Post · vor 12 Min</small></div>
      <div class="lr" style="margin-top:12px"><span>Werkstatt: 1 Freigabe wartet</span><small>Betrieb · heute</small></div>
      <div class="lr" style="margin-top:12px"><span>15:00 Lieferantengespräch</span><small>Termine · in 1 Std 23 Min</small></div>
    </div></div>`,
  labs:()=>head('Labs & System','Werkstatt und Altbestand.','Intern · nur für das SAIMÔR-Team sichtbar')+
    `<div class="cols"><div><div class="ct"><span>Werkstatt</span><a>1 Freigabe offen</a></div>
      <div class="em">Agent „Bestellhelfer“ will die Lieferantenliste lesen. Freigabe erst nach CORE-Bestätigung.</div>
      <div class="lr" style="margin-top:14px"><span>Nachtwache</span><small>Ruhig</small></div></div>
      <div><div class="ct"><span>Klassische Apps</span></div>
      <div class="em">Scanner, Nightwatch, Lagefeld, Terminal, Team, Feeds, App Center, Tasks.</div></div></div>`,
  mora:()=>head('MÔRA','Ich bin da.','Im Prototyp antworte ich mit Beispieltext.')+
    `<div class="lead" style="margin-top:8px">Guten Tag, Marius. Heute ist es ruhig: der Posteingang ist leer, ein Termin um 15:00 mit Mühle Korn (fiktiv).</div>
     <div class="lr go" data-ask="Wo ist gerade am meisten los?" style="margin-top:18px;min-height:44px;align-items:center"><span>Wo ist gerade am meisten los?</span></div>
     <div class="lr go" data-ask="Bereite 15:00 vor" style="margin-top:8px;min-height:44px;align-items:center"><span>Bereite 15:00 vor</span></div>
     <div class="thr"><b>Antwort</b><span id="ma">Tippe eine Frage, ich antworte beispielhaft.</span></div>`,
  home:null,
  universe:null
};
function goOf(n){return ({Heute:'today',Post:'post',Finance:'finance',Wissen:'knowledge','Einstellungen':'settings','Labs & System':'labs'})[n];}

const ANSWERS={
  'Wo ist gerade am meisten los?':'Im Postfach ist es ruhig, der Eingang ist leer. Um 15:00 steht das Lieferantengespräch mit Mühle Korn an. In der Werkstatt wartet eine Freigabe.',
  'Bereite 15:00 vor':'Ich lege das fiktive Angebot Q1 und den Rahmenvertrag bereit. Drei Fragen an Mühle Korn liegen als Entwurf — du entscheidest, ob sie rausgehen.'
};

function fillPond(app, html){
  const pond=$('.pond');
  const wi=$('.pond .wi');
  if(app==='post'){
    // restore original Post markup if we overwrote it
    if(!wi.dataset.orig) wi.dataset.orig=wi.innerHTML;
    wi.innerHTML=wi.dataset.orig;
  } else {
    if(wi && !wi.dataset.orig) wi.dataset.orig=wi.innerHTML;
    wi.innerHTML=html;
  }
}

function openWin(app){
  if(app==='home'){ closeWin(); setEbene('Heute'); setDock('Home'); return; }
  if(app==='universe'){ closeWin(); setEbene('Universe'); setDock('Universe'); return; }
  const html = app==='post' ? null : APPS[app]?.();
  if(app!=='post' && html==null) return;
  fillPond(app, html||'');
  $('.pond').classList.add('open');
  stage.classList.add('dimmed');
  win=app;
  const dockName={today:'Heute',post:'Post',finance:'Finance',knowledge:'Wissen',settings:'Einstellungen',
    search:'Suche',cc:'Control Center',bell:'Hinweise',labs:'Labs & System',mora:null}[app];
  if(dockName) setDock(dockName);
  else if(app==='mora'){ /* keep current dock */ }
}
function closeWin(){
  if(!win) return;
  $('.pond').classList.remove('open');
  stage.classList.remove('dimmed');
  win=null;
  const e=$('.seg > span.on'); setDock(e && e.textContent.trim()==='Heute'?'Home':'Universe');
}

/* ---- Bindings ---- */
function bind(){
  const map={Suche:'search','Control Center':'cc',Hinweise:'bell',Home:'home',Heute:'today',
    Finance:'finance',Post:'post',Wissen:'knowledge',Einstellungen:'settings',Universe:'universe','Labs & System':'labs'};
  $$('.pb').forEach(pb=>{
    const lab=pb.querySelector('.lb')?.textContent.trim();
    pb.classList.add('tap'); pb.dataset.open=map[lab]||'';
  });
  $('.heart')?.classList.add('tap'); if($('.heart')) $('.heart').dataset.open='mora';
  $('.askw')?.classList.add('tap'); if($('.askw')) $('.askw').dataset.open='mora';
  const sug=$$('.sug, .content .sug, [class*="sug"]').find(e=>/meisten los/.test(e.textContent||''))
        || [...stage.querySelectorAll('div,button,span')].find(e=>e.childNodes.length && /Wo ist gerade am meisten los/.test(e.textContent) && e.textContent.length<80);
  if(sug){ sug.classList.add('tap'); sug.dataset.open='mora'; sug.dataset.ask='Wo ist gerade am meisten los?'; }
  // topbar
  const fp=$('.fp'); if(fp){ fp.classList.add('tap','hit'); fp.dataset.open='settings'; }
  $$('.seg > span').forEach(s=>{
    s.classList.add('tap','hit');
    s.dataset.open = s.textContent.trim()==='Heute'?'home':'universe';
  });
  $$('.tp').forEach(t=>{
    t.classList.add('tap','hit');
    t.dataset.open = /Suchen/.test(t.textContent)?'search':'bell';
  });
  const me=$('.me'); if(me){ me.classList.add('tap','hit'); me.dataset.open='settings'; }
  // console cards: open their app
  $$('.sh').forEach(sh=>{
    if(sh.classList.contains('pond')) return;
    const ey=(sh.querySelector('.ey, .lab, .eyb')?.textContent||sh.textContent).toUpperCase();
    let app=null;
    if(ey.includes('HEUTE') && !ey.includes('KOMMUNIKATION')) app='today';
    else if(ey.includes('KOMMUNIKATION')) app='post';
    else if(ey.includes('BETRIEB')) app='settings';
    else if(ey.includes('AGENTEN')) app='labs';
    if(app){ sh.classList.add('tap'); sh.dataset.open=app; }
  });
  // planets
  $$('.pl').forEach(pl=>{
    pl.classList.add('tap');
    const n=pl.querySelector('.nm b, .nm, b')?.textContent.trim()||'';
    const m={'Post & Termine':'post','Finanzen':'finance','Wissen':'knowledge','Werkstatt':'labs'}[n];
    if(m) pl.dataset.open=m;
    else pl.dataset.planet=n;
  });
  // close affordance on the three dots
  const dots=$('.pond .dots');
  if(dots){ dots.classList.add('tap','grab'); dots.dataset.act='close'; dots.style.minHeight='44px'; }
}

document.addEventListener('pointerdown',ev=>{
  const t=ev.target.closest('.tap'); if(!t) return;
  const r=t.getBoundingClientRect(), s=Math.max(r.width,r.height)/scale*1.4;
  const sp=document.createElement('span'); sp.className='rip';
  const cr=t.getBoundingClientRect();
  Object.assign(sp.style,{width:s+'px',height:s+'px',
    left:((ev.clientX-cr.left)/scale)+'px', top:((ev.clientY-cr.top)/scale)+'px'});
  if(getComputedStyle(t).position==='static') t.style.position='relative';
  t.appendChild(sp); setTimeout(()=>sp.remove(),750);
},{passive:true});

document.addEventListener('click',ev=>{
  const el=ev.target.closest('[data-open],[data-act],[data-go],[data-ask],[data-planet]');
  if(!el){ if(win && !ev.target.closest('.pond')) closeWin(); return; }
  const D=el.dataset;
  if(D.act==='close'){ closeWin(); return; }
  if(D.go){ closeWin(); openWin(D.go); return; }
  if(D.ask){
    if(win!=='mora') openWin('mora');
    const a=$('#ma'); if(a) a.textContent=ANSWERS[D.ask]||'Im Prototyp antworte ich nur beispielhaft.';
    return;
  }
  if(D.planet && !D.open){ return; }
  if(D.open){
    if(D.open==='home'||D.open==='universe'){ openWin(D.open); return; }
    if(win===D.open){ closeWin(); return; }
    openWin(D.open);
  }
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape') closeWin();
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){ e.preventDefault(); openWin('search'); }
});
let sw=null;
document.addEventListener('pointerdown',e=>{
  sw={x:e.clientX,y:e.clientY,head:!!e.target.closest('.pond .dots, .pond .grab, .pond .eyb, .pond h2')};
},{passive:true});
document.addEventListener('pointerup',e=>{
  if(!sw) return;
  const dx=e.clientX-sw.x, dy=e.clientY-sw.y;
  if(win && sw.head && dy>70*scale && Math.abs(dx)<80*scale) closeWin();
  sw=null;
},{passive:true});
document.addEventListener('touchmove',e=>{ if(!e.target.closest('.wb, input')) e.preventDefault(); },{passive:false});
document.addEventListener('gesturestart',e=>e.preventDefault());

window.addEventListener('resize',fit);
window.addEventListener('orientationchange',()=>setTimeout(fit,250));
if(window.visualViewport) visualViewport.addEventListener('resize',()=>{
  if(!document.activeElement || document.activeElement.tagName!=='INPUT') fit();
});

bind(); fit();
const P=new URLSearchParams(location.search);
if(P.get('open')) setTimeout(()=>openWin(P.get('open')),40);
})();
