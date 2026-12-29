import {mkdirSync,copyFileSync,readdirSync} from 'node:fs';
const root='public/ocr';
mkdirSync(root+'/core',{recursive:true});
mkdirSync(root+'/lang',{recursive:true});
copyFileSync('node_modules/tesseract.js/dist/worker.min.js',root+'/worker.min.js');
for(const file of readdirSync('node_modules/tesseract.js-core').filter(f=>/lstm\.wasm(?:\.js)?$/.test(f)))copyFileSync('node_modules/tesseract.js-core/'+file,root+'/core/'+file);
for(const lang of ['ara','eng'])copyFileSync('node_modules/@tesseract.js-data/'+lang+'/4.0.0_best_int/'+lang+'.traineddata.gz',root+'/lang/'+lang+'.traineddata.gz');
