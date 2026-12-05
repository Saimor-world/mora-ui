/* SAIMÔR OS – iPad-Prototyp (Demo-Inhalte, keine echten Daten). Keine Rechtecke: jede Form ist aus ihrer Funktion abgeleitet. */
(function(){
'use strict';
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const I=(n,s=20,w=1.7)=>`<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${(window.ICONS||{})[n]||''}</svg>`;
const stage=$('#stage');

/* ---------- Formen ---------- */
function rnd(seed){let x=Math.sin(seed*999.13)*43758.5453;return x-Math.floor(x);}
function blob(w,h,n=2.5,jit=.04,seed=1,pad=2,N=18){
  const pts=[];const k=1/(1+jit*1.6);
  for(let i=0;i<N;i++){const t=2*Math.PI*i/N,c=Math.cos(t),s=Math.sin(t);
    const x=Math.sign(c)*Math.pow(Math.abs(c),2/n),y=Math.sign(s)*Math.pow(Math.abs(s),2/n);
    const r=(1+jit*(Math.sin(t*2+seed)+.6*Math.sin(t*3+seed*1.7)))*k;
    pts.push([w/2+(w/2-pad)*x*r,h/2+(h/2-pad)*y*r]);}
  let d=`M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for(let i=0;i<N;i++){const p0=pts[(i-1+N)%N],p1=pts[i],p2=pts[(i+1)%N],p3=pts[(i+2)%N];
    d+=` C${(p1[0]+(p2[0]-p0[0])/6).toFixed(1)},${(p1[1]+(p2[1]-p0[1])/6).toFixed(1)} ${(p2[0]-(p3[0]-p1[0])/6).toFixed(1)},${(p2[1]-(p3[1]-p1[1])/6).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;}
  return d+'Z';
}
function leaf(w,h){ // weiches Blatt: abgerundete Spitzen
  const f=(a,b)=>`${(w*a).toFixed(1)},${(h*b).toFixed(1)}`;
  return `M${f(.04,.70)} C${f(.03,.22)} ${f(.46,-.01)} ${f(.91,.10)} Q${f(.99,.13)} ${f(.975,.24)} C${f(.94,.76)} ${f(.56,1.02)} ${f(.13,.90)} Q${f(.03,.85)} ${f(.04,.70)}Z`;
}
function drop(cx,top,rw,h){ // Tropfen: Spitze oben
  const b=top+h;return `M${cx},${top} C${cx+rw*.3},${top+h*.25} ${cx+rw},${top+h*.42} ${cx+rw},${top+h*.66} C${cx+rw},${b-h*.12} ${cx+rw*.55},${b} ${cx},${b} C${cx-rw*.55},${b} ${cx-rw},${b-h*.12} ${cx-rw},${top+h*.66} C${cx-rw},${top+h*.42} ${cx-rw*.3},${top+h*.25} ${cx},${top}Z`;
}
const SVG=(w,h,inner,cls='')=>`<svg class="${cls}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${inner}</svg>`;
function org(o){ // organische Fläche mit Glas, Linie, Schatten
  const d=o.d, el=document.createElement('div');
  el.className='org '+(o.cls||''); Object.assign(el.style,{left:o.x+'px',top:o.y+'px',width:o.w+'px',height:o.h+'px'});
  el.innerHTML=SVG(o.w,o.h,`<path d="${d}" transform="translate(0,10)" fill="rgba(12,7,16,.42)" filter="url(#soft)"/>`)+
    `<div style="position:absolute;inset:0;background:var(--fill);clip-path:path('${d}');-webkit-clip-path:path('${d}')"></div>`+
    SVG(o.w,o.h,`<path d="${d}" fill="none" stroke="var(--line)" stroke-width="1.2"/><path d="${d}" fill="none" stroke="rgba(255,240,225,.10)" stroke-width="1" transform="translate(0,1.5)"/>`)+
    `<div class="in" style="padding:${o.pad}">${o.html}</div>`;
  if(o.app){el.classList.add('tap');el.dataset.open=o.app; if(o.app==='settings') el.dataset.tab='System';}
  return el;
}

/* ---------- Zustand ---------- */
const S={ebene:'heute',win:null,scene:'auto',dnd:false,ambient:false,
  post:[{f:'Mühle Korn (fiktiv)',s:'Angebot Dinkelmehl Q1',m:'Guten Tag, anbei unser Angebot für das erste Quartal. Wir können die Preise bis 15. Januar halten.',r:false,t:'09:12'},
        {f:'Steuerbüro Weiss (fiktiv)',s:'Unterlagen November',m:'Bitte die Belege für November bis Mittwoch hochladen. Danke!',r:false,t:'Gestern'},
        {f:'Team Lindenhof',s:'Schichtplan KW 50',m:'Der neue Schichtplan hängt an. Bitte bis Montag bestätigen.',r:true,t:'Do'}],
  notes:[{i:'mail',t:'Neue Nachricht von Mühle Korn',s:'Post · vor 12 Min'},{i:'wrench',t:'Werkstatt: 1 Freigabe wartet',s:'Betrieb · heute'},{i:'calendar',t:'15:00 Lieferantengespräch',s:'Termine · in 1 Std 23 Min'}],
  focus:{run:false,left:25*60,end:0},
  stab:'Konto', ftab:'Überblick', toggles:{'Sicherheits-Hinweise':true,'Tageszusammenfassung':true,'MÔRA darf Entwürfe schreiben':true,'MÔRA darf senden':false,'Biometrische Freigabe':true,'Ton':false}};
const unread=()=>S.post.filter(p=>!p.r).length;

/* ---------- Layout je Ausrichtung ---------- */
const PLAN={
  wache:{l:'Wache',h:'keine Vorfälle',c:'var(--ok)',tex:'paleblue',f:'hue-rotate(-18deg) saturate(.9) brightness(1.08)',g:'130,200,205',app:null,txt:'Die Wache beobachtet Zugänge, Geräte und Auffälligkeiten. Heute: keine Vorfälle.'},
  wissen:{l:'Wissen',h:'128 Dokumente',c:'var(--ok)',tex:'lavender',f:'saturate(1.08) hue-rotate(-6deg)',g:'160,150,220',app:'knowledge',txt:'Ordner, Handbuch und Rezepturen des Betriebs. MÔRA findet darin für dich.'},
  markt:{l:'Markt',h:'nicht verbunden',c:'var(--off)',tex:'coral',f:'contrast(1.08) brightness(.95)',g:'210,140,130',app:null,txt:'Preise, Lieferanten und Wettbewerb. Noch keine Quelle verbunden.'},
  general:{l:'General',h:'Lage ruhig',c:'var(--ok)',tex:'bluegrey',f:'saturate(.5) brightness(1.14)',g:'170,185,195',app:null,txt:'Der General hält die Gesamtlage zusammen: was wichtig ist, was wartet, was ruht.'},
  post:{l:'Post & Termine',h:'Quelle offen',c:'var(--gold)',tex:'paleblue',f:'hue-rotate(16deg) saturate(1.35) brightness(.96)',g:'120,170,220',app:'post',has:1,txt:'Nachrichten und Termine. MÔRA hilft beim Antworten – senden tust du.'},
  finanzen:{l:'Finanzen',h:'nicht verbunden',c:'var(--off)',tex:'champagne',f:'saturate(1.25) brightness(1.04)',g:'235,200,130',app:'finance',txt:'Liquidität, Cashflow und Profit Center. Im Prototyp mit Demo-Zahlen.'},
  werkstatt:{l:'Werkstatt',h:'1 Freigabe offen',c:'var(--gold)',tex:'copper',f:'none',g:'210,130,80',app:'labs',has:1,txt:'Hier bauen Agenten an Werkzeugen. Freigaben erst nach CORE-Bestätigung.'}
};
const LAY={
 L:{W:1180,H:820,edge:530,ctrl:410,
   pl:{wache:[140,200,64],wissen:[352,170,90],markt:[250,332,60],general:[590,162,112],post:[830,188,84],finanzen:[985,152,70],werkstatt:[1078,266,62]},
   orbits:[[590,244,480,112],[590,226,250,56]],
   ask:[590,506,300,54], sug:null, mora:[590,690,128],
   areas:{heute:[14,552,236,124],komm:[254,544,262,138],betrieb:[664,544,262,138],agenten:[928,550,240,128]},
   dockY:x=>736+14*Math.pow((x-590)/590,2),
   dock:[['search',46],['home',153.5],['today',261],['finance',368.5],['post',476],['knowledge',704],['settings',790],['universe',876],['labs',962],['bell',1048],['cc',1134]],
   win:[120,64,940,566], sm:[330,96,520,470]},
 P:{W:820,H:1180,edge:660,ctrl:548,
   pl:{wissen:[290,170,94],general:[560,186,118],wache:[106,290,66],post:[694,328,84],finanzen:[166,440,72],markt:[426,420,62],werkstatt:[652,494,66]},
   orbits:[[410,330,350,140],[410,312,190,70]],
   ask:[410,642,300,54], sug:null, mora:[410,1050,112],
   areas:{heute:[14,690,388,132],komm:[418,686,388,140],betrieb:[14,836,388,140],agenten:[418,840,388,132]},
   dockY:x=>1106+12*Math.pow((x-410)/410,2),
   dock:[['home',52],['today',140],['finance',228],['post',316],['knowledge',504],['settings',592],['universe',680],['labs',768]],
   win:[24,74,772,930], sm:[90,150,640,600]}
};
const APPS={
  search:{l:'Suche',i:'search',k:'ring'}, home:{l:'Home',i:'house',k:'stone'}, today:{l:'Heute',i:'sun',k:'stone',w:70},
  finance:{l:'Finance',i:'landmark',k:'stone'}, post:{l:'Post',i:'mail',k:'stone',w:68},
  knowledge:{l:'Wissen',i:'library',k:'stone'}, settings:{l:'Einstellungen',i:'settings-2',k:'stone',w:56,lp:'Einstellungen'},
  universe:{l:'Universe',i:'orbit',k:'stone'}, labs:{l:'Labs & System',i:'flask-conical',k:'stone',w:52,lp:'Labs'},
  bell:{l:'Hinweise',i:'bell',k:'drop'}, cc:{l:'Control Center',i:'sparkles',k:'disc'}
};
let O='L', L=LAY.L, scale=1;

/* ---------- Aufbau ---------- */
function stateOf(k){
  const now=new Date();
  if(k==='today') return S.focus.run? 'Fokus '+fmt(S.focus.left) : hhmm(now);
  if(k==='post'){const u=unread();return u? u+' neu':'gelesen';}
  if(k==='bell') return S.notes.length? S.notes.length+' neu':'ruhig';
  if(k==='finance') return 'Demo';
  if(k==='knowledge') return '128 Dok.';
  if(k==='universe') return '7 Planeten';
  if(k==='labs') return 'intern';
  if(k==='cc') return sceneName();
  if(k==='search') return '⌘K';
  return '';
}
const hhmm=d=>d.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});
const fmt=s=>`${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;
function dayFrac(){const d=new Date();const h=d.getHours()+d.getMinutes()/60;return Math.max(0,Math.min(1,(h-6)/16));}
function sceneAuto(){const h=new Date().getHours();return h<10&&h>=5?'morgen':h<16?'tag':h<20?'abend':'nacht';}
function sceneName(){const s=S.scene==='auto'?sceneAuto():S.scene;return {morgen:'Morgen',tag:'Tag',abend:'Abend',nacht:'Nacht'}[s]+(S.scene==='auto'?' · auto':'');}

function stoneHTML(k,x,y){
  const a=APPS[k], on=(k==='universe'&&S.ebene==='universe')||(S.win===k);
  const w=a.w||64, h=Math.round(w*.84), sd=[...k].reduce((s,c)=>s+c.charCodeAt(0),0)*.37;
  let body='', extra='';
  if(a.k==='stone'){
    const d=blob(w,h,2.3,.07,sd,1.5,14);
    body=`<path d="${d}" fill="url(#${on?'stOn':'st'})" stroke="${on?'rgba(246,220,156,.85)':'rgba(239,208,138,.32)'}" stroke-width="1.2"/>`;
    if(k==='today'){ // Zeitring: Tagesbogen 6–22 Uhr
      const r=h*.36, fr=dayFrac(), a0=-210, a1=a0+240*fr, P=(ang)=>[w/2+r*Math.cos(ang*Math.PI/180),h/2+r*Math.sin(ang*Math.PI/180)];
      const [x0,y0]=P(a0),[x1,y1]=P(a1),[xe,ye]=P(30);
      body+=`<path d="M${x0.toFixed(1)},${y0.toFixed(1)} A${r},${r} 0 1 1 ${xe.toFixed(1)},${ye.toFixed(1)}" fill="none" stroke="rgba(246,239,233,.18)" stroke-width="2.2" stroke-linecap="round"/>`+
        `<path d="M${x0.toFixed(1)},${y0.toFixed(1)} A${r},${r} 0 ${240*fr>180?1:0} 1 ${x1.toFixed(1)},${y1.toFixed(1)}" fill="none" stroke="var(--gold)" stroke-width="2.2" stroke-linecap="round"/><circle cx="${x1.toFixed(1)}" cy="${y1.toFixed(1)}" r="2.6" fill="var(--gold2)"/>`;
    }
    if(k==='universe'){ body+=`<g class="uni-dot" style="transform-origin:${w/2}px ${h/2}px"><ellipse cx="${w/2}" cy="${h/2}" rx="${w*.36}" ry="${h*.36}" fill="none" stroke="rgba(239,208,138,.22)"/><circle cx="${w/2+w*.36}" cy="${h/2}" r="2.6" fill="var(--gold2)"/></g>`; }
    body=SVG(w,h,body);
  } else if(a.k==='ring'){ const r=24; body=SVG(56,56,`<circle cx="28" cy="28" r="${r}" fill="rgba(33,25,41,.55)" stroke="rgba(239,208,138,.45)" stroke-width="1.6"/><circle cx="28" cy="28" r="${r-6}" fill="none" stroke="rgba(239,208,138,.18)"/>`);
  } else if(a.k==='disc'){ body=SVG(56,56,`<circle cx="28" cy="28" r="25" fill="url(#disc)" stroke="rgba(246,220,156,.5)" stroke-width="1.2"/>`);
  } else if(a.k==='drop'){ body=SVG(56,62,`<path d="${drop(28,3,22,57)}" fill="url(#st)" stroke="rgba(239,208,138,.36)" stroke-width="1.2"/>`); }
  const badge=(k==='post'&&unread())||(k==='bell'&&S.notes.length);
  if(badge){
    const n=k==='post'?unread():S.notes.length, R=(a.w||60)+6;
    extra=`<span class="rings">${[0,1,2].map(()=>`<i style="width:${R}px;height:${R*.86}px"></i>`).join('')}</span>`+
      `<span class="cnt" style="right:${k==='bell'?2:-4}px;top:${k==='bell'?-2:-8}px">${SVG(22,26,`<path d="${drop(11,1,10,24)}" fill="var(--gold2)"/>`)}${n}</span>`;
  }
  const ic=a.k==='disc'? I(sceneIcon(),22,1.7):I(a.i,a.k==='drop'?20:22,1.7);
  const lb=(O==='P'&&a.lp)?a.lp:a.l;
  const icStyle=a.k==='drop'?'style="margin-top:14px"':'';
  return `<button class="st tap ${on?'on':''} ${k==='labs'?'dim':''}" data-open="${k}" style="left:${x}px;top:${y}px" aria-label="${a.l}">
    <span class="body" style="width:${Math.max(a.w||60,56)}px;height:${a.k==='drop'?62:Math.max(Math.round((a.w||60)*.84),52)}px">${body}<span ${icStyle}>${ic}</span>${extra}</span>
    <span class="lb">${lb}</span>${O==='L'?`<span class="stt">${stateOf(k)}</span>`:''}</button>`;
}
function sceneIcon(){const s=S.scene==='auto'?sceneAuto():S.scene;return {morgen:'sunrise',tag:'sun',abend:'sunset',nacht:'moon'}[s];}
function renderDock(){
  const dk=$('.dock',stage); if(!dk) return;
  const [mx,my,md]=L.mora;
  // Bach: weiches Band unter den Steinen, folgt dem Bogen
  const W=L.W, y0=L.dockY(0)+26, ym=L.dockY(W/2)*2-y0+52, yE=y0;
  let h=SVG(W,L.H,`<path d="M-40,${y0+6} Q${W/2},${L.dockY(W/2)*2-L.dockY(0)+26} ${W+40},${y0+6}" fill="none" stroke="rgba(239,208,138,.08)" stroke-width="22" stroke-linecap="round"/><path d="M-40,${y0+6} Q${W/2},${L.dockY(W/2)*2-L.dockY(0)+26} ${W+40},${y0+6}" fill="none" stroke="rgba(239,208,138,.30)" stroke-width="1"/>`,'svgabs');
  h+=L.dock.map(([k,x])=>stoneHTML(k,x,L.dockY(x))).join('');
  h+=`<button class="mora tap" data-open="mora" style="left:${mx}px;top:${my}px;width:${md}px;height:${md}px" aria-label="MÔRA"><span class="halo"></span><img src="assets/mora.webp" alt="MÔRA" draggable="false"><span class="lb">MÔRA</span></button>`;
  dk.innerHTML=h;
}
function renderTop(){
  const t=$('.top',stage); if(!t) return;
  t.innerHTML=`<span class="wm">SAIMÔR</span>
   <button class="firm tap" data-open="settings" data-tab="Konto"><span class="seed">T</span><span class="fn">Testbetrieb Lindenhof</span> ${I('chevron-down',16,1.8)}</button>
   <div class="ebene" role="tablist"><button class="tap ${S.ebene==='heute'?'on':''}" data-ebene="heute">Heute</button><button class="tap ${S.ebene==='universe'?'on':''}" data-ebene="universe">Universe</button></div>
   <span class="sp"></span>
   <span class="tb-tools"><button class="cbtn tap" data-open="search" aria-label="Suche">${I('search',19)}</button><button class="cbtn tap" data-open="bell" aria-label="Hinweise">${I('bell',19)}${S.notes.length?'<i class="bd"></i>':''}</button><button class="cbtn tap" data-open="cc" aria-label="Control Center">${I(sceneIcon(),19)}</button></span>
   <button class="clock tap" data-open="cc">${hhmm(new Date())}</button>
   <button class="cbtn tap me" data-open="settings" data-tab="Identität" aria-label="Profil">M</button>`;
}
function renderConsole(){
  const c=$('.console',stage); c.innerHTML='';
  const W=L.W, e=L.edge, q=L.ctrl;
  const slabD=`M-700,${e+40} L0,${e} Q${W/2},${q} ${W},${e} L${W+700},${e+40} L${W+700},${L.H+500} Q${W/2},${L.H+560} -700,${L.H+500}Z`;
  const slabG=`M0,${e+40} L700,${e} Q${W/2+700},${q} ${W+700},${e} L${W+1400},${e+40} L${W+1400},${L.H+600} L0,${L.H+600}Z`;
  c.insertAdjacentHTML('beforeend',`<div class="slabglass" style="left:-700px;top:0;width:${W+1400}px;height:${L.H+600}px;background:linear-gradient(180deg,rgba(44,33,54,.66) ${q}px,rgba(30,22,38,.90) ${e+90}px,rgba(24,17,31,.96) ${e+260}px);clip-path:path('${slabG}');-webkit-clip-path:path('${slabG}')"></div>`+
   SVG(W,L.H,`<path d="M-700,${e+40} L0,${e} Q${W/2},${q} ${W},${e} L${W+700},${e+40}" fill="none" stroke="rgba(239,208,138,.45)" stroke-width="1.3"/><path d="M-700,${e+42} L0,${e+2} Q${W/2},${q+2} ${W},${e+2} L${W+700},${e+42}" fill="none" stroke="rgba(255,240,225,.10)" stroke-width="1"/>`,'svgabs slab'));
  const A=L.areas, now=new Date();
  const dstr=now.toLocaleDateString('de-DE',{weekday:'short',day:'numeric',month:'long'});
  const mk=(key,d,pad,html,app)=>{const [x,y,w,h]=A[key];c.appendChild(org({x,y,w,h,d:d(w,h),pad,html,app}));};
  mk('heute',(w,h)=>blob(w,h,2.3,.035,2.1),'20px 28px 0 30px',
    `<div class="ey">Heute</div><div class="big" style="margin-top:6px">${S.focus.run?'Fokus':'Frei'}</div><div class="sub" style="margin-top:5px">${dstr}</div><div class="sub" style="color:var(--ink)">15:00 Lieferantengespräch</div>`,'today');
  mk('komm',(w,h)=>blob(w,h,2.6,.04,4.2),'18px 34px 0 36px',
    `<div class="ey">Kommunikation</div><div class="wv" style="margin-top:4px">
     <div class="rw">${I('inbox',18)}Postfach<span class="v">${unread()?`<i class="dot g"></i>${unread()} neu`:'gelesen'}</span></div>
     <div class="rw">${I('calendar',18)}Kalender<span class="v">1 Termin</span></div>
     <div class="rw">${I('moon',18)}Nicht stören<span class="v"><button class="hit tap" data-act="dnd" aria-label="Nicht stören umschalten"><i class="ringsw ${S.dnd?'on':''}"></i></button></span></div></div>`,'post');
  mk('betrieb',(w,h)=>blob(w,h,3.0,.03,1.3),'18px 36px 0 36px',
    `<div class="ey">Betrieb · System</div><div class="wv" style="margin-top:4px">
     <div class="rw">${I('server',18)}Build<span class="v">keine Quelle<i class="dot"></i></span></div>
     <div class="rw">${I('database',18)}Daten<span class="v">Stand ${hhmm(now)}<i class="dot ok"></i></span></div>
     <div class="rw">${I('hard-drive',18)}Backup<span class="v">kein Status<i class="dot"></i></span></div></div>`,'settings');
  mk('agenten',leaf,O==='L'?'28px 38px 0 46px':'28px 64px 0 76px',
    `<div class="ey">Agenten</div><div class="wv" style="margin-top:4px">
     <div class="rw">${I('moon-star',18)}Nachtwache<span class="v">Ruhig</span></div>
     <div class="rw">${I('bot',18)}Weitere<span class="v">keine</span></div></div>`,'labs');
  const [ax,ay,aw,ah]=L.ask;
  c.insertAdjacentHTML('beforeend',`<button class="ask tap" data-open="mora" data-focus="1" style="left:${ax-aw/2}px;top:${ay-ah/2}px;width:${aw}px;height:${ah}px">${SVG(aw,ah,
    `<ellipse cx="${aw/2}" cy="${ah/2}" rx="${aw/2+14}" ry="${ah/2+7}" fill="none" stroke="rgba(239,208,138,.14)"/><ellipse cx="${aw/2}" cy="${ah/2}" rx="${aw/2}" ry="${ah/2}" fill="rgba(24,17,31,.7)" stroke="rgba(239,208,138,.45)" stroke-width="1.2"/>`)}
    <span style="position:relative;display:flex;align-items:center;gap:10px">${I('search',18)}Frag MÔRA …</span></button>`);
}
function renderUni(){
  const u=$('.uni',stage); let h=SVG(L.W,L.H,L.orbits.map(([cx,cy,rx,ry],i)=>
    `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="rgba(246,220,170,${i?.22:.26})" stroke-width="1.1"/>`).join(''),'orb');
  for(const [k,[x,y,d]] of Object.entries(L.pl)){const p=PLAN[k];
    h+=`<button class="pl tap ${p.has?'has':''}" data-planet="${k}" style="left:${x}px;top:${y}px;--d:${d}px;--g:${p.g};--flt:${p.f};--c:${p.c}">
      <span class="sph"><img src="assets/${p.tex}.webp" alt="" draggable="false"></span>
      <span class="nm"><b>${p.l}</b><small><i></i>${k==='post'&&unread()?unread()+' neu · ':''}${p.h}</small></span></button>`;}
  u.innerHTML=h;
}
function build(){
  stage.innerHTML=`<svg width="0" height="0" style="position:absolute"><defs>
    <filter id="soft" x="-20%" y="-20%" width="140%" height="160%"><feGaussianBlur stdDeviation="9"/></filter>
    <radialGradient id="st" cx="45%" cy="30%" r="80%"><stop offset="0" stop-color="#4a3c57"/><stop offset="1" stop-color="#2c2236"/></radialGradient>
    <radialGradient id="stOn" cx="45%" cy="30%" r="80%"><stop offset="0" stop-color="#7a6646"/><stop offset="1" stop-color="#4a3b38"/></radialGradient>
    <radialGradient id="disc" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="#8a7350"/><stop offset="1" stop-color="#4b3d3a"/></radialGradient>
  </defs></svg>
  <div class="layer uni-wrap"><div class="uni"></div></div><div class="console"></div><div class="dock"></div><div class="top"></div>
  <div id="scrim"></div><div class="win" id="win"></div><div class="toast" id="toast"></div>`;
  win=$('#win',stage);
  renderUni();renderConsole();renderDock();renderTop();
}

/* ---------- Skalierung, Safe Areas ---------- */
function fit(){
  const cs=getComputedStyle($('#safe'));
  const st=parseFloat(cs.paddingTop)||0, sr=parseFloat(cs.paddingRight)||0, sb=parseFloat(cs.paddingBottom)||0, sl=parseFloat(cs.paddingLeft)||0;
  const vw=window.innerWidth, vh=window.innerHeight;
  const nO=vh>vw*1.05?'P':'L';
  if(nO!==O){O=nO;L=LAY[O];document.body.classList.toggle('pt',O==='P');closeWin(true);build();}
  const aw=vw-sl-sr, ah=vh-st-Math.max(sb,6);
  scale=Math.min(aw/L.W,ah/L.H);
  const x=sl+(aw-L.W*scale)/2, y=st+(ah-L.H*scale); // unten bündig: Himmel füllt oben
  stage.style.transform=`translate(${x}px,${y}px) scale(${scale})`;
}

/* ---------- Fenster ---------- */
let win=null;
function winGeom(small){return small?L.sm:L.win;}
function openWin(app,opt={},src){
  const small=app.startsWith('planet:');
  const [x,y,w,h]=winGeom(small);
  const d=small?blob(w,h,2.25,.03,5.1,2,20):blob(w,h,2.8,.025,3.3,2,22);
  const padX=Math.round(w*(small?.15:.085)), padT=Math.round(h*(small?.15:.10)), padB=Math.round(h*(small?.13:(O==='P'?.11:.08)));
  const C=CONTENT[small?'planet':app]; if(!C) return;
  S.win=app;
  Object.assign(win.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
  if(src){const r=src.getBoundingClientRect(), sr=stage.getBoundingClientRect();
    const ox=((r.left+r.width/2)-sr.left)/scale - x, oy=((r.top+r.height/2)-sr.top)/scale - y;
    win.style.transformOrigin=`${ox}px ${oy}px`;} else win.style.transformOrigin='50% 50%';
  const c=C(opt, small?app.slice(7):null);
  win.innerHTML=SVG(w,h,`<path d="${d}" transform="translate(0,16)" fill="rgba(10,6,14,.5)" filter="url(#soft)"/>`)+
   `<div class="glass" style="clip-path:path('${d}');-webkit-clip-path:path('${d}')"></div>`+
   SVG(w,h,`<path d="${d}" fill="none" stroke="rgba(239,208,138,.42)" stroke-width="1.3"/><path d="${d}" fill="none" stroke="rgba(255,240,225,.10)" transform="translate(0,1.6)"/>`)+
   `<div class="grab" aria-label="Zum Schließen nach unten wischen"><i></i><i></i><i></i></div>
    <button class="x tap" data-act="close" aria-label="Schließen" style="right:${Math.round(w*(small?.05:.10))}px;top:${Math.round(h*(small?.45:.09))}px">${I('x',20)}</button>
    <div class="wc" style="left:${padX}px;right:${padX}px;top:${padT}px;bottom:${padB}px"><div class="wh">${c.head}</div><div class="wb">${c.body}</div></div>`;
  document.body.classList.add('win-open');
  requestAnimationFrame(()=>requestAnimationFrame(()=>win.classList.add('open')));
  renderDock();
  if(c.after) c.after();
}
function closeWin(instant){
  if(!S.win) return; S.win=null; win.classList.remove('open'); document.body.classList.remove('win-open');
  if(instant) win.innerHTML=''; renderDock();
}
function refreshWin(){ if(!S.win) return; const app=S.win; const sc=$('.wb',win)?.scrollTop||0;
  const small=app.startsWith('planet:'); const C=CONTENT[small?'planet':app]; const c=C({},small?app.slice(7):null);
  $('.wh',win).innerHTML=c.head; $('.wb',win).innerHTML=c.body; $('.wb',win).scrollTop=sc; if(c.after) c.after(); }
const head=(ey,t,p)=>`<div class="ey">${ey}</div><h2>${t}</h2>${p?`<p>${p}</p>`:''}`;
const fieldSVG=()=>`<svg class="fs" viewBox="0 0 100 54" preserveAspectRatio="none"><ellipse cx="50" cy="27" rx="49.5" ry="26" fill="rgba(20,14,26,.55)" stroke="rgba(239,208,138,.4)" stroke-width="1.2" vector-effect="non-scaling-stroke"/></svg>`;
function ringSVG(sz,fr,sw=6,label=''){const r=sz/2-sw, c=2*Math.PI*r;
  return `<svg width="${sz}" height="${sz}" viewBox="0 0 ${sz} ${sz}"><circle cx="${sz/2}" cy="${sz/2}" r="${r}" fill="none" stroke="rgba(246,239,233,.12)" stroke-width="${sw}"/><circle cx="${sz/2}" cy="${sz/2}" r="${r}" fill="none" stroke="var(--gold)" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${(c*fr).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${sz/2} ${sz/2})"/></svg>`;}

