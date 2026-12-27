'use strict';
const API='https://api.scryfall.com';
const FIN={nonfoil:'Normale',foil:'Foil',etched:'Foil etched'};
const COND={NM:'Near Mint',EX:'Excellent',GD:'Good',LP:'Light Played',PL:'Played',PO:'Poor'};
const LANG={it:'Italiano',en:'Inglese',de:'Tedesco',fr:'Francese',es:'Spagnolo',pt:'Portoghese',ja:'Giapponese',ko:'Coreano',ru:'Russo',zhs:'Cinese sempl.',zht:'Cinese trad.'};
const RAR={common:'Comune',uncommon:'Non comune',rare:'Rara',mythic:'Mitica',special:'Speciale',bonus:'Bonus'};
const F={q:'',color:'',rar:'',sort:'name',max:120,bin:'all',view:load('view','grid')};const SF={color:'',type:'',rar:''};

// Scryfall chiede di non superare 2 richieste al secondo su ricerca ed elenchi
let chain=Promise.resolve();
function api(path,body){
  const run=chain.then(async()=>{
    let r;try{r=await fetch(path.startsWith('http')?path:API+path,{headers:{Accept:'application/json',...(body&&{'Content-Type':'application/json'})},...(body&&{method:'POST',body:JSON.stringify(body)})})}
    catch{throw Error('Connessione assente: la ricerca delle carte richiede internet')}
    if(r.status===404)return{data:[],not_found:[]};
    if(!r.ok)throw Error(r.status===429?'Troppe richieste: riprova tra un minuto':'Ricerca non riuscita (errore '+r.status+')');
    return r.json()});
  chain=run.catch(()=>{}).then(()=>wait(550));return run}

const img=(c,s='small')=>(c.image_uris||c.card_faces?.[0]?.image_uris)?.[s]||'';
const num=x=>x==null?null:+x;
const prices=c=>({nonfoil:num(c.prices?.eur),foil:num(c.prices?.eur_foil),etched:num(c.prices?.eur_etched)});
const price=c=>c.prices[c.finish]??null;
const keyOf=c=>[c.sid,c.finish,c.lang,c.cond,...(c.bin?[c.bin]:[])].join('|');
function toCard(c,o){const r={sid:c.id,name:c.name,pname:c.printed_name||c.card_faces?.[0]?.printed_name||'',set:c.set,setName:c.set_name,cn:c.collector_number,rarity:c.rarity,
  ci:c.color_identity||[],type:c.type_line||'',img:img(c),imgL:img(c,'normal'),prices:prices(c),finishes:c.finishes||['nonfoil'],finish:'nonfoil',lang:'it',cond:'NM',qty:1,added:Date.now(),...o};
  r.key=keyOf(r);return r}
// Somma le copie identiche e scrive tutto in una sola transazione
async function addCards(list){const ch=new Map();
  for(const c of list){const e=ch.get(c.key)||S.cards.get(c.key);ch.set(c.key,e?{...e,...c,pname:c.pname||e.pname,added:e.added,qty:e.qty+c.qty}:c)}
  await dbWrite(s=>ch.forEach(c=>s.put(c)));ch.forEach((c,k)=>S.cards.set(k,c))}

