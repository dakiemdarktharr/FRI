import {Stack} from 'expo-router';
import {FriProvider,useFri} from '../lib/store';
import {StatusBar} from 'expo-status-bar';
function Routes(){const{colors}=useFri();return <><StatusBar style={parseInt(colors.bg.slice(1,3),16)<100?'light':'dark'}/><Stack screenOptions={{headerStyle:{backgroundColor:colors.bg},headerTintColor:colors.ink,headerTitleStyle:{fontFamily:'BeVietnamPro',fontWeight:'600'},headerShadowVisible:false,contentStyle:{backgroundColor:colors.bg}}}><Stack.Screen name="(tabs)" options={{headerShown:false}}/><Stack.Screen name="spotify" options={{title:'Spotify'}}/><Stack.Screen name="palette" options={{title:'Palette'}}/><Stack.Screen name="event" options={{title:'Your plan'}}/><Stack.Screen name="assistant" options={{title:'Calendar assistant'}}/><Stack.Screen name="edit" options={{title:'Make a plan',presentation:'modal'}}/></Stack></>}
export default function Layout(){return <FriProvider><Routes/></FriProvider>}
