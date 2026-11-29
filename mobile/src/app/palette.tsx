import {View,Pressable,Text} from 'react-native';
import {Page,Label} from '../components/ui';
import {useFri} from '../lib/store';
import {call} from '../lib/fri';
import data from '../../../brand/palettes.json';
import {useState} from 'react';
export default function Palette(){const{data:state,colors}=useFri();const[error,setError]=useState('');return <Page><Label large>Make it yours.</Label><View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>{data.palettes.map(p=><Pressable key={p.id} accessibilityRole="button" accessibilityLabel={p.name} accessibilityState={{selected:(state?.preferences.palette||'aqua')===p.id}} onPress={()=>void call('preferences',{palette:p.id}).catch(e=>setError(e.message))} style={{width:'47%',minHeight:96,padding:14,gap:12,backgroundColor:colors.paper,borderRadius:16,borderWidth:2,borderColor:(state?.preferences.palette||'aqua')===p.id?colors.accent:colors.line}}><View style={{flexDirection:'row',height:24,borderRadius:6,overflow:'hidden'}}>{p.swatches.map(c=><View key={c} style={{flex:1,backgroundColor:c}}/>)}</View><Text style={{color:colors.ink,fontFamily:'BeVietnamPro',fontSize:16}}>{p.name}</Text></Pressable>)}</View>{error?<Label>{error}</Label>:null}</Page>}
