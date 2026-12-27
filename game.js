'use strict';
const FORMATS={commander:['Commander',40],standard:['Standard / Modern',20],brawl:['Brawl',25],due:['Two-Headed Giant',30],altro:['Altro',20]};
const BASE=['Veleno','Energia','Esperienza','Radiazione'];
const AREAS='abcdef';
const ROT={2:[180,0],3:[90,-90,0],4:[90,-90,-90,90],5:[90,-90,-90,0,90],6:[90,-90,-90,-90,90,90]};
const hasCmd=g=>g.format==='commander'||g.format==='brawl';
// Il Brawl non usa la sconfitta per danni da comandante
const defeat=(p,g)=>p.left?'Ritirato':p.life<=0?'0 punti vita':(p.counters.Veleno||0)>=(g.format==='due'?15:10)?'Veleno':
  g.format==='commander'&&Object.values(p.cmd).some(v=>v>=21)?'Danni da comandante':'';
const alive=g=>g.players.map((p,i)=>i).filter(i=>!defeat(g.players[i],g));

/* ---------- Preparazione ---------- */
function setupState(){
  const s=S.setup??={n:4,format:'commander',life:40,seats:[]};
  for(let i=0;i<6;i++)s.seats[i]??='';
  s.seats=s.seats.map(id=>S.players.some(p=>p.id===id)?id:'');
  return s}
function viewGame(){
  const s=setupState(),g=S.game;
  return `<h1>Partita</h1>
  ${g?`<button class="btn pri wide" data-act="resume">Riprendi la partita in corso (turno ${g.turn})</button>`:''}
  <h2>Quanti giocatori</h2><div class="row">${[2,3,4,5,6].map(n=>`<button class="btn grow" data-act="setN" data-n="${n}" aria-pressed="${n===s.n}">${n}</button>`).join('')}</div>
  <h2>Formato</h2><div class="two">
   <label>Tipo di partita<select data-chg="format">${opts(Object.fromEntries(Object.entries(FORMATS).map(([k,v])=>[k,v[0]])),s.format)}</select></label>
   <label>Punti vita iniziali<input type="number" inputmode="numeric" min="1" max="999" data-chg="life" value="${s.life}"></label></div>
  <h2>Posti a tavola, in senso orario</h2>
  ${s.seats.slice(0,s.n).map((id,i)=>{const p=S.players.find(p=>p.id===id);
    return `<div class="seat"><span class="dot" style="${colorVars(p?.color||'WUBRGM'[i])}"></span><select aria-label="Posto ${i+1}" data-chg="seat" data-i="${i}">${opts({'':`Ospite ${i+1}`,...Object.fromEntries(S.players.map(p=>[p.id,p.name]))},id)}</select></div>`}).join('')}
  <div class="row" style="margin-top:14px"><button class="btn" data-act="addPlayer">Nuovo giocatore</button>
  <button class="btn ${g?'':'pri'} grow" data-act="start">Inizia nuova partita</button></div>`}
const CHG={
  format(el){const s=S.setup;s.format=el.value;s.life=FORMATS[el.value][1];save('setup',s);render()},
  life(el){S.setup.life=Math.min(999,Math.max(1,parseInt(el.value)||20));el.value=S.setup.life;save('setup',S.setup)},
  seat(el){const s=S.setup,i=+el.dataset.i,old=s.seats[i];
    // scegliere qualcuno già seduto scambia i posti
    if(el.value){const j=s.seats.indexOf(el.value);if(j>=0)s.seats[j]=old}
    s.seats[i]=el.value;save('setup',s);render()}
};
function newGame(){
  const s=setupState();
  const players=s.seats.slice(0,s.n).map((id,i)=>{const p=S.players.find(p=>p.id===id);
    return{pid:p?.id||null,name:p?.name||`Ospite ${i+1}`,color:p?.color||'WUBRGM'[i],life:s.life,counters:{},cmd:{},tax:[0,0],partner:false,left:false}});
  S.game={id:uid(),start:Date.now(),format:s.format,players,monarch:null,initiative:null,turn:1,active:0,first:0,custom:[],
    log:[],undo:[],rotate:load('rotate',matchMedia('(pointer:coarse)').matches)};
  save('setup',s);saveGame();showBoard()}
const saveGame=()=>save('game',S.game);
Object.assign(A,{
  setN(el){S.setup.n=+el.dataset.n;save('setup',S.setup);render()},
  async start(){if(S.game&&!await confirmBox('Nuova partita','La partita in corso verrà eliminata senza essere salvata nello storico.','Elimina e inizia'))return;newGame()},
  resume(){showBoard()}
});

