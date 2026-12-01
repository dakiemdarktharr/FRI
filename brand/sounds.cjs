/* Fri's original, deterministic sound palette. No samples, downloads or tracking. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FriSoundPalette=api})(typeof globalThis==='object'?globalThis:this,()=>{
  const cues=Object.freeze({
    hover:{duration:.045,level:.035,notes:[[0,780,.045,1]]},
    click:{duration:.065,level:.09,notes:[[0,520,.065,1]]},
    success:{duration:.24,level:.11,notes:[[0,660,.16,.65],[.07,880,.17,.65]]},
    notification:{duration:.28,level:.12,notes:[[0,740,.2,.65],[.085,988,.195,.55]]}
  });
  function samples(name,rate=44100){
    const cue=cues[name];if(!cue)throw Error('Unknown Fri sound');
    const data=new Float32Array(Math.ceil(cue.duration*rate));
    for(const[start,hz,length,gain]of cue.notes)for(let i=Math.floor(start*rate);i<data.length;i++){
      const t=i/rate-start;if(t<0||t>=length)continue;
      // Rounded attack and release avoid clicks; the soft overtone adds a little warmth.
      const envelope=Math.sin(Math.PI*t/length)**2*Math.exp(-4*t/length);
      data[i]+=cue.level*gain*envelope*(Math.sin(2*Math.PI*hz*t)+.12*Math.sin(4*Math.PI*hz*t));
    }
    return data;
  }
  return Object.freeze({cues,samples});
});
