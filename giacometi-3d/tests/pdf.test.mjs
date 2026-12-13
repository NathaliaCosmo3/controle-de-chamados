import { PDFDocument } from 'pdf-lib';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {quotePdf} from '../lib/quote-pdf.ts';
import {initialState,today} from '../lib/business.ts';
const state=initialState();const q={id:'test',number:'2026-0001',client:'Cliente de demonstração',contact:'',document:'',address:'',date:today(),validUntil:today(),delivery:'5 dias úteis após a aprovação',terms:'50% de sinal; restante na entrega.',notes:'Cores conforme aprovação do cliente.',items:[{id:'i',description:'Mascote personalizado — impressão 3D',quantity:2,unitCents:7500,costCents:333333,materials:[]}],shippingCents:1000,discountCents:500,status:'draft',company:{...state.settings,phone:'',email:'',address:''}};
const bytes=await quotePdf(q);writeFileSync('outputs/orcamento_teste.pdf',bytes);assert.equal((await PDFDocument.load(bytes)).getPageCount(),1);
const long=await quotePdf({...q,items:Array.from({length:100},(_,i)=>({...q.items[0],id:'i'+i,description:'Peça personalizada com descrição longa para testar a quebra de linha e a paginação do orçamento formal número '+i}))});writeFileSync('outputs/orcamento_longo_teste.pdf',long);assert.ok((await PDFDocument.load(long)).getPageCount()>3);console.log('PASS: PDF curto e paginação com 100 itens.');
