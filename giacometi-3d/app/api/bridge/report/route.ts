import { env } from 'cloudflare:workers';
import { z } from 'zod';
import { stateSchema,initialState } from '../../../../lib/business';
export const dynamic='force-dynamic';
const report=z.object({printerId:z.string().min(1).max(100),status:z.enum(['idle','printing','paused','finished','error','offline','unknown']),progress:z.number().min(0).max(100).nullable(),remainingMinutes:z.number().min(0).max(100000).nullable(),job:z.string().max(300),detail:z.string().max(300)});
export async function POST(request:Request){
 if(!env.DB)return Response.json({error:'Indisponível'},{status:503});
 const token=request.headers.get('X-Giacometi-Bridge');if(!token||token.length>200)return Response.json({error:'Conector não autorizado'},{status:401});
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))).map(b=>b.toString(16).padStart(2,'0')).join('');
 const key=await env.DB.prepare('SELECT owner FROM bridge_keys WHERE token_hash = ?').bind(hash).first<{owner:string}>();if(!key)return Response.json({error:'Chave inválida'},{status:401});
 try{const text=await request.text();if(text.length>100000)return Response.json({error:'Limite excedido'},{status:413});const values=z.array(report).max(100).parse(JSON.parse(text));
 const row=await env.DB.prepare('SELECT data FROM workspaces WHERE owner = ?').bind(key.owner).first<{data:string}>();const state=row?stateSchema.parse(JSON.parse(row.data)):initialState();
 if(values.some(v=>!state.printers.some(p=>p.id===v.printerId)))return Response.json({error:'Impressora não cadastrada'},{status:400});
 const now=new Date().toISOString();if(values.length)await env.DB.batch(values.map(v=>env.DB!.prepare('INSERT INTO printer_reports (key,owner,printer_id,payload,seen) VALUES (?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET payload=excluded.payload,seen=excluded.seen').bind(key.owner+':'+v.printerId,key.owner,v.printerId,JSON.stringify(v),now)));
 return Response.json({ok:true,count:values.length},{headers:{'Cache-Control':'no-store'}});
 }catch{return Response.json({error:'Leitura inválida'},{status:400});}
}
