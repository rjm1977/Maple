import {generate} from '@pdfme/generator';
import {text} from '@pdfme/schemas';
export async function makeDocument(offer){
 // Explicit allowlist: never pass private cost, internal margin or supplier details to generator.
 const customer=String(offer.customer),product=String(offer.product),ref=String(offer.ref);
 if(!customer||!product||!ref||!Number.isSafeInteger(offer.totalPence)||offer.totalPence<0)throw Error('Invalid offer');
 const template={basePdf:{width:210,height:297,padding:[0,0,0,0]},schemas:[[
 {name:'heading',type:'text',position:{x:18,y:18},width:174,height:12,fontSize:18},
 {name:'customer',type:'text',position:{x:18,y:37},width:174,height:12,fontSize:12},
 {name:'description',type:'text',position:{x:18,y:54},width:174,height:12,fontSize:12},
 {name:'amount',type:'text',position:{x:18,y:73},width:174,height:12,fontSize:12}
 ]]};
 const inputs=[{heading:'Practice quotation '+ref,customer,description:product,amount:'GBP '+(offer.totalPence/100).toFixed(2)+' excluding VAT'}];
 const bytes=await generate({template,inputs,plugins:{text}});
 return {bytes,inputs};
}
