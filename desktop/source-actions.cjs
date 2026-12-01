'use strict';
const path=require('node:path'),fs=require('node:fs');
const core=require(fs.existsSync(path.join(__dirname,'../preview/source-actions.cjs'))?'../preview/source-actions.cjs':'./ui/source-actions.cjs');
function createSourceActions({store,changed=()=>{}}){return {async call(input){const result=await store.transaction(state=>core.mutate(state,input));changed();return result}}}
module.exports={createSourceActions};
