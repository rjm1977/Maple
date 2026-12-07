import {build} from 'esbuild';
import {mkdir,writeFile,stat} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {readFile} from 'node:fs/promises';
await mkdir('evidence',{recursive:true});
await build({entryPoints:['documents.mjs'],bundle:true,format:'iife',globalName:'Documents',platform:'browser',minify:true,outfile:'evidence/documents.js',legalComments:'linked'});
const paths=['node_modules/survey-core/survey.core.min.js','node_modules/survey-js-ui/survey-js-ui.min.js','node_modules/survey-core/survey-core.min.css','node_modules/tabulator-tables/dist/js/tabulator.min.js','node_modules/tabulator-tables/dist/css/tabulator.min.css','evidence/documents.js'];
let sizes={};for(const path of paths){const data=await readFile(path);sizes[path]={bytes:data.length,gzip:gzipSync(data).length};}
await writeFile('evidence/bundle-sizes.json',JSON.stringify(sizes,null,2));console.log('BUNDLE SIZES',JSON.stringify(sizes));
