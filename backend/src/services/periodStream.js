import { db } from '../config/firebase.js';
import { initialConfiguration, publicPeriod } from '../validators/periodRules.js';

// One read-only Firestore listener per process, shared by public SSE clients.
// Never send staff assignments, application data or the private configuration.
const clients=new Set();
let unsubscribe=null, configuration=null, boundaryTimer=null, generation=0;
const ref=db.collection('applicationPeriods').doc('configuration');
function send(res,event,data){
  if(res.destroyed||res.writableEnded)return;
  // A stalled client must not accumulate unbounded buffered messages.
  if(res.writableLength>65536){res.end();return;}
  try{res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);}catch{res.end();}
}
function publish(){
  clearTimeout(boundaryTimer);
  if(!configuration||!clients.size)return;
  const value=publicPeriod(configuration);
  for(const res of clients)send(res,'period',value);
  // Wake at the actual boundary; cap long timeouts to Node's timer range.
  const midnight=Date.parse(value.today+'T00:00:00-06:00')+86400000;
  const next=Math.min(value.nextBoundary??Infinity,midnight);
  boundaryTimer=setTimeout(publish,Math.max(1,Math.min(2147483647,next-Date.now())));
  boundaryTimer.unref?.();
}
function stop(){generation++;unsubscribe?.();unsubscribe=null;configuration=null;clearTimeout(boundaryTimer);}
export function streamPeriod(req,res){
  res.set({'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-store, no-transform','X-Accel-Buffering':'no'});
  res.flushHeaders();res.write('retry: 2000\n\n');
  clients.add(res);
  const heartbeat=setInterval(()=>send(res,'heartbeat',{}),10000);heartbeat.unref?.();
  let removed=false;
  function remove(){if(removed)return;removed=true;clearInterval(heartbeat);clients.delete(res);if(!clients.size)stop();}
  res.on('close',remove);res.on('error',remove);
  if(configuration)send(res,'period',publicPeriod(configuration));
  if(!unsubscribe){
    const token=++generation;
    try{unsubscribe=ref.onSnapshot(s=>{if(token!==generation)return;configuration=s.exists?s.data():initialConfiguration();publish();},()=>{
      if(token!==generation)return;
      for(const client of [...clients]){send(client,'unavailable',{});client.end();}
      stop();
    });}catch{for(const client of [...clients])client.end();stop();}
  }
}
