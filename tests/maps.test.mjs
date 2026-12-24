import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import config from '../api/config.js';
import {mapsScriptUrl,loadMaps} from '../js/maps-loader.js';

const browserKey = 'AIza'+'m'.repeat(35);
function request(t,method='GET',key=browserKey,privateKey='private-weather-fixture') {
    const env={GOOGLE_MAPS_API_KEY:key,WEATHERAPI_KEY:privateKey,AQI_API_TOKEN:'private-aqi-fixture',
        OTHER_TOKEN:'other-private-fixture'};
    const before={...process.env};
    Object.assign(process.env,env);
    t.after(()=>{for(const k of Object.keys(env)){
        if(before[k]===undefined) delete process.env[k]; else process.env[k]=before[k];
    }});
    const res={headers:{},setHeader(k,v){this.headers[k]=v},status(code){this.code=code;return this},
        json(value){this.data=value},end(){}};
    config({method,query:{callback:'unsupported',libraries:'extra',url:'untrusted'}},res);
    return res;
}
test('configuration is browser-only, same-origin and never cached',t=>{
    const r=request(t);
    assert.equal(r.code,200);
    assert.deepEqual(r.data,{mapsBrowserKey:browserKey});
    assert.match(r.headers['Cache-Control'],/no-store/);
    assert.equal(r.headers['Cross-Origin-Resource-Policy'],'same-origin');
    assert.equal(r.headers['Access-Control-Allow-Origin'],undefined);
});
test('non-GET requests disclose nothing',t=>{
    const r=request(t,'POST');
    assert.equal(r.code,405);assert.equal(r.data,undefined);
});
test('misconfigured private key is not returned',t=>{
    assert.equal(request(t,'GET',browserKey,browserKey).data.mapsBrowserKey,null);
});
test('Google script destination, callback and legacy library are fixed',()=>{
    const url=new URL(mapsScriptUrl(browserKey));
    assert.equal(url.origin+url.pathname,'https://maps.googleapis.com/maps/api/js');
    assert.deepEqual(Object.fromEntries(url.searchParams),{key:browserKey,loading:'async',libraries:'places',callback:'initMap',v:'weekly'});
    assert.throws(()=>mapsScriptUrl(browserKey+'&callback=extra'));
    assert.equal(fs.existsSync('api/maps-proxy.js'),false);
});
for(const scenario of ['timeout','missing','network','http','script','auth','constructor','late auth']){
    test('Maps fallback: '+scenario,async t=>{
        const states=[];
        let script, count=0;
        globalThis.window={};
        globalThis.document={createElement:()=>({remove(){}}),getElementById:()=>null,head:{appendChild:s=>script=s}};
        globalThis.google={maps:{event:{addListenerOnce:(_,event,fn)=>fn()}}};
        t.after(()=>{delete globalThis.window;delete globalThis.document;delete globalThis.google});
        t.mock.method(globalThis,'fetch',async (path,opts)=>{
            assert.equal(path,'/api/config');assert.equal(opts.cache,'no-store');assert.equal(opts.credentials,'omit');
            if(scenario==='network')throw Error('sensitive');
            return Response.json({mapsBrowserKey:scenario==='missing'?null:browserKey},{status:scenario==='http'?503:200});
        });
        await loadMaps(()=>{count++;if(scenario==='constructor')throw Error('private');return {}},
            state=>states.push(state),scenario==='timeout'?10:2000);
        if(scenario==='timeout')await new Promise(r=>setTimeout(r,30));
        if(scenario==='script')script.onerror();
        if(scenario==='auth')window.gm_authFailure();
        if(scenario==='constructor'||scenario==='late auth')window.initMap();
        if(scenario==='late auth')window.gm_authFailure();
        window.initMap();
        assert.equal(count,['constructor','late auth'].includes(scenario)?1:0);
        assert.equal(states.at(-1),'unavailable');
        if(scenario==='late auth')assert.ok(states.includes('ready'));
    });
}
