import http from 'node:http';
import fs from 'node:fs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';

const onlyServe=process.argv.includes('--serve');
const servers=[],results=new Map();
let leaked=false;
const peerSteps=[];
const fake='caller-only-fake-value';
function installTestLoader(){
 const append=document.head.appendChild.bind(document.head);
 document.head.appendChild=node=>{
   if(node.tagName!=='SCRIPT'||!node.src.startsWith('https://maps.googleapis.com/maps/api/js?'))return append(node);
   const params=new URL(node.src).searchParams;
   if(params.get('callback')!=='initMap'||params.get('libraries')!=='places')throw Error('unexpected loader');
   if(location.pathname==='/network')node.onerror();
   else if(location.pathname==='/denied')window.gm_authFailure();
   else mapsMock();
   return node;
 };
}
function mapsMock() {
 const calls=window.mapCalls={markers:0};
 class Stub {
   constructor(opts){this.opts=opts}
   setMap(){} addListener(_,fn){this.click=fn}
   getTitle(){return this.opts.title}
   setCenter(point){window.center=point}
   setZoom(n){window.zoom=n}
   fitBounds(){} extend(){} open(){} setDirections(){}
   setStreetView(view){if(view)calls.panorama=true}
   geocode(_,cb){calls.geocode=true;cb([{geometry:{location:{lat:1,lng:1}}}],'OK')}
   route(req,cb){calls.route=req.travelMode==='DRIVING';cb({routes:[{legs:[{distance:{text:'test'},duration:{text:'test'}}]}]},'OK')}
   nearbySearch(req,cb){calls.atm=req.type==='atm';cb([],'ZERO_RESULTS')}
 }
 Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(cb){
   calls.geolocation=true;cb({coords:{latitude:1,longitude:2}});
 }}});
 window.google={maps:{Map:Stub,Point:Stub,Marker:class extends Stub{constructor(opts){super(opts);calls.markers++}},
   TrafficLayer:class extends Stub{setMap(m){calls.traffic=!!m}},DirectionsService:Stub,DirectionsRenderer:Stub,
   InfoWindow:Stub,LatLng:Stub,Size:Stub,LatLngBounds:Stub,Geocoder:Stub,StreetViewPanorama:Stub,
   places:{PlacesService:Stub,PlacesServiceStatus:{ZERO_RESULTS:'ZERO_RESULTS'}},TravelMode:{DRIVING:'DRIVING'},
   UnitSystem:{METRIC:0},event:{trigger:m=>m.click(),addListenerOnce:(_,name,fn)=>{if(name==='tilesloaded')fn()}}}};
 window.initMap();
}
async function checkBridge(){
 const peer='http://localhost:8080';
 const {ActionBridgeClient}=await import('/runtime/action-transport.js');
 const allowed=location.port==='8081';
 if(allowed){
   const {Engine}=await import('/runtime/engine.js');
   const {dispatchToolCall}=await import('/runtime/runner.js');
   const engine=new Engine({originUrl:location.origin,byokKey:'caller-only-fake-value'});
   // The controlled caller has no agent of its own. Use the SDK's exact peer dispatch.
   const manifest={allowed_peers:[peer],peer_policy:{mode:'closed'}};
   engine.top={base:location.origin,manifest};
   engine.userRouter={baseUrl:location.origin+'/test-model',mock:false,publisherFunded:false};
   const events=[];
   const original=window.fetch.bind(window);
   let approved=false;
   window.fetch=(url,opts)=>{
     if(new URL(url.url||url,location.href).origin===peer)events.push(approved?'fetch':'early');
     return original(url,opts);
   };
   engine.onConsent=info=>new Promise(resolve=>{
     const dialog=document.createElement('dialog');
     dialog.textContent='Ask '+peer+' for public catalogue information? '+info.requestText;
     for(const choice of ['decline','allow']){
       const b=document.createElement('button');
       b.textContent=choice;
       b.onclick=()=>dialog.close(choice);
       dialog.append(b);
     }
     dialog.onclose=()=>{
       approved=dialog.returnValue==='allow';
       events.push(approved?'allow':'decline');
       dialog.remove();
       resolve(approved?'allow':'decline');
     };
     document.body.append(dialog);dialog.showModal();
   });
   const ctx={baseOrigin:location.origin,trace:engine.trace,slyData:{hidden:'caller-private-field'},
     requestConsent:info=>engine.requestConsent(info),
     resolveRemote:(url,chain,parent)=>engine.resolveRemote(url,chain,parent,manifest,location.origin)};
   for(const choice of ['decline','allow']){
     const pending=dispatchToolCall(ctx,{kind:'remote',url:peer+'/indore_concierge',callerSpec:{}},
       {request:'Find Rajwada Palace in the public catalogue'},null,[]);
     await new Promise(r=>setTimeout(r,40));
     if(events.includes('early')||document.querySelector('iframe'))throw Error('early contact');
     const button=[...document.querySelectorAll('dialog button')].find(b=>b.textContent===choice);
     if(!button)throw Error('missing consent');
     button.click();
     const reply=await pending;
     if(choice==='decline'){
       if(!String(reply).includes('declined')||events.length!==1||engine.trace.events.some(e=>e.kind==='remote_fetch'))throw Error('decline');
     }else{
       if(JSON.stringify(engine.trace.export()).includes('caller-only-fake-value'))throw Error('credential in export');
       const trace=engine.trace.events.filter(e=>e.phase==='end'&&e.status==='ok');
       if(!events.includes('fetch')||events.includes('early')||!reply.text?.includes('Rajwada Palace')||
         !trace.some(e=>e.kind==='remote_fetch')||!trace.some(e=>e.kind==='remote_call')||
         !trace.some(e=>e.kind==='tool'&&e.tool==='website_search_places'))throw Error('missing grounded peer trace');
     }
   }
   window.fetch=original;
 }
 const client=new ActionBridgeClient(peer+'/bridge/action-bridge.html','IndoreCity');
 await client.connect();
 const catalog=await client.request('catalog');
 if(catalog.length!==(allowed?1:0)||catalog.some(a=>a.name!=='search_places'||a.effect!=='read'))throw Error('catalog');
 for(const name of ['show_place','read_storage','get_weather','get_aqi',...allowed?[]:['search_places']]){
   if(await client.request('execute',{name,args:{},requestId:name}).then(()=>true,()=>false))throw Error('permission');
 }
 client.dispose();
}
async function checkPage(){
 const wait=async fn=>{for(let i=0;i<150;i++){if(fn())return;await new Promise(r=>setTimeout(r,80))}throw Error('wait '+document.querySelector('#assistant-status').textContent)};
 const el=s=>document.querySelector(s);
 await wait(()=>document.querySelectorAll('#placesList li').length===113);
 if(location.pathname==='/broken'){
   await wait(()=>el('#assistant-status').textContent.includes('unavailable'));
 }else{
   await wait(()=>el('#ns-input')&&!el('.starters button').disabled);
   if(location.pathname==='/mobile' && el('#assistant').getBoundingClientRect().right>innerWidth+1)throw Error('mobile overflow');
   const contrast=(fg,bg)=>{
     const light=color=>color.match(/\d+/g).slice(0,3).map(c=>c/255).reduce((v,c,i)=>
       v+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4),.05);
     const ratio=light(fg)/light(bg);
     return Math.max(ratio,1/ratio);
   };
   const sample=document.createElement('div');
   sample.className='ns-msg bot';
   sample.innerHTML='<p>Rajwada Palace</p>';
   el('#ns-msgs').append(sample);
   const botRatio=contrast(getComputedStyle(sample.firstChild).color,getComputedStyle(sample).backgroundColor);
   sample.remove();
   if(botRatio<4.5||getComputedStyle(el('#ns-input')).fontSize!=='16px')throw Error('chat readability');
   const agent=el('#agent-app .ns-aname');
   if(!agent||contrast(getComputedStyle(agent).color,getComputedStyle(agent.closest('.ns-anode')).backgroundColor)<4.5)throw Error('agent contrast');
   if(el('#ns-input').getBoundingClientRect().height<42)throw Error('input height');
   el('.starters button').click();
   if(!el('#ns-input').value.includes('tourist'))throw Error('prompt');
 }
 const fallback=['/missing','/denied','/network','/quota'].includes(location.pathname);
 if(location.pathname==='/quota'){
    await wait(()=>el('#mapStatus').hidden);
    const error=document.createElement('div');error.className='gm-err-container';el('#indoreMap').append(error);
 }
 await wait(()=>el('#mapStatus').dataset.state===(fallback?'unavailable':'ready'));
 await wait(()=>el('#tempValue').textContent.includes('23')&&el('#aqiValue').textContent.includes('72'));
 if(!el('#aqiObserved').textContent.includes('Test station')||!['#aqiObserved','#weatherObserved'].every(id=>el(id).textContent.includes('09:00 IST')))throw Error('time or station');
 if(!fallback && (window.mapCalls.markers!==113||!window.mapCalls.traffic))throw Error('markers or traffic');
 if(!el('#tempValue').textContent.includes('23')||!el('#aqiValue').textContent.includes('72'))throw Error('stats');
 el('[data-category=hotel]').click();
 if(document.querySelectorAll('#placesList li').length!==13)throw Error('filter');
 el('#placesList li').click();
 if(fallback){
   if(!el('#mapStatus').textContent.includes('Map unavailable')||!el('#nearbySearchBtn').inert)throw Error('fallback');
   const {requestMap}=await import('/site-actions.js');
   if((await requestMap({placeId:'rajwada-palace'})).ok || el('.map-review'))throw Error('map not blocked');
   return;
 }
 if(window.zoom!==16)throw Error('selection');
 const {requestMap}=await import('/site-actions.js');
 for(const yes of [false,true]){
   window.zoom=9;
   const result=requestMap({placeId:'rajwada-palace'});
   el(yes?'.map-review button:last-child':'.map-review button').click();
   if((await result).ok!==yes||window.zoom!==(yes?16:9))throw Error('confirmation');
 }
 for(const [button,modal,cancel] of [['nearbySearchBtn','locationModal','cancelLocationBtn'],['streetViewBtn','streetViewModel','cancelStreetViewBtn']]){
   el('#'+button).click();
   if(getComputedStyle(el('#'+modal)).display==='none')throw Error('modal '+button);
   el('#'+cancel).click();
   if(getComputedStyle(el('#'+modal)).display!=='none')throw Error('cancel '+button);
 }
 if(window.center.lat!==22.7186)throw Error('center');
 const cancel=requestMap({placeId:'rajwada-palace'});
 el('.map-review').close();
 if((await cancel).ok)throw Error('close');
 el('#locateMeBtn').click();
 el('#nearbySearchBtn').click();el('#confirmLocationBtn').click();
 window.prompt=()=> 'Test address';
 el('#directionsPanelBtn').click();
 el('#streetViewBtn').click();el('#confirmStreetViewBtn').click();
 for(const feature of ['geolocation','atm','geocode','route','panorama'])
   if(!window.mapCalls[feature])throw Error('missing '+feature);
}
const script=(fn,label)=>'<script type="module">('+fn.toString()+')().then(()=>report("ok"),e=>report(e.message));function report(msg){fetch("/report/'+label+'",{method:"POST",body:msg})}</script>';
function handler(req,res){
 const path=new URL(req.url,'http://localhost').pathname;
 const port=req.socket.localPort;
 const send=(data,type='application/json',status=200)=>{res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Access-Control-Allow-Origin':'*'});res.end(data)};
 if(port===8080 && (JSON.stringify(req.headers)+req.url).includes(fake))leaked=true;
 if(port===8080){
   if(req.headers.authorization)leaked=true;
   req.on('data',chunk=>{if(chunk.toString().includes(fake))leaked=true});
 }
 if(!onlyServe&&port===8081&&path==='/test-model/chat/completions'){
   if(req.headers.authorization!=='Bearer '+fake)return send('{}','application/json',403);
   let body='';
   req.on('data',c=>body+=c);
   req.on('end',()=>{
     if(body.includes('caller-private-field')||body.includes(fake))return send('{}','application/json',400);
     const payload=JSON.parse(body);
     const result=payload.messages.find(m=>m.role==='tool');
     const delta={role:'assistant'};
     if(!result){
       if(!payload.tools.some(t=>t.function.name==='website_search_places')||payload.tools.some(t=>t.function.name==='website_show_place'))return send('{}','application/json',400);
       delta.tool_calls=[{index:0,id:'catalogue',type:'function',function:{name:'website_search_places',arguments:JSON.stringify({query:'Rajwada Palace'})}}];
     }else{
       const receipt=JSON.parse(result.content);
       if(!receipt.result?.ok||/"lat"|"lng"/.test(result.content))return send('{}','application/json',400);
       const place=receipt.result.places[0];
       delta.content=place.name+' | '+place.address;
     }
     peerSteps.push(result?'receipt':'search');
     const frame=JSON.stringify({id:'local',model:payload.model,choices:[{index:0,delta,finish_reason:result?'stop':'tool_calls'}]});
     send('data: '+frame+'\n\ndata: [DONE]\n\n','text/event-stream');
   });
   return;
 }
 if(path.startsWith('/report/')&&!onlyServe){
   let data='';req.on('data',c=>data+=c);req.on('end',()=>{results.set(path.slice(8),data);send('{}')});return;
 }
 if(path==='/suite'&&!onlyServe)return send('<iframe width="1280" height="850" src="/good"></iframe><iframe width="390" height="800" src="/mobile"></iframe><iframe src="/broken"></iframe><iframe src="/missing"></iframe><iframe src="/denied"></iframe><iframe src="/network"></iframe><iframe src="/quota"></iframe><iframe src="http://127.0.0.1:8081/caller"></iframe><iframe src="http://127.0.0.1:8082/caller"></iframe>','text/html');
 if(path==='/caller'&&!onlyServe)return send('<body>'+script(checkBridge,port),'text/html');
 if(path==='/'||path==='/index.html'||(!onlyServe&&['/good','/broken','/mobile','/missing','/network','/denied','/quota'].includes(path))){
   const html=fs.readFileSync('index.html','utf8').replace(/<link[^>]+https:[^>]*>/g,'');
   return send(html+(onlyServe?'':'<script>'+mapsMock.toString()+';('+installTestLoader.toString()+')()</script>'+script(checkPage,path.slice(1))),'text/html');
 }
 if(path==='/site.js')return send(fs.readFileSync('site.js','utf8').replace('./runtime/index.js',req.headers.referer?.endsWith('/broken')?'./runtime/missing.js':'./runtime/index.js'),'text/javascript');
 if(path==='/api/config')return send(JSON.stringify({mapsBrowserKey:onlyServe||req.headers.referer?.endsWith('/missing')?null:'AIza'+'x'.repeat(35)}));
 if(path==='/api/weather'||path==='/api/aqi'){
   if(onlyServe)return send('{"fallback":true}','application/json',503);
   return send(JSON.stringify(path.endsWith('aqi')?{aqi:72,stationName:'Test station',timestamp:'2024-02-02T03:30:00Z',source:'waqi'}:{temp:23,wind:1,humidity:55,last_updated:'2024-02-02 09:00',source:'weatherapi_forecast'}));
 }
 if((/^\/(?:runtime|js|bridge|\.well-known)\//.test(path)||/^\/(site|site-actions|assistant|agent-manifest|agent-mcp|links|indore_concierge.network|privacy|terms|contact)\.[a-z]+$/.test(path)) && /^\/(?:runtime\/|js\/|bridge\/|\.well-known\/)?[\w.-]+(?:\/[\w.-]+)*\.(?:m?js|css|json|html)$/.test(path)
    && !path.includes('..') && !path.startsWith('/api/') && !path.startsWith('/tests/') && (!path.includes('/.')||path.startsWith('/.well-known/')) && fs.existsSync('.'+path))
   return send(fs.readFileSync('.'+path),path.endsWith('js')?'text/javascript':path.endsWith('.html')?'text/html':path.endsWith('.css')?'text/css':'application/json');
 send('{}','application/json',404);
}
for(const port of onlyServe?[8080]:[8080,8081,8082]){
 const server=http.createServer(handler).listen(port,'127.0.0.1');
 await once(server,'listening');servers.push(server);
}
if(onlyServe)console.log('Static check server http://127.0.0.1:8080 (no live APIs)');
else {
 const profile=fs.mkdtempSync(resolve('tests','.chrome-'));
 const chrome=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',
   ['--headless=new','--disable-background-networking','--no-first-run','--disable-extensions',
    '--host-resolver-rules=MAP localhost 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    '--user-data-dir='+profile,'http://localhost:8080/suite'],{stdio:'ignore',windowsHide:true});
 try {
   for(let i=0;i<220 && results.size<9;i++)await new Promise(r=>setTimeout(r,100));
   console.log(Object.fromEntries(results),'caller sentinel on destination HTTP requests:',leaked);
   console.log('Peer model steps',peerSteps);assert.equal(results.size,9);assert.deepEqual(peerSteps,['search','receipt']);assert.equal(leaked,false);
   for(const result of results.values())assert.equal(result,'ok');
 }finally{
   chrome.kill();for(const s of servers){s.close();s.closeAllConnections()}
   await new Promise(r=>setTimeout(r,800));
   if(profile.startsWith(resolve('tests','.chrome-')))fs.rmSync(profile,{recursive:true,force:true,maxRetries:4});
 }
}
