import React,{useEffect,useState} from 'react';
import {offerStatus,bannerStatus,nextPromotionBoundary} from '../promotion-status';
import {locale,tr} from '../i18n';

const labels={active:'نشط',expired:'منتهي',disabled:'متوقف',scheduled:'لم يبدأ بعد',missing:'غير مرتبط',invalid:'تاريخ غير صحيح',hidden:'مخفي'};
const reasons={'linked-expired':'انتهى العرض المرتبط','linked-disabled':'العرض المرتبط متوقف','linked-scheduled':'العرض المرتبط لم يبدأ بعد','linked-missing':'لا يوجد عرض مرتبط','linked-invalid':'تاريخ العرض المرتبط غير صحيح','linked-demo':'العرض المرتبط تجريبي','home-hidden':'البانر مخفي في إعدادات الرئيسية'};

export function usePromotionClock(offers){
 const [tick,setTick]=useState(0);
 const now=Date.now(),next=nextPromotionBoundary(offers,now);
 useEffect(()=>{
  const refresh=()=>setTick(v=>v+1);
  window.addEventListener('focus',refresh);
  document.addEventListener('visibilitychange',refresh);
  return()=>{window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)};
 },[]);
 useEffect(()=>{
  if(next===null)return;
  const timer=setTimeout(()=>setTick(v=>v+1),Math.min(2147483647,Math.max(1,next-Date.now()+5)));
  return()=>clearTimeout(timer);
 },[next,tick]);
 return now;
}

export function PromotionStatus({row,kind,offers,homeVisible,now}){
 const isBanner=kind==='banners';
 const {phase,reason}=isBanner?bannerStatus(row,offers,homeVisible,now):{phase:offerStatus(row,now)};
 const offer=isBanner?offers.find(o=>o.id===row.offerId):row;
 const date=phase==='expired'&&offer?.end&&Number.isFinite(Date.parse(offer.end))?new Intl.DateTimeFormat(locale(),{timeZone:'Asia/Riyadh',dateStyle:'short',timeStyle:'short'}).format(new Date(offer.end)):null;
 return <div className="promotion-state">
  <span className={'promotion-status '+phase}>{tr(labels[phase]||labels.invalid)}</span>
  {reason&&reasons[reason]&&<small>{tr(reasons[reason])}</small>}
  {date&&<small>{date} · {tr('بتوقيت السعودية')}</small>}
 </div>;
}
