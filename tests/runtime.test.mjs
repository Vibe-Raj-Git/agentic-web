import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ScriptedModel} from './scripted_model.mjs';
import {ActionRegistry} from '../runtime/actions.js';
import {AgentNetwork} from '../runtime/kernel.js';
import {runAgent} from '../runtime/runner.js';
import {TraceBus} from '../runtime/trace.js';
import {registerActions} from '../site-actions.js';
const read=f=>JSON.parse(fs.readFileSync(f));
const base='https://www.indorecity.live/',name='indore_concierge';
async function run(llm) {
 const network=new AgentNetwork(read(name+'.network.json'),name);
 const actions=new ActionRegistry();
 registerActions({register:a=>actions.register({base,network:name},a)});
 const ctx={network,manifest:read('agent-manifest.json'),actions,baseOrigin:base,
 displayOrigin:new URL(base).host,trace:new TraceBus(),isTop:true,frontMan:network.findFrontMan(),history:[],llm};
 return runAgent(ctx,ctx.frontMan,'Suggest places'+(llm.steps.length>2?' with current weather and AQI':''),null,[]);
}
const search={tool:'website_search_places',arguments:{query:'Rajwada Palace'}};
test('simple search runs locally',async()=>{
 const model=new ScriptedModel([search,{text:'Done'}]);
 await run(model);
 assert.equal(model.calls.length,2);
 assert.match(JSON.stringify(model.toolResults(1)),/rajwada-palace/);
 assert.ok(!model.toolNames(0).includes('website_get_weather'));
});
for(const available of [2,1,0]) test('delegation with '+available+' observations',async t=>{
 const calls=[];
 t.mock.method(globalThis,'fetch',async url=>{
  calls.push(url);
  return Response.json(url.endsWith('weather')?{source:'weatherapi_forecast',temp:23,humidity:50,wind:4}:
    {source:'waqi',aqi:72,stationName:'Test station'},{status:calls.length<=available?200:503});
 });
 const model=new ScriptedModel([{tool:'environment_specialist',arguments:{request:'Indore weather and AQI'}},
  {tool:'website_get_weather',arguments:{}},{tool:'website_get_aqi',arguments:{}},{text:''},search,{text:''}]);
 const chat=model.chat.bind(model);
 model.chat=async req=>{
   const i=model.calls.length;
   const reply=await chat(req);
   if(i===3){
     const [w,a]=model.toolResults(i).map(r=>r.result);
     reply.content=[w.ok?w.temp+' C':'weather unavailable',a.ok?'AQI '+a.aqi:'AQI unavailable'].join(', ');
   }
   if(i===5){
     const results=req.messages.filter(m=>m.role==='tool');
     reply.content=JSON.parse(results.at(-1).content).result.places[0].name+' '+results[0].content;
   }
   return reply;
 };
 const result=await run(model);
 assert.deepEqual(calls,['/api/weather','/api/aqi']);
 assert.ok(!model.toolNames(1).includes('website_show_place'));
 assert.match(result.text,/Rajwada Palace/);
 assert.match(result.text,available?/23 C/:/weather unavailable/);
 assert.ok(result.text.includes(available===2?'AQI 72':'AQI unavailable'));
 assert.equal(result.text.includes('23 C'),available>0);
 assert.equal(result.text.includes('AQI 72'),available===2);
});
