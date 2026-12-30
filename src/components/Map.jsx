import {tr,useLanguage,language,setLanguage,locale,nameOf} from '../i18n';
import React,{useEffect,useRef,useState} from 'react';
import {normalizeMapProvider,tomtomStyle,tomtomRequest} from '../../functions/map-provider';
import {deliveryCircle} from '../mapGeometry';
import {DETAIL_ZOOM,PIN_ZOOM,gpsZoom,enhanceLocalDetail} from '../map-detail';

const STYLE='https://tiles.openfreemap.org/styles/bright';
let loading;
function load(){
 if(!loading)loading=Promise.all([
  import('maplibre-gl'),
  import('maplibre-gl/dist/maplibre-gl.css'),
  import('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url')
 ]).then(([lib,,worker])=>{lib.setWorkerUrl(worker.default);return lib})
 .catch(e=>{loading=null;throw e});
 return loading;
}
function preferLocalNames(map){
 for(const layer of map.getStyle().layers||[]){
  const old=layer.layout?.['text-field'];
  // Preserve number shields, arrows, icons and their appearance.
  if(layer.type!=='symbol'||!Array.isArray(old)||old[0]!=='case'||!['place','poi','transportation_name','waterway','water_name','aerodrome_label'].includes(layer['source-layer']))continue;
  map.setLayoutProperty(layer.id,'text-field',['coalesce',['get','name:ar'],['get','name'],old]);
 }
}
function fitDeliveryRange(map,branch,radius,duration=0){
 const ring=deliveryCircle(branch,Number(radius)).features[0]?.geometry.coordinates[0];
 if(!ring)return;
 const xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]);
 map.fitBounds([[Math.min(...xs),Math.min(...ys)],[Math.max(...xs),Math.max(...ys)]],{padding:28,maxZoom:16,duration});
}
export function DeliveryMap({point,branch,radius,onChange,onReady,fitRange=false,accuracy=null,focus=0,providerSettings}){
 const el=useRef(null),refs=useRef({}),onPick=useRef(onChange),ready=useRef(onReady),latest=useRef({point,branch,radius,fitRange,accuracy,focus});
 const [status,setStatus]=useState('loading'),[attempt,retry]=useState(0),[mode,setMode]=useState('streets'),[fallback,setFallback]=useState(false),[zoom,setZoom]=useState(DETAIL_ZOOM),[poiDetail,setPoiDetail]=useState(false);
 const lang=useLanguage();
 const provider=normalizeMapProvider(providerSettings),key=provider?.provider==='tomtom'?provider.tomtomBrowserKey:'',useTomTom=!!key&&!fallback;
 useEffect(()=>{setFallback(false);setMode('streets')},[key]);
 onPick.current=onChange;ready.current=onReady;latest.current={point,branch,radius,fitRange,accuracy,focus};
 useEffect(()=>{
  let dead=false,map,marker,failed=false,loaded=false;
  ready.current?.(false);setStatus('loading');setPoiDetail(false);
  const fail=()=>{if(dead||failed)return;failed=true;ready.current?.(false);if(useTomTom){setFallback(true);setMode('streets');setStatus('loading')}else setStatus('error');};
  const timer=setTimeout(fail,25000);
  load().then(({Map,Marker,NavigationControl,AttributionControl,ScaleControl})=>{
   if(dead||failed)return;
   const p=latest.current.point;
   map=new Map({container:el.current,style:useTomTom?tomtomStyle(mode):STYLE,...(useTomTom?{transformRequest:url=>tomtomRequest(url,key)}:{}),center:[p.lng,p.lat],zoom:DETAIL_ZOOM,pitch:0,bearing:0,dragRotate:false,pitchWithRotate:false,attributionControl:false,locale:{'NavigationControl.ZoomIn':'تكبير','NavigationControl.ZoomOut':'تصغير','NavigationControl.ResetBearing':'اتجاه الشمال','AttributionControl.ToggleAttribution':'مصادر الخريطة'}});
   map.touchZoomRotate.disableRotation();
   map.addControl(new NavigationControl({showCompass:false}),'top-right');
   map.addControl(new AttributionControl({compact:true}),'bottom-right');
   map.addControl(new ScaleControl({unit:'metric'}),'bottom-left');
   refs.current={map};
   // Fail closed rather than allow silent selection on a blank or failed map.
   map.on('error',fail);
   map.on('load',()=>{
    if(dead||failed)return;
    try{
     if(!useTomTom){preferLocalNames(map);setPoiDetail(enhanceLocalDetail(map,lang));}
     const {point:p,branch,radius,fitRange,accuracy,focus}=latest.current;
     map.addSource('aseel-delivery-range',{type:'geojson',data:deliveryCircle(branch,Number(radius))});
     const before=(map.getStyle().layers||[]).find(l=>l.type==='symbol')?.id;
     map.addLayer({id:'aseel-range-fill',type:'fill',source:'aseel-delivery-range',paint:{'fill-color':'#20385c','fill-opacity':0.06}},before);
     map.addLayer({id:'aseel-range-outline',type:'line',source:'aseel-delivery-range',paint:{'line-color':'#20385c','line-opacity':0.8,'line-width':2.5}},before);
     map.addSource('aseel-gps-accuracy',{type:'geojson',data:deliveryCircle(p,Number(accuracy)/1000,48)});
     map.addLayer({id:'aseel-gps-fill',type:'fill',source:'aseel-gps-accuracy',paint:{'fill-color':'#2489dc','fill-opacity':0.18}},before);
     map.addLayer({id:'aseel-gps-outline',type:'line',source:'aseel-gps-accuracy',paint:{'line-color':'#2489dc','line-opacity':0.8,'line-width':1.5}},before);
     marker=new Marker({draggable:true,color:'#20385c'}).setLngLat([p.lng,p.lat]).addTo(map);
     marker.getElement().setAttribute('aria-label','دبوس تحديد الموقع، يمكنك تحريكه');
     const choose=lngLat=>{if(dead||failed||!loaded)return;const wrapped=lngLat.wrap();const point={lat:wrapped.lat,lng:wrapped.lng};marker.setLngLat(wrapped);onPick.current?.(point)};
     map.on('click',e=>choose(e.lngLat));
     marker.on('dragend',()=>choose(marker.getLngLat()));
     refs.current={map,marker,lastRadius:radius,lastFocus:focus};
     map.jumpTo({center:[p.lng,p.lat],zoom:DETAIL_ZOOM});
     map.on('zoomend',()=>{if(!dead)setZoom(map.getZoom())});setZoom(map.getZoom());
     map.once('idle',()=>{
      if(dead||failed)return;
      loaded=true;clearTimeout(timer);setStatus('ready');ready.current?.(true);
     });
    }catch{fail()}
   });
  }).catch(fail);
  return()=>{dead=true;clearTimeout(timer);marker?.remove();map?.remove();refs.current={}};
 },[attempt,useTomTom,key,mode,lang]);
 useEffect(()=>{
  const {map,marker}=refs.current;
  if(map&&marker){
   const current=marker.getLngLat();
   const focusChanged=refs.current.lastFocus!==focus;
   if(current.lat!==point.lat||current.lng!==point.lng||focusChanged){
    marker.setLngLat([point.lng,point.lat]);
    map.easeTo({center:[point.lng,point.lat],...(focusChanged?{zoom:gpsZoom(accuracy)}:{}),duration:350});
   }
   refs.current.lastFocus=focus;
   map.getSource('aseel-gps-accuracy')?.setData(deliveryCircle(point,Number(accuracy)/1000,48));
   map.getSource('aseel-delivery-range')?.setData(deliveryCircle(branch,Number(radius)));
   if(fitRange&&refs.current.lastRadius!==radius){refs.current.lastRadius=radius;if(map.getZoom()<18)fitDeliveryRange(map,branch,radius,250);}
  }
 },[point.lat,point.lng,branch?.lat,branch?.lng,radius,fitRange,accuracy,focus]);
 const zoomPin=()=>{const {map}=refs.current;const p=latest.current.point;map?.easeTo({center:[p.lng,p.lat],zoom:PIN_ZOOM,duration:350})};
 const overview=()=>{const {map}=refs.current;const {branch,radius}=latest.current;if(map)fitDeliveryRange(map,branch,radius,350)};
 return <><div className="map-detail-header"><span>{useTomTom?'TomTom':'OpenFreeMap'} · {tr("التكبير")} {zoom.toFixed(1)}</span><div><button type="button" disabled={status!=='ready'} onClick={zoomPin}>{tr("تكبير حول الدبوس")}</button><button type="button" disabled={status!=='ready'} onClick={overview}>{tr("عرض نطاق التوصيل")}</button></div></div>{key&&<div className="map-provider-switch" role="group" aria-label={tr("نوع الخريطة")}><button type="button" aria-pressed={useTomTom&&mode==="streets"} className={useTomTom&&mode==="streets"?"selected":""} onClick={()=>{setFallback(false);setMode("streets");retry(n=>n+1)}}>{tr("خريطة الشوارع")}</button><button type="button" aria-pressed={useTomTom&&mode==="satellite"} className={useTomTom&&mode==="satellite"?"selected":""} onClick={()=>{setFallback(false);setMode("satellite");retry(n=>n+1)}}>{tr("قمر صناعي")}</button></div>}{fallback&&<p className="map-hint" role="status">{tr("الخريطة البديلة غير متاحة حالياً، تم الرجوع إلى الخريطة الأساسية.")}</p>}<div className="delivery-map-shell">
  <div ref={el} dir="ltr" className="google-map" aria-label={tr("خريطة تحديد الموقع")} style={{height:380,borderRadius:12,background:'#f2f4f7'}}/>
  {tr(status==='loading'&&<div className="map-loading" role="status">{tr("جاري تحميل الخريطة…")}</div>)}
  {tr(status==='error'&&<div className="map-loading" role="alert"><p>{tr("تعذر تحميل الخريطة، تحقق من الاتصال بالإنترنت وحاول مرة أخرى.")}</p><button type="button" className="btn secondary" onClick={()=>retry(i=>i+1)}>{tr("إعادة المحاولة")}</button></div>)}
 </div>{tr(status==='ready'&&<p className="map-hint">{tr("اضغط على الخريطة أو اسحب الدبوس لتحديد الموقع بدقة.")}</p>)}{status==='ready'&&poiDetail&&<p className="map-hint">{tr("تظهر أسماء المحلات والمعالم المسجلة عند التكبير إلى 18 أو أكثر. بعض المحلات غير مسجلة في مصدر الخريطة.")}</p>}</>;
}
