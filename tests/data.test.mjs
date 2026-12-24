import test from 'node:test';
import assert from 'node:assert/strict';
import {places,categories,searchPlaces} from '../js/places.js';
import {getWeather,getAqi} from '../js/city-data.js';
test('catalogue integrity',()=>{
 assert.equal(places.length,113); assert.equal(categories.length,10);
 assert.equal(new Set(places.map(p=>p.id)).size,113);
 assert.ok(places.every(p=>p.id && p.address && Number.isFinite(p.lat)&&Number.isFinite(p.lng)));
});
test('search',()=>{
 assert.equal(searchPlaces({query:'RAJWADA PALACE'}).places[0].id,'rajwada-palace');
 assert.equal(searchPlaces({category:'hotel',limit:1}).places.length,1);
 assert.equal(searchPlaces({query:'<invalid>'}).totalMatches,0);
});
for(const [kind,data,ok] of [
 ['weather',{source:'weatherapi_forecast',temp:30,humidity:67,wind:0,last_updated:'bad'},true],
 ['aqi',{source:'waqi',aqi:0},true],['aqi',{source:'waqi',aqi:-1},false],
 ['weather',{source:'weatherapi_forecast',temp:null,humidity:32,wind:10},false],
 ['aqi',{fallback:true},false],['weather',null,false],['weather','invalid',false],['aqi','timeout',false]
]) test(kind+' '+JSON.stringify(data),async t=>{
 t.mock.method(globalThis,'fetch',async()=>{if(data==='timeout')throw Error('private');return new Response(data==='invalid'?data:JSON.stringify(data),{status:data?200:503})});
 const r=await (kind==='aqi'?getAqi:getWeather)();
 assert.equal(r.ok,ok); if(ok)assert.equal(r.timestamp,null);
});

import {observationTimeIST} from '../js/city-data.js';
test('provider times are shown in India time including an age warning',()=>{
 assert.equal(observationTimeIST('2024-02-02T03:30:00Z'),observationTimeIST('2024-02-02 09:00'));
 assert.match(observationTimeIST('2024-02-02 09:00'),/09:00 IST .*over an hour old/);
 for(const value of [null,'2024-02-31 15:00','bad','2100-01-01 00:00'])assert.equal(observationTimeIST(value),null);
});