const PIP={W:'Bianco',U:'Blu',B:'Nero',R:'Rosso',G:'Verde',M:'Multicolore',C:'Incolore'};
const pipBar=(o,scope)=>`<div class="pipbar">${Object.entries(PIP).map(([k,n])=>`<button data-act="pip" data-scope="${scope}" data-c="${k}" aria-label="${n}" title="${n}" aria-pressed="${o.color===k}" class="p${k}">${k}</button>`).join('')}</div>`;
const inBin=c=>F.bin==='all'||(c.bin||'')===F.bin;
const binOpts=sel=>opts({'':'Nessuno',...Object.fromEntries(S.binders.map(b=>[b.id,b.name]))},sel||'');
function viewCards(){
  if(F.bin!=='all'&&F.bin!==''&&!S.binders.some(b=>b.id===F.bin))F.bin='all';
  const real=F.bin!=='all'&&F.bin!=='',chip=(id,n)=>`<button class="chip" data-act="bin" data-id="${esc(id)}" aria-pressed="${F.bin===id}">${esc(n)}</button>`;
  return `<div class="row head"><h1 class="grow">Collezione</h1><button class="btn" data-act="scan" data-from="cards">Scansiona</button><button class="btn" data-act="cardMenu">Opzioni</button></div>
  <div class="chips" role="group" aria-label="Raccoglitori">${chip('all','Tutte')}${S.binders.map(b=>chip(b.id,b.name)).join('')}${S.binders.length?chip('','Senza raccoglitore'):''}<button class="chip new" data-act="newBin">+ Raccoglitore</button></div>
  <div class="stats" id="cstats"></div>${real?'<div class="row" style="margin-bottom:12px"><button class="btn" data-act="editBin">Modifica raccoglitore</button></div>':''}
  <input type="search" aria-label="Cerca nella collezione" placeholder="Cerca per nome, tipo o set" value="${esc(F.q)}" data-flt="q">
  ${pipBar(F,'F')}
  <div class="filters"><select aria-label="Rarità" data-flt="rar">${opts({'':'Tutte le rarità',...RAR},F.rar)}</select>
  <select aria-label="Ordine" data-flt="sort">${opts({name:'Per nome',value:'Per valore',added:'Più recenti',qty:'Per quantità'},F.sort)}</select>
  <button class="btn" data-act="view">${F.view==='grid'?'Vedi elenco':'Vedi griglia'}</button></div>
  <div id="clist"></div><button class="btn pri fab" data-act="search">Aggiungi carte</button>`}
