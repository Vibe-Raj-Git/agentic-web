export function classify(value) {
  const [category,cls]=[
    [50,'Good','good'],[100,'Moderate','moderate'],[150,'Unhealthy for Sensitive Groups','poor'],
    [200,'Unhealthy','poor'],[300,'Very Unhealthy','severe'],[Infinity,'Hazardous','severe']
  ].find(([max])=>value<=max).slice(1);
  return {category,cls:'aqi-'+cls};
}
const label=s=>typeof s==='string' && s.length<=120 && !/[<>\x00-\x1f]/.test(s)?s.trim()||null:null;
function observation(s) {
  if (!label(s) || !/^\d{4}-\d\d-\d\d[ T]\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)?$/.test(s)) return null;
  const t=Date.parse(s.replace(' ','T')+(/Z$|[+-]\d\d:\d\d$/.test(s)?'':'+05:30'));
  return Number.isFinite(t) && t<=Date.now()+300000 && new Date(Date.parse(s.slice(0,10))).toISOString().startsWith(s.slice(0,10))?s:null;
}
export function observationTimeIST(timestamp) {
  const valid=observation(timestamp);
  if (!valid) return null;
  const instant=valid.replace(' ','T')+(/Z$|[+-]\d\d:\d\d$/.test(valid)?'':'+05:30');
  const date=new Date(instant);
  const formatted=new Intl.DateTimeFormat('en-GB',{
    timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric',
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'
  }).format(date);
  return formatted+' IST'+(Date.now()-date.getTime()>3600000?' (over an hour old)':'');
}
async function load(kind,signal) {
  const failure={ok:false,reason:kind+' observation unavailable.'};
  try {
    const timeout=AbortSignal.timeout(9000);
    const response=await fetch('/api/'+kind,{credentials:'omit',redirect:'error',
      signal:signal?AbortSignal.any([signal,timeout]):timeout});
    if (!response.ok) return failure;
    const d=await response.json();
    if (!d || d.fallback) return failure;
    if (kind==='aqi') {
      if (!Number.isFinite(d.aqi)||d.aqi<0||d.source!=='waqi') return failure;
      return {ok:true,source:'WAQI',aqi:d.aqi,category:classify(d.aqi).category,
        stationName:label(d.stationName),timestamp:observation(d.timestamp),observationTimeIST:observationTimeIST(d.timestamp),retrievedAt:observation(d.retrievedAt)};
    }
    const {temp,humidity,wind}=d;
    if (d.source!=='weatherapi_forecast'||![temp,humidity,wind].every(Number.isFinite)
        ||humidity<0||humidity>100||wind<0) return failure;
    return {ok:true,source:'WeatherAPI',temp,humidity,wind,condition:label(d.condition),timestamp:observation(d.last_updated),observationTimeIST:observationTimeIST(d.last_updated)};
  } catch { return failure; }
}
export const getWeather=signal=>load('weather',signal);
export const getAqi=signal=>load('aqi',signal);
