// All operating hours use Saudi Arabia time (UTC+03:00; no daylight saving).
const MINUTE=60000, DAY=1440*MINUTE, OFFSET=3*60*MINUTE;
const TIME=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
const mins=s=>Number(s.slice(0,2))*60+Number(s.slice(3));
export const CLOSED_MESSAGE='استقبال الطلبات متوقف حالياً خارج مواعيد التوصيل. يمكنك متابعة التسوق والطلب عند بدء الدوام.';
export const PAUSED_MESSAGE='استقبال الطلبات متوقف مؤقتاً. يمكنك متابعة التسوق والمحاولة لاحقاً.';
export const HOURS_INVALID='راجع مواعيد التوصيل: يجب أن يختلف وقت البداية عن النهاية.';
export const defaultDeliveryHours=()=>({enabled:true,paused:false,days:Array.from({length:7},()=>({open:true,start:'12:00',end:'00:00'}))});
// Undefined is the approved initial example. Invalid stored data fails closed.
export function normalizeDeliveryHours(value){
 if(value===undefined||value===null)return defaultDeliveryHours();
 if(typeof value.enabled!=='boolean'||typeof value.paused!=='boolean'||!Array.isArray(value.days)||value.days.length!==7)return null;
 if(!value.days.every(d=>d&&typeof d.open==='boolean'&&TIME.test(d.start)&&TIME.test(d.end)&&(!d.open||d.start!==d.end)))return null;
 return {enabled:value.enabled,paused:value.paused,days:value.days.map(({open,start,end})=>({open,start,end}))};
}
export function deliveryAvailability(value,now=Date.now()){
 const schedule=normalizeDeliveryHours(value);
 if(!schedule||schedule.paused)return {open:false,paused:true,enabled:true,next:null,message:PAUSED_MESSAGE};
 if(!schedule.enabled)return {open:true,paused:false,enabled:false,next:null,message:''};
 const local=new Date(now+OFFSET),midnight=Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate())-OFFSET;
 const intervals=[];
 // Include the previous day's overnight shift, and enough future days for the next opening.
 for(let offset=-1;offset<=8;offset++){
  const d=schedule.days[(local.getUTCDay()+offset+7)%7];if(!d.open)continue;
  const start=mins(d.start),end=mins(d.end),base=midnight+offset*DAY;
  intervals.push([base+start*MINUTE,base+(end<=start?end+1440:end)*MINUTE]);
 }
 const merged=[];
 for(const interval of intervals.sort((a,b)=>a[0]-b[0])){
  const last=merged.at(-1);if(last&&interval[0]<=last[1])last[1]=Math.max(last[1],interval[1]);else merged.push(interval);
 }
 const current=merged.find(([start,end])=>start<=now&&now<end);
 if(current)return {open:true,paused:false,enabled:true,next:current[1],message:''};
 return {open:false,paused:false,enabled:true,next:merged.find(([start])=>start>now)?.[0]??null,message:CLOSED_MESSAGE};
}
