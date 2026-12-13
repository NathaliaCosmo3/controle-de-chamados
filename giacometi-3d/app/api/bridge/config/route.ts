import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../../chatgpt-auth';
import { initialState, stateSchema } from '../../../../lib/business';
export const dynamic='force-dynamic';
export async function POST(request:Request){
 const user=await getChatGPTUser();if(!user)return Response.json({error:'Entre para configurar a conexão.'},{status:401});
 const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)return Response.json({error:'Origem inválida.'},{status:403});
 if(!env.DB||!env.SITE_BRIDGE_TOKEN||!env.SITE_PUBLIC_ORIGIN)return Response.json({error:'O conector precisa ser configurado no servidor.'},{status:503});
 const row=await env.DB.prepare('SELECT data FROM workspaces WHERE owner = ?').bind(user.userId).first<{data:string}>();
 const state=row?stateSchema.parse(JSON.parse(row.data)):initialState();
 const token=crypto.randomUUID()+crypto.randomUUID();const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))).map(b=>b.toString(16).padStart(2,'0')).join('');
 await env.DB.prepare('INSERT INTO bridge_keys (owner,token_hash) VALUES (?,?) ON CONFLICT(owner) DO UPDATE SET token_hash=excluded.token_hash').bind(user.userId,hash).run();
 const config={site_url:env.SITE_PUBLIC_ORIGIN,site_token:env.SITE_BRIDGE_TOKEN,bridge_token:token,interval_seconds:20,printers:state.printers.map(p=>({id:p.id,name:p.name,kind:/bambu/i.test(p.model+p.name)?'bambu':'flashforge',host:'',serial:'',access_code:'',ca_file:''}))};
 return Response.json(config,{headers:{'Cache-Control':'no-store','Content-Disposition':'attachment; filename="giacometi_config.json"'}});
}
