package expo.modules.friandroid
import android.content.Context
import androidx.compose.ui.graphics.Color
import org.json.JSONObject

object FriPalette {
 private var definitions:JSONObject?=null
 private fun data(c:Context):JSONObject=definitions?:JSONObject(c.assets.open("fri-palettes.json").bufferedReader().use{it.readText()}).also{definitions=it}
 fun ids(c:Context):List<String>{val a=data(c).getJSONArray("palettes");return (0 until a.length()).map{a.getJSONObject(it).getString("id")}}
 fun tokens(c:Context,dark:Boolean,id:String=c.getSharedPreferences("fri-appearance",0).getString("palette","aqua")?:"aqua"):JSONObject{
  val a=data(c).getJSONArray("palettes");val p=(0 until a.length()).map{a.getJSONObject(it)}.firstOrNull{it.getString("id")==id}?:a.getJSONObject(0)
  return p.getJSONObject(if(dark)"dark"else"light")
 }
 fun scheme(c:Context,dark:Boolean):androidx.compose.material3.ColorScheme {
  val t=tokens(c,dark);fun v(key:String)=color(t,key)
  val base=if(dark)androidx.compose.material3.darkColorScheme() else androidx.compose.material3.lightColorScheme()
  return base.copy(primary=v("accent"),onPrimary=v("onAccent"),secondary=v("accent"),secondaryContainer=v("tint"),onSecondaryContainer=v("ink"),background=v("bg"),onBackground=v("ink"),surface=v("paper"),onSurface=v("ink"),surfaceVariant=v("alt"),onSurfaceVariant=v("muted"),outline=v("control"),outlineVariant=v("line"))
 }
 fun color(t:JSONObject,key:String)=Color(android.graphics.Color.parseColor(t.getString(key)))
}
