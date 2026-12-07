import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {resolve} from 'node:path';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage();
 await page.route('**/*',r=>r.abort());
 await page.setContent('<div id="grid"></div>');
 await page.addStyleTag({path:resolve('node_modules/tabulator-tables/dist/css/tabulator.min.css')});
 await page.addScriptTag({path:resolve('node_modules/tabulator-tables/dist/js/tabulator.min.js')});
 await page.evaluate(()=>new Promise((resolve,reject)=>{
   const table=new Tabulator('#grid',{data:[{id:1,name:'Alpha',quantity:4},{id:2,name:'Beta',quantity:1}],columns:[{title:'Name',field:'name'},{title:'Quantity',field:'quantity'}]});
   window.fixtureTable=table;table.on('tableBuilt',resolve);
   setTimeout(()=>reject(Error('Grid build timeout')),8000);
 }));
 assert.equal(await page.evaluate(()=>fixtureTable.getData().length),2);
 await page.evaluate(()=>fixtureTable.setFilter('quantity','>',2));
 assert.equal(await page.evaluate(()=>fixtureTable.getData('active').length),1);
 assert.match(await page.locator('#grid').innerText(),/Alpha/);
 console.log('PASS: actual Tabulator rendering and filtering in Chromium');
}finally{await browser.close();}
