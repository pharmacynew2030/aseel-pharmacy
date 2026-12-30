import React,{useEffect,useState} from 'react';
import {Clock,CheckCircle,CalendarDays,PauseCircle} from 'lucide-react';
import {deliveryAvailability,defaultDeliveryHours,normalizeDeliveryHours} from '../../functions/delivery-hours';
import {language,locale,tr} from '../i18n';
import './delivery-hours.css';

export function useDeliveryAvailability(hours){
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{
  const refresh=()=>setNow(Date.now());
  const id=setInterval(refresh,1000*10);
  window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
  return()=>{clearInterval(id);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)}
 },[]);
 return deliveryAvailability(hours,now);
}
const formatMoment=ms=>new Intl.DateTimeFormat(locale(),{timeZone:'Asia/Riyadh',weekday:'long',hour:'numeric',minute:'2-digit'}).format(ms);
const dayNames=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const dayEn=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const t=(ar,en)=>language()==='en'?en:ar;
const formatTime=time=>{const [h,m]=time.split(':').map(Number);return new Intl.DateTimeFormat(locale(),{timeZone:'UTC',hour:'numeric',minute:'2-digit'}).format(Date.UTC(2026,0,1,h,m))};

export function DeliveryStatus({status,hours,compact=false}){
 const [expanded,setExpanded]=useState(false);const schedule=normalizeDeliveryHours(hours);
 if(!status.enabled)return null;
 const heading=status.open?t('التوصيل متاح الآن','Delivery available now'):status.paused?t('استقبال الطلبات متوقف مؤقتاً','Ordering temporarily paused'):t('التوصيل مغلق حالياً','Delivery currently closed');
 return <div className={'delivery-status '+(status.open?'delivery-status-open':'delivery-status-closed')+(compact?' delivery-status-compact':'')} role="status">
 <div className="delivery-status-icon">{status.open?<CheckCircle size={20}/>:<Clock size={20}/>}</div><div className="delivery-status-text"><strong>{heading}</strong>
 {status.next!=null&&<small>{status.open?t('حتى ','Until '):t('نستقبل الطلبات مجدداً ','Ordering resumes ')}{formatMoment(status.next)}</small>}
 {!status.open&&!compact&&<small>{t('تقدر تتصفح وتضيف للسلة وترجع تكمل طلبك عند بدء الدوام.','Browse and add to your cart, then order when delivery reopens.')}</small>}
 </div>{schedule?.enabled&&<button className="delivery-hours-link" type="button" aria-expanded={expanded} onClick={()=>setExpanded(x=>!x)}><CalendarDays size={15}/>{t('مواعيد التوصيل','Delivery hours')}</button>}
 {expanded&&schedule?.enabled&&<div className="delivery-hours-list">{[6,0,1,2,3,4,5].map(i=><div key={i}><b>{t(dayNames[i],dayEn[i])}</b><span>{schedule.days[i].open?formatTime(schedule.days[i].start)+' – '+formatTime(schedule.days[i].end):t('مغلق','Closed')}</span></div>)}</div>}
 </div>
}

export function DeliveryHoursEditor({value,onChange}){
 const schedule=Array.isArray(value?.days)&&value.days.length===7?value:defaultDeliveryHours();
 const status=useDeliveryAvailability(schedule);
 const change=(patch)=>onChange({...schedule,...patch});
 const changeDay=(i,patch)=>change({days:schedule.days.map((d,n)=>n===i?{...d,...patch}:d)});
 const uniform=()=>change({days:schedule.days.map(()=>({...schedule.days[6]}))});
 return <section className="panel delivery-hours-editor" style={{gridColumn:'1 / -1'}}>
 <h2><Clock size={22}/> {t('مواعيد استقبال طلبات التوصيل','Delivery ordering hours')}</h2>
 <p className="map-hint">{t('توقيت السعودية. خارج الدوام يستمر التصفح والسلة والطلبات السابقة، ويتوقف إرسال الطلبات الجديدة تلقائياً.','Saudi Arabia time. Browsing, carts and existing orders stay available; new orders stop outside these hours.')}</p>
 <label className="radio"><input type="checkbox" checked={schedule.enabled} onChange={e=>change({enabled:e.target.checked})}/>{t('تفعيل جدول مواعيد التوصيل','Enable delivery schedule')}</label>
 <label className="radio"><input type="checkbox" checked={schedule.paused} onChange={e=>change({paused:e.target.checked})}/><PauseCircle size={18}/>{t('إيقاف استقبال الطلبات مؤقتاً حتى إلغاء الإيقاف','Pause new orders until resumed')}</label>
 <div className="delivery-days">{[6,0,1,2,3,4,5].map(i=><div className="delivery-day" key={i}><label className="radio"><input type="checkbox" disabled={!schedule.enabled} checked={schedule.days[i].open} onChange={e=>changeDay(i,{open:e.target.checked})}/><b>{t(dayNames[i],dayEn[i])}</b></label><label>{t('من','From')}<input aria-label={t(dayNames[i],dayEn[i])+' '+t('من','From')} type="time" required disabled={!schedule.enabled||!schedule.days[i].open} value={schedule.days[i].start} onChange={e=>changeDay(i,{start:e.target.value})}/></label><label>{t('إلى','To')}<input aria-label={t(dayNames[i],dayEn[i])+' '+t('إلى','To')} type="time" required disabled={!schedule.enabled||!schedule.days[i].open} value={schedule.days[i].end} onChange={e=>changeDay(i,{end:e.target.value})}/></label></div>)}</div>
 <button type="button" className="btn secondary" disabled={!schedule.enabled} onClick={uniform}>{t('نسخ مواعيد السبت لكل الأيام','Copy Saturday hours to all days')}</button>
 <p className="map-hint">{t('إذا كان وقت النهاية قبل البداية، ينتهي الدوام في اليوم التالي. الإعداد الافتراضي للتجربة من ١٢ ظهراً إلى منتصف الليل.','An end before the start means the shift ends the following day. Initial trial hours are noon to midnight.')}</p>
 <DeliveryStatus status={status} hours={schedule}/>
 </section>
}
