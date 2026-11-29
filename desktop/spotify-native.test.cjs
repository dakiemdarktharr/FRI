const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {_electron}=require('../tests/node_modules/playwright');
const {readUsageGuide}=require('./scripts/read-usage-guide.cjs');
test('Spotify Client ID UI and OS-encrypted PKCE session survive restart without exposing tokens',async()=>{
 const directory=fs.mkdtempSync(path.join(__dirname,'test-results/spotify-'));
 const env={...process.env,FRI_TEST_MODE:'1',FRI_TEST_HIDDEN:'1',FRI_TEST_USER_DATA:directory};delete env.ELECTRON_RUN_AS_NODE;
 const app=await _electron.launch({executablePath:process.env.FRI_TEST_EXE||require('electron'),args:process.env.FRI_TEST_EXE?[]:[__dirname],env});
 try{
  const p=await app.firstWindow();await readUsageGuide(p);await p.waitForFunction(()=>window.FRI_COMMAND);
  await p.evaluate(()=>FRI_COMMAND('widgets'));await p.locator('[data-widget=spotify][data-action=widget-toggle]').click();
  await p.locator('#spotify-client-id').waitFor();assert.equal(await p.locator('#spotify-client-id').inputValue(),'');
  assert.match(await p.locator('.spotify-config code').textContent(),/127\.0\.0\.1\/spotify\/callback/);
  const result=await app.evaluate(async({safeStorage},args)=>{
   const require=process.getBuiltinModule('node:module').createRequire(args.modulePath);const fs=require('node:fs/promises'),{createSpotify}=require(args.modulePath);let auth;
   const options={directory:args.directory,safeStorage,openExternal:async url=>{auth=new URL(url)},request:async()=>new Response(JSON.stringify({access_token:'test-private-access',refresh_token:'test-private-refresh',expires_in:3600}))};
   const client=createSpotify(options);try{
    await client.call('spotify-configure','b'.repeat(32));await client.call('spotify-connect');
    const redirect=new URL(auth.searchParams.get('redirect_uri'));redirect.searchParams.set('state',auth.searchParams.get('state'));redirect.searchParams.set('code','test-code');
    const response=await fetch(redirect);await response.text();
    const status=await client.call('spotify-status'),bytes=await fs.readFile(require('node:path').join(args.directory,'spotify-session.bin'));
    const reopened=createSpotify(options);try{const restored=await reopened.call('spotify-status');await reopened.call('spotify-disconnect');return {http:response.status,status,restored,encrypted:!bytes.includes(Buffer.from('test-private')),disconnected:await reopened.call('spotify-status')}}finally{reopened.stop()}
   }finally{client.stop()}
  },{modulePath:path.resolve(__dirname,'spotify.cjs'),directory:path.join(directory,'adapter-fixture')});
  assert.equal(result.http,200);assert(result.encrypted);assert(result.status.connected);assert(result.restored.connected);assert.equal(result.disconnected.connected,false);assert(!JSON.stringify(result).includes('test-private'));
 }finally{await app.close()}
});
