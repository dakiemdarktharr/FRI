// Reproducible PCM assets for native Apple clients; no external audio tooling.
const fs=require('node:fs'),path=require('node:path'),{cues,samples}=require('./sounds.cjs');
const out=path.resolve(__dirname,'../apple/Handoff/Sounds');fs.mkdirSync(out,{recursive:true});
for(const name of Object.keys(cues)){
 const pcm=samples(name),wav=Buffer.alloc(44+pcm.length*2);
 wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(44100,24);wav.writeUInt32LE(88200,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(pcm.length*2,40);
 pcm.forEach((v,i)=>wav.writeInt16LE(Math.round(Math.max(-1,Math.min(1,v))*32767),44+i*2));fs.writeFileSync(path.join(out,'fri-'+name+'.wav'),wav);
}
console.log('Exported four original Fri cues (44.1 kHz, mono, PCM16).');
