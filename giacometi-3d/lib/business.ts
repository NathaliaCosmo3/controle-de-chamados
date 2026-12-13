import { z } from 'zod';
const text = z.string().trim().max(4000);
const name = text.min(1).max(180);
const amount = z.number().finite().min(0).max(1e12);
const cents = amount.int();
const id = z.string().min(1).max(100);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>!Number.isNaN(Date.parse(v)),'Data inválida');
const settingsSchema = z.object({name,document:text,phone:text,email:text,address:text,terms:text,validity:z.number().int().min(1).max(365),tariff:amount,watts:amount,machineRate:amount,laborRate:amount,margin:z.number().min(0).max(95),fees:z.number().min(0).max(95)}).refine(v=>v.margin+v.fees<100,'Margem e taxas devem somar menos de 100%');
const spoolSchema=z.object({id,name,material:name,brand:text,color:name,hex:z.string().regex(/^#[0-9a-fA-F]{6}$/),capacity:z.number().positive().max(100000),remaining:amount,priceCents:cents,createdAt:date}).refine(v=>v.remaining<=v.capacity,'Peso restante maior que a capacidade');
const usageSchema=z.object({spoolId:id,grams:z.number().positive().max(1000000)});
const itemSchema=z.object({id,description:name,quantity:z.number().int().min(1).max(100000),unitCents:cents,costCents:cents,materials:z.array(usageSchema).max(40)});
const quoteSchema=z.object({id,number:name,client:name,contact:text,document:text,address:text,date,validUntil:date,delivery:text,terms:text,notes:text,items:z.array(itemSchema).min(1).max(100),shippingCents:cents,discountCents:cents,status:z.enum(['draft','sent','approved','declined']),company:settingsSchema});
const paymentSchema=z.object({id,date,cents:z.number().int().min(-1e12).max(1e12),method:text});
const saleSchema=z.object({id,quoteId:id,date,status:z.enum(['confirmed','producing','ready','delivered','cancelled']),consumed:z.boolean(),payments:z.array(paymentSchema).max(200)});
const movementSchema=z.object({id,spoolId:id,date,grams:z.number().finite().min(-1e9).max(1e9),reason:name,saleId:text});
const printerSchema=z.object({id,name,model:text,status:z.enum(['available','printing','maintenance','offline','unknown']),notes:text});
export const stateSchema=z.object({schemaVersion:z.literal(1),settings:settingsSchema,spools:z.array(spoolSchema).max(5000),quotes:z.array(quoteSchema).max(10000),sales:z.array(saleSchema).max(10000),movements:z.array(movementSchema).max(50000),printers:z.array(printerSchema).max(100)});
export type State=z.infer<typeof stateSchema>;
export type Settings=State['settings'];
export type Spool=State['spools'][number];
export type Item=State['quotes'][number]['items'][number];
export type Quote=State['quotes'][number];
export type Sale=State['sales'][number];
export type Printer=State['printers'][number];
export const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Cuiaba',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export const money=(v:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v/100);
export const number=(v:number)=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}).format(v);
export const formatDate=(v:string)=>v?new Date(v+'T12:00:00').toLocaleDateString('pt-BR'):'';
export const uid=()=>crypto.randomUUID();
export const defaults:Settings={name:'Giacometi 3D',document:'',phone:'',email:'',address:'',terms:'Pagamento e prazo de produção a combinar após a aprovação.',validity:7,tariff:0,watts:0,machineRate:0,laborRate:0,margin:30,fees:0};
export const initialState=():State=>({schemaVersion:1,settings:{...defaults},spools:[],quotes:[],sales:[],movements:[],printers:[{id:'bambu-a1',name:'Bambu Lab A1',model:'Bambu Lab A1',status:'unknown',notes:''},{id:'bambu-a1-mini',name:'Bambu Lab A1 mini',model:'Bambu Lab A1 mini',status:'unknown',notes:''},{id:'flashforge-creator-5',name:'Flashforge Creator 5',model:'Flashforge Creator 5',status:'unknown',notes:''}]});
export const quoteTotal=(q:Quote)=>q.items.reduce((a,i)=>a+i.quantity*i.unitCents,0)+q.shippingCents-q.discountCents;
export const paid=(s:Sale)=>s.payments.reduce((a,p)=>a+p.cents,0);
export const consumedMaterials=(q:Quote)=>{const out:Record<string,number>={};for(const i of q.items)for(const m of i.materials)out[m.spoolId]=(out[m.spoolId]||0)+m.grams*i.quantity;return out;};
export type CalcInput={description:string;quantity:number;materials:{spoolId:string;grams:number}[];hours:number;watts:number;energyKwh?:number|null;tariff:number;machineRate:number;laborHours:number;laborRate:number;extras:number;loss:number;margin:number;fees:number};
export function calculate(s:State,v:CalcInput){
 const c=z.object({description:name,quantity:z.number().int().min(1).max(100000),materials:z.array(usageSchema).min(1),hours:amount,watts:amount,energyKwh:amount.nullable().optional(),tariff:amount,machineRate:amount,laborHours:amount,laborRate:amount,extras:amount,loss:z.number().min(0).max(500),margin:z.number().min(0).max(99),fees:z.number().min(0).max(99)}).parse(v);
 if(c.margin+c.fees>=100)throw Error('Margem e taxas precisam somar menos de 100%.');
 let material=0;for(const m of c.materials){const spool=s.spools.find(x=>x.id===m.spoolId);if(!spool)throw Error('Selecione um filamento cadastrado.');material+=spool.priceCents/spool.capacity*m.grams*c.quantity;}
 const kwh=c.energyKwh??(c.hours*c.watts/1000);const grams=c.materials.reduce((a,m)=>a+m.grams*c.quantity,0);
 const energy=kwh*c.tariff*100;
 const machine=c.hours*c.machineRate*100;
 const labor=c.laborHours*c.laborRate*100;
 const extras=c.extras*100;
 const base=material+energy+machine+labor+extras;
 const reserve=base*c.loss/100;
 const cost=Math.round(base+reserve);
 const unit=Math.ceil(cost/(1-(c.margin+c.fees)/100)/c.quantity);
 if(!Number.isSafeInteger(unit)||unit>1e12)throw Error('Os valores informados excedem o limite de cálculo.');
 return {kwh,grams,material:Math.round(material),energy:Math.round(energy),machine:Math.round(machine),labor:Math.round(labor),extras:Math.round(extras),reserve:Math.round(reserve),cost,unit,total:unit*c.quantity,profit:Math.round(unit*c.quantity*(1-c.fees/100)-cost),item:{id:uid(),description:c.description,quantity:c.quantity,unitCents:unit,costCents:cost,materials:c.materials} as Item};
}
export type Action={type:string;[k:string]:unknown};
export function applyAction(previous:State,action:Action):State{
 const s=structuredClone(previous);const now=today();
 if(action.type==='settings')s.settings=settingsSchema.parse(action.value);
 else if(action.type==='spool.create'){
  const a=z.object({name,material:name,brand:text,color:name,hex:z.string().regex(/^#[0-9a-fA-F]{6}$/),capacity:z.number().positive().max(100000),remaining:amount,priceCents:cents,count:z.number().int().min(1).max(100)}).parse(action.value);
  if(a.remaining>a.capacity)throw Error('O peso restante não pode superar o peso total do rolo.');
  for(let i=0;i<a.count;i++){const {count,...v}=a;void count;const spool={...v,name:a.count>1?a.name.slice(0,160)+' · rolo '+(i+1):a.name,id:uid(),createdAt:now};s.spools.push(spool);s.movements.push({id:uid(),spoolId:spool.id,date:now,grams:spool.remaining,reason:'Cadastro de rolo',saleId:''});}
 }else if(action.type==='spool.adjust'){
  const a=z.object({id,remaining:amount,reason:name}).parse(action.value);const p=s.spools.find(x=>x.id===a.id);if(!p)throw Error('Filamento não encontrado.');if(a.remaining>p.capacity)throw Error('Peso maior que a capacidade do rolo.');
  const delta=Math.round((a.remaining-p.remaining)*1000)/1000;p.remaining=a.remaining;if(delta)s.movements.push({id:uid(),spoolId:p.id,date:now,grams:delta,reason:a.reason,saleId:''});
 }else if(action.type==='spool.delete'){
  const key=id.parse(action.id);if(s.quotes.some(q=>q.items.some(i=>i.materials.some(m=>m.spoolId===key))))throw Error('Este rolo está vinculado a um orçamento. Mantenha-o para preservar o histórico.');s.spools=s.spools.filter(x=>x.id!==key);s.movements=s.movements.filter(x=>x.spoolId!==key);
 }else if(action.type==='quote.save'){
  const q=quoteSchema.parse(action.value);if(q.validUntil<q.date)throw Error('A validade deve ser igual ou posterior à emissão.');if(!Number.isSafeInteger(quoteTotal(q))||quoteTotal(q)>1e12)throw Error('O total do orçamento excede o limite permitido.');if(quoteTotal(q)<0)throw Error('Desconto maior que o valor do orçamento.');for(const i of q.items)for(const m of i.materials)if(!s.spools.some(p=>p.id===m.spoolId))throw Error('Filamento do item não encontrado.');
  const old=s.quotes.find(x=>x.id===q.id);if(old&&s.sales.some(x=>x.quoteId===q.id))throw Error('O orçamento convertido em venda não pode ser editado. Duplique-o para criar uma nova proposta.');
  if(q.status==='approved')throw Error('Use a ação de aprovação para converter em venda.');
  if(!old){const year=now.slice(0,4);const max=s.quotes.filter(x=>x.number.startsWith(year+'-')).reduce((n,x)=>Math.max(n,Number(x.number.split('-')[1])||0),0);q.number=year+'-'+String(max+1).padStart(4,'0');s.quotes.push(q);}else s.quotes=s.quotes.map(x=>x.id===q.id?{...q,number:old.number}:x);
 }else if(action.type==='quote.delete'){
  const key=id.parse(action.id);if(s.sales.some(x=>x.quoteId===key))throw Error('Há uma venda vinculada a este orçamento.');s.quotes=s.quotes.filter(x=>x.id!==key);
 }else if(action.type==='quote.approve'){
  const key=id.parse(action.id);const q=s.quotes.find(x=>x.id===key);if(!q)throw Error('Orçamento não encontrado.');if(s.sales.some(x=>x.quoteId===key))throw Error('Este orçamento já foi convertido em venda.');q.status='approved';s.sales.push({id:uid(),quoteId:q.id,date:now,status:'confirmed',consumed:false,payments:[]});
 }else if(action.type==='sale.status'){
  const a=z.object({id,status:saleSchema.shape.status}).parse(action.value);const sale=s.sales.find(x=>x.id===a.id);if(!sale)throw Error('Venda não encontrada.');if(sale.status==='cancelled')throw Error('Venda cancelada. Crie uma nova proposta se necessário.');
  if(a.status==='cancelled'&&paid(sale)>0)throw Error('Registre o reembolso do valor recebido antes de cancelar.');
  if(['producing','ready','delivered'].includes(a.status)&&!sale.consumed){const q=s.quotes.find(x=>x.id===sale.quoteId)!;const usage=consumedMaterials(q);for(const [key,g] of Object.entries(usage)){const p=s.spools.find(x=>x.id===key);if(!p||p.remaining+0.0001<g)throw Error('Estoque insuficiente: '+(p?.name||'filamento')+' precisa de '+number(g)+' g.');}for(const [key,g] of Object.entries(usage)){const p=s.spools.find(x=>x.id===key)!;p.remaining=Math.round((p.remaining-g)*1000)/1000;s.movements.push({id:uid(),spoolId:key,date:now,grams:-g,reason:'Produção · '+q.number,saleId:sale.id});}sale.consumed=true;}
  sale.status=a.status;
 }else if(action.type==='sale.payment'){
  const a=z.object({id,date,cents:z.number().int().min(-1e12).max(1e12).refine(n=>n!==0,'Informe um valor maior que zero'),method:name}).parse(action.value);const sale=s.sales.find(x=>x.id===a.id);if(!sale||sale.status==='cancelled')throw Error('Venda indisponível.');const total=quoteTotal(s.quotes.find(x=>x.id===sale.quoteId)!);const net=paid(sale)+a.cents;if(net<0||net>total)throw Error('O valor deve respeitar o saldo da venda.');sale.payments.push({id:uid(),date:a.date,cents:a.cents,method:a.method});
 }else if(action.type==='printer.save'){
  const p=printerSchema.parse(action.value);if(s.printers.some(x=>x.id===p.id))s.printers=s.printers.map(x=>x.id===p.id?p:x);else s.printers.push(p);
 }else if(action.type==='printer.delete')s.printers=s.printers.filter(x=>x.id!==id.parse(action.id));
 else throw Error('Operação desconhecida.');
 return stateSchema.parse(s);
}