const row=(c,act,data,right,sub)=>`<li><button class="crow" data-act="${act}" ${data}>${c.img?`<img loading="lazy" alt="" src="${esc(c.img)}">`:'<span class="noimg"></span>'}<span><b>${esc(c.pname||c.name)}</b><small>${sub}</small></span><span class="num">${right}</span></button></li>`;
const tile=(c,act,data,badge,cap)=>`<button class="tile" data-act="${act}" ${data} aria-label="${esc(c.pname||c.name)}${badge?', '+badge:''}"><span class="pic"><span class="alt">${esc(c.pname||c.name)}</span>${c.imgL?`<img loading="lazy" alt="" src="${esc(c.imgL)}">`:''}${badge?`<b>${badge}</b>`:''}</span>${cap?`<small>${cap}</small>`:''}</button>`;
function paintCards(){
  if(!$('#clist'))return;const all=[...S.cards.values()].filter(inBin);
  let n=0,v=0,miss=0;for(const c of all){n+=c.qty;const p=price(c);if(p==null)miss+=c.qty;else v+=p*c.qty}
  $('#cstats').innerHTML=`<div><b>${eur(v)}</b><span class="mut">valore${miss?`, ${miss} senza prezzo`:''}</span></div><div><b>${n}</b><span class="mut">carte</span></div><div><b>${all.length}</b><span class="mut">voci diverse</span></div>`;
  const q=F.q.trim().toLowerCase(),nm=c=>c.pname||c.name;
  const l=all.filter(c=>(!q||`${c.name} ${c.pname} ${c.type} ${c.setName} ${c.set}`.toLowerCase().includes(q))&&(!F.rar||c.rarity===F.rar)&&
    (!F.color||(F.color==='C'?!c.ci.length:F.color==='M'?c.ci.length>1:c.ci.includes(F.color))));
  l.sort({name:(a,b)=>nm(a).localeCompare(nm(b),'it'),value:(a,b)=>(price(b)??-1)-(price(a)??-1),added:(a,b)=>b.added-a.added,qty:(a,b)=>b.qty-a.qty}[F.sort]);
  const s=l.slice(0,F.max),k=c=>`data-key="${esc(c.key)}"`;
  $('#clist').innerHTML=!all.length?`<p class="mut">${S.cards.size?'Qui non ci sono ancora carte.':'La collezione è vuota. Cerca una carta, in italiano o in inglese, oppure importa un elenco da Opzioni.'}</p>`:!l.length?'<p class="mut">Nessuna carta corrisponde ai filtri.</p>':
   (F.view==='grid'?`<div class="grid">${s.map(c=>tile(c,'card',k(c),'× '+c.qty,eur(price(c))+(c.finish==='nonfoil'?'':' foil'))).join('')}</div>`:
   `<ul class="list">${s.map(c=>row(c,'card',k(c),`<b>× ${c.qty}</b><small>${eur(price(c))}</small>`,`${esc(c.setName)} #${esc(c.cn)}<br>${[FIN[c.finish],c.cond,LANG[c.lang]||c.lang].map(esc).join(', ')}`)).join('')}</ul>`)+
   (l.length>F.max?`<button class="btn wide" style="margin-top:12px" data-act="more">Mostra altre (${l.length-F.max})</button>`:'')}
Object.assign(A,{
  bin(el){F.bin=el.dataset.id;F.max=120;const x=$('.chips').scrollLeft;render();$('.chips').scrollLeft=x},
  view(){F.view=F.view==='grid'?'list':'grid';save('view',F.view);render()},
  pip(el){const o=el.dataset.scope==='F'?F:SF;o.color=o.color===el.dataset.c?'':el.dataset.c;
    el.parentNode.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.c===o.color));o===F?paintCards():doSearch()},
  async newBin(){const r=await ask('Nuovo raccoglitore','<label>Nome<input name="n" required maxlength="40" placeholder="Es. Da scambiare"></label>','Crea'),n=r?.n.trim();if(!n)return;
    const b={id:uid(),name:n};S.binders.push(b);save('binders',S.binders);F.bin=b.id;render()},
  async editBin(){const b=S.binders.find(b=>b.id===F.bin),r=await ask('Modifica raccoglitore',`<label>Nome<input name="n" required maxlength="40" value="${esc(b.name)}"></label><button type="button" class="btn del" data-act="delBin">Elimina raccoglitore</button>`,'Salva');if(!r?.n.trim())return;b.name=r.n.trim();save('binders',S.binders);render()},
  async delBin(){const b=S.binders.find(b=>b.id===F.bin);if(!await confirmBox(`Eliminare ${b.name}?`,'Le carte restano nella collezione, senza raccoglitore.','Elimina'))return;
    // le copie uguali fuori dal raccoglitore vengono sommate
    const mv=[...S.cards.values()].filter(c=>c.bin===b.id),nw=mv.map(c=>{const n={...c,bin:''};n.key=keyOf(n);const e=S.cards.get(n.key);if(e)n.qty+=e.qty;return n});
    try{await dbWrite(s=>{mv.forEach(c=>s.delete(c.key));nw.forEach(c=>s.put(c))})}catch{return toast('Raccoglitore non eliminato: errore di memoria')}
    mv.forEach(c=>S.cards.delete(c.key));nw.forEach(c=>S.cards.set(c.key,c));S.binders=S.binders.filter(x=>x!==b);save('binders',S.binders);F.bin='all';render()},
  cardMenu(){open(`<h2>Opzioni collezione</h2><div class="stack"><button class="btn" data-act="upd">Aggiorna prezzi</button><button class="btn" data-act="imp">Importa CSV o elenco</button><button class="btn" data-act="exp">Esporta CSV</button><button class="btn pri" data-act="close">Chiudi</button></div>
    <p class="mut small" style="margin-top:14px">Dati, immagini e prezzi (Cardmarket) forniti da Scryfall. Il valore è indicativo e non tiene conto di condizione e lingua.</p>`)}
});

