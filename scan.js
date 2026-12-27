'use strict';
// Scansione: legge nome e codice set dalla fotocamera (Tesseract, sul dispositivo) e cerca il testo su Scryfall
const Scan=(()=>{
  const VND=new URL('vendor/tesseract/',document.baseURI).href;
  const PLANG={EN:'en',IT:'it',DE:'de',FR:'fr',ES:'es',PT:'pt',JP:'ja',JA:'ja',KO:'ko',KR:'ko',RU:'ru',CS:'zhs',CT:'zht'};
  // Variante di ritaglio del nome: [scostamento verticale, inverti il contrasto]
  const VAR=[[0,0],[.025,0],[-.022,0],[0,1],[.025,1]];
  let libP;
  const lib=()=>libP??=new Promise((ok,no)=>{const s=document.createElement('script');s.src=VND+'tesseract.min.js';s.onload=ok;s.onerror=()=>{libP=null;no(Error('lib'))};document.head.append(s)});
  async function worker(){await lib();return Tesseract.createWorker(['eng','ita'],1,{workerPath:VND+'worker.min.js',workerBlobURL:false,corePath:VND+'tesseract-core-simd-lstm.wasm.js',langPath:VND.slice(0,-1),cacheMethod:'none',errorHandler(){}})}

  // Ritaglia, porta in grigio e aumenta il contrasto: testo scuro su fondo chiaro
  function strip(src,x,y,w,h,H,flip){const c=document.createElement('canvas');c.height=H;c.width=Math.round(w*H/h);const k=c.getContext('2d',{willReadFrequently:true});k.imageSmoothingQuality='high';k.drawImage(src,x,y,w,h,0,0,c.width,H);
    const d=k.getImageData(0,0,c.width,H),p=d.data,hist=new Uint32Array(256);for(let i=0;i<p.length;i+=4){const g=(p[i]*77+p[i+1]*150+p[i+2]*29)>>8;p[i]=g;hist[g]++}
    const n=p.length/4,q=f=>{let s=0;for(let i=0;i<256;i++){s+=hist[i];if(s>=n*f)return i}return 255},lo=q(.02),hi=Math.max(lo+20,q(.98)),inv=(q(.5)<100)!==!!flip;
    for(let i=0;i<p.length;i+=4){let g=Math.max(0,Math.min(255,(p[i]-lo)*255/(hi-lo)));if(inv)g=255-g;p[i]=p[i+1]=p[i+2]=g}k.putImageData(d,0,0);return c}

  const norm=s=>s.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g,'').replace(/\s+/g,' ').trim();
  // Quanto bene il nome compare dentro il testo letto (1 = perfetto), ignorando i disturbi ai lati
  function score(name,text){name=norm(name);text=norm(text);if(name.length<3||!text)return 0;let a=Array(text.length+1).fill(0);
    for(let i=1;i<=name.length;i++){const b=[i];for(let j=1;j<=text.length;j++)b[j]=Math.min(a[j]+1,b[j-1]+1,a[j-1]+(name[i-1]===text[j-1]?0:1));a=b}
    // un nome che copre solo un pezzo del testo è sospetto ("Refuse" in "An Offer You Can't Refuse")
    const cov=name.length/Math.max(1,text.split(' ').filter(w=>w.length>2).join(' ').length);
    return 1-Math.min(...a)/name.length-.8*Math.max(0,.9-cov)}
  // Codici set diversi per un solo carattere letto male
  const near=(a,b)=>a.length===b.length&&[...a].filter((x,i)=>x!==b[i]).length===1;
  const names=c=>[...(c.card_faces?.length?c.card_faces.slice(0,1).flatMap(f=>[f.printed_name,f.name]):[]),c.printed_name,c.name].filter(Boolean);
  const best=(l,text)=>l.map(c=>({c,s:Math.max(...names(c).map(n=>score(n,text)))})).sort((a,b)=>b.s-a.s||b.c.name.length-a.c.name.length)[0];
  const words=t=>[...new Set(t.replace(/[^\p{L}' ]/gu,' ').split(/\s+/).map(w=>w.replace(/^'+|'+$/g,'')).filter(w=>w.length>3))].sort((a,b)=>b.length-a.length);

  function parseInfo(t){const up=t.toUpperCase(),m=up.match(/([A-Z0-9]{3,4})\s*[^A-Z0-9\s]{0,3}\s*1?(EN|IT|DE|FR|ES|PT|JP|JA|KO|KR|RU|CS|CT)\b/);
    return{set:m?m[1].toLowerCase():'',lang:m?PLANG[m[2]]:'',nums:(up.match(/\d{2,4}/g)||[]).map(n=>String(+n))}}
  async function read(w,src,r,v){const{x,y,w:W,h:H}=r;
    await w.setParameters({tessedit_pageseg_mode:'7'});
    const name=async([dy,flip])=>(await w.recognize(strip(src,x+W*.06,y+H*(.035+dy),W*.74,H*.075,90,flip))).data;
    let a=await name(VAR[v%VAR.length]);
    if(a.confidence<70){const b=await name(VAR[(v+1)%VAR.length]);if(words(b.text).length&&(b.confidence>a.confidence||!words(a.text).length))a=b}
    await w.setParameters({tessedit_pageseg_mode:'6'});
    const b=(await w.recognize(strip(src,x+W*.02,y+H*.905,W*.4,H*.08,200))).data;
    return{text:a.text.trim(),conf:a.confidence,...parseInfo(b.text)}}

  const q=s=>api('/cards/search?unique=cards&q='+encodeURIComponent(s+' game:paper'));
  const quote=w=>`name:"${w}"`;
  // Dal testo letto alla carta; null se non c'è una corrispondenza convincente
  async function identify(o){const ws=words(o.text).slice(0,4);if(!ws.length)return null;
    if(o.set&&/[a-z]/.test(o.set)){
      // nel set letto basta un pezzo di parola corretto
      const bits=[...new Set(ws.flatMap(w=>[w.slice(0,4),w.slice(-4)]))].map(quote).join(' or ');
      const b=best((await q(`e:${o.set} lang:${o.lang} (${bits})`)).data,o.text);if(b?.s>=.6)return b.c}
    if(o.conf<35)return null;
    const clean=o.text.replace(/[^\p{L}', -]/gu,' ').replace(/\s+/g,' ').trim();
    let en=null;
    if(o.lang!=='it'){const c=await api('/cards/named?fuzzy='+encodeURIComponent(clean));if(c.object==='card')en=best([c],o.text);if(en?.s>=(o.lang?.72:.9))return c}
    for(const g of[ws.slice(0,2),...(ws.length>1?[[ws[0]],[ws[1]]]:[])]){const b=best((await q(`lang:${o.lang||'any'} ${g.map(quote).join(' ')}`)).data,o.text);if(b?.s>=.72)return en?.s>b.s?en.c:b.c}
    return en?.s>=.72?en.c:null}
  async function editions(c,o){const oid=c.oracle_id||c.card_faces?.[0]?.oracle_id,u=x=>'/cards/search?unique=prints&order=released&q='+encodeURIComponent(`oracleid:${oid} game:paper${x}`);
    const r=await api(u(''));let l=r.data;if(r.has_more&&o.set&&!l.some(p=>p.set===o.set))l=[...(await api(u(' e:'+o.set))).data,...l];if(!l.length)l=[c];
    let inSet=l.filter(p=>p.set===o.set);
    if(!inSet.length&&o.set){const n=l.filter(p=>near(p.set,o.set));if(new Set(n.map(p=>p.set)).size===1)inSet=n}
    const pick=inSet.find(p=>o.nums.includes(p.collector_number))||inSet[0]||l[0];
    return{prints:l,pick,sure:inSet.length>0}}

  /* ---------- Schermata ---------- */
  let run=0,W=null,stream=null,hit=null,lastOid='',lastSeen=0,torch=false;
  const el=()=>$('#scan'),say=(t,bad)=>{const s=$('#scanmsg');if(s){s.textContent=t;s.classList.toggle('bad',!!bad)}};
  const target=()=>S.decks.find(d=>d.id===S.addDeck);
  async function start(){
    const id=++run,b=el();hit=null;lastOid='';b.hidden=false;$('#view').inert=$('#nav').inert=true;
    b.innerHTML=`<video playsinline muted autoplay></video><div class="sframe"><i></i></div><div class="stop"><button class="btn" data-act="scanClose">Chiudi</button><button class="btn" data-act="scanTorch" aria-pressed="false" hidden>Luce</button></div><div class="sbot"><p id="scanmsg" role="status">Avvio la fotocamera…</p><div id="scanhit"></div></div>`;
    try{await camera(id)}catch(e){if(id===run)say(e.name==='NotAllowedError'?'Permesso negato: consenti l\'uso della fotocamera nelle impostazioni del browser e riprova.':e.name==='NotFoundError'?'Nessuna fotocamera trovata su questo dispositivo.':'La fotocamera non è disponibile. Chiudi le altre app che la usano e riprova.',true);return}
    if(id!==run)return;
    try{say('Preparo il lettore. La prima volta scarica circa 9 MB…');const w=await worker();if(id!==run)return w.terminate();W=w}
    catch{if(id===run)say('Lettore non disponibile: controlla la connessione e riprova.',true);return}
    say('Allinea la carta al riquadro, con il nome nella fascia in alto');loop(id)}
  async function camera(id){
    if(!navigator.mediaDevices)throw Error('no');
    const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});
    if(id!==run){s.getTracks().forEach(t=>t.stop());return}
    stream?.getTracks().forEach(t=>t.stop());stream=s;const v=$('video',el());v.srcObject=s;await v.play().catch(()=>{});
    torch=false;const t=$('[data-act=scanTorch]',el());t.hidden=!s.getVideoTracks()[0].getCapabilities?.().torch;t.setAttribute('aria-pressed',false)}
  function stop(){run++;stream?.getTracks().forEach(t=>t.stop());stream=null;W?.terminate();W=null;hit=null;const b=el();b.hidden=true;b.innerHTML='';$('#view').inert=$('#nav').inert=false;render()}
  // Dal riquadro sullo schermo ai pixel del video (object-fit: cover)
  function frame(v){const f=$('.sframe',el()).getBoundingClientRect(),b=v.getBoundingClientRect(),k=Math.max(b.width/v.videoWidth,b.height/v.videoHeight);
    return{x:(f.left-b.left-(b.width-v.videoWidth*k)/2)/k,y:(f.top-b.top-(b.height-v.videoHeight*k)/2)/k,w:f.width/k,h:f.height/k}}
  async function loop(id){let v=0,mem=null,tried=new Set();const cv=document.createElement('canvas');
    while(id===run){
      const vid=$('video',el());
      if(hit||document.hidden||!vid?.videoWidth){await wait(200);continue}
      try{
        cv.width=vid.videoWidth;cv.height=vid.videoHeight;cv.getContext('2d').drawImage(vid,0,0);
        const o=await read(W,cv,frame(vid),v++);if(id!==run)return;
        // il codice del set può essere letto in un istante diverso dal nome
        if(o.set)mem={set:o.set,lang:o.lang,nums:o.nums,at:Date.now()};else if(mem&&Date.now()-mem.at<2500)Object.assign(o,{set:mem.set,lang:mem.lang,nums:[...o.nums,...mem.nums]});
        const key=norm(o.text)+o.set;if(!words(o.text).length||(o.conf<35&&!o.set)||tried.has(key)){await wait(60);continue}
        say('Cerco la carta…');const c=await identify(o);if(id!==run)return;
        if(!c){tried.add(key);if(tried.size>200)tried.clear();say('Non la riconosco ancora: avvicina la carta ed evita i riflessi');continue}
        const oid=c.oracle_id||c.name;if(oid===lastOid&&Date.now()-lastSeen<3000){lastSeen=Date.now();say('Carta aggiunta: passa alla prossima');continue}
        const e=await editions(c,o);if(id!==run)return;
        hit={...e,oid,qty:1,pname:c.printed_name||'',lang:o.lang||(c.lang!=='en'&&LANG[c.lang]?c.lang:'')||load('addPrefs',{}).lang||'it'};navigator.vibrate?.(40);panel()
      }catch(e){if(id!==run)return;say(e?.message||'Errore di lettura: riprovo',true);await wait(2000)}
    }}
  function panel(){
    const h=hit,p=h.pick,d=target(),pr=prices(p),fin=p.finishes||['nonfoil'];if(!fin.includes(h.finish))h.finish=fin[0];
    say(h.sure?'Carta ed edizione riconosciute':'Carta riconosciuta: controlla l\'edizione');
    const bin=S.binders.find(b=>b.id===F.bin)?.name;
    $('#scanhit').innerHTML=`<div class="hitc"><img alt="" src="${esc(img(p))}"><div><b>${esc(h.pname||p.name)}</b><small>${d?`Per il mazzo ${esc(d.name)}`:`${esc(LANG[h.lang]||h.lang)}, ${esc(COND[load('addPrefs',{}).cond||'NM'])}${bin?', in '+esc(bin):''}`}, ${eur(pr[h.finish])}</small>
      <select id="hped" aria-label="Edizione">${h.prints.map((x,i)=>`<option value="${i}"${x===p?' selected':''}>${esc(x.set.toUpperCase())} #${esc(x.collector_number)}, ${esc(x.set_name)}</option>`).join('')}</select></div></div>
      <div class="row">${d?'':`<select id="hpfin" aria-label="Versione" class="grow">${opts(Object.fromEntries(fin.map(f=>[f,FIN[f]||f])),h.finish)}</select>`}<button class="btn" data-act="scanQty" data-d="-1" aria-label="Una copia in meno">−</button><output>${h.qty}</output><button class="btn" data-act="scanQty" data-d="1" aria-label="Una copia in più">+</button></div>
      <div class="two"><button class="btn" data-act="scanSkip">Scarta</button><button class="btn pri" data-act="scanAdd">Aggiungi</button></div>`}
  function next(msg){lastOid=hit.oid;lastSeen=Date.now();hit=null;$('#scanhit').innerHTML='';say(msg)}
  Object.assign(A,{
    scan(e){if(e.dataset.from==='cards')S.addDeck=null;start()},
    scanClose:stop,
    async scanTorch(e){try{await stream.getVideoTracks()[0].applyConstraints({advanced:[{torch:!torch}]});torch=!torch;e.setAttribute('aria-pressed',torch)}catch{toast('Luce non disponibile')}},
    scanQty(e){hit.qty=Math.max(1,Math.min(99,hit.qty+ +e.dataset.d));$('#scanhit output').textContent=hit.qty},
    scanSkip(){next('Allinea la prossima carta al riquadro');lastOid=''},
    async scanAdd(e){e.disabled=true;const h=hit,d=target(),nm=h.pname||h.pick.name;
      try{if(d){putDeck(d,toDeckCard(h.pick,{pname:h.pname,qty:h.qty}));saveDecks()}
        else{await addCards([toCard({...h.pick,printed_name:h.pname},{qty:h.qty,finish:h.finish,lang:h.lang,cond:load('addPrefs',{}).cond||'NM',bin:F.bin==='all'?'':F.bin})]);navigator.storage?.persist?.()}}
      catch{e.disabled=false;return toast('Carta non salvata: errore di memoria')}
      if(hit===h)next(`Aggiunta: ${h.qty} × ${nm}. Passa alla prossima`)}
  });
  document.addEventListener('change',e=>{if(!hit)return;if(e.target.id==='hped'){hit.pick=hit.prints[e.target.value];hit.sure=true;panel()}if(e.target.id==='hpfin'){hit.finish=e.target.value;panel()}});
  // Al ritorno in primo piano alcuni telefoni hanno spento la fotocamera
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!el().hidden&&stream&&stream.getVideoTracks()[0].readyState==='ended')camera(run).catch(()=>say('Fotocamera interrotta: chiudi e riapri la scansione',true))});
  return{worker,read,identify,editions}
})();