/* ---------- Tavolo ---------- */
let wake=null;
async function lockScreen(){try{const w=await navigator.wakeLock?.request('screen');if($('#board').hidden){w?.release();return}wake=w}catch{}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!$('#board').hidden)lockScreen()});
function showBoard(){
  const g=S.game,b=$('#board'),n=g.players.length;hideToast();
  b.className='n'+n;b.hidden=false;$('#view').inert=$('#nav').inert=true;
  b.innerHTML=g.players.map((p,i)=>{const r=g.rotate?ROT[n][i]:0;
    return `<section class="pan ${Math.abs(r)===90?'side':''}" data-p="${i}" style="grid-area:${AREAS[i]};--r:${r}deg;${colorVars(p.color)}"><div class="in">
    <button class="tap m" data-life="-1" data-i="${i}" aria-label="${esc(p.name)}: togli un punto vita">−</button><button class="tap p" data-life="1" data-i="${i}" aria-label="${esc(p.name)}: aggiungi un punto vita">+</button>
    <div class="life"></div><div class="delta"></div><button class="nm" data-act="sheet" data-i="${i}"></button><div class="bdg"></div></div></section>`}).join('')+
    `<div class="bar"><button class="btn" data-act="undo">Annulla</button><button class="btn" data-act="menu">Menu</button><button class="btn pri" data-act="next"></button></div>`;
  paint();lockScreen()}
function hideBoard(){$('#board').hidden=true;$('#view').inert=$('#nav').inert=false;wake?.release().catch(()=>{});wake=null;render()}
function badges(p,i,g){
  const o=[],d=defeat(p,g);if(d)o.push('Sconfitto: '+d);
  if(g.monarch===i)o.push('Monarca');if(g.initiative===i)o.push('Iniziativa');
  for(const[k,v]of Object.entries(p.counters))if(v)o.push(`${k} ${v}`);
  for(const[k,v]of Object.entries(p.cmd))if(v)o.push(`Da ${cmdName(g,k)} ${v}`);
  p.tax.forEach((t,j)=>{if(t&&(j===0||p.partner))o.push(`Tassa${p.partner?' '+(j+1):''} +${t}`)});
  return o.map(t=>`<span>${esc(t)}</span>`).join('')}
const cmdName=(g,k)=>{const p=g.players[parseInt(k)];return p.name+(p.partner?(k.endsWith('b')?' (2)':' (1)'):'')};
function paint(){
  const g=S.game;if(!g||$('#board').hidden)return;
  g.players.forEach((p,i)=>{const e=$(`.pan[data-p="${i}"]`);
    e.classList.toggle('act',g.active===i);e.classList.toggle('out',!!defeat(p,g));
    $('.life',e).textContent=p.life;$('.nm',e).textContent=p.name;$('.bdg',e).innerHTML=badges(p,i,g)});
  $('[data-act=next]',$('#board')).textContent=`Turno ${g.turn}: passa`;
  $('[data-act=undo]',$('#board')).disabled=!g.undo.length}

// Ogni modifica passa da qui: tocchi ravvicinati uguali valgono come un solo annullamento
let last=null;
const snap=g=>JSON.stringify({players:g.players,monarch:g.monarch,initiative:g.initiative,turn:g.turn,active:g.active,first:g.first,custom:g.custom});
function commit(key,amount,text,fn){
  const g=S.game,now=Date.now(),before=alive(g).length;
  const merge=key&&last?.key===key&&last.game===g.id&&now-last.at<1500;
  if(merge)last.sum+=amount;
  else{g.undo.push({s:snap(g),n:g.log.length});if(g.undo.length>60)g.undo.shift();g.log.push('');last={key,sum:amount,game:g.id}}
  last.at=now;fn(g);
  g.log[g.log.length-1]=`Turno ${g.turn}. `+text(last.sum);
  saveGame();paint();
  const a=alive(g);
  if(before>1&&a.length===1)toast(`Resta in gioco solo ${g.players[a[0]].name}`,'Concludi','finish');
  return last.sum}
const sg=n=>(n>0?'+':'')+n;
const deltaT={};
function life(i,d){
  const p=S.game.players[i];
  const sum=commit('life'+i,d,s=>`${p.name}: vita ${sg(s)} (${p.life})`,()=>{p.life+=d});
  const e=$(`.pan[data-p="${i}"] .delta`);e.textContent=sum?sg(sum):'';clearTimeout(deltaT[i]);deltaT[i]=setTimeout(()=>e.textContent='',1500)}
