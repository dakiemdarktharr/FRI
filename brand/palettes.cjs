(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FriPalettes=api})(typeof globalThis!=='undefined'?globalThis:this,()=>{
 const definitions=[
  ['Aqua','#E3FDFD','#CBF1F5','#A6E3E9','#71C9CE'],
  ['Harbor','#F9F7F7','#DBE2EF','#3F72AF','#112D4E'],
  ['Peach','#FFF5E4','#FFE3E1','#FFD1D1','#FF9494'],
  ['Bloom','#F9F5F6','#F8E8EE','#FDCEDF','#F2BED1'],
  ['Dune','#AD8B73','#CEAB93','#E3CAA5','#FFFBE9'],
  ['Iris','#F4EEFF','#DCD6F7','#A6B1E1','#424874'],
  ['Slate','#27374D','#526D82','#9DB2BF','#DDE6ED'],
  ['Linen','#B7C4CF','#EEE3CB','#D7C0AE','#967E76'],
  ['Tide','#6096B4','#93BFCF','#BDCDD6','#EEE9DA'],
  ['Cedar','#2C3639','#3F4E4F','#A27B5C','#DCD7C9'],
  ['Berry','#F67280','#C06C84','#6C5B7B','#355C7D'],
  ['Grove','#EDF1D6','#9DC08B','#609966','#40513B'],
  ['Meadow','#E7CCCC','#EDE8DC','#A5B68D','#C1CFA1']
 ];
 const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
 const mix=(a,b,t)=>'#'+rgb(a).map((v,i)=>Math.round(v*(1-t)+rgb(b)[i]*t).toString(16).padStart(2,'0')).join('');
 const luminance=h=>rgb(h).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
 const contrast=(a,b)=>(Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
 function accessible(color,bg,min,target){let result=color;for(let i=0;contrast(result,bg)<min&&i<=100;i++)result=mix(color,target,i/100);return result}
 const palettes=definitions.map(([name,...swatches])=>{
  const sorted=[...swatches].sort((a,b)=>luminance(a)-luminance(b)),darkest=sorted[0],lightest=sorted[3];
  const chromatic=name==='Meadow'?swatches[2]:name==='Cedar'?swatches[2]:name==='Berry'?swatches[0]:darkest;
  const ink=mix(darkest,'#071a20',.8),paper='#ffffff',bg=mix(lightest,paper,.12);
  const light={bg,paper,ink,muted:accessible(mix(ink,paper,.35),paper,5.4,ink),line:mix(darkest,paper,.74),control:accessible(darkest,paper,4.6,ink),accent:accessible(chromatic,paper,4.6,ink),onAccent:paper,tint:mix(chromatic,paper,.86),alt:mix(lightest,paper,.35)};
  // An opaque workspace must support small secondary labels as well as cards.
  light.bg=accessible(bg,light.muted,5,paper);
  const night=mix(darkest,'#10151b',.91),nightPaper=mix(darkest,'#202730',.88),nightInk=mix(lightest,paper,.65);
  const dark={bg:night,paper:nightPaper,ink:nightInk,muted:accessible(mix(lightest,nightPaper,.25),nightPaper,4.6,nightInk),line:mix(lightest,nightPaper,.75),control:accessible(mix(lightest,nightPaper,.4),nightPaper,3.2,nightInk),accent:accessible(mix(chromatic,paper,.52),nightPaper,4.6,paper),onAccent:night,tint:mix(chromatic,nightPaper,.76),alt:mix(lightest,nightPaper,.92)};
  // Navigation has its own plane: tinted in Light, gently raised in Dark.
  for(const [mode,t] of [['light',light],['dark',dark]]){
   t.sidebar=mix(t.bg,mode==='light'?t.accent:t.ink,mode==='light'?.19:.085);
   t.sidebarMuted=accessible(t.muted,t.sidebar,4.8,t.ink);
   t.sidebarLine=mix(t.sidebar,t.ink,.16);
   t.sidebarHover=mix(t.sidebar,t.paper,.55);
  }
  return {id:name.toLowerCase(),name,swatches,gradient:[lightest,chromatic,swatches[2]],light,dark};
 });
 const get=id=>palettes.find(p=>p.id===id)||palettes[0];
 function variables(id,mode='light'){const t=get(id)[mode==='dark'?'dark':'light'];return {'--cloud':t.bg,'--paper':t.paper,'--surface':t.paper,'--surface-alt':t.alt,'--ink':t.ink,'--beige':t.ink,'--muted':t.muted,'--line':t.line,'--edge':t.line,'--control-edge':t.control,'--accent':t.accent,'--marsala':t.accent,'--on-accent':t.onAccent,'--tint':t.tint,'--focus':t.accent,'--sidebar-bg':t.sidebar,'--sidebar-muted':t.sidebarMuted,'--sidebar-line':t.sidebarLine,'--sidebar-hover':t.sidebarHover};}
 function apply(id,mode='light',node=document.documentElement){node.dataset.palette=get(id).id;for(const[k,v]of Object.entries(variables(id,mode)))node.style.setProperty(k,v);}
 return {palettes,get,variables,apply,contrast};
});