/* ---------- Ricerca e aggiunta ---------- */
let sTok=0,sT,found=[],total=0,prints=[],nextP=null,lastQ='';
function viewSearch(){const d=S.decks.find(d=>d.id===S.addDeck);if(!d)S.addDeck=null;
  return `<div class="row head"><h1 class="grow">Cerca carte</h1><button class="btn" data-act="scan">Scansiona</button></div>${d?`<div id="deckbar"><span class="grow">Tocca una carta per aggiungerla a<b>${esc(d.name)}, ${sum(d.cards,c=>c.qty)} carte</b></span><button class="btn pri" data-act="deckDone">Fine</button></div>`:''}
  <input type="search" id="sq" aria-label="Nome della carta" placeholder="Nome in italiano o inglese" autocomplete="off" value="${esc(lastQ)}">
  ${pipBar(SF,'S')}
  <div class="filters f2"><select aria-label="Tipo" data-sf="type">${opts({'':'Tutti i tipi',creature:'Creatura',instant:'Istantaneo',sorcery:'Stregoneria',artifact:'Artefatto',enchantment:'Incantesimo',planeswalker:'Planeswalker',land:'Terra',legendary:'Leggendaria'},SF.type)}</select>
  <select aria-label="Rarità" data-sf="rar">${opts({'':'Tutte le rarità',common:RAR.common,uncommon:RAR.uncommon,rare:RAR.rare,mythic:RAR.mythic},SF.rar)}</select></div>
  <div id="sres"></div>`}
const paintFound=()=>{const r=$('#sres');if(!r)return;const act=S.addDeck?'toDeck':'prints';
  r.innerHTML=found.length?`${total>found.length?`<p class="mut small">Prime ${found.length} carte di ${total}: aggiungi un filtro per restringere.</p>`:''}<div class="grid">${found.map((c,i)=>tile({pname:c.printed_name,name:c.name,imgL:img(c,'normal')},act,`data-i="${i}"`,'',esc(c.printed_name||c.name))).join('')}</div>`:
  lastQ||SF.color||SF.type||SF.rar?'<p class="mut">Nessuna carta trovata.</p>':'<p class="mut">Scrivi almeno tre lettere o scegli un filtro.</p>'};
async function doSearch(){const t=++sTok,q=lastQ;clearTimeout(sT);
  const f=[SF.color&&(SF.color==='M'?'c:m':SF.color==='C'?'c:c':'c:'+SF.color.toLowerCase()),SF.type&&'t:'+SF.type,SF.rar&&'r:'+SF.rar].filter(Boolean);
  if(q.length<3&&!f.length){found=[];total=0;const r=$('#sres');if(r)r.innerHTML='<p class="mut">Scrivi almeno tre lettere o scegli un filtro.</p>';return}
  if($('#sres'))$('#sres').innerHTML='<p class="mut">Ricerca in corso…</p>';
  try{const r=await api('/cards/search?unique=cards&order=name&q='+encodeURIComponent([q,...f,q&&'lang:any','game:paper'].filter(Boolean).join(' ')));if(t!==sTok)return;
    // prima le carte il cui nome è o inizia con il testo cercato
    const s=q.toLowerCase(),rank=c=>{const n=[c.name,c.printed_name||''].map(x=>x.toLowerCase());return n.includes(s)?0:n.some(x=>x.startsWith(s))?1:2};
    found=r.data.sort((a,b)=>rank(a)-rank(b));total=r.total_cards||0;paintFound()}
  catch(e){if(t===sTok){found=[];if($('#sres'))$('#sres').innerHTML=`<p class="bad">${esc(e.message)}</p>`}}}
