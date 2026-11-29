const fs=require('node:fs'),path=require('node:path'),{palettes}=require('./palettes.cjs');
// Native clients consume the very same computed semantic values, without reimplementing color math.
fs.writeFileSync(path.join(__dirname,'palettes.json'),JSON.stringify({default:'aqua',version:1,palettes},null,2)+'\n');

const asset=path.join(__dirname,'../mobile/modules/fri-android/android/src/main/assets');fs.mkdirSync(asset,{recursive:true});fs.copyFileSync(path.join(__dirname,'palettes.json'),path.join(asset,'fri-palettes.json'));

fs.copyFileSync(path.join(__dirname,'palettes.json'),
  path.join(__dirname,'../apple/Packages/FRICore/Sources/FRIDesign/Resources/fri-palettes.json'));