let hold=null;const endHold=()=>{clearTimeout(hold);hold=null};
document.addEventListener('pointerdown',e=>{const t=e.target.closest('[data-life]');if(!t||e.button)return;
  const i=+t.dataset.i,d=+t.dataset.life;endHold();life(i,d);
  // tenendo premuto il primo scatto completa a 10, poi va di 10 in 10
  let step=9;const rep=()=>{if(!S.game)return;life(i,d*step);step=10;hold=setTimeout(rep,650)};hold=setTimeout(rep,550)});
for(const ev of['pointerup','pointercancel','blur'])window.addEventListener(ev,endHold);
document.addEventListener('contextmenu',e=>{if(e.target.closest('#board'))e.preventDefault()});
// attivazione da tastiera
document.addEventListener('click',e=>{const t=e.target.closest('[data-life]');if(t&&e.detail===0)life(+t.dataset.i,+t.dataset.life)});

const stepper=(label,val,act,data)=>`<div class="step"><span>${esc(label)}</span><button class="btn" data-act="${act}" data-d="-1" ${data} aria-label="${esc(label)}: meno">−</button><output>${val}</output><button class="btn" data-act="${act}" data-d="1" ${data} aria-label="${esc(label)}: più">+</button></div>`;
let cur=0;
function sheet(keep){
  const g=S.game,p=g.players[cur],y=dlg.scrollTop;
  const src=g.players.flatMap((o,j)=>j===cur?[]:o.partner?[j+'a',j+'b']:[j+'a']);
  open(`<h2>${esc(p.name)}: ${p.life} punti vita</h2>
  ${[...BASE,...g.custom].map((k,x)=>stepper(k,p.counters[k]||0,'counter',`data-x="${x}"`)).join('')}
  <button class="btn" data-act="custom">Aggiungi un altro segnalino</button>
  ${hasCmd(g)?`<h3>Danni ricevuti dai comandanti</h3><p class="mut small">Tolgono anche punti vita.${g.format==='commander'?' A 21 dallo stesso comandante si perde.':''}</p>
  ${src.map(k=>stepper(cmdName(g,k),p.cmd[k]||0,'cmd',`data-k="${k}"`)).join('')}
  <h3>Tassa del comandante</h3>${stepper(p.partner?'Comandante 1':'Mana in più',p.tax[0],'tax','data-x="0"')}${p.partner?stepper('Comandante 2',p.tax[1],'tax','data-x="1"'):''}`:''}
  <h3>Stato</h3><div class="two">
   <button class="btn" data-act="flag" data-f="monarch" aria-pressed="${g.monarch===cur}">Monarca</button>
   <button class="btn" data-act="flag" data-f="initiative" aria-pressed="${g.initiative===cur}">Iniziativa</button>
   ${hasCmd(g)?`<button class="btn" data-act="flag" data-f="partner" aria-pressed="${p.partner}">Due comandanti</button>`:''}
   <button class="btn" data-act="flag" data-f="left" aria-pressed="${p.left}">Ritirato</button></div>
  <button class="btn pri wide" style="margin-top:14px" data-act="close">Fatto</button>`);
  if(keep)dlg.scrollTop=y}