function paintPrints(name){open(`<h2>${esc(name)}</h2><p class="mut">Scegli l'edizione</p><ul class="list">${prints.map((c,i)=>{const p=prices(c);return row({img:img(c),name:c.set_name},'pick',`data-i="${i}"`,eur(p.nonfoil??p.foil??p.etched),`#${esc(c.collector_number)}, ${esc(RAR[c.rarity]||c.rarity)}, ${esc(c.released_at.slice(0,4))}`)}).join('')}</ul>
  <div class="stack" style="margin-top:12px">${nextP?'<button class="btn" data-act="moreP">Altre edizioni</button>':''}<button class="btn" data-act="close">Torna alla ricerca</button></div>`)}
let pName='';
const optsForm=(c,qty)=>`<div class="two"><label>Quantità<input type="number" inputmode="numeric" name="qty" min="1" max="9999" required value="${qty}"></label>
  <label>Versione<select name="finish">${opts(Object.fromEntries(c.finishes.map(f=>[f,FIN[f]||f])),c.finish)}</select></label>
  <label>Lingua<select name="lang">${opts(LANG,c.lang)}</select></label><label>Condizione<select name="cond">${opts(COND,c.cond)}</select></label></div><label>Raccoglitore<select name="bin">${binOpts(c.bin)}</select></label>`;
const bigImg=c=>c.imgL?`<img class="big" alt="${esc(c.name)}" src="${esc(c.imgL)}">`:'';
const pr=c=>c.finishes.map(f=>`${FIN[f]||f} ${eur(c.prices[f]??null)}`).join(', ');
Object.assign(A,{
  search(){S.addDeck=null;go('search');$('#sq').focus()},
  async prints(el){const c=found[el.dataset.i],t=++sTok;pName=c.printed_name||c.name;
    open(`<h2>${esc(pName)}</h2><p class="mut" id="pload">Carico le edizioni…</p><button class="btn wide" data-act="close">Torna alla ricerca</button>`);
    const oid=c.oracle_id||c.card_faces?.[0]?.oracle_id;
    try{const r=await api('/cards/search?unique=prints&order=released&q='+encodeURIComponent(`oracleid:${oid} game:paper`));if(t!==sTok||!$('#pload'))return;
      prints=r.data;nextP=r.next_page||null;prints.forEach(p=>p.printed_name=c.printed_name);paintPrints(pName)}
    catch(e){if(t===sTok&&$('#pload'))open(`<h2>${esc(pName)}</h2><p class="bad">${esc(e.message)}</p><button class="btn wide" data-act="close">Torna alla ricerca</button>`)}},
  async moreP(el){el.disabled=true;const t=sTok;try{const r=await api(nextP);if(t!==sTok||!dlg.open)return;const y=dlg.scrollTop;r.data.forEach(p=>p.printed_name=prints[0].printed_name);prints.push(...r.data);nextP=r.next_page||null;paintPrints(pName);dlg.scrollTop=y}catch(e){el.disabled=false;toast(e.message)}},
  async pick(el){const p=prints[el.dataset.i],l=load('addPrefs',{lang:'it',cond:'NM'}),c=toCard(p,{bin:F.bin==='all'?'':F.bin,...l});c.finish=c.finishes[0];
    const r=await ask(pName,`${bigImg(c)}<p class="mut">${esc(c.setName)} #${esc(c.cn)}<br>${esc(pr(c))}</p>${optsForm(c,1)}`,'Aggiungi');if(!r)return;
    save('addPrefs',{lang:r.lang,cond:r.cond});
    Object.assign(c,r,{qty:+r.qty});c.key=keyOf(c);
    try{await addCards([c]);navigator.storage?.persist?.()}catch{return toast('Carta non salvata: errore di memoria')}
    toast(`Aggiunta: ${c.qty} × ${pName}`)},
  async card(el){const c=S.cards.get(el.dataset.key);
    const r=await ask(c.pname||c.name,`${bigImg(c)}<p class="mut">${esc(c.name)}, ${esc(c.type)}<br>${esc(c.setName)} #${esc(c.cn)}, ${esc(RAR[c.rarity]||c.rarity)}<br>${esc(pr(c))}</p>${optsForm(c,c.qty)}<button type="button" class="btn del" data-act="delCard" data-key="${esc(c.key)}">Togli dalla collezione</button>`,'Salva');if(!r)return;
    const n={...c,...r,qty:+r.qty};n.key=keyOf(n);const dup=n.key!==c.key&&S.cards.get(n.key);if(dup)n.qty+=dup.qty;
    try{await dbWrite(s=>{s.delete(c.key);s.put(n)})}catch{return toast('Modifica non salvata: errore di memoria')}
    S.cards.delete(c.key);S.cards.set(n.key,n);paintCards()},
  async delCard(el){const k=el.dataset.key,c=S.cards.get(k);if(!await confirmBox('Togliere la carta?',`${c.qty} × ${c.pname||c.name}, ${c.setName}`,'Togli'))return;
    try{await dbWrite(s=>s.delete(k))}catch{return toast('Carta non eliminata')}S.cards.delete(k);paintCards()},
  more(){F.max+=240;paintCards()},

  /* ---------- Prezzi, importazione, esportazione ---------- */
  async upd(el){const ids=[...new Set([...S.cards.values()].map(c=>c.sid))];if(!ids.length)return toast('La collezione è vuota');el.disabled=true;
    const got=new Map();let err;
    try{for(let i=0;i<ids.length;i+=75){el.textContent=`Aggiorno ${i} di ${ids.length}`;const r=await api('/cards/collection',{identifiers:ids.slice(i,i+75).map(id=>({id}))});r.data.forEach(c=>got.set(c.id,prices(c)))}}catch(e){err=e}
    const ch=[...S.cards.values()].filter(c=>got.has(c.sid)).map(c=>({...c,prices:got.get(c.sid)}));
    try{await dbWrite(s=>ch.forEach(c=>s.put(c)));ch.forEach(c=>S.cards.set(c.key,c))}catch(e){err=e}
    el.disabled=false;el.textContent='Aggiorna prezzi';paintCards();toast(err?err.message:'Prezzi aggiornati')},
  exp(){if(!S.cards.size)return toast('La collezione è vuota');const q=v=>`"${String(v??'').replace(/"/g,'""')}"`;
    const rows=[['Quantity','Name','Set code','Set name','Collector number','Foil','Rarity','Language','Condition','Scryfall ID','Price EUR','Binder Name'],...[...S.cards.values()].map(c=>[c.qty,c.name,c.set,c.setName,c.cn,c.finish==='nonfoil'?'normal':c.finish,c.rarity,c.lang,c.cond,c.sid,price(c)??'',S.binders.find(b=>b.id===c.bin)?.name||''])];
    download('collezione-mtg.csv','\ufeff'+rows.map(r=>r.map(q).join(',')).join('\r\n'),'text/csv')},
  async imp(){const r=await ask('Importa carte',`<p class="mut small">Apri un CSV (ManaBox, Moxfield, Archidekt o esportato da qui) oppure incolla un elenco come "4 Lightning Bolt". Le carte si aggiungono a quelle presenti.</p>
    <button type="button" class="btn" data-act="impFile">Apri un file</button><label>Elenco<textarea name="t" rows="7" required></textarea></label>`,'Importa');if(r)importText(r.t)},
  async impFile(){const f=await pickFile('.csv,.txt,text/csv,text/plain');if(f){const t=$('textarea',dlg);if(t)t.value=await f.text()}},
  backup(){download(`grimorio-backup-${new Date().toLocaleDateString('sv')}.json`,JSON.stringify({app:'grimorio',v:2,binders:S.binders,decks:S.decks,players:S.players,games:S.games,cards:[...S.cards.values()]}),'application/json')},
  async restore(){const f=await pickFile('.json,application/json');if(!f)return;let d;try{d=JSON.parse(await f.text())}catch{}
    if(d?.app!=='grimorio'||![d.players,d.games,d.cards].every(Array.isArray)||!d.cards.every(c=>c?.key&&c.prices&&c.finishes&&c.ci))return toast('Questo file non è un backup valido');
    if(!await confirmBox('Ripristinare il backup?',`Contiene ${d.players.length} giocatori, ${d.decks?.length||0} mazzi, ${d.games.length} partite e ${d.cards.length} voci di collezione. Sostituirà tutti i dati attuali.`,'Sostituisci'))return;
    try{await dbWrite(s=>{s.clear();d.cards.forEach(c=>s.put(c))})}catch{return toast('Ripristino non riuscito: dati invariati')}
    S.cards=new Map(d.cards.map(c=>[c.key,c]));S.players=d.players;S.games=d.games;S.binders=Array.isArray(d.binders)?d.binders:[];S.decks=Array.isArray(d.decks)?d.decks:[];S.deck=S.addDeck=null;save('binders',S.binders);saveDecks();save('players',S.players);save('games',S.games);render();toast('Backup ripristinato')}
});

