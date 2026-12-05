/* SAIMÔR OS iPad-Prototyp — Optik Richtung B (Runde 5), MÔRA ohne dunklen Kreis und lebendig. Demo-Inhalte. */
(function(){
'use strict';
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const stage=$('.stage');
const P=new URLSearchParams(location.search);
const TS=Math.max(.25,+P.get('slow')||1), STILL=P.has('still');
const RM=window.matchMedia('(prefers-reduced-motion: reduce)');
const reduce=()=>RM.matches;
document.documentElement.style.setProperty('--ts',TS);
const wait=ms=>new Promise(r=>setTimeout(r,ms*TS));
const NS='http://www.w3.org/2000/svg';
let scale=1, win=null, G={W:1920,H:1080,R:112,CX:960,CY:700,portrait:false};

/* =================== Geometrie =================== */
const qB=(t,a,b,c)=>{const m=1-t;return [m*m*a[0]+2*m*t*b[0]+t*t*c[0], m*m*a[1]+2*m*t*b[1]+t*t*c[1]];};
const splitB=(p0,p1,p2,t)=>{const a=p0.map((v,i)=>v+(p1[i]-v)*t),b=p1.map((v,i)=>v+(p2[i]-v)*t),c=a.map((v,i)=>v+(b[i]-v)*t);return [[p0,a,c],[c,b,p2]];};
const subB=(P0,P1,P2,t0,t1)=>{const r=splitB(P0,P1,P2,t0)[1];const u=(t1-t0)/(1-t0||1);return splitB(r[0],r[1],r[2],u)[0];};
function consoleGeom(W,H,sideY,ctrlY,CX,CY,R){
  const P0=[0,sideY],P1=[W/2,ctrlY],P2=[W,sideY];
  let lo=0,hi=.5; for(let i=0;i<60;i++){const m=(lo+hi)/2,p=qB(m,P0,P1,P2); if(Math.hypot(p[0]-CX,p[1]-CY)>R) lo=m; else hi=m;}
  const t1=(lo+hi)/2,t2=1-t1,A=subB(P0,P1,P2,0,t1),B=subB(P0,P1,P2,t2,1);
  const f=p=>`${p[0].toFixed(1)},${p[1].toFixed(1)}`;
  const edge=`M${f(A[0])} Q${f(A[1])} ${f(A[2])} A${R} ${R} 0 1 1 ${f(B[0])} Q${f(B[1])} ${f(B[2])}`;
  return {edge,path:`${edge} L${W},${H} L0,${H} Z`};
}
function dialHTML(CX,CY,R){
  let o=''; const r0=R+18,r1=R+26,rm=R+32,rl=R+50;
  for(let h10=60;h10<=220;h10+=5){const h=h10/10,ang=Math.PI*(1-(h-6)/16),major=Math.abs(h-Math.round(h))<1e-6&&[6,12,18,22].includes(Math.round(h)),b=major?rm:r1;
    o+=`<line x1="${(CX+r0*Math.cos(ang)).toFixed(1)}" y1="${(CY-r0*Math.sin(ang)).toFixed(1)}" x2="${(CX+b*Math.cos(ang)).toFixed(1)}" y2="${(CY-b*Math.sin(ang)).toFixed(1)}" stroke="#efd08a" stroke-width="${major?1.6:1}" stroke-linecap="round" opacity="${major?.95:.55}"/>`;}
  for(const h of [6,12,18,22]){const ang=Math.PI*(1-(h-6)/16);
    o+=`<text x="${(CX+rl*Math.cos(ang)).toFixed(1)}" y="${(CY-rl*Math.sin(ang)+5).toFixed(1)}" text-anchor="middle" font-size="14" font-weight="500" letter-spacing=".06em" fill="#fff4e8" stroke="#231929" stroke-width="3.6" paint-order="stroke" stroke-linejoin="round">${h}</text>`;}
  const now=new Date(), hh=Math.min(22,Math.max(6,now.getHours()+now.getMinutes()/60)), ang=Math.PI*(1-(hh-6)/16), rr=R+22,nx=CX+rr*Math.cos(ang),ny=CY-rr*Math.sin(ang);
  return o+`<circle cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="9" fill="#e7c27d" opacity=".28"/><circle cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="4.2" fill="#f1d08c" stroke="#fff6df" stroke-width="1"/>`;
}
function orbitsHTML(list){
  let o=''; for(const [cx,cy,rx,ry,op] of list) for(const [sw,k] of [[1,.38],[0,1]]){
    const d=`M${cx-rx},${cy} A${rx},${ry} 0 0 ${sw} ${cx+rx},${cy}`;
    o+=`<path d="${d}" fill="none" stroke="var(--orbit-under)" stroke-width="2.6" opacity="${(k*.8).toFixed(2)}"/><path d="${d}" fill="none" stroke="var(--orbit)" stroke-width="1.15" opacity="${(k*op).toFixed(2)}"/>`;}
  return o;
}
function remember(){
  if(remember.ok) return; remember.ok=1;
  $$('.pl').forEach(e=>{e.dataset.ox=parseFloat(e.style.left);e.dataset.oy=parseFloat(e.style.top);e.dataset.name=e.querySelector('.nm b')?.textContent.trim()||'';});
  $$('.sh').forEach(e=>{ if(e.classList.contains('pond')) return; e.dataset.ox=parseFloat(e.style.left);e.dataset.oy=parseFloat(e.style.top);e.dataset.ow=parseFloat(e.style.width);e.dataset.oh=parseFloat(e.style.height);});
  $$('.pb').forEach(e=>{const t=parseFloat(e.style.top),on=e.classList.contains('on');e.dataset.ox=parseFloat(e.style.left);e.dataset.oy=on?t+6:t;});
}
const svgEl=(tag,attrs)=>{const e=document.createElementNS(NS,tag);for(const k in attrs)e.setAttribute(k,attrs[k]);return e;};
function sizeLayer(el,W,H){ if(!el) return; el.setAttribute('viewBox',`0 0 ${W} ${H}`); el.style.width=W+'px'; el.style.height=H+'px'; }

function layout(){
  remember();
  const cs=getComputedStyle($('#safe'));
  const st=parseFloat(cs.paddingTop)||0, sb=parseFloat(cs.paddingBottom)||0;
  const vw=innerWidth, vh=innerHeight, portrait=vh>vw*1.08;
  const W=portrait?1200:1920, H=Math.round(W*vh/vw), R=112, CX=W/2;
  scale=vw/W;
  stage.style.width=W+'px'; stage.style.height=H+'px'; stage.style.transform=`scale(${scale})`;
  document.body.classList.toggle('pt',portrait);
  const sT=st/scale, sB=sb/scale;
  let CY, dockApex;
  if(portrait){ dockApex=H-104-sB; CY=Math.min(H-104-sB-296, 820); }
  else { dockApex=H-101-sB; CY=dockApex-285; }
  Object.assign(G,{W,H,R,CX,CY,portrait,sT,sB,dockApex});
  const sideY=CY+90, ctrlY=CY-90, g=consoleGeom(W,H,sideY,ctrlY,CX,CY,R);
  /* Konsole: Schatten, Glas, Kante, Zifferblatt */
  const lc=$('.ly-console'); sizeLayer(lc,W,H);
  lc.innerHTML=`<defs><filter id="blur30" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="22"/></filter><mask id="outside"><rect width="${W}" height="${H}" fill="#fff"/><path d="${g.path}" fill="#000"/></mask></defs><g mask="url(#outside)"><path d="${g.path}" transform="translate(0,-10)" fill="rgba(18,14,28,.55)" filter="url(#blur30)"/></g>`;
  const gl=$('.glass'); const o=CY-700;
  gl.style.clipPath=gl.style.webkitClipPath=`path('${g.path}')`;
  gl.style.background=`linear-gradient(180deg,transparent ${560+o}px,rgba(33,25,39,.72) ${640+o}px,rgba(41,32,50,.86) ${800+o}px,rgba(25,18,30,.93) ${H}px)`;
  const le=$('.ly-edge'); sizeLayer(le,W,H);
  le.innerHTML=`<defs><linearGradient id="edge2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#efd08a" stop-opacity=".25"/><stop offset=".5" stop-color="#f6dc9c" stop-opacity=".95"/><stop offset="1" stop-color="#efd08a" stop-opacity=".25"/></linearGradient></defs><path d="${g.edge}" fill="none" stroke="url(#edge2)" stroke-width="1.2"/>${dialHTML(CX,CY,R)}`;
  /* MÔRA füllt ihr Becken, Eingabe darunter */
  for(const el of [$('#mora'),$('#basin')]) Object.assign(el.style,{left:(CX-R)+'px',top:(CY-R)+'px',width:2*R+'px',height:2*R+'px'});
  const aw=320, atop=CY+R+30;
  Object.assign($('.askw').style,{left:(CX-aw/2)+'px',top:atop+'px',width:aw+'px',height:'62px'});
  Object.assign($('.sug').style,{left:(CX-200)+'px',top:(atop+80)+'px',width:'400px'});
  /* Karten */
  const cards={heute:$('.sh.heute'),komm:$('.sh.komm'),betr:$('.sh.betr'),agent:$('.sh.agent')};
  if(!portrait){ for(const e of Object.values(cards)){e.style.left=e.dataset.ox+'px';e.style.top=(+e.dataset.oy+o)+'px';} }
  else {
    const rowA=Math.max(CY+R+130, dockApex-33-24-232*2-24), rowB=rowA+232+24, wR=cards.komm.dataset.ow;
    cards.heute.style.left='14px'; cards.heute.style.top=rowA+'px';
    cards.komm.style.left=(W-14-wR)+'px'; cards.komm.style.top=rowA+'px';
    cards.betr.style.left='14px'; cards.betr.style.top=rowB+'px';
    cards.agent.style.left=(W-14-cards.agent.dataset.ow)+'px'; cards.agent.style.top=rowB+'px';
  }
  /* Dock */
  const pbs=$$('.pb');
  pbs.forEach((pb,i)=>{
    let x,y;
    if(portrait){ const pad=70,pitch=(W-pad*2)/(pbs.length-1); x=pad+i*pitch; const t=(x-W/2)/(W/2); y=dockApex+18*t*t; }
    else { x=+pb.dataset.ox; y=+pb.dataset.oy+(dockApex-985); }
    pb.style.left=x+'px'; pb.style.top=(y+(pb.classList.contains('on')?-6:0))+'px';
  });
  const ld=$('.ly-dock'); sizeLayer(ld,W,H); drawStream();
  /* Planeten & Bahnen */
  const lo=$('.ly-orbits'); sizeLayer(lo,W,H);
  const uni=$('.uni');
  if(!portrait){
    const pOff=Math.round(o*.6); uni.style.transform=`translateY(${pOff}px)`;
    lo.innerHTML=orbitsHTML([[960,365,800,170,.6],[960,335,440,92,.7]]);
    $$('.pl').forEach(e=>{e.style.left=e.dataset.ox+'px';e.style.top=e.dataset.oy+'px';});
  } else {
    uni.style.transform='none';
    const top=Math.max(150+sT, 130); const rowY=[top+95, top+330, CY-R-240];
    const spot={General:[600,rowY[0]+10],Wache:[135,rowY[0]+40],Finanzen:[1040,rowY[0]+10],Wissen:[470,rowY[1]-30],'Post & Termine':[900,rowY[1]+20],Markt:[150,rowY[2]+50],Werkstatt:[1050,rowY[2]+20]};
    $$('.pl').forEach(e=>{const p=spot[e.dataset.name]; if(p){e.style.left=p[0]+'px';e.style.top=p[1]+'px';}});
    lo.innerHTML=orbitsHTML([[600,rowY[1]-20,520,175,.6],[600,rowY[1]-40,290,80,.7]]);
  }
  $('.tb').style.top=((portrait?16:18)+sT)+'px';
  /* Fenster */
  const pond=$('.pond'); pond.style.left=((W-1176)/2)+'px'; pond.style.top=(portrait?72+sT:76+sT)+'px'; pond.style.transform='';
  const on=$('.pb.on .lb')?.textContent.trim(); if(on) setDock(on);
  placeMora();
}
function drawStream(){
  const svg=$('.ly-dock'); $$('path.stream',svg).forEach(e=>e.remove());
  const pbs=$$('.pb'); if(!pbs.length) return;
  const pts=pbs.map(pb=>({x:parseFloat(pb.style.left),y:parseFloat(pb.style.top)-(pb.classList.contains('on')?-6:0)}));
  const x0=pts[0].x-70,x1=pts[pts.length-1].x+70, yL=pts[0].y+33,yR=pts[pts.length-1].y+33, yM=Math.min(...pts.map(p=>p.y))+25;
  const d=`M${x0.toFixed(1)},${yL.toFixed(1)} Q${G.W/2},${yM.toFixed(1)} ${x1.toFixed(1)},${yR.toFixed(1)}`;
  const mk=(sw,op,extra={})=>svgEl('path',Object.assign({d,class:'stream',fill:'none',stroke:'var(--stream)','stroke-width':sw,opacity:op},extra));
  const ref=svg.firstChild; svg.insertBefore(mk(26,.10,{filter:'url(#shblur)'}),ref); svg.insertBefore(mk(1.2,.55),ref); svg.insertBefore(mk(1,.25),ref);
}
function setDock(label){
  $$('.pb').forEach(pb=>{
    const on=pb.querySelector('.lb')?.textContent.trim()===label, was=pb.classList.contains('on'); if(on===was) return;
    pb.classList.toggle('on',on);
    const path=pb.querySelector('svg.p > path');
    if(path&&path.getAttribute('fill')?.startsWith('url')){path.setAttribute('fill',on?'url(#pbf-on)':'url(#pbf)');path.setAttribute('stroke',on?'var(--tileon-line)':'var(--tile-line)');}
    pb.style.top=(parseFloat(pb.style.top)+(on?-6:6))+'px';
  });
  const pb=$$('.pb').find(p=>p.querySelector('.lb')?.textContent.trim()===label), svg=$('.ly-dock'); if(!svg) return;
  $$('ellipse',svg).forEach(e=>e.remove()); if(!pb) return;
  const cx=parseFloat(pb.style.left), cy=parseFloat(pb.style.top)+37;
  [[46,9,1.2,.7],[62,13,1,.35]].forEach(([rx,ry,sw,op])=>svg.appendChild(svgEl('ellipse',{cx:cx.toFixed(1),cy:cy.toFixed(1),rx,ry,fill:'none',stroke:'var(--act)','stroke-width':sw,opacity:op})));
}
function setEbene(which){ $$('.seg > span').forEach(s=>s.classList.toggle('on',s.textContent.trim()===which)); }

/* =================== Hilfen =================== */
const stagePt=el=>{const r=el.getBoundingClientRect(),s=stage.getBoundingClientRect();return {x:(r.left+r.width/2-s.left)/scale,y:(r.top+r.height/2-s.top)/scale,w:r.width/scale,h:r.height/scale};};
const planetEl=name=>$$('.pl').find(e=>e.dataset.name===name);
function toolSVG(label){ const src=$$('.pb').find(p=>p.querySelector('.lb')?.textContent.trim()===label)?.querySelector('.gl svg'); return src?src.outerHTML.replace(/width="24" height="24"/,'width="20" height="20"'):''; }
function ring(x,y,size,cls='mring'){ const e=document.createElement('i'); e.className=cls; Object.assign(e.style,{left:'0',top:'0',width:size+'px',height:size+'px'}); e.style.translate=`${x}px ${y}px`; $('#mfx').appendChild(e); setTimeout(()=>e.remove(),1500*TS); }

/* =================== MÔRA lebt =================== */
const M={away:false,busy:false,listen:false,anim:null,token:0};
function mora(){return $('#mora');}
function homePt(){return {x:G.CX,y:G.CY};}
function placeMora(){ if(M.away) return; }
function setListen(on){ M.listen=on; mora().classList.toggle('listen',on&&!M.busy); $('#mchips').classList.toggle('show',on&&!M.busy&&!win); if(on) layoutChips(); }
function layoutChips(){
  const c=$('#mchips'); const y=G.CY-G.R-92; c.style.left=G.CX+'px'; c.style.top=y+'px';
  c.style.flexWrap='nowrap';
}
function buildChips(){
  const items=[['mails','Mails','Post'],['heute','Termine','Heute'],['fin','Finanzen','Finance'],['los','Am meisten los?','Universe']];
  $('#mchips').innerHTML=items.map(([k,l])=>`<button class="tap" data-intent="${k}"><svg class="ic" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/></svg>${l}</button>`).join('');
}
function setCaption(text,x,y,title='MÔRA'){
  const c=$('#mcap'); if(text==null){ c.classList.remove('show'); return; }
  c.innerHTML=`<b>${title}</b>${text}`;
  const w=Math.min(620,G.W-40); c.style.width=w+'px';
  c.style.left=Math.max(w/2+16,Math.min(G.W-w/2-16,x))+'px'; c.style.top=y+'px';
  c.classList.add('show');
}
function capSpot(){ return {x:G.CX,y:G.CY-G.R-188}; }
function setWork(on,tool){
  const m=mora(); M.busy=on; if(on){ m.querySelector('.m-tool').innerHTML=toolSVG(tool); m.classList.remove('done','listen'); m.classList.add('work'); $('#mchips').classList.remove('show'); }
  else { m.classList.remove('work'); m.classList.add('done'); setTimeout(()=>m.classList.remove('done'),2200*TS); }
}
function moraPoint(){ const m=mora(); const p=stagePt(m.querySelector('.m-disc')); return p; }
async function swimTo(x,y,s,dur=2600){
  const m=mora(), hp=homePt(), dx=x-hp.x, dy=y-hp.y;
  if(M.anim) M.anim.cancel();
  M.away=true; $('#basin').classList.add('on');
  if(reduce()){ m.style.transform=`translate(${dx}px,${dy}px) scale(${s})`; return; }
  const mid=`translate(${dx*.45}px,${dy*.45-70}px) scale(${1-(1-s)*.55}) rotate(-5deg)`;
  M.anim=m.animate([{transform:'translate(0,0) scale(1) rotate(0deg)'},{transform:mid,offset:.5},{transform:`translate(${dx}px,${dy}px) scale(${s}) rotate(0deg)`}],{duration:dur*TS,easing:'cubic-bezier(.45,.05,.25,1)',fill:'forwards'});
  await M.anim.finished.catch(()=>{});
  m.style.transform=`translate(${dx}px,${dy}px) scale(${s})`;
  if(M.anim){ M.anim.cancel(); M.anim=null; }
}
async function swimHome(dur=2300){
  if(!M.away) return;
  const m=mora(), cur=getComputedStyle(m).transform;
  if(reduce()){ m.style.transform=''; M.away=false; $('#basin').classList.remove('on'); return; }
  const tr=m.style.transform||'translate(0,0) scale(1)';
  M.anim=m.animate([{transform:tr},{transform:'translate(0,-40px) scale(.8) rotate(4deg)',offset:.55},{transform:'translate(0,0) scale(1) rotate(0deg)'}],{duration:dur*TS,easing:'cubic-bezier(.45,.05,.25,1)',fill:'forwards'});
  await M.anim.finished.catch(()=>{});
  m.style.transform=''; if(M.anim){M.anim.cancel();M.anim=null;} M.away=false; $('#basin').classList.remove('on');
  ring(G.CX,G.CY,2*G.R*1.4);
}
function planetPark(name){
  const pe=planetEl(name); if(!pe) return null;
  const c=stagePt(pe.querySelector('.sph')), r=c.w/2;
  const toward=c.x<G.W/2?1:-1, s=.44, rm=G.R*s;
  return {x:c.x+toward*(r+rm+14), y:c.y+r*.55, s, planet:c};
}
async function visit(name,{caption,tool='Universe',hold=3200,title}={}){
  const pk=planetPark(name); if(!pk) return;
  const tk=++M.token; M.busy=true; setListen(false); setCaption(null);
  await swimTo(pk.x,pk.y,pk.s,2600); if(tk!==M.token) return;
  planetEl(name)?.classList.add('hot'); if(tool) { setWork(true,tool); }
  if(caption) setCaption(caption,Math.min(G.W-300,Math.max(300,pk.x)),pk.y+G.R*pk.s+86,title);
  await wait(hold); if(tk!==M.token) return;
  planetEl(name)?.classList.remove('hot'); if(tool) setWork(false); setCaption(null);
  await swimHome(2400); M.busy=false;
}
/* Absichten */
const INTENTS={
  mails:{tool:'Post',app:'post',say:'Der Posteingang ist leer. Heute 15:00 steht Mühle Korn (fiktiv) im Kalender, ich habe dir die Fäden dazu im Fenster gelegt.',work:1500},
  heute:{tool:'Heute',app:'today',say:'Du bist bis 15:00 frei. Danach das Lieferantengespräch, abends das Teamessen.',work:1400},
  fin:{tool:'Finance',app:'finance',say:'Liquidität ruhig, 41 Tage Reichweite. Noch keine Bank verbunden, das sind Demo-Zahlen.',work:1600},
  los:{planet:'Post & Termine',tool:'Universe',say:'Bei Post &amp; Termine ist am meisten los: das Lieferantengespräch um 15:00, und die Quelle ist noch offen.',hold:3600}
};
function route(text){
  const t=text.toLowerCase();
  if(/mail|post|nachricht|posteingang/.test(t)) return 'mails';
  if(/termin|heute|kalender|steht an|anstehen/.test(t)) return 'heute';
  if(/finanz|geld|liquid|cash|konto|zahl/.test(t)) return 'fin';
  if(/los|wichtig|meisten|lage|passiert/.test(t)) return 'los';
  return null;
}
async function ask(key,spoken){
  if(M.busy) return; const it=INTENTS[key];
  $('#mq').blur();
  if(!it){ setListen(false); setCaption('Das kann ich im Prototyp noch nicht. Frag mich nach Mails, Terminen, Finanzen oder wo am meisten los ist.',capSpot().x,capSpot().y); setTimeout(()=>setCaption(null),5200*TS); return; }
  if(win) closeWin(true);
  setCaption(null); setListen(false);
  if(M.away){ M.token++; await swimHome(1200); }
  if(it.planet){ await visit(it.planet,{caption:it.say,tool:it.tool,hold:it.hold}); return; }
  /* Fenster entsteht aus ihrem Körper */
  M.busy=true; setWork(true,it.tool);
  ring(G.CX,G.CY,2*G.R*1.3);
  await wait(it.work);
  openWin(it.app,{from:'mora',keepBusy:true});
  await wait(900);
  setWork(false); setCaption(it.say,capSpot().x,capSpot().y); M.busy=false;
}
async function wander(){
  if(STILL||reduce()||M.busy||win||M.away) return schedule();
  const names=['Wissen','Wache','General','Finanzen','Werkstatt','Markt'];
  const n=names[Math.floor(Math.random()*names.length)];
  await visit(n,{tool:null,hold:2600}); schedule();
}
let wt=null; function schedule(){ clearTimeout(wt); if(!STILL&&!reduce()) wt=setTimeout(wander,(45+Math.random()*40)*1000); }

/* =================== Fenster =================== */
function head(ey,t,l){return `<div class="eyb">${ey}</div><h2>${t}</h2>${l?`<div class="lead">${l}</div>`:''}`;}
const goOf=n=>({Heute:'today',Post:'post',Finance:'finance',Wissen:'knowledge','Einstellungen':'settings','Labs & System':'labs'})[n];
const APPS={
  post:()=>null,
  today:()=>head('Heute','Frei bis 15:00.','Samstag, 5. Dezember · Demo-Termine')+`<div class="cols"><div><div class="ct"><span>Tagesbogen 6–22 Uhr</span></div><div class="em">13:37 · der Punkt im Ring um MÔRA zeigt jetzt.</div><div class="lr" style="margin-top:14px"><span>Fokus 25 min</span><small>bereit</small></div></div><div><div class="ct"><span>Termine</span><a>Kalender-Fäden</a></div><div class="lr"><span>Lieferung Dinkelmehl</span><small>08:30 · erledigt</small></div><div class="lr" style="margin-top:10px"><span>Lieferantengespräch Mühle Korn (fiktiv)</span><small>15:00</small></div><div class="lr" style="margin-top:10px"><span>Teamessen</span><small>18:30</small></div></div></div>`,
  finance:()=>head('Finance','Liquidität fließt ruhig.','Demo-Zahlen · keine Bank verbunden.')+`<div class="cols"><div><div class="ct"><span>Überblick</span></div><div class="lr"><span>Liquiditätsreserve</span><small>68 %</small></div><div class="lr" style="margin-top:10px"><span>Reichweite</span><small>41 Tage</small></div><div class="lr" style="margin-top:10px"><span>offene Posten</span><small>23 %</small></div></div><div><div class="ct"><span>Treasury &amp; Quellen</span></div><div class="em">Noch keine Bank verbunden. Echte Quellen verbindest du hier.</div></div></div>`,
  knowledge:()=>head('Wissen','Was der Betrieb weiß.','Ordner, Handbuch und Rezepturen · Demo-Bestand')+`<div class="cols"><div><div class="ct"><span>Ordner</span></div><div class="lr"><span>Verträge</span><small>24</small></div><div class="lr" style="margin-top:10px"><span>Rezepturen</span><small>41</small></div><div class="lr" style="margin-top:10px"><span>Lieferanten</span><small>18</small></div></div><div><div class="ct"><span>Zuletzt</span></div><div class="lr"><span>Rezeptur Dinkel-Sauerteig v3</span><small>heute</small></div><div class="lr" style="margin-top:10px"><span>Rahmenvertrag Mühle Korn</span><small>Mi</small></div></div></div>`,
  settings:()=>head('Einstellungen','Was ruht, bleibt ruhig.','Konto, Identität, Quellen, Berechtigungen, System')+`<div class="cols"><div><div class="ct"><span>Konto</span></div><div class="lr"><span>Testbetrieb Lindenhof</span><small>Bäckerei · Demo</small></div><div class="lr" style="margin-top:10px"><span>Tageszusammenfassung</span><small>an · 7:00</small></div></div><div><div class="ct"><span>Quellen</span></div><div class="lr"><span>Gmail</span><small>Quelle offen</small></div><div class="lr" style="margin-top:10px"><span>Google Kalender</span><small>Quelle offen</small></div><div class="lr" style="margin-top:10px"><span>Bank</span><small>nicht verbunden</small></div></div></div>`,
  search:()=>head('Suche','Wohin willst du?','')+`<div class="cols"><div><div class="ct"><span>Bereiche</span></div>${['Heute','Post','Finance','Wissen','Einstellungen','Labs & System'].map(n=>`<div class="lr tap" data-go="${goOf(n)}" style="margin-top:8px;min-height:44px;align-items:center"><span>${n}</span></div>`).join('')}</div><div><div class="ct"><span>MÔRA</span></div><div class="lr tap" data-go="mora" style="min-height:44px;align-items:center"><span>Frag MÔRA</span></div><div class="ct" style="margin-top:16px"><span>Planeten</span></div>${['Wache','Wissen','Markt','General','Post & Termine','Finanzen','Werkstatt'].map(n=>`<div class="lr" style="margin-top:8px"><span>${n}</span></div>`).join('')}</div></div>`,
  cc:()=>head('Control Center','Licht, Fokus, Klang.','Szene · Tag · auto')+`<div class="cols"><div><div class="ct"><span>Szene</span></div><div class="em">Auto, Morgen, Tag, Abend, Nacht — im Prototyp bleibt der Himmel der Runde 5.</div><div class="lr" style="margin-top:14px"><span>Fokus 25 min</span><small>bereit</small></div></div><div><div class="ct"><span>Ambient</span></div><div class="lr"><span>Ambient-Klang</span><small>aus</small></div><div class="lr" style="margin-top:10px"><span>Nicht stören</span><small>aus</small></div></div></div>`,
  bell:()=>head('Hinweise','3 Dinge für dich.','')+`<div class="cols" style="grid-template-columns:1fr"><div><div class="lr"><span>Neue Nachricht von Mühle Korn</span><small>Post · vor 12 Min</small></div><div class="lr" style="margin-top:12px"><span>Werkstatt: 1 Freigabe wartet</span><small>Betrieb · heute</small></div><div class="lr" style="margin-top:12px"><span>15:00 Lieferantengespräch</span><small>Termine · in 1 Std 23 Min</small></div></div></div>`,
  labs:()=>head('Labs & System','Werkstatt und Altbestand.','Intern · nur für das SAIMÔR-Team sichtbar')+`<div class="cols"><div><div class="ct"><span>Werkstatt</span><a>1 Freigabe offen</a></div><div class="em">Agent „Bestellhelfer“ will die Lieferantenliste lesen. Freigabe erst nach CORE-Bestätigung.</div><div class="lr" style="margin-top:14px"><span>Nachtwache</span><small>Ruhig</small></div></div><div><div class="ct"><span>Klassische Apps</span></div><div class="em">Scanner, Nightwatch, Lagefeld, Terminal, Team, Feeds, App Center, Tasks.</div></div></div>`
};
function fillPond(app){ const wi=$('.pond .wi'); if(!wi.dataset.orig) wi.dataset.orig=wi.innerHTML; wi.innerHTML=app==='post'?wi.dataset.orig:APPS[app]();}
function openWin(app,opt={}){
  if(app==='home'){ closeWin(); setEbene('Heute'); setDock('Home'); return; }
  if(app==='universe'){ closeWin(); setEbene('Universe'); setDock('Universe'); return; }
  if(!(app in APPS)) return;
  const pond=$('.pond'); pond.classList.remove('closing','open'); void pond.offsetWidth;
  fillPond(app);
  setListen(false); if(!opt.keepBusy&&!M.busy) setCaption(null);
  const org=opt.from==='mora'?{x:G.CX,y:G.CY}:(opt.origin||{x:G.CX,y:G.H-60});
  const pl=parseFloat(pond.style.left), pt=parseFloat(pond.style.top);
  pond.style.setProperty('--ox',(org.x-pl)+'px'); pond.style.setProperty('--oy',(org.y-pt)+'px');
  pond.classList.add('open'); stage.classList.add('dimmed'); win=app; pond.dataset.from=opt.from||'';
  if(opt.from==='mora'){ const sp=document.createElement('i'); sp.className='mglow'; Object.assign(sp.style,{width:'900px',height:'900px'}); sp.style.left='0';sp.style.top='0'; sp.style.translate=`${G.CX}px ${G.CY}px`; $('#mfx').appendChild(sp); setTimeout(()=>sp.remove(),1300*TS); ring(G.CX,G.CY,2*G.R*2.6); setTimeout(()=>ring(G.CX,G.CY,2*G.R*3.6),180*TS); }
  const dn={today:'Heute',post:'Post',finance:'Finance',knowledge:'Wissen',settings:'Einstellungen',search:'Suche',cc:'Control Center',bell:'Hinweise',labs:'Labs & System'}[app];
  if(dn) setDock(dn);
}
function closeWin(instant){
  if(!win) return; const pond=$('.pond'); win=null; stage.classList.remove('dimmed'); setCaption(null);
  pond.classList.remove('open');
  if(!instant && !reduce()){ pond.classList.add('closing'); setTimeout(()=>pond.classList.remove('closing'),430*TS); }
  const e=$('.seg > span.on'); setDock(e&&e.textContent.trim()==='Heute'?'Home':'Universe');
}

/* =================== Verdrahtung =================== */
function bind(){
  const map={Suche:'search','Control Center':'cc',Hinweise:'bell',Home:'home',Heute:'today',Finance:'finance',Post:'post',Wissen:'knowledge',Einstellungen:'settings',Universe:'universe','Labs & System':'labs'};
  $$('.pb').forEach(pb=>{pb.classList.add('tap');pb.dataset.open=map[pb.querySelector('.lb')?.textContent.trim()]||'';});
  const sug=$('.sug'); if(sug){sug.classList.add('tap','hit');sug.dataset.intent='los';}
  const fp=$('.fp'); if(fp){fp.classList.add('tap','hit');fp.dataset.open='settings';}
  $$('.seg > span').forEach(s=>{s.classList.add('tap','hit');s.dataset.open=s.textContent.trim()==='Heute'?'home':'universe';});
  $$('.tp').forEach(t=>{t.classList.add('tap','hit');t.dataset.open=/Suchen/.test(t.textContent)?'search':'bell';});
  const me=$('.me'); if(me){me.classList.add('tap','hit');me.dataset.open='settings';}
  $$('.sh').forEach(sh=>{ if(sh.classList.contains('pond')) return;
    const ey=(sh.querySelector('.ey, .lab, .eyb')?.textContent||sh.textContent).toUpperCase(); let app=null;
    if(ey.includes('KOMMUNIKATION')) app='post'; else if(ey.includes('HEUTE')) app='today'; else if(ey.includes('BETRIEB')) app='settings'; else if(ey.includes('AGENTEN')) app='labs';
    if(app){sh.classList.add('tap');sh.dataset.open=app;} });
  $$('.pl').forEach(pl=>{pl.classList.add('tap'); const m={'Post & Termine':'post','Finanzen':'finance','Wissen':'knowledge','Werkstatt':'labs'}[pl.dataset.name]; if(m) pl.dataset.open=m; else pl.dataset.planet=pl.dataset.name;});
  const dots=$('.pond .dots'); if(dots){dots.classList.add('tap','grab');dots.dataset.act='close';dots.style.minHeight='44px';}
  mora().classList.add('tap'); $('#mgo').classList.add('tap','hit');
  buildChips();
}
const PLTXT={Wache:'Die Wache beobachtet Zugänge und Auffälligkeiten. Heute: keine Vorfälle.',Markt:'Preise und Lieferanten. Noch keine Quelle verbunden.',General:'Der General hält die Gesamtlage zusammen. Heute ruhig.',Wissen:'Ordner, Handbuch und Rezepturen. Ich finde darin für dich.',Finanzen:'Liquidität und Cashflow, im Prototyp mit Demo-Zahlen.',Werkstatt:'Hier bauen Agenten Werkzeuge. Freigaben erst nach CORE-Bestätigung.'};
document.addEventListener('pointerdown',ev=>{
  const t=ev.target.closest('.tap'); if(!t||t.id==='mora') return;
  const r=t.getBoundingClientRect(), s=Math.max(r.width,r.height)/scale*1.4, sp=document.createElement('span'); sp.className='rip';
  Object.assign(sp.style,{width:s+'px',height:s+'px',left:((ev.clientX-r.left)/scale)+'px',top:((ev.clientY-r.top)/scale)+'px'});
  if(getComputedStyle(t).position==='static') t.style.position='relative';
  t.appendChild(sp); setTimeout(()=>sp.remove(),750);
},{passive:true});
document.addEventListener('click',ev=>{
  const tg=ev.target;
  if(tg.closest('#mora')){ if(M.busy&&!M.away) return; if(M.away){ M.token++; M.busy=false; setCaption(null); swimHome(1600).then(()=>setListen(true)); return; } setListen(!M.listen); return; }
  if(tg.closest('#mgo')){ const v=$('#mq').value.trim(); if(v){ask(route(v),v);$('#mq').value='';} else setListen(!M.listen); return; }
  if(tg.closest('.askw')){ setListen(true); return; }
  const el=tg.closest('[data-open],[data-act],[data-go],[data-intent],[data-planet]');
  if(!el){ if(win&&!tg.closest('.pond')) closeWin(); else if(!tg.closest('#mchips,#mcap')) { if(M.listen) setListen(false); } return; }
  const D=el.dataset, origin=stagePt(el);
  if(D.act==='close'){closeWin();return;}
  if(D.intent){ask(D.intent);return;}
  if(D.go){ if(D.go==='mora'){closeWin(true);setListen(true);return;} closeWin(true); openWin(D.go,{origin}); return; }
  if(D.planet&&!D.open){ if(!M.busy){ if(win) closeWin(true); visit(D.planet,{caption:PLTXT[D.planet]||'',tool:null,hold:3600}); } return; }
  if(D.open){
    if(D.open==='home'||D.open==='universe'){openWin(D.open);return;}
    if(win===D.open){closeWin();return;}
    setListen(false); if(win) closeWin(true); openWin(D.open,{origin});
  }
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){closeWin();setListen(false);}
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openWin('search');}
  if(e.key==='Enter'&&e.target.id==='mq'){const v=e.target.value.trim(); if(v){ask(route(v),v);e.target.value='';}}
});
$('#mq')?.addEventListener('focus',()=>setListen(true));
let sw=null;
document.addEventListener('pointerdown',e=>{sw={x:e.clientX,y:e.clientY,head:!!e.target.closest('.pond .dots, .pond .grab, .pond .eyb, .pond h2')};},{passive:true});
document.addEventListener('pointerup',e=>{ if(!sw) return; const dx=e.clientX-sw.x,dy=e.clientY-sw.y; if(win&&sw.head&&dy>70*scale&&Math.abs(dx)<80*scale) closeWin(); sw=null; },{passive:true});
document.addEventListener('touchmove',e=>{ if(!e.target.closest('.wb, input')) e.preventDefault(); },{passive:false});
document.addEventListener('gesturestart',e=>e.preventDefault());
addEventListener('resize',()=>{ if(!M.away) layout(); else {layout();} });
addEventListener('orientationchange',()=>setTimeout(layout,250));
if(window.visualViewport) visualViewport.addEventListener('resize',()=>{ if(!document.activeElement||document.activeElement.tagName!=='INPUT') layout(); });

bind(); layout(); schedule();
window.__mora={ask,visit,layout,state:M,G};
if(P.get('open')) setTimeout(()=>openWin(P.get('open'),{origin:{x:G.CX,y:G.H-60}}),40);
if(P.get('ask')) setTimeout(()=>ask(P.get('ask')),400);
if(P.has('listen')) setTimeout(()=>setListen(true),300);
})();
