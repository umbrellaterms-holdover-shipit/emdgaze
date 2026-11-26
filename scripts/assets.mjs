import {cp, mkdir, stat} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const model=new URL('public/models/face_landmarker.task',root);
try {if(!(await stat(model)).size) throw Error('empty');} catch {throw Error('Copy your existing face_landmarker.task to public/models/face_landmarker.task first.');}
await mkdir(new URL('public/wasm/',root),{recursive:true});
await cp(new URL('node_modules/@mediapipe/tasks-vision/wasm/',root),new URL('public/wasm/',root),{recursive:true});