function parseCSV(t,d){const R=[];let r=[],c='',q=false;
  for(let i=0;i<t.length;i++){const x=t[i];
    if(q){if(x==='"'){if(t[i+1]==='"'){c+='"';i++}else q=false}else c+=x}
    else if(x==='"'&&!c)q=true;else if(x===d){r.push(c);c=''}else if(x==='\n'||x==='\r'){if(x==='\r'&&t[i+1]==='\n')i++;r.push(c);R.push(r);r=[];c=''}else c+=x}
  r.push(c);R.push(r);return R.filter(r=>r.some(x=>x.trim()))}
const HEAD={qty:['quantity','count','qty','amount','quantità'],name:['name','card name','card','nome'],set:['set code','edition code','edition','set','set_code'],cn:['collector number','card number','number','collector_number'],
  foil:['foil','printing','finish'],lang:['language','lingua','lang'],cond:['condition','condizione'],bin:['binder name'],sid:['scryfall id','scryfall_id','scryfallid']};
const LN={english:'en',italian:'it',german:'de',french:'fr',spanish:'es',portuguese:'pt',japanese:'ja',korean:'ko',russian:'ru','simplified chinese':'zhs','traditional chinese':'zht','chinese simplified':'zhs','chinese traditional':'zht',zh_cn:'zhs',zh_tw:'zht',jp:'ja'};
const toLang=s=>{s=(s||'').trim().toLowerCase();return LANG[s]?s:LN[s]||'en'};
const toCond=s=>{s=(s||'').trim().toLowerCase().replace(/_/g,' ');if(COND[s.toUpperCase()])return s.toUpperCase();
  return{'m':'NM','mint':'NM','near mint':'NM','excellent':'EX','good (lightly played)':'EX','lightly played':'EX','good':'GD','moderately played':'GD','mp':'GD','light played':'LP','played':'PL','heavily played':'PL','hp':'PL','poor':'PO','damaged':'PO','dmg':'PO','d':'PO'}[s]||'NM'};
