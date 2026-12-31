import { requireNativeModule } from 'expo-modules-core';
import {clockTime} from './dates';
export type FriEvent={id:string;calendarId:string;title:string;allDay:boolean;startUtc:number;endUtc:number;zone:string;startDate:string;endDate:string;location:string;notes:string;done:boolean;createdAt:number;updatedAt:number};
export type Template='today_agenda'|'next_event';
export type Snapshot={today:string;zone:string;events:FriEvent[];agenda:FriEvent[];calendars:{id:string;name:string;color:string}[];presets:{id:string;name:string;template:Template}[];instances:{id:number;template:Template;configured:boolean}[];requests:{token:string;state:string;template:Template}[];preferences:Record<string,string>};
const native=requireNativeModule<{call:(operation:string,payload:string)=>Promise<string>;addListener:(name:string,callback:()=>void)=>{remove:()=>void}}>('FriAndroid');
export async function call<T=Record<string,never>>(operation:string,payload:object={}):Promise<T>{const reply=JSON.parse(await native.call(operation,JSON.stringify(payload)));if(!reply.ok)throw new Error(reply.error);return reply.data as T}
export const listen=(cb:()=>void)=>native.addListener('onChange',cb);
export * from './dates';
export const eventTime=(e:FriEvent,format='system')=>e.allDay?'All day':clockTime(e.startUtc,format);
