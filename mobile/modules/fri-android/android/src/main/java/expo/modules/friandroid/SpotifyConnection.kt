package expo.modules.friandroid

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.ServerSocket
import java.net.URL
import java.net.URLEncoder
import java.security.KeyStore
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import kotlin.concurrent.thread

/** Why a token request failed. Only a refresh token Spotify itself calls dead ends the saved session. */
internal enum class SpotifyTokenFailure(val message:String){
 REVOKED("Reconnect Spotify. Your session has expired or access was removed."),
 SIGN_IN("Spotify did not accept this sign-in. Connect again."),
 APP("Spotify did not accept this app. Check the Client ID. Your connection is kept."),
 RETRY("Spotify could not connect. Try again.");
 companion object{fun of(status:Int,error:String?,grant:String?)=when{
  status!=400&&status!=401->RETRY
  error=="invalid_client"||error=="unauthorized_client"->APP
  error=="invalid_grant"->if(grant=="refresh_token")REVOKED else SIGN_IN
  else->RETRY
 }}
}

/** InputStream.readNBytes only exists from Android 13. */
internal fun readUpTo(input:InputStream,limit:Int):ByteArray{
 val out=ByteArrayOutputStream();val buffer=ByteArray(8192)
 while(out.size()<limit){val n=input.read(buffer,0,minOf(buffer.size,limit-out.size()));if(n<0)break;out.write(buffer,0,n)}
 return out.toByteArray()
}