function parseImport(t){
  t=t.replace(/^\ufeff/,'').trim();const line=t.split(/\r?\n/)[0],d=['\t',';',','].reduce((a,b)=>line.split(b).length>line.split(a).length?b:a);
  const rows=parseCSV(t,d),h=rows[0].map(x=>x.trim().toLowerCase()),ix={};
  for(const k in HEAD){ix[k]=-1;for(const n of HEAD[k])if(ix[k]<0)ix[k]=h.indexOf(n)}
  if(ix.name>=0||ix.sid>=0)return rows.slice(1).map(r=>{const g=k=>(r[ix[k]]||'').trim(),f=g('foil').toLowerCase();
    return{qty:Math.max(1,parseInt(g('qty'))||1),name:g('name'),set:g('set').toLowerCase(),cn:g('cn'),bin:g('bin'),sid:g('sid').toLowerCase(),lang:toLang(g('lang')),cond:toCond(g('cond')),finish:f.includes('etched')?'etched':['foil','true','yes','1','x'].includes(f)?'foil':'nonfoil'}});
  return t.split(/\r?\n/).map(l=>{const m=l.trim().match(/^(?:(\d+)\s*x?\s+)?(.+?)(?:\s+\((\w+)\)(?:\s+([^\s*]+))?)?(\s+\*[FE]\*)?$/i);
    return m&&{qty:+(m[1]||1)||1,name:m[2],set:(m[3]||'').toLowerCase(),cn:m[4]||'',sid:'',lang:'en',cond:'NM',finish:m[5]?(/E/i.test(m[5])?'etched':'foil'):'nonfoil'}}).filter(x=>x&&!/^(deck|sideboard|commander|mazzo|\/\/.*):?$/i.test(x.name))}
