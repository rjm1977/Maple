import {mkdir,copyFile,readFile,readdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
await mkdir('vendor',{recursive:true});
const files=[
 ['survey-core/survey.core.min.js','survey.core.min.js'],
 ['survey-js-ui/survey-js-ui.min.js','survey-js-ui.min.js'],
 ['survey-core/survey-core.min.css','survey-core.min.css'],
 ['tabulator-tables/dist/js/tabulator.min.js','tabulator.min.js'],
 ['tabulator-tables/dist/css/tabulator.min.css','tabulator.min.css']
];
for(const [source,dest] of files)await copyFile('node_modules/'+source,'vendor/'+dest);
await build({stdin:{contents:"export {hierarchy,tree} from 'd3-hierarchy';",resolveDir:process.cwd()},bundle:true,format:'iife',globalName:'MapleHierarchy',minify:true,platform:'browser',outfile:'vendor/hierarchy.min.js',legalComments:'inline'});
for(const name of ['survey-core','survey-js-ui','tabulator-tables','d3-hierarchy']){
const dir='node_modules/'+name;const license=(await readdir(dir)).find(n=>/^licen[cs]e(?:\.md|\.txt)?$/i.test(n));if(license)await copyFile(dir+'/'+license,'vendor/'+name+'.LICENSE.txt');else if(name==='survey-core'||name==='survey-js-ui')await copyFile('notices/surveyjs-LICENSE.txt','vendor/'+name+'.LICENSE.txt');else throw Error('Missing license '+name);
}
const manifest={};
for(const name of (await readdir('vendor')).sort()){const bytes=await readFile('vendor/'+name);manifest[name]={bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};}
await writeFile('vendor/manifest.json',JSON.stringify(manifest,null,2));console.log(JSON.stringify(manifest));