// ridisegna la scheda senza perdere il fuoco della tastiera
function resheet(el){const all=[...dlg.querySelectorAll('button')],ix=all.indexOf(el);sheet(true);dlg.querySelectorAll('button')[ix]?.focus({preventScroll:true})}
const undoOne=()=>{const g=S.game,u=g.undo.pop();if(!u)return;Object.assign(g,JSON.parse(u.s));g.log.length=u.n;last=null;saveGame();paint()};
Object.assign(A,{
  sheet(el){cur=+el.dataset.i;sheet()},
  counter(el){const g=S.game,p=g.players[cur],k=[...BASE,...g.custom][el.dataset.x],d=+el.dataset.d;if((p.counters[k]||0)+d<0)return;
    commit(`c${cur}${k}`,d,s=>`${p.name}: ${k} ${sg(s)} (${p.counters[k]})`,()=>{p.counters[k]=(p.counters[k]||0)+d});resheet(el)},
  cmd(el){const g=S.game,p=g.players[cur],k=el.dataset.k,d=+el.dataset.d;if((p.cmd[k]||0)+d<0)return;
    commit(`d${cur}${k}`,d,s=>`${p.name}: danni da comandante di ${cmdName(g,k)} ${sg(s)} (${p.cmd[k]})`,()=>{p.cmd[k]=(p.cmd[k]||0)+d;p.life-=d});resheet(el)},
  tax(el){const p=S.game.players[cur],x=+el.dataset.x,d=+el.dataset.d*2;if(p.tax[x]+d<0)return;
    commit(`t${cur}${x}`,d,()=>`${p.name}: tassa del comandante +${p.tax[x]}`,()=>{p.tax[x]+=d});resheet(el)},
  flag(el){const g=S.game,p=g.players[cur],f=el.dataset.f,own=f==='monarch'||f==='initiative';
    const on=own?g[f]!==cur:!p[f];
    commit(null,0,()=>`${p.name}: ${el.textContent} ${on?'sì':'no'}`,()=>{if(own)g[f]=on?cur:null;else p[f]=on});resheet(el)},
  async custom(){const r=await ask('Nuovo segnalino','<label>Nome<input name="n" maxlength="24" required placeholder="Es. Gettoni Goblin"></label>','Aggiungi');
    const n=r?.n.trim(),g=S.game;if(n&&![...BASE,...g.custom].includes(n)&&n!=='__proto__')commit(null,0,()=>`Nuovo segnalino: ${n}`,()=>g.custom.push(n));sheet()},
  undo(){undoOne()},
  next(){const g=S.game;if(!alive(g).length)return;let i=g.active,t=g.turn;
    do{i=(i+1)%g.players.length;if(i===g.first)t++}while(defeat(g.players[i],g));
    commit(null,0,()=>`Tocca a ${g.players[i].name}`,()=>{g.active=i;g.turn=t})},
  menu(){const g=S.game;open(`<h2>Turno ${g.turn}</h2><div class="stack">
    <div class="two"><button class="btn" data-act="roll" data-n="20">Tira D20</button><button class="btn" data-act="roll" data-n="6">Tira D6</button>
    <button class="btn" data-act="roll" data-n="2">Lancia moneta</button><button class="btn" data-act="first">Sorteggia chi inizia</button></div>
    <button class="btn" data-act="log">Cronologia della partita</button>
    <button class="btn" data-act="rotate">${g.rotate?'Orienta tutti i riquadri nello stesso verso':'Orienta i riquadri verso i giocatori'}</button>
    <button class="btn" data-act="leave">Torna all'app (la partita resta aperta)</button>
    <button class="btn pri" data-act="finish">Concludi la partita</button>
    <button class="btn" data-act="close">Chiudi il menu</button></div>`)},
  roll(el){const n=+el.dataset.n,v=rnd(n)+1;open(`<h2>${n===2?'Moneta':'D'+n}</h2><div class="roll">${n===2?(v===1?'Testa':'Croce'):v}</div><div class="two"><button class="btn" data-act="roll" data-n="${n}">Ripeti</button><button class="btn pri" data-act="close">Chiudi</button></div>`)},
  first(){const g=S.game,a=alive(g);if(!a.length)return;const i=a[rnd(a.length)];
    commit(null,0,()=>`Inizia ${g.players[i].name}`,()=>{g.first=g.active=i;g.turn=1});
    open(`<h2>Inizia a giocare</h2><div class="roll">${esc(g.players[i].name)}</div><button class="btn pri wide" data-act="close">Chiudi</button>`)},
  log(){const l=S.game.log;open(`<h2>Cronologia</h2>${l.length?`<ol class="log">${l.slice().reverse().map(t=>`<li>${esc(t)}</li>`).join('')}</ol>`:'<p class="mut">Ancora nessuna modifica.</p>'}<button class="btn pri wide" data-act="close">Chiudi</button>`)},
  rotate(){const g=S.game;g.rotate=!g.rotate;save('rotate',g.rotate);saveGame();close();showBoard()},
  leave(){close();hideBoard()},
  async finish(){hideToast();const g=S.game;if(!g)return;const a=alive(g);
    const r=await ask('Concludi la partita',`<label>Chi ha vinto?<select name="w">${opts({...Object.fromEntries(g.players.map((p,i)=>[i,p.name])),x:'Pareggio',no:'Non salvare nello storico'},a.length===1?a[0]:a.length?a.reduce((m,i)=>g.players[i].life>g.players[m].life?i:m):'x')}</select></label>`,'Concludi');
    if(!r)return;
    if(r.w!=='no'){S.games.unshift({id:g.id,start:g.start,end:Date.now(),format:g.format,turns:g.turn,winner:r.w==='x'?null:+r.w,
      players:g.players.map(p=>({pid:p.pid,name:p.name,life:p.life,out:defeat(p,g)}))});save('games',S.games)}
    S.game=null;saveGame();hideBoard();toast(r.w==='no'?'Partita chiusa senza salvarla':'Partita salvata nello storico')}
});

