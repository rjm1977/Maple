// Cross-request single-flight and fail-closed provider policy. No automatic retries.
export const enabled=(env,provider)=>env.FREE_PLAN_CONFIRMED==="yes"&&(provider==="groq"?env.GROQ_FREE_PLAN_CONFIRMED==="yes"&&!!env.GROQ_API_KEY:provider==="workers-ai"&&env.WORKERS_AI_FREE_PLAN_CONFIRMED==="yes"&&!!env.AI);
const secs=t=>Math.floor(t.getTime()/1000);
export async function acquire(db,provider,t=new Date()){
 const now=secs(t),lease=crypto.randomUUID();
 // Reserve 10 minutes in case the isolate dies before finalising. No concurrent requests.
 const r=await db.prepare("INSERT INTO fusion_ai_guard(provider,lease,next_allowed) VALUES(?,?,?) ON CONFLICT(provider) DO UPDATE SET lease=excluded.lease,next_allowed=excluded.next_allowed WHERE next_allowed<=?").bind(provider,lease,now+600,now).run();
 return r.meta?.changes===1?lease:null;
}
export async function release(db,provider,lease,ok,t=new Date()){
 // Old or interrupted attempts cannot release a newer lease. Failure keeps cooldown.
 try{await db.prepare("UPDATE fusion_ai_guard SET next_allowed=? WHERE provider=? AND lease=?").bind(secs(t)+(ok?2:600),provider,lease).run()}catch{/* Existing 10-minute lease stays closed. */}
}
