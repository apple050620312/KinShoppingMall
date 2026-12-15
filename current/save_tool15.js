#!/usr/bin/env node
// Standalone save inspector / converter; no Android, no server, no in-place modification.
'use strict';
const fs=require('node:fs'),path=require('node:path'),K=require('./core_release1'),B=require('./core_beta1'),L=require('./core10_release15');
function parse(t){return B.parse(K.unpack(t),L.parse);}
try{
 const [action,input,output]=process.argv.slice(2);
 if(!['inspect','unpack','pack','normalize','test-fixture'].includes(action)||!input||action!=='inspect'&&!output)throw Error('Usage: node save_tool.js inspect INPUT | unpack/pack/normalize/test-fixture INPUT OUTPUT');
 const stat=fs.statSync(input);if(stat.size>K.MAX_RAW)throw Error('Input file exceeds decoded size limit');const t=fs.readFileSync(input,'utf8'),raw=K.unpack(t),s=parse(t);
 if(action==='inspect'){console.log(JSON.stringify({format:JSON.parse(t).format||'legacy raw',bytes:K.bytes(t),decodedBytes:K.bytes(raw),...B.brief(s),integrity:'valid structural / checksum checks (not authentication)'},null,2));}
 else {if(path.resolve(input)===path.resolve(output)||fs.existsSync(output))throw Error('Output must be a new file; never overwrite input');let out;
  if(action==='unpack')out=raw;
  else if(action==='pack')out=K.portable(raw);
  else if(action==='normalize')out=K.portable(B.encode(s,L.parse));
  else {s.__releaseTestHistory='SYNTHETIC TEST ONLY: 繁體中文歷史資料🐈'.repeat(170000);out=K.portable(B.encode(s,L.parse));if(JSON.parse(out).format!==K.FORMAT)throw Error('Expected packed test fixture');}
  parse(out);fs.writeFileSync(output,out,{encoding:'utf8',flag:'wx'});console.log('Wrote',output,K.bytes(out),'bytes');
 }
}catch(e){console.error(e.message);process.exitCode=1;}
