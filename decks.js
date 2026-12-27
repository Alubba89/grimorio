'use strict';
const DFMT={commander:'Commander',standard:'Standard',pioneer:'Pioneer',modern:'Modern',legacy:'Legacy',vintage:'Vintage',pauper:'Pauper',altro:'Altro'};
const BOARD={cmd:'Comandante',main:'Mazzo',side:'Sideboard'};
const TYPES=[['Land','Terre'],['Creature','Creature'],['Planeswalker','Planeswalker'],['Battle','Battaglie'],['Instant','Istantanei'],['Sorcery','Stregonerie'],['Artifact','Artefatti'],['Enchantment','Incantesimi']];
const typeOf=c=>TYPES.find(t=>c.type.split(' // ')[0].includes(t[0]))?.[1]||'Altro';
const saveDecks=()=>save('decks',S.decks);
const getDeck=()=>S.decks.find(d=>d.id===S.deck);
const sum=(l,f)=>l.reduce((s,c)=>s+f(c),0);
const pips=m=>(m||'').split(' // ')[0].replace(/\{([^}]+)\}/g,(_,s)=>`<i class="pip" style="${'WUBRG'.includes(s)?colorVars(s):''}">${esc(s.replace('/',''))}</i>`);
function toDeckCard(c,o){const p=prices(c),f=c.card_faces?.[0]||{};return{sid:c.id,name:c.name,pname:'',type:c.type_line||f.type_line||'',cmc:c.cmc||0,mana:c.mana_cost||f.mana_cost||'',ci:c.color_identity||[],
  img:img(c),imgL:img(c,'normal'),art:img(c,'art_crop'),eur:p.nonfoil??p.foil??p.etched,legal:Object.fromEntries(Object.keys(DFMT).filter(k=>k!=='altro').map(k=>[k,c.legalities?.[k]])),
  any:/deck can have/i.test(c.oracle_text||'')||/^Basic/.test(c.type_line||''),qty:1,board:'main',...o}}
function putDeck(d,c){const e=d.cards.find(x=>x.name===c.name&&x.board===c.board);if(e)e.qty+=c.qty;else d.cards.push(c)}
function ownedMap(){const m=new Map();for(const c of S.cards.values())m.set(c.name,(m.get(c.name)||0)+c.qty);return m}
// Copie mancanti, contando insieme mazzo e sideboard
function missing(d){const own=ownedMap(),need=new Map();for(const c of d.cards){const n=need.get(c.name);n?n.qty+=c.qty:need.set(c.name,{...c})}
  return[...need.values()].map(c=>({...c,qty:c.qty-(own.get(c.name)||0)})).filter(c=>c.qty>0)}
function problems(d){
  const o=[],f=d.format,main=sum(d.cards.filter(c=>c.board!=='side'),c=>c.qty),side=sum(d.cards.filter(c=>c.board==='side'),c=>c.qty),cmd=d.cards.filter(c=>c.board==='cmd');
  if(f==='altro')return o;
  if(f==='commander'){if(main!==100)o.push(`Servono 100 carte, ora sono ${main}`);if(!cmd.length)o.push('Manca il comandante: tocca una carta per sceglierlo');
    else{const id=new Set(cmd.flatMap(c=>c.ci)),bad=d.cards.filter(c=>c.board==='main'&&c.ci.some(x=>!id.has(x)));if(bad.length)o.push('Fuori dai colori del comandante: '+bad.map(c=>c.name).join(', '))}}
  else{if(main<60)o.push(`Servono almeno 60 carte, ora sono ${main}`);if(side>15)o.push(`Sideboard oltre le 15 carte (${side})`)}
  const n=new Map();for(const c of d.cards)n.set(c.name,(n.get(c.name)||0)+c.qty);
  const seen=new Set(),many=[],ill=[];for(const c of d.cards){if(seen.has(c.name))continue;seen.add(c.name);const l=c.legal[f];
    if(l&&l!=='legal'&&l!=='restricted')ill.push(c.name);if(!c.any&&n.get(c.name)>(f==='commander'||l==='restricted'?1:4))many.push(c.name)}
  if(ill.length)o.push(`Non legali in ${DFMT[f]}: ${ill.join(', ')}`);if(many.length)o.push('Troppe copie: '+many.join(', '));return o}

function viewDecks(){
  const d=getDeck();if(d)return viewDeck(d);
  return `<div class="row head"><h1 class="grow">Mazzi</h1><button class="btn" data-act="impDeck">Importa</button></div>
  ${S.decks.length?`<div class="decks">${S.decks.map(d=>{const c=d.cards.find(c=>c.board==='cmd')||d.cards.find(c=>typeOf(c)!=='Terre')||d.cards[0];
    return `<button class="deck" data-act="openDeck" data-id="${esc(d.id)}">${c?.art?`<img alt="" loading="lazy" src="${esc(c.art)}">`:''}<span><b>${esc(d.name)}</b><small>${esc(DFMT[d.format])}, ${sum(d.cards,c=>c.qty)} carte, ${eur(sum(d.cards,c=>(c.eur||0)*c.qty))}</small></span></button>`}).join('')}</div>`:'<p class="mut">Crea un mazzo e aggiungi le carte, oppure importa un elenco. Vedrai subito quali carte possiedi già.</p>'}
  <button class="btn pri fab" data-act="newDeck">Nuovo mazzo</button>`}
