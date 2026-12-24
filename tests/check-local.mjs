import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const server=spawn(process.execPath,['tests/browser.mjs','--serve'],{cwd:root,stdio:['ignore','pipe','inherit']});
try {
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Check server could not start')})]);
 const sdk='../agentic-web-sdk/';
 const base='http://127.0.0.1:8080';
 for(const args of [[sdk+'skills/agentify-website/scripts/check_partner.mjs',base+'/indore_concierge'],
    [sdk+'conformance/check_site.mjs',base+'/','--local-site','--scripted-only']]){
   const child=spawn(process.execPath,args,{cwd:root,stdio:'inherit',env:{...process.env,TEMP:root+'tests',TMP:root+'tests'}});
   const [code]=await once(child,'exit');
   if(code!==0)process.exitCode=1;
 }
} finally {server.kill()}
