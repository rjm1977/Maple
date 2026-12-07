import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {writeFile} from 'node:fs/promises';
const results=[];
const check=(name,value)=>{assert.ok(value,name);results.push(name);console.log('PASS',name);};
const browser=await chromium.launch({headless:true});let requests=0;
try{
const page=await browser.newPage({viewport:{width:1100,height:900}});
await page.route('**/*',r=>{requests++;return r.abort();});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.setContent('<main><h1>Generic equipment practice</h1><div id="form"></div><div id="grid"></div><button id="review">Review practice offer</button><button id="pdf">Create practice document</button><output id="status"></output></main>');
for(const path of ['node_modules/survey-core/survey-core.min.css','node_modules/tabulator-tables/dist/css/tabulator.min.css'])await page.addStyleTag({path:resolve(path)});
for(const path of ['node_modules/survey-core/survey.core.min.js','node_modules/survey-js-ui/survey-js-ui.min.js','node_modules/tabulator-tables/dist/js/tabulator.min.js'])await page.addScriptTag({path:resolve(path)});
await page.evaluate(async()=>{
 const s=new Survey.Model({showCompleteButton:false,showQuestionNumbers:'off',elements:[
 {type:'text',name:'customer',title:'Practice customer',isRequired:true},
 {type:'radiogroup',name:'power',title:'Power',choices:['electric','combustion'],isRequired:true},
 {type:'text',name:'charger',title:'Charger',visibleIf:"{power} = 'electric'",isRequired:true},
 {type:'text',name:'fuel',title:'Fuel',visibleIf:"{power} = 'combustion'",isRequired:true}
 ]});
 s.render(document.getElementById('form'));window.form=s;
 window.revision=0;window.reviewed=null;window.selected=null;
 s.onValueChanged.add(()=>{revision++;reviewed=null;});
 const grid=new Tabulator('#grid',{index:'id',data:[
 {id:'E1',name:'Fixture electric machine',power:'electric',available:2,unitPence:1234500,internalCost:900000},
 {id:'C1',name:'Fixture combustion machine',power:'combustion',available:1,unitPence:1500000,internalCost:1100000},
 {id:'E0',name:'Fixture unavailable',power:'electric',available:0,unitPence:1000000,internalCost:800000}
 ],columns:[{title:'Equipment',field:'name'},{title:'Availability',field:'available'}]});
 window.grid=grid;
 grid.on('rowClick',(_,r)=>{selected=r.getData().id;revision++;reviewed=null;});
 await new Promise((ok,no)=>{grid.on('tableBuilt',ok);setTimeout(()=>no(Error('Grid load timeout')),8000)});
 const filter=()=>{grid.setFilter([{field:'power',type:'=',value:s.getValue('power')},{field:'available',type:'>',value:0}]);selected=null;reviewed=null;};
 s.onValueChanged.add((_,o)=>{if(o.name==='power')filter();});filter();
 document.getElementById('review').onclick=()=>{
 const row=grid.getData('active').find(r=>r.id===selected);
 if(!s.validate()||!row){document.getElementById('status').textContent='Incomplete';return;}
 reviewed={revision,customer:s.getValue('customer'),product:row.name,ref:'PRACTICE-001',totalPence:row.unitPence,internalCost:row.internalCost};
 document.getElementById('status').textContent='Reviewed';
 };
 document.getElementById('pdf').onclick=async()=>{
 if(!reviewed||reviewed.revision!==revision){document.getElementById('status').textContent='Review required';return;}
 try{window.generated=await Documents.makeDocument(reviewed);document.getElementById('status').textContent='Generated';}
 catch(e){document.getElementById('status').textContent='Generation failed '+e.message;}
 };
});
check('actual form rendered',await page.getByText('Practice customer',{exact:true}).isVisible());
await page.evaluate(()=>{form.setValue('customer','Synthetic Customer');form.setValue('power','electric');});
check('electric charger visible',await page.getByText('Charger',{exact:true}).isVisible());
check('fuel hidden',await page.getByText('Fuel',{exact:true}).count()===0||!await page.getByText('Fuel',{exact:true}).first().isVisible());
await page.locator('#review').click();check('missing selection blocked',await page.locator('#status').innerText()==='Incomplete');
check('stock filter exact',await page.evaluate(()=>grid.getData('active').length)===1);
await page.getByText('Fixture electric machine',{exact:true}).click();await page.locator('#review').click();
check('missing charger blocked',await page.locator('#status').innerText()==='Incomplete');
await page.evaluate(()=>form.setValue('charger','Fixture charger'));
await page.locator('#review').click();check('complete selection reviewed',await page.locator('#status').innerText()==='Reviewed');
await page.evaluate(()=>form.setValue('customer','Synthetic Customer revised'));await page.locator('#pdf').click();
check('changed draft blocked',await page.locator('#status').innerText()==='Review required');
await page.locator('#review').click();
await page.addScriptTag({path:resolve('evidence/documents.js')});
await page.locator('#pdf').click();await page.waitForFunction(()=>document.getElementById('status').textContent.startsWith('Generated'),{},{timeout:20000});
const result=await page.evaluate(()=>({bytes:Array.from(generated.bytes),inputs:generated.inputs}));
const pdf=Buffer.from(result.bytes);check('PDF signature',pdf.subarray(0,5).toString()==='%PDF-');check('PDF end marker',pdf.subarray(-100).toString().includes('%%EOF'));
check('document data allowlist',Object.keys(result.inputs[0]).sort().join(',')==='amount,customer,description,heading');
check('exact selling amount',result.inputs[0].amount==='GBP 12345.00 excluding VAT');
check('no internal cost in mapped input',!JSON.stringify(result.inputs).includes('900000'));
await writeFile('evidence/practice.pdf',pdf);
await page.screenshot({path:'evidence/practice.png',fullPage:true});
check('no external requests',requests===0);check('no browser script errors',errors.length===0);
}finally{await browser.close();await writeFile('evidence/results.json',JSON.stringify({passed:results,requests},null,2));}
