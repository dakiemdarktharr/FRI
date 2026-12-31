import React from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,ViewStyle,useWindowDimensions} from 'react-native';
import {router} from 'expo-router';
import {useFri} from '../lib/store';
import {eventTime,FriEvent} from '../lib/fri';
export function Label({children,large=false,muted=false}:{children:React.ReactNode;large?:boolean;muted?:boolean}){const{colors}=useFri();return <Text style={{color:muted?colors.muted:colors.ink,fontFamily:'BeVietnamPro',fontSize:large?32:17,fontWeight:large?'600':'400',letterSpacing:large?-.8:0,lineHeight:large?42:26}}>{children}</Text>}
export function Page({children}:{children:React.ReactNode}){const{colors,error}=useFri();return <ScrollView style={{backgroundColor:colors.bg}} contentContainerStyle={{padding:20,gap:18,paddingBottom:40,width:'100%',maxWidth:820,alignSelf:'center'}} keyboardShouldPersistTaps="handled">{error?<Label>{error}</Label>:null}{children}</ScrollView>}
export function Card({children,style}:{children:React.ReactNode;style?:ViewStyle}){const{colors}=useFri();return <View style={[styles.card,{backgroundColor:colors.paper,borderColor:colors.line},style]}>{children}</View>}
export function Button({title,label,onPress,secondary=false,disabled=false}:{title:string;label?:string;onPress:()=>void;secondary?:boolean;disabled?:boolean}){const{colors}=useFri();return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>({backgroundColor:secondary?colors.tint:colors.accent,padding:15,borderRadius:14,minHeight:50,opacity:disabled?.5:pressed?.8:1,alignItems:'center',justifyContent:'center'})}><Text style={{fontFamily:'BeVietnamPro',fontSize:16,lineHeight:24,fontWeight:'600',color:secondary?colors.ink:colors.onAccent}}>{title}</Text></Pressable>}
export function EventCard({event}:{event:FriEvent}){
 const{data,colors}=useFri();const{fontScale}=useWindowDimensions();
 const conflicts=!event.allDay&&!event.done&&data?.events.some(e=>e.id!==event.id&&!e.allDay&&!e.done&&e.startUtc<event.endUtc&&e.endUtc>event.startUtc);
 const status=event.done?'Completed':conflicts?'Time overlap':data?.calendars.find(c=>c.id===event.calendarId)?.name;
 const minutes=Math.max(0,Math.round((event.endUtc-event.startUtc)/60000));
 const duration=event.allDay?'':minutes>=60?`${Math.floor(minutes/60)}h${minutes%60?` ${minutes%60}m`:''}`:`${minutes}m`;
 return <Pressable accessibilityRole="button" accessibilityLabel={`${eventTime(event,data?.preferences.hourFormat)}, ${event.title}${status?`, ${status}`:''}`} onPress={()=>router.push({pathname:'/event',params:{id:event.id}})} style={({pressed})=>[styles.event,{backgroundColor:pressed?colors.tint:colors.paper,borderColor:colors.line,flexDirection:fontScale>1.3?'column':'row'}]}>
  <View style={{gap:4,width:fontScale>1.3?'auto':78,flexShrink:0}}><Text style={{color:event.done?colors.muted:colors.ink,fontFamily:'BeVietnamPro',fontSize:14,lineHeight:22,fontWeight:'600',fontVariant:['tabular-nums']}}>{eventTime(event,data?.preferences.hourFormat)}</Text>{duration?<Text style={{color:colors.muted,fontFamily:'BeVietnamPro',fontSize:13,lineHeight:20}}>{duration}</Text>:null}</View>
  <View style={{flex:fontScale>1.3?undefined:1,gap:4,minWidth:0}}>{status?<Text style={{fontFamily:'BeVietnamPro',fontSize:13,lineHeight:20,color:conflicts?colors.ink:colors.muted}}>{conflicts?'! ':''}{status}</Text>:null}<Text style={{fontFamily:'BeVietnamPro',fontSize:17,lineHeight:26,fontWeight:'600',color:event.done?colors.muted:colors.ink,textDecorationLine:event.done?'line-through':'none'}}>{event.title}</Text>{event.location?<Text style={{fontFamily:'BeVietnamPro',fontSize:14,lineHeight:22,color:colors.muted}}>{event.location}</Text>:null}</View>
  <Text accessible={false} style={{fontSize:event.done?18:24,color:event.done?colors.accent:colors.muted,alignSelf:'center'}}>{event.done?'✓':'·'}</Text>
 </Pressable>;
}
const styles=StyleSheet.create({card:{padding:20,borderRadius:22,borderWidth:1,gap:12},event:{padding:18,borderRadius:18,borderWidth:1,gap:14,alignItems:'flex-start',minHeight:110}});
