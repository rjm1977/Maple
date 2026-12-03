import pg from "pg";
const workspace="fsi-360-fiction-v3";
export const schema=`CREATE TABLE IF NOT EXISTS fsi_preview_workspaces (
 id text PRIMARY KEY CHECK (id = 'fsi-360-fiction-v3'),
 revision integer NOT NULL CHECK (revision > 0),
 payload jsonb NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
)`;
export function postgresStorage(db){
 let ready;
 return async (req,res)=>{
  ready??=db.query(schema).catch(e=>{ready=null;throw e;});
  await ready;
  const send=(status,payload)=>{res.statusCode=status;res.end(JSON.stringify(payload));};
  if(req.method==="GET"){
   const row=(await db.query("SELECT revision,payload FROM fsi_preview_workspaces WHERE id=$1",[workspace])).rows[0];
   return send(200,row?{exists:true,state:row.payload,version:String(row.revision)}:{exists:false,version:null});
  }
  const {version,state}=req.body;
  if(version!==null&&!/^[1-9][0-9]{0,8}$/.test(version))return send(409,{});
  const expected=version===null?0:Number(version);
  const sql=expected===0?
   "INSERT INTO fsi_preview_workspaces(id,revision,payload) VALUES($1,1,$2::jsonb) ON CONFLICT DO NOTHING RETURNING revision":
   "UPDATE fsi_preview_workspaces SET payload=$2::jsonb, revision=revision+1, updated_at=now() WHERE id=$1 AND revision=$3 RETURNING revision";
  const args=[workspace,JSON.stringify(state)];if(expected)args.push(expected);
  const result=await db.query(sql,args);
  return result.rows.length?send(200,{state,version:String(result.rows[0].revision)}):send(409,{});
 };
}
export function configuredPostgres(){
 const connectionString=process.env.FSI_PREVIEW_DATABASE_URL;
 if(!connectionString)return null;
 return postgresStorage(new pg.Pool({connectionString,max:2,connectionTimeoutMillis:4000,query_timeout:4500,idleTimeoutMillis:10000,allowExitOnIdle:true}));
}
