import React,{useEffect,useState} from 'react';
import {ArrowLeft,ChevronLeft,ChevronRight,Pause,Play} from 'lucide-react';
import {bannerSlides,BANNER_INTERVAL_MS} from '../../functions/banner-slides';
import {Button,Photo} from './shared';
import {language,tr} from '../i18n';

function BannerFrame({slide,background=false}){
 const [ready,setReady]=useState(false),[failed,setFailed]=useState(false);
 return <div aria-hidden="true" className={'banner-frame'+(background?' banner-frame-back':'')+(ready||failed||!slide.image?' banner-frame-ready':'')}>
  {slide.image&&!failed&&<img className="banner-ambient" src={slide.image} alt="" decoding="async"/>}
  <div className="banner-photo-safe">{slide.image&&!failed?<img className="photo" alt="" src={slide.image} decoding="async" onLoad={()=>setReady(true)} onError={()=>setFailed(true)}/>:<Photo asset={slide.banner.asset??null}/>}</div>
 </div>
}

export default function BannerCarousel({banners,settings,go}){
 const slides=bannerSlides(banners),length=slides.length;
 const [selection,select]=useState({key:null,previous:null});
 const [paused,setPaused]=useState(()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches);
 const [hidden,setHidden]=useState(()=>typeof document!=='undefined'&&document.hidden);
 const index=Math.max(0,slides.findIndex(s=>s.key===selection.key));
 const slide=slides[index],previous=slides.find(s=>s.key===selection.previous);
 const next=slides[(index+1)%length];
 const change=i=>{const target=slides[(i+length)%length];if(target&&target.key!==slide?.key)select({key:target.key,previous:slide?.key})};
 useEffect(()=>{
  const listener=()=>setHidden(document.hidden);
  document.addEventListener('visibilitychange',listener);
  return()=>document.removeEventListener('visibilitychange',listener)
 },[]);
 useEffect(()=>{
  if(length<2||paused||hidden)return;
  const timer=setTimeout(()=>select({key:next.key,previous:slide.key}),BANNER_INTERVAL_MS);
  return()=>clearTimeout(timer)
 },[length,paused,hidden,slide?.key,next?.key]);
 useEffect(()=>{if(length>1&&next?.image){const img=new Image();img.src=next.image}},[length,next?.image]);
 if(!slide)return null;
 const banner=slide.banner,en=language()==='en',Prev=en?ChevronLeft:ChevronRight,Next=en?ChevronRight:ChevronLeft;
 return <section className="hero banner-carousel" role="region" aria-label={tr('عروض الصيدلية')}>
  <div className="hero-copy">
   <div className="hero-kicker">{tr(en?settings.nameEn:settings.name)}</div>
   <h1>{tr(en?banner.titleEn||banner.title:banner.title)}</h1>
   <p>{tr(en?banner.subtitleEn||banner.subtitle:banner.subtitle)}</p>
   <Button onClick={()=>go('offer/'+banner.offerId)}>{tr('تسوق الآن')} <ArrowLeft size={18}/></Button>
   {length>1&&<div className="banner-playback" aria-label={tr('التحكم في عرض البانر')}>
    <button type="button" aria-label={tr('الصورة السابقة')} title={tr('الصورة السابقة')} onClick={()=>change(index-1)}><Prev size={17}/></button>
    <span dir="ltr">{index+1} / {length}</span>
    <button type="button" aria-label={tr('الصورة التالية')} title={tr('الصورة التالية')} onClick={()=>change(index+1)}><Next size={17}/></button>
    <button type="button" aria-label={tr(paused?'تشغيل العرض التلقائي':'إيقاف العرض التلقائي')} title={tr(paused?'تشغيل العرض التلقائي':'إيقاف العرض التلقائي')} onClick={()=>setPaused(x=>!x)}>{paused?<Play size={15}/>:<Pause size={15}/>}</button>
   </div>}
  </div>
  <div className="hero-img">
   {previous&&previous.key!==slide.key&&<BannerFrame slide={previous} key={'back:'+previous.key} background/>}
   <BannerFrame slide={slide} key={slide.key}/>
  </div>
 </section>
}