/* ---------- Giocatori ---------- */
function viewPlayers(){
  const st=id=>{const g=S.games.filter(g=>g.players.some(p=>p.pid===id)),w=g.filter(g=>g.winner!=null&&g.players[g.winner].pid===id).length;return[g.length,w]};
  return `<div class="row"><h1 class="grow">Giocatori</h1><button class="btn pri" data-act="addPlayer">Nuovo giocatore</button></div>
  ${S.players.length?`<ul class="list">${S.players.map(p=>{const[n,w]=st(p.id);return `<li><span class="dot" style="${colorVars(p.color)}"></span><div class="grow"><b>${esc(p.name)}</b><div class="mut small">${n?`${n} ${n===1?'partita':'partite'}, vittorie: ${w} (${Math.round(w/n*100)}%)`:'Nessuna partita'}</div></div><button class="btn" data-act="editPlayer" data-id="${esc(p.id)}">Modifica</button></li>`}).join('')}</ul>`:'<p class="mut">Aggiungi i tuoi compagni di gioco per tenere il conto di partite e vittorie.</p>'}
  <h2>Storico partite</h2>
  ${S.games.length?`<ul class="list">${S.games.slice(0,100).map(g=>`<li><div class="grow"><b>${g.winner==null?'Pareggio':'Vince '+esc(g.players[g.winner].name)}</b><div class="mut small">${new Date(g.start).toLocaleDateString('it-IT')}, ${esc(FORMATS[g.format]?.[0])}, ${g.turns} turni, ${Math.max(1,Math.round((g.end-g.start)/6e4))} min<br>${g.players.map(p=>`${esc(p.name)} ${p.life}`).join(', ')}</div></div><button class="btn del" data-act="delGame" data-id="${esc(g.id)}">Elimina</button></li>`).join('')}</ul>`:'<p class="mut">Le partite concluse compariranno qui.</p>'}
  <h2>Backup</h2><p class="mut small">I dati restano solo su questo dispositivo. Il file di backup contiene giocatori, storico, collezione e mazzi.</p>
  <div class="row"><button class="btn" data-act="backup">Salva backup</button><button class="btn" data-act="restore">Ripristina backup</button></div>`}
const playerForm=p=>`<label>Nome<input name="name" required maxlength="24" value="${esc(p.name)}"></label><label>Colore<select name="color">${opts(Object.fromEntries(Object.entries(COLORS).map(([k,v])=>[k,v[0]])),p.color)}</select></label>`;
Object.assign(A,{
  async addPlayer(){const r=await ask('Nuovo giocatore',playerForm({name:'',color:'WUBRGM'[S.players.length%6]}),'Aggiungi');if(!r?.name.trim())return;
    const p={id:uid(),name:r.name.trim(),color:r.color};S.players.push(p);save('players',S.players);
    if(S.tab==='game'){const s=setupState(),i=s.seats.slice(0,s.n).indexOf('');if(i>=0)s.seats[i]=p.id;save('setup',s)}render()},
  async editPlayer(el){const p=S.players.find(p=>p.id===el.dataset.id);
    const r=await ask('Modifica giocatore',playerForm(p)+`<button type="button" class="btn del" data-act="delPlayer" data-id="${esc(p.id)}">Elimina giocatore</button>`,'Salva');
    if(!r?.name.trim())return;p.name=r.name.trim();p.color=r.color;save('players',S.players);render()},
  async delPlayer(el){const id=el.dataset.id,p=S.players.find(p=>p.id===id);if(!await confirmBox(`Eliminare ${p.name}?`,'Le partite già giocate restano nello storico.','Elimina'))return;
    S.players=S.players.filter(p=>p.id!==id);save('players',S.players);render()},
  async delGame(el){if(!await confirmBox('Eliminare la partita?','Verrà tolta anche dalle statistiche dei giocatori.','Elimina'))return;S.games=S.games.filter(g=>g.id!==el.dataset.id);save('games',S.games);render()}
});
