/* FareMatrix — interactive offline CC100 demonstration.
   Road graph supports locally stored OSM ways; bundled connectors are illustrative only.
   Local vector map; no geolocation or external tiles.
*/
(() => {
  'use strict';
  const $ = (sel) => document.querySelector(sel);
  const NS = 'http://www.w3.org/2000/svg';
  const MAP = {w:1100,h:780,west:120.43,east:121.56,south:13.50,north:14.29};
  let roadGraph=null, usingOSM=false;
  const modes = [
    {id:'jeepney',name:'Jeepney',icon:'🚐'},
    {id:'modern',name:'Modern jeepney / e-jeep',icon:'🚌'},
    {id:'bus',name:'Ordinary bus',icon:'🚍'},
    {id:'ebus',name:'Electric bus (local quote)',icon:'🚌'},
    {id:'tricycle',name:'Tricycle',icon:'🛺'},
    {id:'motorcycle',name:'Motorcycle',icon:'🏍️'},
    {id:'walk',name:'Walk / transfer on foot',icon:'🚶'}
  ];
  const publishedSource='https://www.philstar.com/headlines/2026/09/27/2559277/jeepney-fares-p14-starting-sept-28-buses-taxis-tnvs-also-hike-rates';
  const defaultRates = {
    jeepney:{base:14,covered:4,perKm:2,date:'2026-09-28',source:publishedSource},
    modern:{base:17,covered:4,perKm:2.40,date:'2026-09-28',source:publishedSource},
    bus:{base:12,covered:5,perKm:2.20,date:'2026-09-28',source:publishedSource}
  };
  const initialHistory = Object.entries(defaultRates).flatMap(([mode,r])=>[
    {id:'old-'+mode,mode,date:'2026-09-27',amount:{jeepney:13,modern:15,bus:11}[mode],note:'Previous minimum as reported in September 2026 fare adjustment',seed:true},
    {id:'new-'+mode,mode,date:r.date,amount:r.base,note:'Published minimum effective Sept 28, 2026',seed:true}
  ]);
  let transfers=[], rideModes=['jeepney'], quotes=[''], quoteNotes=[''];
  let automaticStops=true, routeNotFound=false;
  const colors=['#4ce1b1','#a5a4ff','#ffc270','#60c6ff','#e7a0d0','#d4e38b','#ffa79d','#83e0d7'];
  const load = (key,fallback) => {try{const raw=localStorage.getItem('fm_'+key);return raw?JSON.parse(raw):fallback;}catch{return fallback;}};
  const save = (key,value) => {try{localStorage.setItem('fm_'+key,JSON.stringify(value));return true;}catch{setTimeout(()=>showToast('Browser storage unavailable. Changes last only for this session.'),0);return false;}};
  const rawRates=load('v3rates',null), rawHistory=load('v3history',null);
  let rates=Object.fromEntries(Object.keys(defaultRates).map(k=>[k,validRate(rawRates?.[k],true)?rawRates[k]:structuredClone(defaultRates[k])]));
  let history=Array.isArray(rawHistory)?rawHistory.filter(h=>h&&modes.some(m=>m.id===h.mode)&&typeof h.id==='string'&&validDate(h.date)&&Number.isFinite(h.amount)&&h.amount>=0&&h.amount<=50000):structuredClone(initialHistory);

  let lastResult = null;
  let selectedField = 'origin';
  let allPlaces = [];
  let allLabels = false;
  let mapView = {x:0,y:0,w:MAP.w,h:MAP.h};
  let pointerInfo = null;
  const svg = $('#batangasMap');

  function showToast(message) {const e=$('#toast');e.textContent=message;e.classList.add('show');clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>e.classList.remove('show'),3500);}
  function setError(message) {const el=$('#formError');el.hidden=!message;el.textContent=message||'';}
  function el(tag,attributes={},txt){const item=document.createElementNS(NS,tag);Object.entries(attributes).forEach(([k,v])=>item.setAttribute(k,String(v)));if(txt!==undefined)item.textContent=txt;return item;}
  function coordX(lon){return (lon-MAP.west)/(MAP.east-MAP.west)*MAP.w;}
  function coordY(lat){return (MAP.north-lat)/(MAP.north-MAP.south)*MAP.h;}
  function distKm(a,b){const r=Math.PI/180;const dLat=(b.lat-a.lat)*r;const dLon=(b.lon-a.lon)*r;const x=Math.sin(dLat/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dLon/2)**2;return 6371*2*Math.atan2(Math.sqrt(x),Math.sqrt(1-x));}
  function peso(n){return '₱'+n.toLocaleString('en-PH',{minimumFractionDigits:2,maximumFractionDigits:2});}
  function getRate(id){const r=rates[id]||defaultRates[id];return {base:Number(r.base)||0,covered:Number(r.covered)||0,perKm:Number(r.perKm)||0};}
  function formula(km,id){const r=getRate(id);return r.base+Math.max(0,km-r.covered)*r.perKm;}

  // Route engine. OSM import preserves actual node topology and one-way directions.
  // When generated roads are absent, the app uses visibly labeled town-to-town sketches.
  function buildGraph(source){
    const nodes=(source.nodes||[]).map(x=>({lon:Number(x[0]),lat:Number(x[1])}));
    const map=new Map();
    const adj=[];
    const key=p=>`${p[0].toFixed(6)},${p[1].toFixed(6)}`;
    function ensure(coord){const k=key(coord);let idx=map.get(k);if(idx===undefined){idx=nodes.length;nodes.push({lon:coord[0],lat:coord[1]});map.set(k,idx);}return idx;}
    for(let i=0;i<nodes.length;i++)map.set(key([nodes[i].lon,nodes[i].lat]),i);
    const ways=[];
    for(const way of (source.ways||[])){
      let seq=way.n||null;
      if(!seq)seq=(way.nodes||[]).map(ensure);
      seq=seq.filter(x=>Number.isInteger(x)&&x>=0&&x<nodes.length);
      if(seq.length<2)continue;
      ways.push({n:seq,kind:way.kind||'road',name:way.name||'',oneway:way.oneway||0});
    }
    for(let i=0;i<nodes.length;i++)adj.push([]);
    for(const way of ways){for(let i=1;i<way.n.length;i++){
      const a=way.n[i-1],b=way.n[i];if(a===b)continue;
      const km=distKm(nodes[a],nodes[b]);if((source.source!=='demo'&&km>20)||km<.00001||!Number.isFinite(km))continue;
      if(way.oneway!==-1)adj[a].push([b,km]);
      if(way.oneway!==1)adj[b].push([a,km]);
    }}
    return {nodes,adj,ways,source:source.source||'demo'};
  }
  function nearestNode(pos,maxKm=2.5){
    let best={i:-1,km:Infinity};
    for(let i=0;i<roadGraph.nodes.length;i++){
      const n=roadGraph.nodes[i];if(Math.abs(n.lat-pos.lat)>maxKm/110+.002||Math.abs(n.lon-pos.lon)>maxKm/105+.002)continue;
      const km=distKm(n,pos);if(km<best.km)best={i,km};
    }
    return best.km<=maxKm?best:null;
  }
  class MinHeap{
    constructor(){this.h=[];}
    push(v){const h=this.h;h.push(v);let i=h.length-1;while(i){let p=(i-1)>>1;if(h[p][0]<=v[0])break;h[i]=h[p];i=p;}h[i]=v;}
    pop(){const h=this.h;if(!h.length)return null;const out=h[0],end=h.pop();if(h.length){let i=0;while(2*i+1<h.length){let c=2*i+1;if(c+1<h.length&&h[c+1][0]<h[c][0])c++;if(h[c][0]>=end[0])break;h[i]=h[c];i=c;}h[i]=end;}return out;}
  }
  function computeRoadRoute(a,b){
    if(!roadGraph)return {error:'No road graph is loaded.'};
    if(a.island||b.island)return {error:'Tingloy requires sea transport. This road-only router cannot calculate a ferry route.'};
    const start=nearestNode(a,usingOSM?2.0:4.0),end=nearestNode(b,usingOSM?2.0:4.0);
    if(!start||!end)return {error:'No connected road point found near one of your locations. Select another stop.'};
    const n=roadGraph.nodes.length;
    const dis=new Float64Array(n);dis.fill(Infinity);
    const prev=new Int32Array(n);prev.fill(-1);
    const heap=new MinHeap();dis[start.i]=0;heap.push([0,start.i]);
    while(heap.h.length){const [d,i]=heap.pop();if(d>dis[i]+1e-8)continue;if(i===end.i)break;for(const [j,w] of roadGraph.adj[i]){const nd=d+w;if(nd<dis[j]){dis[j]=nd;prev[j]=i;heap.push([nd,j]);}}}
    if(!Number.isFinite(dis[end.i]))return {error:'No drivable road connection was found. The locations may lie on disconnected roads or require a ferry.'};
    const ids=[];for(let i=end.i;i>=0;i=prev[i]){ids.push(i);if(i===start.i)break;if(ids.length>n)break;}
    ids.reverse();if(ids[0]!==start.i)return {error:'Road graph route reconstruction failed.'};
    return {km:dis[end.i],path:ids.map(i=>roadGraph.nodes[i]),startGap:start.km,endGap:end.km,source:usingOSM?'OSM':'demo'};
  }
  function renderRoads(){
    const layer=$('#roadLayer');layer.replaceChildren();if(!roadGraph)return;
    const grouped={major:'',minor:''};
    let rendered=0;
    for(const way of roadGraph.ways){
      if(usingOSM && rendered>25000)break;
      const major=['motorway','trunk','primary','secondary','tertiary'].includes(way.kind);
      const coords=way.n.map(i=>roadGraph.nodes[i]).filter(Boolean);
      if(coords.length<2)continue;
      if(coords.every(p=>p.lat<MAP.south||p.lat>MAP.north||p.lon<MAP.west||p.lon>MAP.east))continue;
      const path=coords.map((p,i)=>(i?'L':'M')+coordX(p.lon).toFixed(1)+' '+coordY(p.lat).toFixed(1)).join(' ');
      grouped[major?'major':'minor']+=path+' ';rendered++;
    }
    layer.append(el('path',{d:grouped.minor,fill:'none',stroke:'#a2b7ad','stroke-width':usingOSM?1.1:2.5,'stroke-opacity':usingOSM?.48:.65,'stroke-linecap':'round'}));
    layer.append(el('path',{d:grouped.major,fill:'none',stroke:usingOSM?'#fffbeb':'#c0b68b','stroke-width':usingOSM?2.2:2.5,'stroke-opacity':.93,'stroke-linecap':'round'}));
  }
  function showGraphStatus(){
    const n=roadGraph.nodes.length,w=roadGraph.ways.length;
    $('#mapSourcePill').textContent=usingOSM?(roadGraph.source==='user-geojson'?'Locally imported GeoJSON':'Locally stored OSM roads'):'Sample route map';
    $('#mapFootText').textContent=usingOSM?'Road geometry derived from your local OSM data. Distance does not establish a licensed public transport route.':'Approximate links joining town centers, not an actual street network. Distances are approximate.';
  }
  function setupGraph(){
    const raw=window.FM_REAL_ROADS?.ways?.length?window.FM_REAL_ROADS:window.FM_DEMO_ROADS;
    usingOSM=raw===window.FM_REAL_ROADS;
    roadGraph=buildGraph(raw);
    renderRoads();showGraphStatus();
  }
  function routeDrawing(route,a,b){
    const layer=$('#routeLayer');layer.replaceChildren();
    const path=route.path.map((p,i)=>(i?'L':'M')+coordX(p.lon).toFixed(2)+' '+coordY(p.lat).toFixed(2)).join(' ');
    layer.append(el('path',{d:path,fill:'none',stroke:'#fff','stroke-width':usingOSM?9:10,'stroke-linejoin':'round','stroke-linecap':'round'}));
    layer.append(el('path',{d:path,fill:'none',stroke:usingOSM?'#02a478':'#e68c48','stroke-width':usingOSM?5:5,'stroke-linejoin':'round','stroke-linecap':'round'}));
    if(usingOSM){for(const [p,q] of [[a,route.path[0]],[b,route.path[route.path.length-1]]]){
      if(distKm(p,q)>.05)layer.append(el('line',{x1:coordX(p.lon),y1:coordY(p.lat),x2:coordX(q.lon),y2:coordY(q.lat),stroke:'#64748b','stroke-width':2.5,'stroke-dasharray':'5 5'}));
    }}
    const mid=route.path[Math.floor(route.path.length/2)];const x=coordX(mid.lon),y=coordY(mid.lat);
    layer.append(el('rect',{x:x-52,y:y-31,width:104,height:26,rx:13,fill:'#fff',stroke:usingOSM?'#2d9a84':'#dca878'}));
    layer.append(el('text',{x,y:y-13,'text-anchor':'middle','font-size':13,fill:usingOSM?'#175e56':'#a15830','font-weight':'bold'},route.km.toFixed(1)+' km'));
  }

  // Locally downloaded image (if installed) takes priority and works from file://.
  function rebuildPlaces(){allPlaces=[...window.FM_PLACES.map((x,i)=>({...x,id:'town-'+i}))];}
  function options(select,previous){select.replaceChildren();select.add(new Option('Select '+(select.id==='origin'?'origin':'destination'),''));const cities=allPlaces.filter(x=>x.type==='city');const municipalities=allPlaces.filter(x=>x.type==='municipality');const custom=allPlaces.filter(x=>x.type==='custom');const terminals=allPlaces.filter(x=>x.type==='terminal');for(const [label,items] of [['Cities',cities],['Municipalities',municipalities],['Transfer terminals',terminals],['Saved local stops',custom]]){if(!items.length)continue;let g=document.createElement('optgroup');g.label=label;for(const p of items.sort((a,b)=>a.name.localeCompare(b.name)))g.append(new Option(p.name,p.id));select.append(g);}if(previous&&allPlaces.some(p=>p.id===previous))select.value=previous;}
  function populateSelectors(){const orig=$('#origin').value||'town-29';const dest=$('#destination').value||'town-13';options($('#origin'),orig);options($('#destination'),dest);renderRideEditor();}
  function getPlace(id){return allPlaces.find(x=>x.id===id)||null;}
  function renderPins(){const layer=$('#townLayer');layer.replaceChildren();for(const p of allPlaces){const x=coordX(p.lon),y=coordY(p.lat);const g=el('g',{class:'town-group','data-id':p.id,'aria-label':p.name+' town marker',tabindex:'0',role:'button'});const selectedIndex=rideStops().indexOf(p.id);const selected=selectedIndex>=0;const fill=selected?'#da8246':p.type==='custom'?'#536a9b':'#147d70';g.append(el('circle',{cx:x,cy:y,r:14,fill:'transparent',class:'hit-area'}));g.append(el('circle',{cx:x,cy:y,r:selected?12:6.1,fill:selected?'#10202c':'#fff',stroke:selected?colorAt(selectedIndex):fill,'stroke-width':selected?3:2.2,class:'town-dot'}));if(selected)g.append(el('text',{x,y:y+4,'text-anchor':'middle','font-size':11,'font-weight':'bold',fill:'#fff','pointer-events':'none'},selectedIndex===0?'S':selectedIndex===rideStops().length-1?'E':String(selectedIndex)));else g.append(el('circle',{cx:x,cy:y,r:2.5,fill:fill}));const major=['Batangas City','Lipa City','Tanauan City','Santo Tomas City','Nasugbu','Balayan','Calaca City','San Juan','Rosario','Talisay','Taal','Lemery','Mabini','Lobo','Tingloy','Calatagan'];const label=el('text',{x:x+11,y:y-8,'font-size':selected||major.includes(p.name)?14:11,class:'town-label '+(selected||major.includes(p.name)?'major':'')},p.name);g.append(label);g.append(el('title',{},p.name+(p.type==='custom'?' · saved stop':' · town center')));g.addEventListener('click',()=>pickOnMap(p.id));g.addEventListener('keydown',(e)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pickOnMap(p.id);}});layer.append(g);}svg.classList.toggle('show-all',allLabels);}
  function invalidateEstimate(){confirmed=false;$('#alternatives').hidden=true;$('#quickAmount').textContent='—';$('#quickMeta').textContent='Choose two locations';lastResult=null;updateTripControls();$('#routeLayer').replaceChildren();$('#resultFrom').textContent='Selection changed';$('#resultTo').textContent='Calculate to update';$('#distanceResult').textContent='— km';$('#fareCards').innerHTML='<div class="empty-result">Calculate your journey to see each ride.</div>';$('#journeyTotal').textContent='';$('#routeContext').textContent='Review your rides.';renderRideEditor();renderPins();}
  function pickOnMap(id){if(selectedField==='origin'){$('#origin').value=id;quotes[0]=quoteNotes[0]='';selectedField='destination';$('#mapHint').textContent='Origin selected. Now click a destination marker.';}else{$('#destination').value=id;quotes[rideModes.length-1]=quoteNotes[rideModes.length-1]='';selectedField='origin';$('#mapHint').textContent='Destination selected. Click “Calculate full journey”.';}endpointsChanged();showToast((getPlace(id)?.name||'Location')+' selected');}
  function applyView(){svg.setAttribute('viewBox',[mapView.x,mapView.y,mapView.w,mapView.h].map(v=>v.toFixed(1)).join(' '));}
  function clampView(){const w=mapView.w,h=mapView.h;mapView.x=Math.max(0,Math.min(MAP.w-w,mapView.x));mapView.y=Math.max(0,Math.min(MAP.h-h,mapView.y));}
  function zoom(factor){const cx=mapView.x+mapView.w/2,cy=mapView.y+mapView.h/2;const nw=Math.max(190,Math.min(MAP.w,mapView.w*factor)),nh=nw*MAP.h/MAP.w;mapView={x:cx-nw/2,y:cy-nh/2,w:nw,h:nh};clampView();applyView();}
  function zoomAll(){mapView={x:0,y:0,w:MAP.w,h:MAP.h};applyView();}
  function setupMap(){svg.addEventListener('pointerdown',e=>{if(e.target.closest('.town-group'))return;pointerInfo={x:e.clientX,y:e.clientY,view:{...mapView}};svg.setPointerCapture(e.pointerId);});svg.addEventListener('pointermove',e=>{if(!pointerInfo)return;const rect=svg.getBoundingClientRect();const scaleX=mapView.w/rect.width,scaleY=mapView.h/rect.height;mapView.x=pointerInfo.view.x-(e.clientX-pointerInfo.x)*scaleX;mapView.y=pointerInfo.view.y-(e.clientY-pointerInfo.y)*scaleY;clampView();applyView();});svg.addEventListener('pointerup',()=>{pointerInfo=null;});svg.addEventListener('pointercancel',()=>pointerInfo=null);svg.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY<0?.80:1.25);},{passive:false});$('#zoomIn').onclick=()=>zoom(.75);$('#zoomOut').onclick=()=>zoom(1.3);$('#fitMap').onclick=zoomAll;$('#labelsCheckbox').onchange=e=>{allLabels=e.target.checked;svg.classList.toggle('show-all',allLabels);};}
  function node(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;}
  function rideStops(){return [$('#origin').value,...transfers,$('#destination').value];}
  function colorAt(i){return colors[i%colors.length];}
  function clearRideChoices(){rideModes=Array(transfers.length+1).fill('jeepney');quotes=rideModes.map(()=> '');quoteNotes=rideModes.map(()=> '');}
  function setAutomatic(value){automaticStops=value;$('#autoStops').checked=value;}
  // Each edge represents a single boarding, even when several towns are passed.
  function servicesBetween(a,b){
    if(!a||!b||a.name===b.name||['custom'].includes(a.type)||['custom'].includes(b.type))return [];
    return window.FM_TRANSIT.filter(r=>r.stops.includes(a.name)&&r.stops.includes(b.name));
  }
  function transitPlan(a,b){
    if(['custom'].includes(a.type)||['custom'].includes(b.type)||a.id===b.id)return null;
    const names=new Set(allPlaces.filter(p=>!['custom'].includes(p.type)).map(p=>p.name));
    const q=[{name:a.name,legs:[]}], seen=new Set([a.name]);
    for(let i=0;i<q.length;i++){
      const current=q[i]; if(current.name===b.name)return current.legs;
      for(const service of window.FM_TRANSIT.filter(r=>r.auto!==false&&r.stops.includes(current.name))){
        for(const name of service.stops){if(seen.has(name)||!names.has(name))continue;
          seen.add(name);q.push({name,legs:[...current.legs,{name,mode:service.mode}]});
        }
      }
    }
    return null;
  }
  function suggestTownStops(){
    const a=getPlace($('#origin').value),b=getPlace($('#destination').value);
    transfers=[];routeNotFound=false;clearRideChoices();
    if(!a||!b||a.id===b.id){routeNotFound=true;$('#stopStatus').textContent='Choose two different places.';return;}
    const plan=transitPlan(a,b);
    if(!plan){routeNotFound=true;$('#stopStatus').textContent='No route in our saved list. Add your own transfer or turn off automatic planning to enter a known ride.';return;}
    transfers=plan.slice(0,-1).map(l=>allPlaces.find(p=>p.name===l.name&&!['custom'].includes(p.type)).id);
    clearRideChoices();rideModes=plan.map(l=>l.mode);
    $('#stopStatus').textContent=plan.length===1?'1 ride — no transfer needed. Confirm at the terminal.':`${plan.length} rides · ${plan.length-1} transfer(s). Based on saved routes, not live schedules.`;
  }
  function endpointsChanged(){if(automaticStops)suggestTownStops();else{transfers=[];routeNotFound=false;clearRideChoices();$('#stopStatus').textContent='Choose your rides manually.';}invalidateEstimate();estimate();}
  function manualEdit(){setAutomatic(false);routeNotFound=false;$('#stopStatus').textContent='Manual trip. Confirm your rides and fares locally.';}
  function renderRideEditor(){
    const holder=$('#rideEditor');if(!holder)return;holder.replaceChildren();const stops=rideStops();
    const sequence=$('#stopSequence');sequence.replaceChildren();if(routeNotFound&&automaticStops)return;
    stops.forEach((id,i)=>{if(i)sequence.append(node('span','seq-arrow','→'));const n=node('span','seq-stop',getPlace(id)?.name||'Choose stop');if(i===0||i===stops.length-1)n.classList.add('seq-end');sequence.append(n);});
    for(let i=0;i<stops.length-1;i++){
      const box=node('div','ride-edit');box.style.setProperty('--leg-color',colorAt(i));
      const a=getPlace(stops[i]),b=getPlace(stops[i+1]);
      const head=node('div','ride-edit-title');head.append(node('span','leg-number',String(i+1)),node('strong','',`Ride ${i+1}: ${a?.name||'Start'} → ${b?.name||'Choose stop'}`));box.append(head);
      const lbl=node('label','ride-label','Change vehicles at');if(i<transfers.length)box.append(lbl);
      if(i<transfers.length){const row=node('div','transfer-select');const sel=node('select');options(sel,transfers[i]);sel.setAttribute('aria-label',`Next stop ${i+1}`);sel.options[0].text='Choose next stop';sel.onchange=()=>{manualEdit();transfers[i]=sel.value;quotes[i]=quotes[i+1]='';quoteNotes[i]=quoteNotes[i+1]='';invalidateEstimate();estimate();};const rm=node('button','minor-btn remove-stop','Skip');rm.type='button';rm.title='Stay on the same ride past this stop';rm.setAttribute('aria-label',`Remove transfer ${i+1}`);rm.onclick=()=>{manualEdit();transfers.splice(i,1);rideModes.splice(i+1,1);quotes.splice(i,2,'');quoteNotes.splice(i,2,'');invalidateEstimate();estimate();};row.append(sel,rm);box.append(row);}
      
      box.append(node('label','ride-label','Transportation'));
      const sel=node('select');sel.setAttribute('aria-label',`Ride ${i+1} transport`);const available=servicesBetween(a,b);modes.forEach(m=>sel.add(new Option(m.name+(available.some(r=>r.mode===m.id&&r.auto!==false)?' · listed':m.id==='walk'?'':' · confirm locally'),m.id)));sel.value=rideModes[i]||'jeepney';sel.onchange=()=>{manualEdit();rideModes[i]=sel.value;quotes[i]='';quoteNotes[i]='';invalidateEstimate();estimate();};box.append(sel);
      const mode=sel.value;const service=available.find(r=>r.mode===mode);if(service){const link=node('a','service-source',service.name+' ↗');link.href=service.source;link.target='_blank';link.rel='noopener';box.append(link);}else if(mode!=='walk'){box.append(node('small','leg-note','No saved route for this vehicle. Enter a locally confirmed fare.'));}
      if(mode!=='walk'){
        const local=['tricycle','motorcycle','ebus'].includes(mode);const detail=node('details','quote-details');detail.open=local||!service||Boolean(quotes[i]);detail.append(node('summary','',local?'Enter local fare (required)':'Use a known fare (optional)'));
        const price=node('input');price.type='number';price.min='0';price.max='50000';price.step='.01';price.placeholder='Actual payable fare (₱)';price.value=quotes[i]??'';price.setAttribute('aria-label',`Ride ${i+1} quoted fare`);price.oninput=()=>{manualEdit();quotes[i]=price.validity.badInput?"invalid":price.value;estimate();};
        detail.append(price);box.append(detail);
      }
      holder.append(box);
    }
  }
  function serviceRoadRoute(a,b,mode){
    const service=servicesBetween(a,b).find(r=>r.mode===mode);
    if(!service||service.stops.length<3)return computeRoadRoute(a,b);
    let i=service.stops.indexOf(a.name),j=service.stops.indexOf(b.name);
    const names=service.stops.slice(Math.min(i,j),Math.max(i,j)+1);if(i>j)names.reverse();
    const points=names.map(name=>allPlaces.find(p=>p.name===name&&!['custom'].includes(p.type)));
    const parts=points.slice(0,-1).map((p,k)=>computeRoadRoute(p,points[k+1]));
    if(parts.some(p=>p.error))return {error:'Road data missing on this service corridor.'};
    return {km:parts.reduce((sum,p)=>sum+p.km,0),path:parts.flatMap(p=>p.path),startGap:parts[0].startGap,endGap:parts.at(-1).endGap};
  }
  function serviceNote(a,b,mode){const r=servicesBetween(a,b).find(x=>x.mode===mode);if(r)return r.name+' · '+r.level+'. '+(r.auto===false?'Proposed route; operation unconfirmed. ':'')+r.note;if(mode==='walk')return 'Walking distance uses the road graph, not a pedestrian network.';return 'No saved service for this ride. Confirm locally.';}
  function estimate(){
    setError('');$('#quickAmount').textContent='—';$('#quickMeta').textContent='Choose two locations';const ids=rideStops(),places=ids.map(getPlace);$('#routeLayer').replaceChildren();$('#fareCards').replaceChildren();$('#journeyTotal').textContent='';lastResult=null;confirmed=false;updateTripControls();$('#alternatives').hidden=true;
    if(places.some(p=>!p)||places[0]?.id===places.at(-1)?.id||places.some((p,i)=>i&&p.id===places[i-1].id)){setError('Choose all stops and avoid identical consecutive locations.');$('#resultFrom').textContent=places[0]?.name||'Choose start';$('#resultTo').textContent=places.at(-1)?.name||'Choose destination';$('#distanceResult').textContent='— km';$('#routeContext').textContent='Incomplete journey.';renderPins();$('#fareCards').append(node('div','empty-result','Select two different locations.'));return;}
    if(places.some(p=>p.island)||(routeNotFound&&automaticStops)){$('#resultFrom').textContent=places[0].name;$('#resultTo').textContent=places.at(-1).name;$('#distanceResult').textContent='— km';$('#routeContext').textContent='No supported trip in the saved route list. This does not mean no service exists.';const msg=node('div','empty-result',places.some(p=>p.island)?'Tingloy requires a boat; ferry routes and fares are outside this road-only prototype.':'No saved transportation service for this trip. This does not mean there is no ride.');
      if(!places.some(p=>p.island)){const btn=node('button','minor-btn','Enter a known ride manually');btn.type='button';btn.onclick=()=>{manualEdit();invalidateEstimate();estimate();document.querySelector('.edit-trip').open=true;};msg.append(document.createElement('br'),btn);}
      $('#fareCards').append(msg);renderPins();return;}
    const legs=[];let total=0,km=0,missing=0,routeErrors=0;
    places.slice(0,-1).forEach((a,i)=>{const b=places[i+1],mode=rideModes[i]||'jeepney',route=serviceRoadRoute(a,b,mode);let cost=null,kind='Unknown fare';const q=quotes[i];
      if(!route.error){km+=route.km;}else routeErrors++;
      if(mode==='walk'){cost=0;kind='No transport charge';}
      else if(q!==''&&q!=null&&Number.isFinite(Number(q))&&Number(q)>=0&&Number(q)<=50000){cost=Number(q);kind='Manual payable fare';}
      else if((q==null||q==='')&&rates[mode]&&!route.error&&servicesBetween(a,b).some(r=>r.mode===mode&&r.auto!==false)){cost=estimatedFare(route.km,mode);kind=($('#passenger').value==='regular'?'Regular formula estimate · ':'20% eligible discount estimate · ')+rates[mode].date+(JSON.stringify(rates[mode])===JSON.stringify(defaultRates[mode])?' · published general rate':' · user-supplied rate');}
      else if(q!==''&&q!=null){kind='Enter a valid fare between ₱0 and ₱50,000';}
      else {kind='Local fare required or no mapped road distance';}
      if(cost===null)missing++;else total+=cost;
      legs.push({a,b,mode,route,cost,kind});
    });
    total=Math.round(total*100)/100;lastResult={legs,total,km,missing,routeErrors,a:places[0],b:places.at(-1),passenger:$('#passenger').value};updateTripControls();
    $('#resultFrom').textContent=places[0].name;$('#resultTo').textContent=places.at(-1).name;$('#distanceResult').textContent=routeErrors?`${km.toFixed(1)} km known`:km.toFixed(1)+' km';
    $('#quickAmount').textContent=missing===legs.length?'Fare pending':(missing?'Subtotal ':'')+peso(total);$('#quickMeta').textContent=missing?'Incomplete fare estimate':routeErrors?'Fare complete · distance incomplete':`${legs.length} planned ride(s) · ${km.toFixed(1)} km ${usingOSM?'mapped':'demo'}`;const totalBox=$('#journeyTotal');totalBox.append(node('div','total-meta',`${legs.filter(l=>l.mode!=='walk').length} ${legs.filter(l=>l.mode!=='walk').length===1?'ride':'rides'} · ${legs.length-1} ${legs.length-1===1?'transfer':'transfers'}`),node('strong','total-price',missing===legs.length?'Fare pending':missing?'Subtotal '+peso(total):peso(total)),node('div','total-meta',missing?`${missing} ride(s) without a fare — total incomplete`:routeErrors?'Fare total complete · road distance incomplete':(usingOSM?'Estimated total · '+km.toFixed(1)+' km':'Sample total · '+km.toFixed(1)+' km')));
    const layer=$('#routeLayer');
    legs.forEach((l,i)=>{const {a,b,mode,route,cost,kind}=l;const color=colorAt(i);const card=node('article','leg-card');card.style.setProperty('--leg-color',color);const top=node('div','leg-card-top');top.append(node('span','leg-number',String(i+1)),node('span','',modes.find(m=>m.id===mode).name),node('strong','leg-cost',cost===null?'Pending':peso(cost)));card.append(top,node('h3','',a.name+' → '+b.name),node('div','leg-detail',route.error||(`${route.km.toFixed(1)} km · ${usingOSM?'mapped road':'approx. distance'}`)));const details=node('details','ride-evidence');details.append(node('summary','','Fare & route details'),node('div','leg-detail',kind),node('p','leg-note',serviceNote(a,b,mode)));card.append(details);if(!route.error&&usingOSM)card.append(node('small','leg-note',`Road-node gaps: ${Math.round(route.startGap*1000)} m / ${Math.round(route.endGap*1000)} m excluded.`));$('#fareCards').append(card);
      if(!route.error){const path=route.path.map((p,i)=>(i?'L':'M')+coordX(p.lon).toFixed(2)+' '+coordY(p.lat).toFixed(2)).join(' ');layer.append(el('path',{d:path,fill:'none',stroke:'#0c1b22','stroke-width':10,'stroke-linecap':'round','stroke-linejoin':'round'}),el('path',{d:path,fill:'none',stroke:color,'stroke-width':5,'stroke-linecap':'round','stroke-linejoin':'round'}));}
    });
    places.forEach((p,i)=>{const x=coordX(p.lon),y=coordY(p.lat);layer.append(el('circle',{cx:x,cy:y,r:10,fill:'#111c27',stroke:colorAt(i),'stroke-width':3}),el('text',{x,y:y+4,'text-anchor':'middle',fill:'#fff','font-size':11},i===0?'S':i===places.length-1?'E':i));});
    renderPins();$('#routeContext').textContent=usingOSM?'Distance follows imported road nodes, not necessarily the franchised vehicle path. Check each boarding and terminal.':'Sample distances only. Saved routes include historical and community listings; confirm service, terminal and actual fare locally.';
    $('#mapHint').textContent='Each color represents one ride.';$('#resultDisclaimer').textContent='Estimates only. Manual fares are payable amounts; eligible regulated estimates receive 20% discount. Verify local fares, routes and eligibility.';
  }
  function validDate(d){return typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;}
  function validRate(r,allowFuture=false){return r&&['base','covered','perKm'].every(k=>typeof r[k]==='number'&&Number.isFinite(r[k])&&r[k]>=0&&r[k]<=10000)&&validDate(r.date)&&(allowFuture||r.date<=new Date(Date.now()+8*3600000).toISOString().slice(0,10))&&typeof r.source==='string'&&r.source.trim().length>=4;}
  function buildRateEditor(){const holder=$('#rateControls');holder.replaceChildren();$('#rateStatus').textContent=JSON.stringify(rates)===JSON.stringify(defaultRates)?'Bundled snapshot · effective '+Object.values(defaultRates).map(r=>r.date).sort().at(-1):'Locally edited fare snapshot · verify sources before use';for(const m of modes.filter(m=>defaultRates[m.id])){const r=rates[m.id];const row=node('form','rate-row');row.append(node('strong','',m.name));const fields=node('div','rate-values');const inputs={};for(const [field,label] of [['base','Base ₱'],['covered','First km'],['perKm','Extra ₱/km'],['date','Effective date'],['source','Source / fare guide']]){const wrap=node('label','',label);const input=node('input');input.type=field==='date'?'date':field==='source'?'text':'number';if(input.type==='number'){input.min='0';input.max='10000';input.step='.01';}input.value=r[field];input.required=true;inputs[field]=input;wrap.append(input);fields.append(wrap);}const btn=node('button','minor-btn','Save this rate');btn.type='submit';row.append(fields,btn);row.onsubmit=e=>{e.preventDefault();const v=Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,['base','covered','perKm'].includes(k)?Number(v.value):v.value.trim()]));if(!validRate(v)){showToast('Enter valid fare values, effective date and source.');return;}rates[m.id]=v;save('v3rates',Object.fromEntries(Object.entries(rates).filter(([k,v])=>JSON.stringify(v)!==JSON.stringify(defaultRates[k]))));history.push({id:'update-'+Date.now(),mode:m.id,date:v.date,amount:v.base,note:'User-supplied: '+v.source});save('v3history',history);drawHistory();buildRateEditor();estimate();showToast('Fare updated locally.');};holder.append(row);}}
  function drawHistory(){const key=$('#historyMode').value;let entries=history.filter(h=>h.mode===key).sort((a,b)=>a.date.localeCompare(b.date));
    renderTrend(entries);entries=entries.slice(-10);const chart=$('#historyChart');chart.replaceChildren();const W=760,H=290,px1=68,px2=722,py1=24,py2=229;const vmax=Math.max(20,...entries.map(e=>e.amount))*1.2;for(let i=0;i<=4;i++){const y=py2-i*(py2-py1)/4;chart.append(el('line',{x1:px1,y1:y,x2:px2,y2:y,stroke:'#e3ebe8','stroke-width':1}));chart.append(el('text',{x:px1-11,y:y+5,'text-anchor':'end',fill:'#91a4a4','font-size':13},'₱'+Math.round(vmax*i/4)));}chart.append(el('line',{x1:px1,y1:py2,x2:px2,y2:py2,stroke:'#bfcec9'}));if(!entries.length){chart.append(el('text',{x:380,y:129,'text-anchor':'middle',fill:'#92a5a2','font-size':18},'No fare records yet'));chart.append(el('text',{x:380,y:157,'text-anchor':'middle',fill:'#92a5a2','font-size':13},'No dated fare data available for this mode'));return;}
    const getX=i=>entries.length===1?(px1+px2)/2:px1+(px2-px1)*i/(entries.length-1);
    const getY=v=>py2-v/vmax*(py2-py1);
    const points=entries.map((e,i)=>[getX(i),getY(e.amount)]);
    let area='M'+points[0][0]+','+py2+' L'+points.map(p=>p.join(',')).join(' L')+' L'+points[points.length-1][0]+','+py2+' Z';chart.append(el('path',{d:area,fill:'#b8eadc','fill-opacity':'.4'}));if(points.length>1)chart.append(el('polyline',{points:points.map(p=>p.join(',')).join(' '),fill:'none',stroke:'#188d76','stroke-width':4,'stroke-linecap':'round','stroke-linejoin':'round'}));for(let i=0;i<points.length;i++){const [x,y]=points[i],e=entries[i];chart.append(el('circle',{cx:x,cy:y,r:6.5,fill:'#0c786b',stroke:'#fff','stroke-width':3}));chart.append(el('text',{x,y:y-16,'text-anchor':'middle',fill:'#127c6d','font-size':14,'font-weight':'bold'},'₱'+e.amount.toFixed(2)));chart.append(el('text',{x,y:py2+24,'text-anchor':'middle',fill:'#82969a','font-size':12},e.date));}}
  function setupEvents(){
    $('#origin').onfocus=()=>selectedField='origin';$('#destination').onfocus=()=>selectedField='destination';$('#origin').onchange=endpointsChanged;$('#destination').onchange=endpointsChanged;
    $('#swap').onclick=()=>{const a=$('#origin').value;$('#origin').value=$('#destination').value;$('#destination').value=a;if(automaticStops)suggestTownStops();else{transfers.reverse();rideModes.reverse();quotes=rideModes.map(()=> '');quoteNotes=rideModes.map(()=> '');}invalidateEstimate();estimate();};
    $('#autoStops').onchange=e=>{setAutomatic(e.target.checked);if(automaticStops)suggestTownStops();else manualEdit();invalidateEstimate();estimate();};
    $('#suggestStops').onclick=()=>{setAutomatic(true);suggestTownStops();invalidateEstimate();estimate();};
    $('#addTransfer').onclick=()=>{if(transfers.length>=32){showToast('Maximum 32 intermediate stops.');return;}manualEdit();transfers.push('');rideModes.push('jeepney');quotes[quotes.length-1]='';quoteNotes[quoteNotes.length-1]='';quotes.push('');quoteNotes.push('');invalidateEstimate();estimate();};
    $('#exampleTrip').onclick=()=>{$('#origin').value='town-29';$('#destination').value='town-13';setAutomatic(true);suggestTownStops();invalidateEstimate();estimate();};
    $('#estimateBtn').onclick=()=>{estimate();if(lastResult&&innerWidth<760)$('#resultsZone').scrollIntoView({behavior:'smooth',block:'start'});};
    document.querySelectorAll('.nav a').forEach(a=>a.addEventListener('click',()=>{const section=document.querySelector(a.getAttribute('href'));if(section?.matches('details'))section.open=true;else{const fold=section?.querySelector('details');if(fold)fold.open=true;}}));
    $('#resetRates').onclick=()=>{rates=structuredClone(defaultRates);save('v3rates',Object.fromEntries(Object.entries(rates).filter(([k,v])=>JSON.stringify(v)!==JSON.stringify(defaultRates[k]))));buildRateEditor();estimate();showToast('Published rates restored.');};
    $('#exportRates').onclick=()=>{const a=node('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(rates,null,2)],{type:'application/json'}));a.download='farematrix-rates.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
    $('#rateImport').onchange=async e=>{try{const v=JSON.parse(await e.target.files[0].text());if(!Object.keys(defaultRates).every(k=>validRate(v[k])))throw Error('Missing or invalid rate, effective date or source.');rates=Object.fromEntries(Object.keys(defaultRates).map(k=>[k,v[k]]));save('v3rates',Object.fromEntries(Object.entries(rates).filter(([k,v])=>JSON.stringify(v)!==JSON.stringify(defaultRates[k]))));for(const [mode,r] of Object.entries(rates))if(!history.some(h=>h.mode===mode&&h.date===r.date&&h.amount===r.base))history.push({id:'import-'+mode+Date.now(),mode,date:r.date,amount:r.base,note:'User-imported: '+r.source});save('v3history',history);buildRateEditor();drawHistory();estimate();showToast('Imported fare snapshot. Verify sources.');}catch(err){showToast('Import failed: '+err.message);}e.target.value='';};
    $('#copyEstimate').onclick=async()=>{if(!lastResult){showToast('Calculate a trip first.');return;}const r=lastResult;const message='FareMatrix estimate (not a travel quote)\n'+r.legs.map(l=>`${l.a.name} → ${l.b.name} | ${l.mode} | ${l.route.error?'Distance unavailable':l.route.km.toFixed(2)+' km '+(usingOSM?'mapped':'demo')} | ${l.cost===null?'Unknown fare':peso(l.cost)}`).join('\n')+'\n'+(r.missing===r.legs.length?'Fare pending':(r.missing?'Incomplete subtotal: ':'Estimated total: ')+peso(r.total));try{await navigator.clipboard.writeText(message);showToast('Trip copied.');}catch{const f=node('textarea');f.value=message;document.body.append(f);f.select();let copied=false;try{copied=document.execCommand('copy');}catch{}f.remove();showToast(copied?'Trip copied.':'Clipboard unavailable. Copy the displayed fare details manually.');}};
    $('#historyMode').onchange=drawHistory;}

  let confirmed=false;
  const tripData=load('v7trips',[]);
  let trips=Array.isArray(tripData)?tripData.filter(t=>t&&typeof t.id==='string'&&validDate(t.date)&&typeof t.from==='string'&&typeof t.to==='string'&&Number.isFinite(t.total)&&t.total>=0&&Array.isArray(t.legs)):[];
  function localDate(d=new Date()){return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);}
  function estimatedFare(km,mode){const regular=Math.round(formula(km,mode)*4)/4;return Math.round(regular*($('#passenger').value==='regular'?1:.8)*100)/100;}
  function updateTripControls(){const r=lastResult,complete=Boolean(r&&!r.missing);$('#manualAmount').textContent=!r?'—':r.missing===r.legs.length?'Fare pending':(r.missing?'Subtotal ':'')+peso(r.total);$('#manualMeta').textContent=!r?'Choose all stops and enter fares.':r.missing?`${r.missing} fare(s) missing. Complete all rides.`:confirmed?'Trip confirmed. Choose Save to My Trips.':r.routeErrors?'All fares calculated; distance unavailable for some rides.':'All fares calculated. Confirm when ready.';$('#confirmTrip').disabled=!complete;$('#saveTrip').disabled=!complete;$('#confirmTrip').textContent=confirmed?'✓ Confirmed':'Confirm trip';}
  function renderTrend(entries){const box=$('#trendSummary');box.replaceChildren();if(entries.length<2){box.textContent='At least two comparable dated fares are needed to show a change.';return;}const prev=entries.at(-2),cur=entries.at(-1),diff=Math.round((cur.amount-prev.amount)*100)/100;box.append(node('strong','',diff>0?'↑ Increase':diff<0?'↓ Decrease':'— Unchanged'),node('span','',`${peso(prev.amount)} → ${peso(cur.amount)} · ${diff>0?'+':diff<0?'−':''}${peso(Math.abs(diff))}${prev.amount?' ('+(diff>0?'+':'')+(diff/prev.amount*100).toFixed(1)+'%)':''}`),node('small','',`${prev.date} → ${cur.date} · Latest source: ${cur.note||'Not supplied'}`));}
  function renderTrips(){
    const today=localDate(),week=new Date();week.setDate(week.getDate()-6);const weekStart=localDate(week);
    const sum=fn=>trips.filter(fn).reduce((s,t)=>s+t.total,0);
    $('#allSpend').textContent=peso(sum(()=>true));$('#todaySpend').textContent=peso(sum(t=>t.date===today));$('#weekSpend').textContent=peso(sum(t=>t.date>=weekStart&&t.date<=today));$('#monthSpend').textContent=peso(sum(t=>t.date.slice(0,7)===today.slice(0,7)));
    const vehicleList=$('#vehicleTotals');vehicleList.replaceChildren();
    const totals=new Map();for(const t of trips)for(const l of t.legs){if(!l||!Number.isFinite(l.cost))continue;totals.set(l.mode,(totals.get(l.mode)||0)+l.cost);}
    for(const [mode,cost] of totals){const row=node('div','vehicle-expense-row');row.append(node('span','',modes.find(m=>m.id===mode)?.name||mode),node('b','',peso(cost)));vehicleList.append(row);}
    if(!totals.size)vehicleList.append(node('p','tiny-note','No saved vehicle expenses yet.'));
    const list=$('#tripList');list.replaceChildren();if(!trips.length)list.append(node('p','tiny-note','No saved trips yet. Calculate a trip and choose Save to My Trips.'));
    for(const t of [...trips].reverse()){
      const row=node('div','saved-trip'),info=node('div');info.append(node('strong','',`${t.from} → ${t.to}`),node('small','',`${t.date} · ${t.passenger} · ${t.legs.length} leg(s) · ${t.confirmed?'Confirmed by user':'Estimate'}`));
      const details=node('details','vehicle-breakdown');details.append(node('summary','','View ride breakdown'));const grouped=new Map();
      for(const l of t.legs){if(!l||!Number.isFinite(l.cost))continue;grouped.set(l.mode,(grouped.get(l.mode)||0)+l.cost);}
      for(const [mode,cost] of grouped){const line=node('div','vehicle-expense-row');line.append(node('span','',modes.find(m=>m.id===mode)?.name||mode),node('b','',peso(cost)));details.append(line);}
      for(const l of t.legs){if(!l||!Number.isFinite(l.cost))continue;details.append(node('small','trip-leg-detail',`${l.from} → ${l.to} · ${modes.find(m=>m.id===l.mode)?.name||l.mode} · ${peso(l.cost)}`));}
      info.append(details);const remove=node('button','minor-btn','Delete');remove.type='button';remove.onclick=()=>{trips=trips.filter(x=>x.id!==t.id);save('v7trips',trips);renderTrips();};row.append(info,node('b','',peso(t.total)),remove);list.append(row);
    }$('#clearTrips').disabled=!trips.length;$('#exportTrips').disabled=!trips.length;
  }
  function saveTripRecord(){if(!lastResult||lastResult.missing)return;const r=lastResult;trips.push({id:Date.now()+'-'+Math.random().toString(36).slice(2),date:localDate(),from:r.a.name,to:r.b.name,total:r.total,passenger:r.passenger,confirmed,legs:r.legs.map(l=>({from:l.a.name,to:l.b.name,mode:l.mode,cost:l.cost}))});const ok=save('v7trips',trips);renderTrips();$('#saveTrip').disabled=true;if(ok)showToast('Trip saved to My Trips.');}
  function exportTrips(){const esc=v=>'"'+String(v).replace(/^[=+@\-]/,"'$&").replaceAll('"','""')+'"';const rows=[['Date','Origin','Destination','Passenger','Total PHP','Status'],...trips.map(t=>[t.date,t.from,t.to,t.passenger,t.total.toFixed(2),t.confirmed?'Confirmed by user':'Estimate'])];const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(esc).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=node('a');a.href=url;a.download='FareMatrix-trips.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  // Compare cheapest saved-service path against fewest boardings. Costs are estimates, not verified timetables.
  function cheapestPlan(a,b){const dist=new Map([[a.name,0]]),paths=new Map([[a.name,[]]]),done=new Set();while(true){let name=null,best=Infinity;for(const [n,d] of dist)if(!done.has(n)&&d<best){name=n;best=d;}if(name===null)return null;if(name===b.name)return paths.get(name);done.add(name);const from=allPlaces.find(p=>p.name===name&&p.type!=='custom');for(const service of window.FM_TRANSIT.filter(r=>r.auto!==false&&rates[r.mode]&&r.stops.includes(name))){for(const n of service.stops){if(n===name||done.has(n))continue;const to=allPlaces.find(p=>p.name===n&&p.type!=='custom');if(!from||!to)continue;const road=serviceRoadRoute(from,to,service.mode);if(road.error)continue;const cost=best+estimatedFare(road.km,service.mode);if(cost<(dist.get(n)??Infinity)){dist.set(n,cost);paths.set(n,[...paths.get(name),{name:n,mode:service.mode}]);}}}}}
  function comparePlans(){const box=$('#alternatives');box.replaceChildren();box.hidden=false;const a=getPlace($('#origin').value),b=getPlace($('#destination').value);if(!a||!b||a.id===b.id||a.island||b.island||a.type==='custom'||b.type==='custom'){box.append(node('p','tiny-note','Comparison requires two different supported mainland locations.'));return;}const options=[['Fewest rides',transitPlan(a,b)],['Lowest estimated fare',cheapestPlan(a,b)]];const seen=new Set();for(const [label,plan] of options){if(!plan||!plan.length)continue;const key=JSON.stringify(plan);if(seen.has(key)){box.append(node('small','tiny-note','The fewest-rides and lowest-fare suggestions are identical.'));continue;}seen.add(key);let from=a,total=0,known=true;for(const leg of plan){const to=allPlaces.find(p=>p.name===leg.name&&p.type!=='custom'),r=serviceRoadRoute(from,to,leg.mode);if(r.error||!rates[leg.mode])known=false;else total+=estimatedFare(r.km,leg.mode);from=to;}const row=node('div','alternative-card');row.append(node('strong','',label+' · '+(known?peso(total):'Fare pending')),node('small','',`${plan.length} ride(s) · ${plan.length-1} transfer(s)`),node('small','',[a.name,...plan.map(l=>`${l.name} (${l.mode})`)].join(' → ')));const btn=node('button','minor-btn','Use this route');btn.onclick=()=>{setAutomatic(true);routeNotFound=false;transfers=plan.slice(0,-1).map(l=>allPlaces.find(p=>p.name===l.name&&p.type!=='custom').id);clearRideChoices();rideModes=plan.map(l=>l.mode);$('#stopStatus').textContent=label+' · saved services, confirm locally.';invalidateEstimate();estimate();};row.append(btn);box.append(row);}if(!seen.size)box.append(node('p','tiny-note','No comparable saved service. Try manual planning.'));}
  function setupExtras(){const applyTheme=theme=>{document.documentElement.dataset.theme=theme;$('#themeToggle').textContent=theme==='dark'?'☀ Light':'☾ Dark';$('#themeToggle').setAttribute('aria-label',theme==='dark'?'Switch to light mode':'Switch to dark mode');};applyTheme(load('v7theme','dark')==='light'?'light':'dark');$('#themeToggle').onclick=()=>{const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';applyTheme(theme);save('v7theme',theme);};const connection=()=>{$('#connection').textContent=location.protocol==='file:'?'LOCAL FILE':navigator.onLine?'ONLINE':'OFFLINE';$('.offline-pill').classList.toggle('is-offline',!navigator.onLine||location.protocol==='file:');};connection();window.addEventListener('online',connection);window.addEventListener('offline',connection);$('#passenger').onchange=estimate;$('#confirmTrip').onclick=()=>{estimate();if(lastResult&&!lastResult.missing){confirmed=true;updateTripControls();showToast('Trip confirmed. Save it to My Trips if you wish.');}};$('#saveTrip').onclick=saveTripRecord;$('#compareRoutes').onclick=comparePlans;$('#exportTrips').onclick=exportTrips;$('#clearTrips').onclick=()=>{if(confirm('Delete all personal trip records?')){trips=[];save('v7trips',trips);renderTrips();}};renderTrips();$('#offlineStatus').textContent=location.protocol==='file:'?'Standalone local file: no internet needed for core tools. Browser storage support varies.':'Hosted app: offline readiness is checked after the initial download.';}

  function init(){setupExtras();rebuildPlaces();populateSelectors();setupGraph();suggestTownStops();renderRideEditor();setupMap();renderPins();buildRateEditor();setupEvents();drawHistory();estimate();}
  init();
})();
