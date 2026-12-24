import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {dispatchToolCall} from '../runtime/runner.js';
import {TraceBus} from '../runtime/trace.js';
import {registerActions} from '../bridge/bridge-actions.js';
const json=f=>JSON.parse(fs.readFileSync(f));
test('production bridge has no approved origins',()=>{
 const entries=[];
 registerActions({register:a=>entries.push(a)});
 assert.deepEqual(entries.map(e=>e.name),['search_places']);
 for(const e of entries){
   assert.equal(e.effect,'read');assert.deepEqual(e.callerOrigins,[]);
   assert.equal(e.availability,'bridge');
 }
 const m=json('agent-manifest.json');
 assert.equal(m.peer_policy.mode,'closed');
 assert.deepEqual(m.allowed_peers,[]);
});
for(const decision of ['decline','allow'])test('consent before local peer resolution '+decision,async()=>{
 const events=[];
 const url='http://localhost:8080/indore_concierge';
 const ctx={baseOrigin:'http://127.0.0.1:8081',trace:new TraceBus(),slyData:{private:'local'},
   history:['private conversation'],byokKey:'caller-only-fake-value',
   requestConsent:async card=>{events.push('ask');assert.equal(card.requestText,'Indore weather');return decision},
   resolveRemote:async target=>{
     events.push('resolve');assert.equal(target,url);
     return {invoke:async req=>{
       events.push('invoke');
       assert.doesNotMatch(JSON.stringify(req),/private|caller-only-fake-value/);
       return {result:'public observation',slyData:{hidden:'ignore'}};
     }};
   }};
 const result=await dispatchToolCall(ctx,{kind:'remote',url,callerSpec:{}},{request:'Indore weather'},null,[]);
 assert.deepEqual(events,decision==='allow'?['ask','resolve','invoke']:['ask']);
 assert.match(result,decision==='allow'?/public observation/:/declined/);
 assert.deepEqual(ctx.slyData,{private:'local'});
});
test('all SDK runtime files are byte identical',()=>{
 const source='../agentic-web-sdk/skills/agentify-website/runtime/';
 const files=dir=>fs.readdirSync(dir,{recursive:true}).filter(f=>fs.statSync(dir+f).isFile()).sort();
 assert.deepEqual(files('runtime/'),files(source));
 for(const f of files(source))assert.ok(fs.readFileSync('runtime/'+f).equals(fs.readFileSync(source+f)),f);
});
test('public artifact headers and narrowly scoped framing',()=>{
 const {headers}=json('vercel.json');
 const frame=headers.find(r=>r.headers.some(h=>h.key==='X-Frame-Options'));
 const re=new RegExp('^'+frame.source+'$');
 for(const path of ['/','/index.html','/privacy.html','/bridge/agent-manifest.json','/api/config'])assert.match(path,re);
 assert.doesNotMatch('/bridge/action-bridge.html',re);
 for(const f of ['agent-manifest.json','indore_concierge.network.json','links.json','agent-mcp.json','.well-known/nsdeploy.json','.well-known/nsdeploy-agent.json']){
  assert.ok(json(f));assert.ok(headers.find(r=>r.source==='/'+f).headers.some(h=>h.key==='Access-Control-Allow-Origin'&&h.value==='*'));
 }
});
import {places} from '../js/places.js';
import {createHash} from 'node:crypto';
test('catalogue matches baseline rows in order',()=>{
 const rows=places.map(({id,...row})=>row);
 assert.equal(createHash('sha256').update(JSON.stringify(rows)).digest('hex'),'e26d12ba595b9e22194e8b1f8118f42efad41889633db00c22f6a6f497350813');
});
test('unconfigured provider APIs fail without credential details',async t=>{
 for(const [file,key] of [['weather','WEATHERAPI_KEY'],['aqi','AQI_API_TOKEN'],['config','GOOGLE_MAPS_API_KEY']]){
   const handler=(await import('../api/'+file+'.js')).default;
   const response={setHeader(){},status(n){this.code=n;return this},json(v){this.data=v}};
   t.mock.method(console,'error',()=>{});
   const old=process.env[key];delete process.env[key];
   try { await handler({method:"GET"},response); } finally {if(old!==undefined)process.env[key]=old}
   if(file==='config')assert.deepEqual(response.data,{mapsBrowserKey:null});
   else {assert.equal(response.code,503);assert.equal(response.data.fallback,true)}
 }
});

for(const kind of ['weather','aqi']) test(kind+' denies cross-site browser reads before contacting providers',async()=>{
 const handler=(await import('../api/'+kind+'.js')).default;
 const headers={};
 const res={setHeader(k,v){headers[k]=v},status(n){this.code=n;return this},json(d){this.body=d}};
 await handler({headers:{'sec-fetch-site':'cross-site'}},res);
 assert.equal(res.code,403);
 assert.equal(headers['Access-Control-Allow-Origin'],undefined);
 assert.equal(headers['Cross-Origin-Resource-Policy'],'same-origin');
 assert.deepEqual(res.body,{fallback:true});
});
