// Runs in an isolated Chrome page with real Vercel handlers and a scripted model.
// Only allowlisted trace names and assertion flags leave the browser.
export async function scriptedAcceptance() {
 const {engine,trace}=window.__nsweb;
 const {runAgent}=await import('/runtime/runner.js');
 const {network,manifest,base}=engine.top;
 const receipt=(messages,name)=>{
   const message=messages.find(m=>m.role==='tool'&&m.tool_call_id===name);
   return message && JSON.parse(message.content).result;
 };
 const delegate='environment_specialist', weather='website_get_weather', aqi='website_get_aqi',
       search='website_search_places', show='website_show_place';
 const cases=[
  ['weather',[delegate,weather,'report']],
  ['aqi',[delegate,aqi,'report']],
  ['tourism',[search]],
  ['outing',[delegate,weather,aqi,'report',search]],
  ['approve',[search,show]],['reject',[search,show]]
 ];
 const summaries=[];
 // Observe the real Maps objects in this disposable Chrome page.
 const opens=[],centres=[];
 const maps=google.maps.Map.prototype,setCenter=maps.setCenter;
 maps.setCenter=function(point){
   centres.push(point);
   return setCenter.apply(this,arguments);
 };
 const proto=google.maps.InfoWindow.prototype,open=proto.open;
 proto.open=function(map,marker){
   if(marker?.getTitle)opens.push({map,marker,info:this});
   return open.apply(this,arguments);
 };
 const snapshot=()=>{
   const last=opens.at(-1);
   return JSON.stringify([centres.length,opens.length,last?.map.getCenter().toJSON(),last?.map.getZoom(),
     last?.marker.getTitle(),last?.info.getContent(),last?.info.get('map')!=null]);
 };
 for(const [name,steps] of cases){
   const place=name==='reject'?'Lal Bagh Palace':'Rajwada Palace';
   const before=snapshot();
   const start=trace.events.length;
   let step=0,clicked=false;
   const llm={async chat({messages,tools}){
     const action=steps[step++];
     if(action==='report'){
       const w=receipt(messages,weather),a=receipt(messages,aqi);
       if(steps.includes(weather)&&(!w?.ok||!w.observationTimeIST))throw Error('weather');
       if(steps.includes(aqi)&&(!a?.ok||!a.stationName||!a.observationTimeIST))throw Error('aqi');
       return {content:[w?.observationTimeIST,a?.stationName,a?.observationTimeIST].filter(Boolean).join(' | '),toolCalls:[]};
     }
     if(!action){
       if(steps.includes(delegate)&&!messages.some(m=>m.role==='tool'&&m.content.includes('IST')))throw Error('delegation');
       if(steps.includes(search)&&!receipt(messages,search)?.places?.length)throw Error('catalogue');
       if(steps.includes(show)&&receipt(messages,show)?.ok!==(name==='approve'))throw Error('map');
       if(name==='reject'&&!receipt(messages,show)?.reason?.includes('cancelled'))throw Error('decline');
       return {content:'Script completed',toolCalls:[]};
     }
     if(!tools.some(t=>t.function.name===action))throw Error('not offered');
     let args={};
     if(action===delegate)args={request:name};
     if(action===search)args=steps.includes(show)?{query:place}:{category:'tourist',limit:3};
     if(action===show){
       args={placeId:receipt(messages,search).places[0].id};
       setTimeout(()=>{
         const btn=document.querySelector('.map-review button:'+(name==='approve'?'last-child':'first-of-type'));
         if(btn){clicked=before===snapshot()&&btn.closest('.map-review').textContent.includes(place);btn.click()}
       },50);
     }
     return {content:'',toolCalls:[{id:action,type:'function',function:{name:action,arguments:JSON.stringify(args)}}]};
   }};
   const ctx={network,manifest,actions:engine.actions,baseOrigin:base,displayOrigin:location.host,
     trace,isTop:true,frontMan:network.findFrontMan(),history:[],llm};
   const result=await runAgent(ctx,ctx.frontMan,steps.includes(show)?'Show '+place+' on the map.':name,null,[]);
   if(steps.includes(show)){
     await new Promise(resolve=>setTimeout(resolve,900));
     const last=opens.at(-1);
     if(name==='approve'){
       if(!centres.some(p=>p.lat===22.7186&&p.lng===75.8552)||last?.marker.getTitle()!==place||last.marker.getMap()!==last.map||
         !last.info.getContent().includes(place)||!last.info.get('map')||
         ![...document.querySelectorAll('.gm-style-iw')].some(el=>el.textContent.includes(place)))throw Error('popup');
     }else if(snapshot()!==before||document.querySelector('.map-review'))throw Error('late mutation');
   }
   const spans=trace.events.slice(start).filter(e=>e.phase==='start'&&['agent','tool'].includes(e.kind));
   const sequence=spans.map(e=>e.agent||e.tool);
   const expected=['city_concierge',...steps.filter(x=>x!=='report').flatMap(x=>x===delegate?[x,x]:[x])];
   const ok=result.text==='Script completed'&&JSON.stringify(sequence)===JSON.stringify(expected)&&(!steps.includes(show)||clicked);
   summaries.push({name,ok,trace:sequence.map(x=>expected.includes(x)?x:'unexpected')});
 }
 maps.setCenter=setCenter;
 proto.open=open;
 const {renderMarkdown}=await import('/runtime/cruse-render.js');
 const msg=document.createElement('div');
 msg.className='ns-msg bot';
 document.querySelector('#agent-app').append(msg);
 renderMarkdown(msg,'1. **One**\n\n2. Two\n\n3. Three\n# Heading\n- Bullet\n1. New');
 const lists=msg.querySelectorAll('ol');
 const numbering=lists.length===4&&msg.querySelector('ul li')&&msg.querySelector('strong')&&
   getComputedStyle(lists[1]).counterSet==='none'&&getComputedStyle(lists[3]).counterSet.includes('indore-item')&&
   getComputedStyle(lists[2].firstChild,'::marker').content.includes('counter(indore-item)');
 msg.remove();
 const row=document.querySelector('#agent-app .ns-row');
 const contrast=!!row&&getComputedStyle(row).backgroundColor==='rgb(35, 53, 75)'&&
   getComputedStyle(row).color==='rgb(245, 248, 255)';
 summaries.push({name:'rendering',ok:!!numbering&&contrast,trace:[]});
 return summaries;
}