const CONTENT={
 today:()=>{const d=new Date(),fr=dayFrac();
  return {head:head('Heute',S.focus.run?'Fokus läuft.':'Frei bis 15:00.',d.toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long'})+' · Demo-Termine'),
  body:`<div class="cols"><div style="flex:0 0 220px;display:flex;flex-direction:column;align-items:center">
     <div class="ringbig">${ringSVG(200,S.focus.run?S.focus.left/1500:fr,7)}<div class="c"><b id="bigclock">${S.focus.run?fmt(S.focus.left):hhmm(d)}</b><small>${S.focus.run?'Fokus':'Tagesbogen 6–22 Uhr'}</small></div></div>
     <button class="bigbtn tap" data-act="focus">${I(S.focus.run?'pause':'play',20)}${S.focus.run?'Fokus pausieren':'Fokus 25 min'}</button></div>
   <div><div class="sec">${I('calendar',18)}Termine<span class="lnk">Kalender-Fäden</span></div>
    <div class="stream wv rows"><div class="li done"><div class="t"><b>Lieferung Dinkelmehl</b><small>erledigt · Hof</small></div><span class="v">08:30</span></div>
    <div class="li now"><div class="t"><b>Jetzt frei</b><small>MÔRA hält dir den Rücken frei</small></div><span class="v">${hhmm(d)}</span></div>
    <div class="li"><div class="t"><b>Lieferantengespräch Mühle Korn</b><small>fiktiv · Vorbereitung: Angebot Q1 liegt in Post</small></div><span class="v">15:00</span></div>
    <div class="li"><div class="t"><b>Teamessen</b><small>Lindenhof · 8 Personen</small></div><span class="v">18:30</span></div></div></div></div>`};},
 post:()=>({head:head('Post','Nachrichten und Termine.','Was hereinkommt und was ansteht. MÔRA hilft beim Antworten – senden tust du.'),
  body:`<div class="cols"><div style="flex:1.4"><div class="sec">${I('inbox',18)}Posteingang<span class="lnk">Im Postfach öffnen ${I('arrow-up-right',14)}</span></div>
   <div class="wv rows">${S.post.map((p,i)=>`<div class="li tap ${p.open?'open':''}" data-mail="${i}"><i class="unr ${p.r?'read':''}"></i><div class="t"><b>${p.f}</b><small>${p.s}</small><div class="msg">${p.m}<em>${I('sparkles',14)} MÔRA-Entwurf bereit · du entscheidest, ob er rausgeht</em></div></div><span class="v">${p.t}</span></div>`).join('')}</div></div>
   <div><div class="sec">${I('calendar',18)}Termine<span class="lnk">Kalender öffnen</span></div>
   <div class="wv rows"><div class="li"><div class="t"><b>Lieferantengespräch Mühle Korn</b><small>fiktiv</small></div><span class="v">15:00</span></div>
   <div class="li"><div class="t"><b>Teamessen</b><small>Lindenhof</small></div><span class="v">18:30</span></div></div>
   <div class="grp" style="margin-top:18px">Kalender-Fäden</div><p class="sub" style="margin:4px 0 0;line-height:1.5">Vorbereitungs-Einträge zu kommenden Terminen erscheinen hier, sobald ein Kalender verbunden ist. MÔRA schlägt vor, du bestätigst.</p></div></div>`}),
 finance:()=>{const tabs=['Überblick','Cashflow','Profit Center','Treasury & Quellen','Capital · XRPL'];
  const data={'Überblick':[40,46,44,52,58,55,63,61,68,72,70,78],'Cashflow':[30,22,35,28,41,38,30,45,40,52,47,55],'Profit Center':[50,52,49,56,54,60,58,57,63,62,66,69],'Treasury & Quellen':[60,60,61,61,62,63,63,64,64,65,66,66],'Capital · XRPL':[20,24,23,30,28,35,33,40,38,44,48,46]}[S.ftab];
  const W=760,H=170, pts=data.map((v,i)=>[i*(W/(data.length-1)),H-10-(v/100)*(H-30)]);
  let dd=`M${pts[0][0]},${pts[0][1]}`; for(let i=1;i<pts.length;i++){const [x0,y0]=pts[i-1],[x1,y1]=pts[i],mx=(x0+x1)/2; dd+=` C${mx},${y0} ${mx},${y1} ${x1},${y1}`;}
  return {head:head('Finance','Liquidität fließt ruhig.','Demo-Zahlen · keine Bank verbunden. Echte Quellen verbindest du unter Treasury & Quellen.'),
  body:`<div class="tabs">${tabs.map(t=>`<button class="tap ${t===S.ftab?'on':''}" data-ftab="${t}">${t}</button>`).join('')}</div>
  <div class="kpis"><div class="kpi">${ringSVG(54,.68,5)}<div><b>68 %</b><small>Liquiditätsreserve</small></div></div>
   <div class="kpi">${ringSVG(54,.41,5)}<div><b>41 Tage</b><small>Reichweite</small></div></div>
   <div class="kpi">${ringSVG(54,.23,5)}<div><b>23 %</b><small>offene Posten</small></div></div></div>
  <svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="fg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(239,208,138,.30)"/><stop offset="1" stop-color="rgba(239,208,138,0)"/></linearGradient></defs>
   <path d="${dd} L${W},${H} Q${W/2},${H+8} 0,${H} Z" fill="url(#fg)"/><path d="${dd}" fill="none" stroke="var(--gold2)" stroke-width="2.2"/>
   ${pts.map(([x,y],i)=>i%3===2?`<circle cx="${x}" cy="${y}" r="3.5" fill="var(--gold2)"/>`:'').join('')}</svg>
  <div class="sub" style="display:flex;justify-content:space-between;margin-top:4px"><span>Jan</span><span>Apr</span><span>Jul</span><span>Okt</span><span>Dez</span></div>
  <div class="note">Ein Strom, keine Balken: Geld ist Fluss über die Zeit.</div>`};},
 knowledge:()=>({head:head('Wissen','Was der Betrieb weiß.','Ordner, Handbuch und Rezepturen · Demo-Bestand'),
  body:`<div class="field">${fieldSVG(560)}${I('search',18)}<input placeholder="Im Wissen suchen …" aria-label="Im Wissen suchen"></div>
  <div class="seeds">${[['folder','Verträge',24],['folder','Rezepturen',41],['folder','Lieferanten',18],['book-open','Handbuch',12],['users','Team',9],['shield-check','Hygiene',24]].map(([i,n,c])=>`<button class="seedb tap"><span class="circ">${I(i,22)}</span>${n}<small>${c} Dokumente</small></button>`).join('')}</div>
  <div class="sec">${I('file-text',18)}Zuletzt</div><div class="wv rows">
   <div class="li"><div class="t"><b>Rezeptur Dinkel-Sauerteig v3</b><small>Rezepturen · geändert heute</small></div><span class="v">09:40</span></div>
   <div class="li"><div class="t"><b>Rahmenvertrag Mühle Korn</b><small>Verträge · läuft bis 03/2027</small></div><span class="v">Mi</span></div>
   <div class="li"><div class="t"><b>HACCP-Plan Backstube</b><small>Hygiene · geprüft</small></div><span class="v">Nov</span></div></div>`}),
 settings:(o)=>{if(o.tab) S.stab=o.tab; const tabs=['Konto','Identität','Quellen','Berechtigungen','System'];
  const T=S.toggles, row=(k,sub)=>`<div class="li tap" data-tgl="${k}"><div class="t"><b>${k}</b>${sub?`<small>${sub}</small>`:''}</div><i class="ringsw ${T[k]?'on':''}" style="margin-top:6px"></i></div>`;
  const P={
   'Konto':`<div class="wv rows"><div class="li"><span class="circ">${I('building-2',20)}</span><div class="t"><b>Testbetrieb Lindenhof</b><small>Bäckerei · 14 Personen · Demo</small></div></div>${row('Tageszusammenfassung','jeden Morgen um 7:00')}${row('Ton','Hinweistöne')}</div>`,
   'Identität':`<div class="wv rows"><div class="li"><span class="circ">${I('user-round',20)}</span><div class="t"><b>Marius</b><small>Inhaber · alle Rechte</small></div></div>${row('Biometrische Freigabe','Face ID für Senden und Zahlungen')}</div>`,
   'Quellen':`<div class="wv rows">${[['mail','Gmail','Quelle offen','g'],['calendar','Google Kalender','Quelle offen','g'],['folder','Google Drive','verbunden (Demo)','ok'],['landmark','Bank','nicht verbunden',''],['coins','XRPL','nicht verbunden','']].map(([i,n,s,c])=>`<div class="li"><span class="circ">${I(i,20)}</span><div class="t"><b>${n}</b><small>${s}</small></div><i class="dot ${c}" style="margin-top:8px"></i></div>`).join('')}</div>`,
   'Berechtigungen':`<div class="wv rows">${row('MÔRA darf Entwürfe schreiben','Antworten, Notizen, Vorbereitungen')}${row('MÔRA darf senden','sonst immer erst deine Freigabe')}${row('Sicherheits-Hinweise','Wache meldet Auffälliges sofort')}</div>`,
   'System':`<div class="wv rows"><div class="li"><span class="circ">${I('database',20)}</span><div class="t"><b>Daten</b><small>Stand ${hhmm(new Date())} · CORE erreichbar (Demo)</small></div><i class="dot ok" style="margin-top:8px"></i></div><div class="li"><span class="circ">${I('hard-drive',20)}</span><div class="t"><b>Backup</b><small>kein Status · noch nicht eingerichtet</small></div><i class="dot" style="margin-top:8px"></i></div><div class="li"><span class="circ">${I('server',20)}</span><div class="t"><b>Build</b><small>keine Quelle</small></div><i class="dot" style="margin-top:8px"></i></div></div>`};
  return {head:head('Einstellungen','Was ruht, bleibt ruhig.','Konto, Identität, Quellen, Berechtigungen, System'),
   body:`<div class="tabs">${tabs.map(t=>`<button class="tap ${t===S.stab?'on':''}" data-stab="${t}">${t}</button>`).join('')}</div>${P[S.stab]}`};},
 search:()=>({head:head('Suche','Wohin willst du?',''),
  body:`<div class="field">${fieldSVG(Math.round(winGeom()[2]*.83))}${I('search',18)}<input id="q" placeholder="Bereiche, Planeten, Dokumente …" aria-label="Suchen" autocomplete="off"></div><div id="res"></div>`,
  after:()=>{const q=$('#q',win); const draw=()=>{$('#res',win).innerHTML=searchResults(q.value);}; q.addEventListener('input',draw); draw(); }}),
 cc:()=>{const sc=S.scene==='auto'?sceneAuto():S.scene;
  return {head:head('Control Center','Licht, Fokus, Klang.','Szene · '+sceneName()),
  body:`<div class="grp">Szene</div><div class="scn">${[['auto','sparkles','Auto'],['morgen','sunrise','Morgen'],['tag','sun','Tag'],['abend','sunset','Abend'],['nacht','moon','Nacht']].map(([k,i,n])=>`<button class="tap ${S.scene===k?'on':''}" data-scene="${k}"><span class="circ">${I(i,22)}</span>${n}</button>`).join('')}</div>
  <div class="cols" style="margin-top:14px"><div><div class="grp">Focus</div><div style="display:flex;align-items:center;gap:18px;margin-top:8px"><div class="ringbig">${ringSVG(110,S.focus.left/1500,6)}<div class="c"><b style="font-size:26px" id="ccf">${fmt(S.focus.left)}</b></div></div>
   <div><button class="bigbtn tap" data-act="focus">${I(S.focus.run?'pause':'play',20)}${S.focus.run?'Pausieren':'Starten'}</button><br><button class="bigbtn tap" data-act="focusreset" style="color:var(--muted)">${I('rotate-ccw',18)}Zurücksetzen</button></div></div></div>
   <div><div class="grp">Ambient</div><div class="wv rows"><div class="li tap" data-act="ambient"><span class="circ">${I('waves',20)}</span><div class="t"><b>Ambient-Klang</b><small>leises Rauschen wie auf der Website</small></div><i class="ringsw ${S.ambient?'on':''}" style="margin-top:8px"></i></div>
   <div class="li tap" data-act="dnd"><span class="circ">${I('moon',20)}</span><div class="t"><b>Nicht stören</b><small>Hinweise sammeln statt melden</small></div><i class="ringsw ${S.dnd?'on':''}" style="margin-top:8px"></i></div></div></div></div>`};},
 bell:()=>({head:head('Hinweise',S.notes.length?S.notes.length+' Dinge für dich.':'Alles ruhig.',S.dnd?'Nicht stören ist an – Hinweise werden gesammelt.':''),
  body:S.notes.length?`<div class="wv rows">${S.notes.map((n,i)=>`<div class="li"><span class="circ">${I(n.i,20)}</span><div class="t"><b>${n.t}</b><small>${n.s}</small></div><button class="circ tap" data-done="${i}" aria-label="Erledigt" style="width:44px;height:44px">${I('check',20)}</button></div>`).join('')}</div><button class="bigbtn tap" data-act="allread" style="margin-top:8px">${I('circle-check',20)}Alle gelesen</button>`
   :`<p class="sub">Neue Hinweise fallen hier hinein wie Tropfen. Gerade ist der Teich still.</p>`}),
 labs:()=>({head:head('Labs & System','Werkstatt und Altbestand.','Intern · nur für das SAIMÔR-Team sichtbar'),
  body:`<div class="sec">${I('wrench',18)}Werkstatt<span class="lnk">1 Freigabe offen</span></div>
  <div class="wv rows"><div class="li"><span class="circ">${I('bot',20)}</span><div class="t"><b>Agent „Bestellhelfer“ will Lieferantenliste lesen</b><small>Freigabe erst nach CORE-Bestätigung</small></div></div>
  <div class="li"><span class="circ">${I('moon-star',20)}</span><div class="t"><b>Nachtwache</b><small>Ruhig · letzte Runde 03:10</small></div><i class="dot ok" style="margin-top:8px"></i></div></div>
  <div class="grp" style="margin-top:16px">Klassische Apps</div><div class="seeds">${[['scan-line','Scanner'],['moon-star','Nightwatch'],['activity','Lagefeld'],['terminal','Terminal'],['users','Team'],['file-text','Feeds'],['sparkles','App Center'],['check','Tasks']].map(([i,n])=>`<button class="seedb tap"><span class="circ">${I(i,22)}</span>${n}</button>`).join('')}</div>`}),
 mora:(o)=>({head:head('MÔRA','Ich bin da.','Im Prototyp antworte ich mit Beispieltext.'),
  body:`<div class="chat" id="chat">${(S.chat||[]).map(m=>m.me?`<div class="bub me">${m.t}</div>`:`<div class="bub mo"><img src="assets/mora.webp" alt=""><span>${m.t}</span></div>`).join('')||`<div class="bub mo"><img src="assets/mora.webp" alt=""><span>Guten Tag, Marius. Heute ist es ruhig: zwei neue Nachrichten, ein Termin um 15:00.</span></div>`}</div>
  <div class="sugs">${['Wo ist gerade am meisten los?','Bereite 15:00 vor','Was wartet auf Freigabe?'].map(q=>`<button class="tap" data-ask="${q}">${I('sparkles',15)}${q}</button>`).join('')}</div>
  <div class="field" style="margin-top:10px">${fieldSVG(Math.round(winGeom()[2]*.83))}<input id="mq" placeholder="Frag MÔRA …" aria-label="Frag MÔRA" autocomplete="off"><button class="circ tap" data-act="send" aria-label="Senden" style="width:44px;height:44px;position:relative">${I('send',18)}</button></div>`,
  after:()=>{ if(o.q){ask(o.q);} if(o.focus){setTimeout(()=>$('#mq',win)?.focus(),350);} }}),
 planet:(o,k)=>{const p=PLAN[k];return {head:`<div class="plhead"><img src="assets/${p.tex}.webp" style="filter:${p.f}" alt=""><div><div class="ey">Planet</div><h2>${p.l}</h2><p style="display:flex;align-items:center;gap:8px"><i class="dot" style="background:${p.c}"></i>${p.h}</p></div></div>`,
  body:`<p style="font-size:15.5px;line-height:1.5;margin:4px 0 8px">${p.txt}</p>${p.app?`<button class="bigbtn tap" data-open="${p.app}">${I('arrow-up-right',18)}${APPS[p.app].l} öffnen</button>`:`<p class="note">Noch kein Raum dahinter – kommt mit der Quelle.</p>`}`};}
};
function searchResults(q){
  const all=[['Bereiche',[['Heute','sun','today'],['Post','mail','post'],['Finance','landmark','finance'],['Wissen','library','knowledge'],['Einstellungen','settings-2','settings'],['Labs & System','flask-conical','labs']]],
   ['MÔRA',[['Frag MÔRA','sparkles','mora'],['Wo ist gerade am meisten los?','sparkles','mora|Wo ist gerade am meisten los?']]],
   ['Planeten',Object.entries(PLAN).map(([k,p])=>[p.l,'orbit','planet:'+k])],
   ['Dokumente',[['Rezeptur Dinkel-Sauerteig v3','file-text','knowledge'],['Rahmenvertrag Mühle Korn','file-text','knowledge']]],
   ['Heute',[['Fokus 25 min starten','timer','cc'],['Control Center','sparkles','cc'],['Hinweise','bell','bell']]]];
  const s=q.trim().toLowerCase(); let h='';
  for(const [g,items] of all){const f=items.filter(([n])=>!s||n.toLowerCase().includes(s)); if(!f.length) continue;
    h+=`<div class="grp">${g}</div><div class="wv rows">${f.map(([n,i,a])=>`<div class="li tap" data-go="${a}" style="min-height:48px;align-items:center;padding:6px 0"><span class="circ">${I(i,18)}</span><div class="t"><b style="font-weight:500">${n}</b></div>${I('chevron-right',18)}</div>`).join('')}</div>`;}
  return h||`<p class="sub">Nichts gefunden. Frag MÔRA – vielleicht weiß sie es.</p>`;
}
function ask(q){
  S.chat=S.chat||[{t:'Guten Tag, Marius. Heute ist es ruhig: zwei neue Nachrichten, ein Termin um 15:00.'}];
  S.chat.push({me:1,t:q});
  const a={'Wo ist gerade am meisten los?':`In der Post: ${unread()} ungelesen, darunter das Angebot von Mühle Korn für 15:00. Werkstatt wartet auf eine Freigabe. Sonst ist alles ruhig.`,
   'Bereite 15:00 vor':'Ich habe das Angebot Q1 und den Rahmenvertrag zusammengelegt. Drei Fragen an Mühle Korn liegen als Entwurf bereit – du entscheidest.',
   'Was wartet auf Freigabe?':'Eine Sache: Der Agent „Bestellhelfer“ möchte die Lieferantenliste lesen. Das geht erst nach CORE-Bestätigung.'}[q]||'Im Prototyp antworte ich nur beispielhaft. Live frage ich CORE und zeige dir, woher meine Antwort kommt.';
  S.chat.push({t:a}); if(S.win==='mora') refreshWin(); const ch=$('.wb',win); if(ch) setTimeout(()=>ch.scrollTop=ch.scrollHeight,30);
}

/* ---------- Interaktion ---------- */
function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('show');clearTimeout(e._t);e._t=setTimeout(()=>e.classList.remove('show'),1800);}
function setEbene(e){ if(S.ebene===e) return; S.ebene=e; document.body.classList.toggle('uni-on',e==='universe'); renderTop(); renderDock(); }
function updateAll(){ renderConsole(); renderDock(); renderTop(); renderUni(); refreshWin(); }
document.addEventListener('pointerdown',ev=>{
  const t=ev.target.closest('.tap'); if(!t) return;
  const r=t.getBoundingClientRect(), s=Math.max(r.width,r.height)/scale*1.5;
  const sp=document.createElement('span'); sp.className='rip';
  Object.assign(sp.style,{width:s+'px',height:s+'px',left:((ev.clientX-r.left)/scale)+'px',top:((ev.clientY-r.top)/scale)+'px'});
  if(getComputedStyle(t).position==='static') t.style.position='relative';
  t.appendChild(sp); setTimeout(()=>sp.remove(),750);
},{passive:true});
document.addEventListener('click',ev=>{
  const el=ev.target.closest('[data-open],[data-ebene],[data-act],[data-planet],[data-mail],[data-ftab],[data-stab],[data-tgl],[data-scene],[data-done],[data-go],[data-ask]');
  if(!el){ if(ev.target.id==='scrim') closeWin(); return; }
  const D=el.dataset;
  if(D.open){ const k=D.open;
    if(k==='home'){closeWin();setEbene('heute');return;}
    if(k==='universe'){closeWin();setEbene(S.ebene==='universe'?'heute':'universe');return;}
    if(S.win===k && !D.tab){closeWin();return;}
    if(S.win){closeWin(true);} openWin(k,{tab:D.tab,q:D.q,focus:D.focus},el); return; }
  if(D.ebene){setEbene(D.ebene);return;}
  if(D.planet){ if(S.win) closeWin(true); openWin('planet:'+D.planet,{},el); return; }
  if(D.mail!==undefined){const p=S.post[+D.mail]; p.open=!p.open; if(!p.r){p.r=true; renderDock(); renderConsole(); renderUni();} refreshWin(); return;}
  if(D.ftab){S.ftab=D.ftab;refreshWin();return;}
  if(D.stab){S.stab=D.stab;refreshWin();return;}
  if(D.tgl){S.toggles[D.tgl]=!S.toggles[D.tgl];refreshWin();return;}
  if(D.scene){S.scene=D.scene;applyScene();updateAll();return;}
  if(D.done!==undefined){S.notes.splice(+D.done,1);updateAll();return;}
  if(D.go){const [a,q]=D.go.split('|'); closeWin(true); a.startsWith('planet:')?openWin(a,{},el):openWin(a,{q},el); return;}
  if(D.ask){ask(D.ask);return;}
  switch(D.act){
    case 'close': closeWin(); break;
    case 'dnd': S.dnd=!S.dnd; toast(S.dnd?'Nicht stören ist an':'Nicht stören ist aus'); updateAll(); break;
    case 'focus': S.focus.run=!S.focus.run; if(S.focus.run) S.focus.end=Date.now()+S.focus.left*1000; updateAll(); break;
    case 'focusreset': S.focus.run=false; S.focus.left=1500; updateAll(); break;
    case 'allread': S.notes=[]; updateAll(); break;
    case 'ambient': toggleAmbient(); updateAll(); break;
    case 'send': {const i=$('#mq',win); if(i&&i.value.trim()){ask(i.value.trim());}} break;
  }
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape') closeWin();
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault(); if(S.win) closeWin(true); openWin('search');}
  if(e.key==='Enter'&&e.target.id==='mq'&&e.target.value.trim()){ask(e.target.value.trim());}
});
// Wischen: Fenster nach unten schließen, Himmel seitlich = Ebene wechseln
let sw=null;
document.addEventListener('pointerdown',e=>{ sw={x:e.clientX,y:e.clientY,t:Date.now(),inWin:!!e.target.closest('.win'),head:!!e.target.closest('.wh,.grab'),onSky:!e.target.closest('.tap,.org,.win,.dock,.top,.console .ask')}; },{passive:true});
document.addEventListener('pointerup',e=>{ if(!sw) return; const dx=e.clientX-sw.x, dy=e.clientY-sw.y, dt=Date.now()-sw.t;
  if(sw.inWin&&sw.head&&dy>70&&Math.abs(dx)<80) closeWin();
  else if(!S.win&&sw.onSky&&Math.abs(dx)>70&&Math.abs(dy)<60&&dt<700) setEbene(dx<0?'universe':'heute');
  sw=null; },{passive:true});
