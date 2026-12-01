'use strict';
async function recognize(data,directory){
 if(typeof data!=='string'||data.length>6*1024*1024||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(data))throw Error('Choose a PNG, JPEG or WebP under 4 MB');
 const bytes=Buffer.from(data.split(',')[1],'base64');if(bytes.length>4*1024*1024)throw Error('Image too large');
 return require('./schedule-ocr.cjs').recognize(bytes,directory);
}
module.exports={recognize};
