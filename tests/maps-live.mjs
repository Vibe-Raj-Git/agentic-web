import {scriptedAcceptance} from './scripted-acceptance.mjs';
// Opt-in live test, separate from offline CI. Google Maps usage may count toward quota.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {resolve} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {CdpPipe} from '../../agentic-web-sdk/conformance/cdp_pipe.mjs';

const profile = mkdtempSync(resolve('tests','.chrome-live-'));
const chrome = spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless=new','--no-first-run','--disable-extensions','--disable-background-networking',
     '--user-data-dir='+profile,'--remote-debugging-pipe','about:blank'],
    {windowsHide:true,stdio:['ignore','ignore','ignore','pipe','pipe']});
const pipe = new CdpPipe(chrome.stdio[3],chrome.stdio[4]);
const closed = once(chrome,'exit');
try {
    const {targetId} = await pipe.send('Target.createTarget',{url:'about:blank'});
    const {sessionId} = await pipe.send('Target.attachToTarget',{targetId,flatten:true});
    const send = (name,args={})=>pipe.send(name,args,sessionId);
    const recognized = /RefererNotAllowedMapError|ApiNotActivatedMapError|InvalidKeyMapError|BillingNotEnabledMapError|OverQuotaMapError|LegacyApiNotActivatedMapError|ApiTargetBlockedMapError|ERR_[A-Z_]+/;
    const issues = new Set();
    let sameOriginReferrer = false;
    pipe.onEvent(({method,params})=>{
        if (method==='Network.requestWillBeSent' && params.request.url.startsWith('https://maps.googleapis.com/maps/api/js?')) {
            sameOriginReferrer = params.request.headers.Referer === 'http://'+host+':3000/';
        }
        if (['Log.entryAdded','Runtime.exceptionThrown','Runtime.consoleAPICalled','Network.loadingFailed'].includes(method)) {
            const match=JSON.stringify(params).match(recognized);
            if (match) issues.add(match[0]);
        }
    });
    for (const domain of ['Page','Network','Runtime','Log']) await send(domain+'.enable');
    await send('Emulation.setDeviceMetricsOverride',{width:1360,height:900,deviceScaleFactor:1,mobile:false});
    const host=process.argv.includes('--localhost')?'localhost':'127.0.0.1';
    await send('Page.navigate',{url:'http://'+host+':3000/'});
    let ready = false;
    for (let i=0;i<55;i++) {
        await wait(500);
        const {result} = await send('Runtime.evaluate',{expression:
            "document.querySelector('#mapStatus')?.dataset.state",returnByValue:true});
        if (result.value==='unavailable') break;
        if (result.value==='ready') {ready=true;break;}
    }
    if (!ready) {
        const diag=await send('Runtime.evaluate',{expression:`({
          panel:!!document.querySelector('#mapStatus'),canvas:!!document.querySelector('#indoreMap'),width:document.querySelector('#indoreMap')?.offsetWidth,height:document.querySelector('#indoreMap')?.offsetHeight,
          failure:document.querySelector('#mapStatus')?.dataset.state==='unavailable',
          mapClass:!!window.google?.maps?.Map,places:!!window.google?.maps?.places,library:!!window.google?.maps,rendered:!!document.querySelector('.gm-style'),
          errorPanel:!!document.querySelector('.gm-err-container'),
          config:performance.getEntriesByType('resource').some(e=>e.name.endsWith('/api/config')),
          googleLoader:performance.getEntriesByType('resource').some(e=>e.name.startsWith('https://maps.googleapis.com/maps/api/js?'))
        })`,returnByValue:true});
        const fallback = await send('Runtime.evaluate',{expression:`(async()=>{
            const el=s=>document.querySelector(s);
            const d=await import('/js/dashboard.js');
            const ok=document.querySelectorAll('#placesList li').length===113;
            el('[data-category="hotel"]').click();
            return {
              fallback:el('#mapStatus').dataset.state==='unavailable'&&!el('#mapStatus').hidden,
              mapBlocked:!d.mapReady() && el('#locateMeBtn').inert,
              catalogue:ok && document.querySelectorAll('#placesList li').length===13,
              assistant:!!el('#ns-input'),
              observations:/[0-9]/.test(el('#tempValue').textContent)&&/[0-9]/.test(el('#aqiValue').textContent)
            };
        })()`,awaitPromise:true,returnByValue:true});
        console.log('Initialization signals',diag.result.value,Array.from(issues),{sameOriginReferrer});
        console.log('Live fallback checks',fallback.result.value);
        throw Error();
    }
    await wait(1800);
    const {result} = await send('Runtime.evaluate',{awaitPromise:true,returnByValue:true,expression:`
        (async()=>{
            const el=s=>document.querySelector(s);
            const dashboard=await import('/js/dashboard.js');
            const checks={
                tilesLoaded:el('#mapStatus').dataset.state==='ready' && dashboard.mapReady(),
                rendered:!!el('#indoreMap .gm-style')&&!el('#indoreMap .gm-err-container'),
                places:!!google.maps.places?.PlacesService,
                directions:!!google.maps.DirectionsService,
                geocoding:!!google.maps.Geocoder,
                traffic:!!google.maps.TrafficLayer,
                streetView:!!google.maps.StreetViewPanorama,
                catalogue:document.querySelectorAll('#placesList li').length===113
            };
            el('[data-category="hotel"]').click();
            checks.filter=document.querySelectorAll('#placesList li').length===13;
            const {requestMap}=await import('/site-actions.js');
            for (const yes of [false,true]) {
                const pending=requestMap({placeId:'rajwada-palace'});
                el(yes?'.map-review button:last-child':'.map-review button').click();
                checks[yes?'approved':'declined']=(await pending).ok===yes;
            }
            return checks;
        })()`});
    const checks=result.value;
    if (!checks || Object.values(checks).some(v=>typeof v!=='boolean')) throw Error();
    console.log('Live Maps browser checks',checks);
    if (process.argv.includes('--trace')) {
        const evidence=await send('Runtime.evaluate',{awaitPromise:true,returnByValue:true,
            expression:'('+scriptedAcceptance.toString()+')()'});
        if(evidence.exceptionDetails){
            console.error('Scripted acceptance failed',evidence.exceptionDetails.exception?.className,
                evidence.exceptionDetails.lineNumber,evidence.exceptionDetails.stackTrace?.callFrames.map(f=>f.lineNumber));
            process.exitCode=1;
        } else {
            const runs=evidence.result.value;
            console.log('Scripted tool traces',JSON.stringify(runs));
            if(runs.length!==7||runs.some(r=>!r.ok)) process.exitCode=1;
        }
    }
    if (Object.keys(checks).length!==11 || Object.values(checks).includes(false)) process.exitCode=1;
} catch {
    console.error('Live Maps initialization or checks failed. Check local connectivity, Chrome and Maps restrictions.');
    process.exitCode=1;
} finally {
    await pipe.send('Browser.close').catch(()=>chrome.kill());
    await closed;
    if(profile.startsWith(resolve('tests','.chrome-live-')))rmSync(profile,{recursive:true,force:true,maxRetries:5});
}