// Associa ogni riga a una carta; restituisce null se la rete non risponde
async function resolveCards(L){
  const hit=new Map(),lc=s=>s.toLowerCase();
  const uuid=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
  // Ogni riga ha più modi per essere identificata, dal più preciso al più generico
  const ways=x=>[uuid.test(x.sid)&&['i'+x.sid,{id:x.sid}],x.set&&x.cn&&[`c${x.set}|${lc(x.cn)}`,{set:x.set,collector_number:x.cn}],x.name&&x.set&&[`s${x.set}|${lc(x.name)}`,{name:x.name,set:x.set}],x.name&&['n'+lc(x.name),{name:x.name}]].filter(Boolean);
  const reg=(c,asked)=>{const ns=[c.name,...(c.card_faces||[]).map(f=>f.name)].map(lc);
    for(const k of['i'+c.id,`c${c.set}|${lc(c.collector_number)}`,...ns.flatMap(n=>['s'+c.set+'|'+n,'n'+n])])if(asked.has(k)&&!hit.has(k))hit.set(k,c)};
  const res=new Map();let err;open(`<h2>Importazione</h2><p id="ip">Preparazione…</p>`);
  const say=m=>{const e=$('#ip');if(e)e.textContent=m};
  try{for(let lv=0;lv<4;lv++){const ask=new Map();for(const x of L)if(!res.has(x)){const w=ways(x)[lv];if(w)ask.set(...w)}
    const E=[...ask];for(let i=0;i<E.length;i+=75){say(`Riconosco le carte: ${res.size} di ${L.length} righe`);const b=E.slice(i,i+75),r=await api('/cards/collection',{identifiers:b.map(e=>e[1])});const keys=new Set(b.map(e=>e[0]));r.data.forEach(c=>reg(c,keys));
      for(const x of L)if(!res.has(x)){const w=ways(x)[lv];if(w&&hit.has(w[0]))res.set(x,hit.get(w[0]))}}}}catch(e){err=e}
  if(err){open(`<h2>Importazione non riuscita</h2><p class="bad">${esc(err.message)}</p><p>Nessuna carta è stata aggiunta.</p><button class="btn pri wide" data-act="close">Chiudi</button>`);return null}
  return res}
function importReport(n,no){open(`<h2>Importazione completata</h2><p>${n} carte aggiunte.</p>${no.length?`<p class="bad">${no.length} righe non riconosciute:</p><ul class="log">${no.map(x=>`<li>${esc(x.name||x.sid)}</li>`).join('')}</ul>`:''}<button class="btn pri wide" data-act="close">Chiudi</button>`)}
async function importText(t){
  const L=parseImport(t).filter(x=>x.name||x.sid);if(!L.length)return toast('Nessuna carta riconosciuta nel testo');
  const res=await resolveCards(L);if(!res)return;
  const cur=F.bin==='all'?'':F.bin,made=[...S.binders],binOf=n=>{if(!n)return cur;let b=made.find(b=>b.name.toLowerCase()===n.toLowerCase());if(!b)made.push(b={id:uid(),name:n.slice(0,40)});return b.id};
  const add=[...res].map(([x,c])=>toCard(c,{bin:binOf(x.bin),qty:x.qty,lang:x.lang,cond:x.cond,finish:(c.finishes||[]).includes(x.finish)?x.finish:c.finishes?.[0]||'nonfoil'}));
  try{await addCards(add)}catch{return open('<h2>Importazione non riuscita</h2><p>Errore di memoria: nessuna carta è stata aggiunta.</p><button class="btn pri wide" data-act="close">Chiudi</button>')}
  S.binders=made;save('binders',made);render();importReport(add.reduce((s,c)=>s+c.qty,0),L.filter(x=>!res.has(x)))}

document.addEventListener('input',e=>{const t=e.target,f=t.dataset?.flt;if(f){F[f]=t.value;F.max=120;paintCards()}
  if(t.dataset?.sf){SF[t.dataset.sf]=t.value;doSearch()}
  if(t.id==='sq'){clearTimeout(sT);lastQ=t.value.trim();sT=setTimeout(doSearch,450)}});
