import React,{useEffect,useState} from 'react';
import {ArrowLeft,ChevronLeft,ChevronRight,Pause,Play} from 'lucide-react';
import {bannerSlides,BANNER_INTERVAL_MS} from '../../functions/banner-slides';
import {Button,Photo} from './shared';
import {language,tr} from '../i18n';

// Use the image's own light border colour when readable. The real foreground
// remains contained; darken blending is enabled only for neutral light edges.
// If an image host does not allow sampling, it still displays normally.
const edgeCache=new Map();
function useBannerEdge(url,ready){
 const [edge,setEdge]=useState(()=>edgeCache.get(url)||null);
 useEffect(()=>{
  if(!url||!ready||edgeCache.has(url)){setEdge(edgeCache.get(url)||null);return}
  let dead=false;const img=new Image();img.crossOrigin='anonymous';
  img.onload=()=>{let value=null;try{
   const c=document.createElement('canvas');c.width=c.height=20;
   const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,20,20);
   const pixels=ctx.getImageData(0,0,20,20).data,light=[];
   let total=0;
   for(let y=0;y<20;y++)for(let x=0;x<20;x++){
    if(x!==0&&x!==19&&y!==0&&y!==19)continue;
    const i=(y*20+x)*4,r=pixels[i],g=pixels[i+1],b=pixels[i+2],a=pixels[i+3];
    total++;
    if(a>240&&Math.min(r,g,b)>=205&&Math.max(r,g,b)-Math.min(r,g,b)<=28)light.push([r,g,b]);
   }
   if(light.length>=total*.78){const avg=[0,1,2].map(i=>Math.round(light.reduce((sum,p)=>sum+p[i],0)/light.length));value='rgb('+avg.join(',')+')'}
  }catch{}
   edgeCache.set(url,value);if(!dead)setEdge(value);
  };
  img.onerror=()=>{edgeCache.set(url,null);if(!dead)setEdge(null)};
  img.src=url;
  return()=>{dead=true;img.onload=img.onerror=null};
 },[url,ready]);return edge;
}
function BannerFrame({slide,background=false}){
 const [ready,setReady]=useState(false),[failed,setFailed]=useState(false);
 const [plain,setPlain]=useState(false);
 const cors=slide.image?.startsWith('https://res.cloudinary.com/')&&!plain?'anonymous':undefined;
 const edge=useBannerEdge(slide.image,ready);
 return <div aria-hidden="true" className={'banner-frame'+(background?' banner-frame-back':'')+(ready||failed||!slide.image?' banner-frame-ready':'')+(edge?' banner-light-edge':'')} style={edge?{'--banner-edge':edge}:undefined}>
  {slide.image&&!failed&&ready&&<img className="banner-ambient" crossOrigin={cors} src={slide.image} alt="" decoding="async" fetchPriority="low"/>}
  <div className="banner-photo-safe">{slide.image&&!failed?<img className="photo" alt="" crossOrigin={cors} src={slide.image} decoding="async" loading="eager" fetchPriority={background?"low":"high"} onLoad={()=>setReady(true)} onError={()=>{if(cors)setPlain(true);else setFailed(true)}}/>:<Photo asset={slide.banner.asset??null}/>}</div>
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
 useEffect(()=>{if(length>1&&next?.image){const img=new Image();if(next.image.startsWith('https://res.cloudinary.com/'))img.crossOrigin='anonymous';img.fetchPriority='low';img.src=next.image}},[length,next?.image]);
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
