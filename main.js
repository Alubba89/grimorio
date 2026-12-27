'use strict';
function render(){
  $('#view').innerHTML={game:viewGame,players:viewPlayers,cards:viewCards,search:viewSearch,decks:viewDecks}[S.tab]();
  document.querySelectorAll('#nav button').forEach(b=>b.dataset.tab===S.tab?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
  if(S.tab==='cards')paintCards();if(S.tab==='search')paintFound()}
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(el&&!el.disabled)A[el.dataset.act]?.(el)});
document.addEventListener('change',e=>{const k=e.target.dataset?.chg;if(k)CHG[k](e.target)});
render();
dbAll().then(l=>{l.forEach(c=>S.cards.set(c.key,c));if(S.tab==='decks')render();paintCards()}).catch(()=>toast('Impossibile leggere la collezione da questo browser'));
if(S.game)showBoard();
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
