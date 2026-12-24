import {reads,action} from './js/public-actions.js';
import {places} from './js/places.js';
import {mapReady,showPlace} from './js/dashboard.js';

function confirmMap(place,signal) {
  return new Promise(resolve=>{
    const dialog=document.createElement('dialog');
    dialog.className='map-review';
    const title=document.createElement('h2');
    title.id='map-review-title';
    title.textContent='Show '+place.name+' on the map?';
    dialog.setAttribute('aria-labelledby',title.id);
    const details=document.createElement('p');
    details.textContent='Center and zoom the IndoreCity map at '+place.address+
      ' (show_place on '+location.origin+', placeId: '+place.id+').';
    const cancel=document.createElement('button'),approve=document.createElement('button');
    cancel.textContent='Cancel';
    approve.textContent='Show on map';
    const finish=value=>{
      signal.removeEventListener('abort',abort);
      dialog.remove();
      resolve(value);
    };
    const abort=()=>finish(false);
    cancel.onclick=abort;
    approve.onclick=()=>finish(true);
    dialog.oncancel=dialog.onclose=abort;
    dialog.append(title,details,cancel,approve);
    document.body.append(dialog);
    signal.addEventListener('abort',abort,{once:true});
    try {dialog.showModal();cancel.focus();} catch {abort();}
  });
}
export async function requestMap({placeId},{signal}={},page={mapReady,showPlace,confirmMap}) {
  const place=places.find(p=>p.id===placeId);
  if (!place || !page.mapReady()) return {ok:false,reason:'Place or map unavailable.'};
  const deadline=Date.now()+30000;
  const timeout=AbortSignal.timeout(30000);
  const active=signal?AbortSignal.any([signal,timeout]):timeout;
  const declined={ok:false,reason:'Map change cancelled or expired.'};
  if (active.aborted || await page.confirmMap(place,active)!==true ||
      active.aborted || Date.now()>=deadline) return declined;
  return page.showPlace(placeId);
}
export function registerActions(actions) {
  for (const read of reads) actions.register(read);
  actions.register({...action('show_place','Ask to center the map on a catalogue ID from search_places.',
    {placeId:{type:'string'}},requestMap,['placeId']),effect:'write',timeoutMs:35000});
}
