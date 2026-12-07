import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
await mkdir('evidence',{recursive:true});
const file=resolve('node_modules/echarts/dist/echarts.simple.min.js');
const bytes=await readFile(file);
console.log('Pinned source SHA256',createHash('sha256').update(bytes).digest('hex'),'bytes',bytes.length);
const browser=await chromium.launch();try{
 const page=await browser.newPage({viewport:{width:1100,height:700}});let requests=0;const errors=[];
 await page.route('**/*',r=>{requests++;return r.abort()});page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<h1>Recorded commercial performance (synthetic)</h1><div id="chart" style="width:750px;height:340px"></div>');
 await page.addScriptTag({path:file});
 const result=await page.evaluate(()=>{const e=echarts.init(document.querySelector('#chart'),null,{renderer:'canvas'});e.setOption({animation:false,legend:{data:['Booked sales','Realised GP']},grid:{left:65,right:20,bottom:45,top:40},xAxis:{type:'category',data:['Oct','Nov','Dec']},yAxis:{type:'value'},series:[{name:'Booked sales',type:'bar',data:[12500,null,21000]},{name:'Realised GP',type:'line',data:[1500,-200,2400],connectNulls:false}]});window.chart=e;return e.getOption().series.map(s=>s.data);});
 assert.deepEqual(result,[[12500,null,21000],[1500,-200,2400]]);
 assert.ok(await page.locator('#chart canvas').count());await page.screenshot({path:'evidence/chart.png'});
 await page.evaluate(()=>{chart.resize();chart.dispose()});assert.equal(await page.locator('#chart canvas').count(),0);assert.equal(requests,0);assert.deepEqual(errors,[]);
 console.log('PASS ECharts canvas, unknown amounts, negative profit, resize and dispose; zero external requests');
}finally{await browser.close()}
