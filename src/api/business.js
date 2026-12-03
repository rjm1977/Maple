import stateHandler from "./state.js";
import {parseQuestion,businessReport} from "../business-answers.js";
import {maySuggest,suggestedQuestions} from "../commercial-intent.js";
const MODEL="openai/gpt-oss-20b";
const choices=Object.keys(suggestedQuestions);
const schema={type:"object",properties:{type:{type:"string",enum:choices}},required:["type"],additionalProperties:false};
const respond=(res,status,body)=>{res.statusCode=status;res.setHeader("Content-Type","application/json; charset=utf-8");res.setHeader("Cache-Control","private, no-store");res.setHeader("X-Content-Type-Options","nosniff");return res.end(JSON.stringify(body));};
async function read(){let result;await stateHandler({method:"GET"},{statusCode:200,setHeader(){},end(raw){result={status:this.statusCode,body:JSON.parse(raw)}}});return result;}
// Only called for a small allowlist of broad, unqualified questions. Choose a useful report,
// never a filter or invented fact. The user confirms before running it.
export async function classifyQuestion(question,fetcher=fetch){
 if(!maySuggest(question))return {status:"unsupported"};
 if(!process.env.GROQ_API_KEY)return {status:"not-configured"};
 const start=Date.now();let r;
 try{
 r=await fetcher("https://api.groq.com/openai/v1/chat/completions",{method:"POST",headers:{Authorization:"Bearer "+process.env.GROQ_API_KEY,"Content-Type":"application/json"},signal:AbortSignal.timeout(11000),body:JSON.stringify({model:MODEL,reasoning_effort:"low",max_completion_tokens:2200,messages:[{role:"system",content:"The user is asking a broad, unqualified sales question. Recommend exactly one useful read-only CRM report to start their review. Choose from today (due commitments and priorities), quotes (outstanding quotations), pipeline (open estimated opportunity values), renewals (upcoming and overdue contract renewals), service (equipment service reviews), training (training reviews), dormant (inactive accounts), stock (saved stock matches). For a general question about promising business, choose a relevant commercial review such as quotes or pipeline. For general priorities, today is useful. You are suggesting where to look, not claiming that any opportunity exists. Return only the JSON object with the type. The salesperson will confirm before it runs."},{role:"user",content:question}],response_format:{type:"json_schema",json_schema:{name:"fsi_report_suggestion",strict:true,schema}}})});
 }catch(e){return {status:e?.name==="TimeoutError"||e?.name==="AbortError"?"timeout":"network-error",elapsedMs:Date.now()-start};}
 const meta={httpStatus:r.status,elapsedMs:Date.now()-start};
 if(!r.ok)return {status:r.status===429?"rate-limited":"provider-error",...meta};
 let d;try{d=await r.json();}catch{return {status:"invalid-response",...meta};}
 const choice=d.choices?.[0];
 if(choice?.finish_reason==="length")return {status:"incomplete",...meta};
 let result;try{result=JSON.parse(choice?.message?.content);}catch{return {status:"invalid-json",...meta};}
 if(!result||!Object.hasOwn(suggestedQuestions,result.type)||Object.keys(result).length!==1)return {status:"invalid-classification",...meta};
 return {status:"ok",type:result.type,...meta,model:MODEL};
}
export function createBusinessHandler(loadState=read,classify=classifyQuestion){return async(req,res)=>{
 if(process.env.VERCEL_ENV!=="preview")return respond(res,404,{error:"Preview only."});
 if(req.method!=="POST"){res.setHeader("Allow","POST");return respond(res,405,{error:"Method not allowed."});}
 if(req.headers?.["sec-fetch-site"]==="cross-site")return respond(res,403,{error:"Invalid request origin."});
 let b=req.body;try{if(typeof b==="string"||Buffer.isBuffer(b))b=JSON.parse(String(b));}catch{return respond(res,400,{error:"Invalid JSON."});}
 const q=typeof b?.question==="string"?b.question.trim():"";if(!q||q.length>300)return respond(res,400,{error:"Enter a question of 1–300 characters."});
 try{
 const current=await loadState();if(current.status!==200)return respond(res,current.status,current.body);
 if(!Object.hasOwn(b,"version")||b.version!==current.body.version)return respond(res,409,{error:"Workspace changed. Reload before asking again."});
 const plan=parseQuestion(q),mode="rules";
 if(!plan){
  let suggestion=null,ai=null;
  if(maySuggest(q)){
   let r;try{r=await classify(q);}catch{r={status:"internal-error"};}
   suggestion=r&&(!r.status||r.status==="ok")&&Object.hasOwn(suggestedQuestions,r.type)?suggestedQuestions[r.type]:null;
   ai={status:suggestion?"ok":r?.status||"invalid-classification",...(Number.isInteger(r?.httpStatus)?{httpStatus:r.httpStatus}:{}),...(Number.isFinite(r?.elapsedMs)?{elapsedMs:r.elapsedMs}:{}),...(suggestion&&r?.model===MODEL?{model:MODEL}:{})};
   // Log only operational metadata, never questions, records, raw provider output or credentials.
   console.log("FSI business AI diagnostic",JSON.stringify(ai));
  }
  const message=suggestion?"I can suggest a report, but I need you to confirm that it answers your question.":ai?"AI report suggestion unavailable ("+ai.status+"). Use the suggested manual reports below. No records were changed.":"I could not interpret every restriction. Try an exact account or depot name, a supported date window, or a literal evidence search. No records were changed.";
  return respond(res,200,{supported:false,mode:suggestion?"ai-suggestion":"rules",version:current.body.version,message,suggestion,...(ai?{ai}:{}),...(ai&&!suggestion?{manualOptions:[suggestedQuestions.today,suggestedQuestions.quotes,suggestedQuestions.pipeline]}:{})});
 }
 const today=new Date().toLocaleDateString("en-CA",{timeZone:"Europe/London"}),report=businessReport(current.body.state,plan,today);
 if(report.needsClarification)return respond(res,200,{supported:false,mode,version:current.body.version,message:report.message});
 return respond(res,200,{supported:true,mode,version:current.body.version,report});
 }catch{return respond(res,500,{error:"Could not read commercial records. No changes were made."});}
};}
export default createBusinessHandler();
