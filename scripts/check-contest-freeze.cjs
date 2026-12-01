'use strict';
const fs=require('node:fs'),path=require('node:path');
function check(policy,{target,now=new Date()}={}){
 if(policy?.schema!==1||!Array.isArray(policy.protectedOrigins)||!Array.isArray(policy.protectedReleaseTags)||!Number.isFinite(Date.parse(policy.deadline))||!Number.isFinite(+new Date(now))||typeof target!=='string'||!target)throw Error('Invalid release policy or target; no release allowed.');
 if(policy.protectedReleaseTags.includes(target))throw Error('Existing release is protected. Use a new version and obtain release authorization.');
 if(target.startsWith('https://')){const origin=new URL(target).origin;if(policy.protectedOrigins.includes(origin))throw Error('Existing public deployment is protected. Use a separate preview.');if(policy.submittedDeployment&&origin===new URL(policy.submittedDeployment).origin)throw Error('Submitted deployment is immutable. Use a separate product development target.');}
 if(+new Date(now)>=Date.parse(policy.deadline)&&target==='v'+policy.candidateVersion)throw Error('Contest deadline has passed. Candidate release is frozen; use a new product version.');
 return {allowedByFreezePolicy:true,requiresSeparateAuthorization:true,target};
}
if(require.main===module){try{const args=Object.fromEntries(process.argv.slice(2).map(v=>{const[k,...a]=v.replace(/^--/,'').split('=');return[k,a.join('=')]}));const policy=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../contest/release-policy.json'),'utf8'));console.log(JSON.stringify(check(policy,{target:args.target||args['release-tag']})))}catch(e){console.error(e.message);process.exitCode=1}}
module.exports={check};
