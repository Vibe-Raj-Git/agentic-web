import test from 'node:test';
import assert from 'node:assert/strict';
import {registerActions,requestMap} from '../site-actions.js';
const actions={};
registerActions({register:a=>actions[a.name]=a});
for(const [name,args] of [['search_places',{}],['search_places',{limit:11,query:'a'}],
 ['search_places',{query:'a'.repeat(101)}],['search_places',{category:'unknown'}],
 ['show_place',{lat:1}],['show_place',{placeId:'bad'}],['get_weather',{url:'x'}],['get_aqi',{key:'x'}]])
 test('reject '+name+JSON.stringify(args),async()=>assert.equal((await actions[name].execute(args)).ok,false));
for(const mode of ['allow','deny','abort','expiry','missing']) test('map '+mode,async t=>{
 let calls=0;
 const ctl=new AbortController();
 const page={mapReady:()=>mode!=='missing',confirmMap:async()=>{
   if(mode==='abort')ctl.abort();
   if(mode==='expiry')t.mock.method(Date,'now',()=>Infinity);
   return mode!=='deny';
 },showPlace:id=>{calls++;return {ok:true,placeId:id}}};
 const r=await requestMap({placeId:'rajwada-palace'},{signal:ctl.signal},page);
 assert.equal(r.ok,mode==='allow');assert.equal(calls,Number(r.ok));
});
