import React,{useEffect,useRef,useState} from 'react';
import {Crosshair,MapPin,AlertTriangle} from 'lucide-react';
import {locatePrecisely,GPS_PENDING,locationAccuracyError,canConfirmVisiblePin} from '../precise-location';
import {tr,locale} from '../i18n';
import {Button} from './shared';

export function usePreciseLocation(onResult,onStart){
 const callback=useRef(onResult);callback.current=onResult;
 const cancel=useRef(()=>{}),[state,setState]=useState({locating:false,accuracy:null,error:'',focus:0});
 useEffect(()=>()=>cancel.current(),[]);
 const reset=()=>{cancel.current();setState(s=>({...s,locating:false,accuracy:null,error:''}))};
 const start=()=>{
  cancel.current();onStart?.();setState(s=>({...s,locating:true,accuracy:null,error:''}));
  cancel.current=locatePrecisely(navigator.geolocation,{
   onProgress:accuracy=>setState(s=>({...s,accuracy})),
   onResult:({point,accuracy})=>{callback.current(point);setState(s=>({...s,locating:false,accuracy,error:'',focus:s.focus+1}))},
   onError:error=>setState(s=>({...s,locating:false,accuracy:null,error}))
  });
 };
 return {...state,start,reset};
}
export function PreciseLocationControl({gps,disabled,title,point,settings,onConfirm}){
 const warning=!gps.locating?locationAccuracyError(gps.accuracy,point,settings):'';
 const canConfirm=!!warning&&!disabled&&canConfirmVisiblePin(gps.accuracy,point,settings);
 return <div className="precise-location-control">
  <Button variant="secondary" disabled={disabled||gps.locating} onClick={gps.start}><Crosshair size={19}/>{tr(gps.locating?'جارٍ تحسين دقة الموقع...':title)}</Button>
  {gps.locating&&<p className="map-hint" role="status">{tr(GPS_PENDING)}</p>}
  {gps.accuracy!=null&&<p className={'location-accuracy '+(warning?'location-accuracy-low':'location-accuracy-ok')} role="status"><MapPin size={16}/><span>{tr('الدقة التقديرية')}: ±{new Intl.NumberFormat(locale(),{maximumFractionDigits:1}).format(gps.accuracy)} {tr('متر')}</span></p>}
  {warning&&<p className="error-line" role="alert"><AlertTriangle size={17}/> {tr(canConfirm?"الدقة تقديرية. لو الدبوس على المبنى الصحيح، أكد الموقع؛ وإلا حرّكه للمكان الصحيح.":warning)}</p>}
  {canConfirm&&<Button variant="secondary" onClick={()=>{gps.reset();onConfirm?.()}}>{tr("الدبوس في المكان الصحيح — تأكيد الموقع")}</Button>}
  {gps.error&&<p className="error-line" role="alert">{tr(gps.error)}</p>}
 </div>;
}
