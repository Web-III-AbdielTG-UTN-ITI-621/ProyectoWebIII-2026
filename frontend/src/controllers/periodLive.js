import { API_URL } from '../services/api';
// Shared public channel: a single connection per browser tab, no private data.
// Ordinary HTTP polling remains available if the hosting proxy buffers SSE.
export const FALLBACK_MS=3000;
export const signature=value=>value?JSON.stringify([value.configurationRevision,value.period?.id,value.period?.revision,value.period?.phase,value.period?.next,value.period?.status,value.today]):'';
export async function getPublicPeriod(signal){const response=await fetch(`${API_URL}/api/periods/current`,{cache:'no-store',signal});if(!response.ok)throw new Error('No se pudo consultar la convocatoria. Intenta nuevamente.');return response.json();}
const listeners=new Set();
let state={data:null,error:''},source=null,timer=null,watchdog=null,healthy=false,controller=null,run=0;
let lastMessage=0;
const REQUEST_TIMEOUT_MS=10000;
function emit(next){state=next;for(const listener of listeners)listener(state);}
function plan(){
  clearTimeout(timer);if(!listeners.size)return;
  const boundary=state.data?.nextBoundary;
  const midnight=state.data?.today?Date.parse(state.data.today+'T00:00:00-06:00')+86400000:Infinity;
  const next=Math.min(boundary??Infinity,midnight);
  // Estimate server time using a monotonic clock, not the device's wall clock.
  const remaining=next-(state.data?.serverNow??Date.now())-(state.receivedAt===undefined?0:performance.now()-state.receivedAt);
  const delay=state.error?FALLBACK_MS:Math.max(100,Math.min(healthy?30000:FALLBACK_MS,remaining+50));
  timer=setTimeout(refresh,delay);
}
function accept(value){
  if(!listeners.size||!value||!Number.isFinite(value.serverNow))return;
  const old=state.data;
  if(old&&((value.configurationRevision??0)<(old.configurationRevision??0)||((value.configurationRevision??0)===(old.configurationRevision??0)&&value.serverNow<old.serverNow)))return;
  emit({data:value,error:'',receivedAt:performance.now()});plan();
}
async function refresh(){
  if(!listeners.size)return;
  const version=++run;clearTimeout(timer);controller?.abort();const request=new AbortController();controller=request;
  const timeout=setTimeout(()=>request.abort(),REQUEST_TIMEOUT_MS);
  try{const value=await getPublicPeriod(request.signal);if(version===run)accept(value);}
  catch(e){if(version===run)emit({...state,error:e.name==='AbortError'?'No se pudo consultar la convocatoria. Intenta nuevamente.':e.message});}
  finally{clearTimeout(timeout);if(version===run){controller=null;plan();}}
}
function markHealthy(){lastMessage=performance.now();healthy=true;plan();}
function markUnavailable(){if(healthy){healthy=false;plan();}}
function start(){
  refresh();
  if(typeof EventSource!=='undefined'){
    source=new EventSource(`${API_URL}/api/periods/stream`);
    source.addEventListener('period',e=>{try{const value=JSON.parse(e.data);if(!Number.isFinite(value?.serverNow))throw new Error('Invalid period');markHealthy();accept(value);}catch{markUnavailable();}});
    source.addEventListener('heartbeat',()=>{if(healthy)markHealthy();});
    source.addEventListener('unavailable',markUnavailable);
    source.onerror=markUnavailable;
    watchdog=setInterval(()=>{if(healthy&&performance.now()-lastMessage>22000)markUnavailable();},2000);
  }
  window.addEventListener('focus',refresh);window.addEventListener('online',refresh);document.addEventListener('visibilitychange',visible);
}
function visible(){if(document.visibilityState==='visible')refresh();}
function stop(){++run;controller?.abort();controller=null;source?.close();source=null;clearTimeout(timer);clearInterval(watchdog);healthy=false;window.removeEventListener('focus',refresh);window.removeEventListener('online',refresh);document.removeEventListener('visibilitychange',visible);state={data:null,error:''};}
export function subscribePeriod(listener){listeners.add(listener);listener(state);if(listeners.size===1)start();return()=>{listeners.delete(listener);if(!listeners.size)stop();};}
export function refreshPeriod(){return refresh();}
