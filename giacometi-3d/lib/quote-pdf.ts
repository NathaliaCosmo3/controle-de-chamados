import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { money,formatDate,quoteTotal,type Quote } from './business.ts';
export async function quotePdf(q:Quote){
 const doc=await PDFDocument.create();doc.setTitle('Orçamento '+q.number+' - '+q.company.name);doc.setAuthor(q.company.name);doc.setLanguage('pt-BR');
 const regular=await doc.embedFont(StandardFonts.Helvetica);const bold=await doc.embedFont(StandardFonts.HelveticaBold);const allowed=new Set(regular.getCharacterSet());
 const safe=(v:string)=>Array.from(String(v).replace(/\t/g,' ').replace(/\r/g,'')).map(c=>c==='\n'||allowed.has(c.codePointAt(0)!)?c:'?').join('');
 const ink=rgb(.16,.19,.17),muted=rgb(.43,.47,.42),orange=rgb(.15,.40,.80),line=rgb(.88,.9,.86);
 let page=doc.addPage([595.28,841.89]);let y=790;
 const draw=(v:string,x:number,at:number,size=10,strong=false,color=ink)=>page.drawText(safe(v),{x,y:at,size,font:strong?bold:regular,color});
 const right=(v:string,x:number,at:number,size=10,strong=false,color=ink)=>draw(v,x-(strong?bold:regular).widthOfTextAtSize(safe(v),size),at,size,strong,color);
 const rule=()=>page.drawLine({start:{x:48,y},end:{x:547,y},thickness:1,color:line});
 const ensure=(height:number)=>{if(y-height<63){page=doc.addPage([595.28,841.89]);y=788;draw(q.company.name,48,y,11,true,orange);right('#'+q.number,547,y,10);y-=24;rule();y-=23;return true;}return false;};
 function wrap(value:string,width:number,size=10,strong=false){const font=strong?bold:regular;const lines:string[]=[];for(const p of safe(value).split('\n')){let current='';for(const word of p.split(/\s+/)){const attempt=current?current+' '+word:word;if(font.widthOfTextAtSize(attempt,size)<=width)current=attempt;else{if(current)lines.push(current);current='';for(const c of word){if(font.widthOfTextAtSize(current+c,size)>width){lines.push(current);current=c;}else current+=c;}}}lines.push(current);}return lines;}
 function block(value:string,width=499,size=10,strong=false,color=ink,x=48){for(const text of wrap(value,width,size,strong)){ensure(size+8);draw(text,x,y,size,strong,color);y-=size+5;}}
 right('ORÇAMENTO',547,790,10,true,muted);right('#'+q.number,547,765,17,true);right('Emissão: '+formatDate(q.date),547,742,9,false,muted);right('Validade: '+formatDate(q.validUntil),547,726,9,false,muted);
 block(q.company.name,310,23,true,orange);for(const value of [q.company.document?'CPF/CNPJ: '+q.company.document:'',q.company.address,q.company.phone,q.company.email].filter(Boolean))block(value,310,9,false,muted);
 y=Math.min(y-15,705);page.drawLine({start:{x:48,y},end:{x:547,y},color:orange,thickness:2});y-=29;
 block('PREPARADO PARA',499,9,true,muted);y-=5;block(q.client,499,13,true);for(const value of [q.document?'CPF/CNPJ: '+q.document:'',q.contact,q.address].filter(Boolean))block(value,499,10,false,muted);y-=22;
 function tableHead(){ensure(32);page.drawRectangle({x:48,y:y-9,width:499,height:29,color:rgb(.96,.97,.95)});draw('Descrição',57,y,9,true,muted);right('Qtd.',365,y,9,true,muted);right('Unitário',452,y,9,true,muted);right('Total',537,y,9,true,muted);y-=31;}
 tableHead();for(const item of q.items){const lines=wrap(item.description,270,10);const height=Math.max(34,lines.length*15+18);if(ensure(height))tableHead();const top=y;for(const text of lines){draw(text,57,y,10);y-=15;}right(String(item.quantity),365,top,10);right(money(item.unitCents),452,top,10);right(money(item.unitCents*item.quantity),537,top,10);y=top-height+12;rule();y-=21;}
 ensure(130);y-=6;for(const [label,value] of [['Subtotal',q.items.reduce((a,i)=>a+i.quantity*i.unitCents,0)],...(q.shippingCents?[['Frete',q.shippingCents]]:[]),...(q.discountCents?[['Desconto',-q.discountCents]]:[])] as [string,number][]){draw(label,330,y,10,false,muted);right(money(value),537,y,10);y-=22;}
 y-=4;page.drawLine({start:{x:325,y:y+13},end:{x:547,y:y+13},color:line,thickness:1});draw('VALOR TOTAL',330,y-8,10,true);right(money(quoteTotal(q)),537,y-8,19,true,orange);y-=51;
 for(const [title,value] of [['Prazo de produção e entrega',q.delivery],['Condições de pagamento',q.terms],['Observações',q.notes]]){if(!value)continue;ensure(50);block(title,499,10,true);y-=4;block(value,499,10,false,muted);y-=17;}
 ensure(45);rule();y-=21;block('Orçamento sujeito à aprovação dentro do prazo de validade.',499,9,false,muted);
 const pages=doc.getPages();pages.forEach((p,i)=>{p.drawLine({start:{x:48,y:45},end:{x:547,y:45},color:line,thickness:1});p.drawText(safe(q.company.name),{x:48,y:31,size:8,font:regular,color:muted});const label=`${i+1} / ${pages.length}`;p.drawText(label,{x:547-regular.widthOfTextAtSize(label,8),y:31,size:8,font:regular,color:muted});});
 return doc.save();
}
