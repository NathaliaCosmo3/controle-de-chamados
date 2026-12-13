import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../chatgpt-auth';
import { initialState, applyAction, stateSchema } from '../../../lib/business';
export const dynamic='force-dynamic';
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(){
 const user=await getChatGPTUser();if(!user)return json({error:'Entre com sua conta para acessar seus dados.'},401);
 try{if(!env.DB)throw Error('Banco de dados indisponível.');const row=await env.DB.prepare('SELECT data, revision FROM workspaces WHERE owner = ?').bind(user.userId).first<{data:string;revision:number}>();const reports=await env.DB.prepare('SELECT printer_id, payload, seen FROM printer_reports WHERE owner = ?').bind(user.userId).all<{printer_id:string;payload:string;seen:string}>();const telemetry=Object.fromEntries(reports.results.map(r=>[r.printer_id,{...JSON.parse(r.payload),seen:r.seen}]));return json({state:row?stateSchema.parse(JSON.parse(row.data)):initialState(),revision:row?.revision??0,telemetry});}catch(e){console.error('workspace read',e);return json({error:'Não foi possível carregar os dados. Tente novamente.'},503);}
}
export async function POST(request:Request){
 const user=await getChatGPTUser();if(!user)return json({error:'Entre com sua conta para salvar seus dados.'},401);
 const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)return json({error:'Origem inválida.'},403);
 if(!request.headers.get('content-type')?.includes('application/json'))return json({error:'Formato inválido.'},415);
 try{
  const raw=await request.text();if(raw.length>2000000)return json({error:'Solicitação muito grande.'},413);
  const input=JSON.parse(raw);if(!Number.isInteger(input.revision)||input.revision<0)return json({error:'Versão inválida.'},400);
  const db=env.DB;if(!db)return json({error:'Banco de dados indisponível.'},503);
  const row=await db.prepare('SELECT data, revision FROM workspaces WHERE owner = ?').bind(user.userId).first<{data:string;revision:number}>();
  if((row?.revision??0)!==input.revision)return json({error:'Seus dados mudaram em outra janela. Atualize a página e tente novamente.'},409);
  const next=applyAction(row?stateSchema.parse(JSON.parse(row.data)):initialState(),input.action);
  const now=new Date().toISOString();const result=row?await db.prepare('UPDATE workspaces SET data = ?, revision = revision + 1, updated_at = ? WHERE owner = ? AND revision = ?').bind(JSON.stringify(next),now,user.userId,input.revision).run():await db.prepare('INSERT OR IGNORE INTO workspaces (owner, data, revision, updated_at) VALUES (?, ?, 1, ?)').bind(user.userId,JSON.stringify(next),now).run();
  if(!result.meta.changes)return json({error:'Outra alteração foi salva. Atualize a página para continuar.'},409);
  return json({state:next,revision:input.revision+1});
 }catch(e){if(e&&typeof e==='object'&&'issues' in e){const issue=(e as {issues:{message:string}[]}).issues[0];return json({error:issue?.message||'Revise os campos informados.'},400);}if(e instanceof SyntaxError)return json({error:'Solicitação inválida.'},400);return json({error:e instanceof Error?e.message:'Não foi possível salvar.'},400);}
}