function viewDeck(d){
  const own=ownedMap(),tot=sum(d.cards,c=>c.qty),mis=missing(d),mq=sum(mis,c=>c.qty),pb=problems(d),g=new Map();
  const add=(k,c)=>g.has(k)?g.get(k).push(c):g.set(k,[c]);
  for(const c of d.cards)add(c.board==='cmd'?'Comandante':c.board==='side'?'Sideboard':typeOf(c),c);
  const order=['Comandante','Creature','Planeswalker','Battaglie','Istantanei','Stregonerie','Artefatti','Incantesimi','Altro','Terre','Sideboard'];
  const cv=Array(8).fill(0);for(const c of d.cards)if(c.board!=='side'&&typeOf(c)!=='Terre')cv[Math.min(7,Math.floor(c.cmc))]+=c.qty;const mx=Math.max(1,...cv);
  return `<button class="btn back" data-act="closeDeck">← Mazzi</button><div class="row head"><div class="grow"><h1>${esc(d.name)}</h1><span class="mut">${esc(DFMT[d.format])}</span></div><button class="btn" data-act="deckMenu">Opzioni</button></div>
  <div class="stats"><div><b>${tot}</b><span class="mut">carte</span></div><div><b>${tot-mq}</b><span class="mut">possedute</span></div><div><b>${eur(sum(d.cards,c=>(c.eur||0)*c.qty))}</b><span class="mut">valore</span></div></div>
  ${tot?`${pb.length?`<ul class="warn">${pb.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}
  ${mq?`<button class="btn wide" data-act="missing">Ti mancano ${mq} carte (${eur(sum(mis,c=>(c.eur||0)*c.qty))})</button>`:''}
  <h2>Curva di mana</h2><div class="curve">${cv.map((n,i)=>`<div><span>${n||''}</span><i style="height:${n/mx*72}px"></i><small>${i===7?'7+':i}</small></div>`).join('')}</div>`:'<p class="mut">Il mazzo è vuoto.</p>'}
  ${order.filter(k=>g.has(k)).map(k=>{const l=g.get(k).sort((a,b)=>a.cmc-b.cmc||a.name.localeCompare(b.name));
    return `<h2>${k} (${sum(l,c=>c.qty)})</h2><ul class="list">${l.map(c=>`<li><button class="drow" data-act="deckCard" data-ix="${d.cards.indexOf(c)}"><b class="num">${c.qty}</b><span>${esc(c.pname||c.name)}${(own.get(c.name)||0)<c.qty?`<small class="bad">Ne hai ${own.get(c.name)||0}</small>`:''}</span><span class="pips">${pips(c.mana)}</span></button></li>`).join('')}</ul>`}).join('')}
  <button class="btn pri fab" data-act="deckSearch">Aggiungi carte</button>`}

const deckForm=d=>`<label>Nome<input name="name" required maxlength="50" value="${esc(d.name)}"></label><label>Formato<select name="format">${opts(DFMT,d.format)}</select></label>`;
Object.assign(A,{
  async newDeck(){const r=await ask('Nuovo mazzo',deckForm({name:'',format:'commander'}),'Crea');if(!r?.name.trim())return;
    const d={id:uid(),name:r.name.trim(),format:r.format,cards:[]};S.decks.unshift(d);saveDecks();S.deck=d.id;render()},
  openDeck(el){S.deck=el.dataset.id;render();scrollTo(0,0)},
  closeDeck(){S.deck=null;render();scrollTo(0,0)},
  deckSearch(){S.addDeck=S.deck;go('search');$('#sq').focus()},
  deckDone(){S.deck=S.addDeck;S.addDeck=null;go('decks')},
  deckMenu(){open(`<h2>${esc(getDeck().name)}</h2><div class="stack"><button class="btn" data-act="editDeck">Modifica nome e formato</button><button class="btn" data-act="deckPrices">Aggiorna prezzi</button><button class="btn" data-act="expDeck">Esporta elenco</button><button class="btn del" data-act="delDeck">Elimina mazzo</button><button class="btn pri" data-act="close">Chiudi</button></div>`)},
  async editDeck(){const d=getDeck(),r=await ask('Modifica mazzo',deckForm(d),'Salva');if(!r?.name.trim())return;d.name=r.name.trim();d.format=r.format;saveDecks();render()},
  async delDeck(){const d=getDeck();if(!await confirmBox(`Eliminare ${d.name}?`,'Le carte della collezione non vengono toccate.','Elimina'))return;S.decks=S.decks.filter(x=>x!==d);S.deck=null;saveDecks();render()},
  expDeck(){const d=getDeck(),t=b=>d.cards.filter(c=>c.board===b).map(c=>`${c.qty} ${c.name}`).join('\r\n');
    download(d.name.replace(/[\\/:*?"<>|]/g,'_')+'.txt',[['cmd','Commander'],['main','Deck'],['side','Sideboard']].filter(([b])=>t(b)).map(([b,n])=>n+'\r\n'+t(b)).join('\r\n\r\n'),'text/plain')},
  async deckPrices(el){const d=getDeck(),ids=[...new Set(d.cards.map(c=>c.sid))],got=new Map();el.disabled=true;el.textContent='Aggiorno i prezzi…';
    try{for(let i=0;i<ids.length;i+=75)(await api('/cards/collection',{identifiers:ids.slice(i,i+75).map(id=>({id}))})).data.forEach(c=>got.set(c.id,c));
      for(const c of d.cards){const x=got.get(c.sid);if(x){const n=toDeckCard(x);c.eur=n.eur;c.legal=n.legal}}saveDecks();close();render();toast('Prezzi aggiornati')}catch(e){el.disabled=false;el.textContent='Aggiorna prezzi';toast(e.message)}},
  missing(){const l=missing(getDeck());open(`<h2>Carte mancanti</h2><ul class="list">${l.map(c=>`<li><b class="num">${c.qty}</b><span class="grow">${esc(c.pname||c.name)}</span><span class="num">${eur(c.eur)}</span></li>`).join('')}</ul><button class="btn pri wide" style="margin-top:12px" data-act="close">Chiudi</button>`)},
  async deckCard(el){const d=getDeck(),c=d.cards[el.dataset.ix];
    const r=await ask(c.pname||c.name,`${bigImg(c)}<p class="mut">${esc(c.name)}, ${esc(c.type)}<br>Ne possiedi ${ownedMap().get(c.name)||0}, prezzo ${eur(c.eur)}</p><div class="two"><label>Quantità<input type="number" inputmode="numeric" name="qty" min="0" max="999" required value="${c.qty}"></label><label>Posizione<select name="board">${opts(BOARD,c.board)}</select></label></div><p class="mut small">Con quantità 0 la carta viene tolta dal mazzo.</p>`,'Salva');if(!r)return;
    d.cards=d.cards.filter(x=>x!==c);if(+r.qty)putDeck(d,{...c,qty:+r.qty,board:r.board});saveDecks();render()},
  async toDeck(el){const c=found[el.dataset.i],d=S.decks.find(d=>d.id===S.addDeck);if(!c||!d)return;
    const have=d.cards.find(x=>x.name===c.name&&x.board==='main');
    if(have)have.qty++;
    else{try{const oid=c.oracle_id||c.card_faces?.[0]?.oracle_id,r=await api('/cards/collection',{identifiers:[{oracle_id:oid}]});putDeck(d,toDeckCard(r.data[0]||c,{pname:c.printed_name||''}))}catch(e){return toast(e.message)}}
    saveDecks();const n=sum(d.cards.filter(x=>x.name===c.name),x=>x.qty);toast(`${c.printed_name||c.name}: ${n} nel mazzo`);
    const b=$('#deckbar b');if(b&&S.addDeck===d.id)b.textContent=`${d.name}, ${sum(d.cards,c=>c.qty)} carte`},
  async impDeck(){const r=await ask('Importa mazzo',`${deckForm({name:'',format:'commander'})}<button type="button" class="btn" data-act="impFile">Apri un file</button><label>Elenco<textarea name="t" rows="7" required placeholder="Commander&#10;1 Atraxa, Praetors' Voice&#10;&#10;Deck&#10;1 Sol Ring"></textarea></label>`,'Importa');if(!r?.name.trim())return;
    let b='main';const parts={cmd:[],main:[],side:[]};
    for(const l of r.t.split(/\r?\n/)){const h=l.trim().toLowerCase().replace(/:$/,'');const s={commander:'cmd',comandante:'cmd',deck:'main',mazzo:'main',mainboard:'main',sideboard:'side'}[h];if(s)b=s;else if(l.trim())parts[b].push(l)}
    const L=Object.entries(parts).flatMap(([b,l])=>l.length?parseImport(l.join('\n')).map(x=>({...x,board:b})):[]).filter(x=>x.name||x.sid);if(!L.length)return toast('Nessuna carta riconosciuta nel testo');
    const res=await resolveCards(L);if(!res)return;
    const d={id:uid(),name:r.name.trim(),format:r.format,cards:[]};for(const x of L)if(res.has(x))putDeck(d,toDeckCard(res.get(x),{qty:x.qty,board:x.board}));
    if(!d.cards.length)return importReport(0,L);
    S.decks.unshift(d);saveDecks();S.deck=d.id;render();importReport(sum(d.cards,c=>c.qty),L.filter(x=>!res.has(x)))}
});