document.addEventListener('touchmove',e=>{ if(!e.target.closest('.wb')) e.preventDefault(); },{passive:false});
document.addEventListener('gesturestart',e=>e.preventDefault());

function applyScene(){const s=S.scene==='auto'?sceneAuto():S.scene; document.body.classList.remove('sc-morgen','sc-tag','sc-abend','sc-nacht'); document.body.classList.add('sc-'+s);}
let AC=null,AG=null;
function toggleAmbient(){
  S.ambient=!S.ambient;
  try{ if(!AC){AC=new (window.AudioContext||window.webkitAudioContext)(); const len=AC.sampleRate*4, b=AC.createBuffer(2,len,AC.sampleRate);
      for(let ch=0;ch<2;ch++){const d=b.getChannelData(ch);let last=0;for(let i=0;i<len;i++){const w=Math.random()*2-1;last=(last+.02*w)/1.02;d[i]=last*3.2;}}
      const src=AC.createBufferSource();src.buffer=b;src.loop=true;const lp=AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=520;
      AG=AC.createGain();AG.gain.value=0;src.connect(lp).connect(AG).connect(AC.destination);src.start();
      const lfo=AC.createOscillator(),lg=AC.createGain();lfo.frequency.value=.07;lg.gain.value=180;lfo.connect(lg).connect(lp.frequency);lfo.start();}
    AC.resume(); AG.gain.setTargetAtTime(S.ambient?.06:0,AC.currentTime,.8);
  }catch(_){}
  toast(S.ambient?'Ambient an':'Ambient aus');
}
// Takt: Uhr, Fokus
setInterval(()=>{
  if(S.focus.run){S.focus.left=Math.max(0,Math.round((S.focus.end-Date.now())/1000)); if(!S.focus.left){S.focus.run=false;S.focus.left=1500;toast('Fokus beendet');updateAll();}
    const st=$('.st[data-open="today"] .stt',stage); if(st) st.textContent=stateOf('today');
    const bc=$('#bigclock',win), cf=$('#ccf',win); if(bc) bc.textContent=fmt(S.focus.left); if(cf) cf.textContent=fmt(S.focus.left);}
},1000);
let lastMin=new Date().getMinutes();
setInterval(()=>{const m=new Date().getMinutes(); if(m!==lastMin){lastMin=m; renderTop(); renderDock(); if(S.scene==='auto') applyScene();}},5000);

/* ---------- Start ---------- */
const P=new URLSearchParams(location.search);
if(P.get('t')){ const [h,m]=P.get('t').split(':').map(Number); const real=Date; const off=new Date().setHours(h,m,0,0)-real.now();
  window.Date=class extends real{constructor(...a){super(...(a.length?a:[real.now()+off]));} static now(){return real.now()+off;}}; }
O=(window.innerHeight>window.innerWidth*1.05)?'P':'L'; L=LAY[O]; document.body.classList.toggle('pt',O==='P');
build(); applyScene(); fit();
window.addEventListener('resize',fit); window.addEventListener('orientationchange',()=>setTimeout(fit,250));
if(window.visualViewport) visualViewport.addEventListener('resize',()=>{ if(!document.activeElement||document.activeElement.tagName!=='INPUT') fit(); });
if(P.get('open')){ setTimeout(()=>openWin(P.get('open'),{q:P.get('q')}),50); }
if(P.get('ebene')==='universe') setEbene('universe');
})();
