import {distanceKm,inRange,OUTSIDE} from './domain.js';

// GPS accuracy is a reported uncertainty in metres, NOT a guarantee of the exact door.
export const GPS_TARGET_METRES=5;
export const GPS_ACCEPT_METRES=5;
export const GPS_WINDOW_MS=16000;
export const GPS_PENDING='جارٍ تحديد الموقع بأعلى دقة، انتظر لحظات...';
export const GPS_LOW='دقة الموقع غير كافية. حرّك الدبوس أو اضغط على موقعك الصحيح على الخريطة قبل الحفظ.';
export const GPS_BOUNDARY='الموقع قريب من حدود التوصيل. حدّد الدبوس بدقة على الخريطة قبل الحفظ.';
export const GPS_UNAVAILABLE='تعذر تحديد الموقع. فعّل الموقع الدقيق في إعدادات الجهاز أو حدّد الدبوس يدوياً.';
export const GPS_DENIED='لم يُسمح بتحديد الموقع. اسمح بالموقع الدقيق أو حدّد الدبوس يدوياً.';

function sample(p,started){
 const {latitude:lat,longitude:lng,accuracy}=p?.coords||{};
 if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180||!Number.isFinite(accuracy)||accuracy<=0)return null;
 // Do not let a stale cached position win over fresh readings.
 if(Number.isFinite(p.timestamp)&&p.timestamp<started-2000)return null;
 return {point:{lat,lng},accuracy};
}
// Collect fresh high-accuracy readings. Keep the most accurate real observation,
// not an averaged (potentially fictional) location or a snap to a street.
export function locatePrecisely(geo,{onProgress=()=>{},onResult=()=>{},onError=()=>{},windowMs=GPS_WINDOW_MS,targetMetres=GPS_TARGET_METRES}={}){
 let done=false,id=null,timer=null,best=null;
 const started=Date.now();
 const clear=()=>{if(timer!==null)clearTimeout(timer);if(id!==null)try{geo.clearWatch(id)}catch{};id=null};
 function finish(error){if(done)return;done=true;clear();if(best&&!error)onResult(best);else onError(error||GPS_UNAVAILABLE)}
 if(!geo?.watchPosition){finish(GPS_UNAVAILABLE);return()=>{}}
 timer=setTimeout(()=>finish(),windowMs);
 try{
  const watchId=geo.watchPosition(p=>{
   if(done)return;const candidate=sample(p,started);if(!candidate)return;
   if(!best||candidate.accuracy<=best.accuracy){best=candidate;onProgress(best.accuracy)}
   if(best.accuracy<=targetMetres)finish();
  },e=>{if(done)return;if(e?.code===1)finish(GPS_DENIED);/* transient errors: keep listening until the bounded deadline */},
  {enableHighAccuracy:true,maximumAge:0,timeout:windowMs});
  id=watchId;if(done)clear();
 }catch{finish(GPS_UNAVAILABLE)}
 return()=>{done=true;clear()};
}
export function locationAccuracyError(accuracy,point=null,settings=null){
 if(accuracy==null)return '';
 if(!Number.isFinite(accuracy)||accuracy>GPS_ACCEPT_METRES)return GPS_LOW;
 if(point&&settings&&inRange(point,settings)&&distanceKm(settings.branch,point)+accuracy/1000>settings.radiusKm)return GPS_BOUNDARY;
 return '';
}
// A deliberate user confirmation of the visible pin can replace a manual drag.
export function canConfirmVisiblePin(accuracy,point=null,settings=null){
 if(!Number.isFinite(accuracy)||accuracy<=GPS_ACCEPT_METRES||accuracy>20)return false;
 if(point&&settings)return inRange(point,settings)&&distanceKm(settings.branch,point)+accuracy/1000<=settings.radiusKm;
 return true;
}
export function addressSelectionError({point,settings,chosen,mapReady,locating=false,accuracy=null}){
 if(locating)return GPS_PENDING;
 if(!mapReady||!chosen||!settings.deliveryReady)return 'حدد موقع التوصيل على الخريطة أو استخدم تحديد موقعي الحالي';
 if(!inRange(point,settings))return OUTSIDE;
 return locationAccuracyError(accuracy,point,settings);
}