/** Spotify credentials never enter Room, a calendar export, or the React Native bridge. */
object SpotifyConnection {
 private const val alias="fri.spotify.session.v1"
 private var server:ServerSocket?=null
 private var blockedUntil=0L
 private val lock=Any()
 private fun key():SecretKey {
  val store=KeyStore.getInstance("AndroidKeyStore").apply{load(null)}
  return (store.getKey(alias,null) as? SecretKey)?:KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore").apply{init(KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())}.generateKey()
 }
 private fun read(c:Context):JSONObject {
  val f=File(c.noBackupFilesDir,"spotify.bin");if(!f.exists())return JSONObject()
  return try{val bytes=f.readBytes();val cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.DECRYPT_MODE,key(),GCMParameterSpec(128,bytes.copyOfRange(0,12)));JSONObject(String(cipher.doFinal(bytes.copyOfRange(12,bytes.size)),Charsets.UTF_8))}catch(e:Exception){error("Spotify session could not be unlocked. Connect Spotify again.")}
 }
 /** A session that cannot be unlocked is lost. Drop it with its key, or no new session could replace it. */
 private fun readOrForget(c:Context):JSONObject=try{read(c)}catch(e:Exception){runCatching{KeyStore.getInstance("AndroidKeyStore").apply{load(null)}.deleteEntry(alias)};File(c.noBackupFilesDir,"spotify.bin").delete();JSONObject()}
 private fun save(c:Context,data:JSONObject){val cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,key());val f=File(c.noBackupFilesDir,"spotify.bin");val temp=File(c.noBackupFilesDir,"spotify.tmp");temp.writeBytes(cipher.iv+cipher.doFinal(data.toString().toByteArray(Charsets.UTF_8)));check(temp.renameTo(f)){"Could not securely save Spotify."}}
 private fun enc(s:String)=URLEncoder.encode(s,"UTF-8")
 private fun random()=ByteArray(32).apply{SecureRandom().nextBytes(this)}.joinToString(""){"%02x".format(it)}
 private fun request(url:String,method:String="GET",body:String?=null,bearer:String?=null):Pair<Int,String>{
  check(System.currentTimeMillis()>=blockedUntil){"Spotify is busy. Try again shortly."}
  val conn=URL(url).openConnection() as HttpURLConnection
  try{conn.requestMethod=method;conn.connectTimeout=15000;conn.readTimeout=15000;conn.instanceFollowRedirects=false
   if(bearer!=null)conn.setRequestProperty("Authorization","Bearer $bearer")
   if(body!=null){conn.doOutput=true;conn.setRequestProperty("Content-Type",if(bearer==null)"application/x-www-form-urlencoded"else"application/json");conn.outputStream.use{it.write(body.toByteArray())}}
   val code=conn.responseCode
   if(code==429){blockedUntil=System.currentTimeMillis()+(conn.getHeaderField("Retry-After")?.toLongOrNull()?:30).coerceIn(1,3600)*1000;error("Spotify is busy. Try again shortly.")}
   val stream=if(code in 200..299)conn.inputStream else conn.errorStream
   val text=stream?.use{String(readUpTo(it,1024*1024),Charsets.UTF_8)}?:"";return code to text
  }finally{conn.disconnect()}
 }
 private fun token(c:Context,data:JSONObject,params:Map<String,String>){val(code,text)=request("https://accounts.spotify.com/api/token","POST",params.entries.joinToString("&"){enc(it.key)+"="+enc(it.value)})
  val reply=runCatching{JSONObject(text)}.getOrNull()
  if(code !in 200..299){val failure=SpotifyTokenFailure.of(code,reply?.opt("error") as? String,params["grant_type"]);if(failure==SpotifyTokenFailure.REVOKED)save(c,JSONObject().put("clientId",data.optString("clientId")));error(failure.message)}
  val t=reply?.takeIf{it.optString("access_token").isNotBlank()&&it.optLong("expires_in")>0}?:error("Spotify returned an invalid session.");data.put("access",t.getString("access_token")).put("refresh",t.optString("refresh_token",data.optString("refresh"))).put("expires",System.currentTimeMillis()+t.getLong("expires_in")*1000);save(c,data)
 }
 private fun api(c:Context,path:String,method:String="GET",body:String?=null):JSONObject {
  var data=read(c);check(data.optString("refresh").isNotBlank()){"Connect Spotify first."}
  fun refresh(){token(c,data,mapOf("client_id" to data.getString("clientId"),"grant_type" to "refresh_token","refresh_token" to data.getString("refresh")));data=read(c)}
  if(data.optLong("expires")<System.currentTimeMillis()+60000)refresh()
  var response=request("https://api.spotify.com/v1/me/player$path",method,body,data.getString("access"))
  if(response.first==401){refresh();response=request("https://api.spotify.com/v1/me/player$path",method,body,data.getString("access"))}
  check(response.first!=403){"Spotify does not allow this action. Check Premium, app access and device restrictions."}
  check(response.first!=404){"Open Spotify and play a song on a device first."}
  check(response.first in 200..299){"Spotify could not complete the action. Try again."}
  return if(response.second.isBlank())JSONObject()else JSONObject(response.second)
 }
 fun call(c:Context,action:String,p:JSONObject):JSONObject=synchronized(lock){when(action){
  "status"->{val d=read(c);JSONObject().put("clientId",d.optString("clientId")).put("connected",d.optString("refresh").isNotBlank()).put("redirectUri","http://127.0.0.1/spotify/callback")}
  "configure"->{val id=p.optString("clientId").trim();require(id.matches(Regex("[A-Fa-f0-9]{32}"))){"Enter the 32-character Spotify Client ID."};server?.close();val d=readOrForget(c);if(d.optString("clientId")!=id)save(c,JSONObject().put("clientId",id));JSONObject()}
  "disconnect"->{server?.close();val id=readOrForget(c).optString("clientId");save(c,JSONObject().put("clientId",id));JSONObject()}
  "connect"->connect(c.applicationContext)
  "current"->api(c,"")
  "devices"->api(c,"/devices")
  "control"->{val command=p.getString("command");require(command in listOf("play","pause","next","previous","transfer"));val device=p.optString("deviceId");require(device.length<=256)
   if(command=="transfer"){require(device.isNotBlank());api(c,"","PUT",JSONObject().put("device_ids",org.json.JSONArray().put(device)).put("play",false).toString())}
   else api(c,"/$command"+if(device.isBlank())""else"?device_id="+enc(device),if(command in listOf("next","previous"))"POST"else"PUT");JSONObject()}
  else->error("Unknown Spotify action.")
 }}
 private fun connect(c:Context):JSONObject {
  server?.close();val data=read(c);val clientId=data.optString("clientId");check(clientId.matches(Regex("[A-Fa-f0-9]{32}"))){"Enter your Spotify Client ID first."}
  val socket=ServerSocket(0,4,InetAddress.getByName("127.0.0.1")).apply{soTimeout=10*60*1000};server=socket
  val redirect="http://127.0.0.1:${socket.localPort}/spotify/callback";val verifier=random();val state=random()
  val challenge=Base64.encodeToString(MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray()),Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
  val url="https://accounts.spotify.com/authorize?"+mapOf("client_id" to clientId,"response_type" to "code","redirect_uri" to redirect,"scope" to "user-read-playback-state user-read-currently-playing user-modify-playback-state","code_challenge_method" to "S256","code_challenge" to challenge,"state" to state,"show_dialog" to "true").entries.joinToString("&"){enc(it.key)+"="+enc(it.value)}
  val created=System.currentTimeMillis()
  thread(name="Fri Spotify sign-in",isDaemon=true){try{while(!socket.isClosed&&System.currentTimeMillis()-created<600000){socket.soTimeout=(600000-(System.currentTimeMillis()-created)).coerceAtLeast(1).toInt();socket.accept().use{client->client.soTimeout=5000;val reader=client.getInputStream();val firstLine=StringBuilder();while(firstLine.length<8192){val ch=reader.read();if(ch<0||ch==10)break;firstLine.append(ch.toChar())};val line=firstLine.toString();val route=line.split(' ').getOrNull(1)?:"";val uri=Uri.parse("http://127.0.0.1$route");var done=false
    val ok=runCatching{require(line.startsWith("GET ")&&uri.path=="/spotify/callback"&&uri.getQueryParameter("state")==state);synchronized(lock){check(server===socket);check(read(c).optString("clientId")==clientId);done=true;check(uri.getQueryParameter("error")==null);val code=uri.getQueryParameter("code")?:error("No code");require(code.length in 1..3000);token(c,data,mapOf("client_id" to clientId,"grant_type" to "authorization_code","code" to code,"redirect_uri" to redirect,"code_verifier" to verifier))}}.isSuccess
    val body="<!doctype html><title>Spotify · Fri</title><p>"+if(ok)"Connected. Return to Fri. You can close this tab.</p>"else"Connection not completed. Return to Fri and connect again.</p>"
    client.getOutputStream().write(("HTTP/1.1 "+(if(ok)"200 OK"else"400 Bad Request")).toByteArray())
    client.getOutputStream().write(("\r\nContent-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nContent-Security-Policy: default-src 'none'; frame-ancestors 'none'\r\nConnection: close\r\nContent-Length: ${body.toByteArray().size}\r\n\r\n$body").toByteArray());if(done)socket.close()
  }}}catch(_:Exception){}finally{runCatching{socket.close()}}}
  c.startActivity(Intent(Intent.ACTION_VIEW,Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));return JSONObject().put("pending",true)
 }
}
