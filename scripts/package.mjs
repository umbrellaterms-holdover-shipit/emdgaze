import {readdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {zipSync} from 'fflate';
const files={}; async function walk(dir,prefix=''){for(const entry of await readdir(dir,{withFileTypes:true})){const name=prefix+entry.name;const path=join(dir,entry.name);if(entry.isDirectory())await walk(path,name+'/');else if(entry.isFile())files[name]=new Uint8Array(await readFile(path));}}
await walk('dist');await writeFile('emdgaze-web.zip',zipSync(files,{level:6}));console.log('Created emdgaze-web.zip (extract and serve over HTTPS or localhost).');
