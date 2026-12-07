import assert from 'node:assert/strict';
import {generate} from '@pdfme/generator';
import {text} from '@pdfme/schemas';
const template={basePdf:{width:210,height:297,padding:[0,0,0,0]},schemas:[[
  {name:'heading',type:'text',position:{x:18,y:18},width:174,height:12,fontSize:18},
  {name:'amount',type:'text',position:{x:18,y:40},width:174,height:12,fontSize:12}
]]};
const pdf=await generate({template,inputs:[{heading:'Synthetic document',amount:'GBP 123.45'}],plugins:{text}});
assert.ok(pdf instanceof Uint8Array);
assert.ok(pdf.length>1000);
assert.equal(new TextDecoder().decode(pdf.slice(0,5)),'%PDF-');
assert.match(new TextDecoder().decode(pdf.slice(-100)),/%%EOF/);
console.log('PASS: actual pdfme PDF generation',pdf.length,'bytes');
