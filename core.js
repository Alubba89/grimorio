'use strict';
const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const rnd=n=>{const a=new Uint32Array(1),max=Math.floor(2**32/n)*n;do crypto.getRandomValues(a);while(a[0]>=max);return a[0]%n};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const eur=n=>n==null?'n.d.':n.toLocaleString('it-IT',{style:'currency',currency:'EUR'});
const COLORS={W:['Bianco','#2a2412'],U:['Blu','#fff'],B:['Nero','#fff'],R:['Rosso','#fff'],G:['Verde','#fff'],M:['Oro','#241a04']};
const colorVars=c=>`--c:var(--${COLORS[c]?c:'M'});--i:${(COLORS[c]||COLORS.M)[1]}`;
const opts=(o,sel)=>Object.entries(o).map(([k,v])=>`<option value="${esc(k)}"${k===String(sel)?' selected':''}>${esc(v)}</option>`).join('');

// Giocatori e partite stanno in localStorage, le carte in IndexedDB
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem('mtg.'+k))??d}catch{return d}};
const save=(k,v)=>{try{localStorage.setItem('mtg.'+k,JSON.stringify(v))}catch{toast('Memoria piena: dati non salvati')}};
const S={tab:load('tab','cards'),binders:load('binders',[]),decks:load('decks',[]),deck:null,addDeck:null,players:load('players',[]),games:load('games',[]),game:load('game',null),setup:load('setup',null),cards:new Map()};

let dbp;
const db=()=>dbp??=new Promise((ok,no)=>{const r=indexedDB.open('mtg-companion',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('cards',{keyPath:'key'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
async function dbWrite(fn){const d=await db();return new Promise((ok,no)=>{const t=d.transaction('cards','readwrite');fn(t.objectStore('cards'));t.oncomplete=ok;t.onerror=t.onabort=()=>no(t.error)})}
async function dbAll(){const d=await db();return new Promise((ok,no)=>{const r=d.transaction('cards').objectStore('cards').getAll();r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}

let toastT;
function toast(msg,label,act){const t=$('#toast');t.innerHTML=esc(msg)+(label?`<button data-act="${act}">${esc(label)}</button>`:'');
  // il popover va riaperto per stare sopra a un'eventuale finestra
  if(t.showPopover){try{t.hidePopover()}catch{}t.showPopover()}
  clearTimeout(toastT);toastT=setTimeout(hideToast,label?9000:3000)}
function hideToast(){try{$('#toast').hidePopover()}catch{}}

const dlg=$('#dlg');let dlgDone=null;
function open(html){dlg.innerHTML=html;if(!dlg.open)dlg.showModal();dlg.scrollTop=0}
function close(){if(dlg.open)dlg.close()}
dlg.addEventListener('close',()=>{if(dlg.open)return;const d=dlgDone;dlgDone=null;d?.(null)});
dlg.addEventListener('click',e=>{if(e.target===dlg){const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}});
// Chiede dei dati con un form; restituisce un oggetto oppure null se annullato
function ask(title,body,okLabel='Conferma',danger=false){return new Promise(res=>{
  dlgDone=null;
  open(`<h2>${esc(title)}</h2><form class="stack">${body}<div class="two"><button type="button" class="btn" data-act="close">Annulla</button><button class="btn ${danger?'del':'pri'}">${esc(okLabel)}</button></div></form>`);
  dlgDone=res;
  $('form',dlg).onsubmit=e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.target));dlgDone=null;close();res(v)};
})}
const confirmBox=(t,msg,ok)=>ask(t,`<p>${esc(msg)}</p>`,ok,true);

const go=t=>{S.tab=t;save('tab',t);render();scrollTo(0,0)};
const A={close,tab(el){const t=el.dataset.tab;if(t==='search')S.addDeck=null;if(t==='decks'&&S.tab==='decks')S.deck=null;go(t)}};
function download(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
function pickFile(accept){return new Promise(res=>{const f=$('#file');f.value='';f.accept=accept;f.onchange=()=>res(f.files[0]);f.click()})}
