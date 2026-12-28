import React,{useEffect,useRef,useState} from 'react';
import {config} from '../firebase';
let loading;
function load(){
 if(window.google?.maps?.importLibrary)return Promise.resolve();
 if(!config.mapsKey||!config.mapsId)return Promise.reject(Error('لم يتم تفعيل خرائط جوجل بعد'));
 if(!loading)loading=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://maps.googleapis.com/maps/api/js?key='+encodeURIComponent(config.mapsKey)+'&v=weekly&language=ar&region=SA&loading=async&callback=aseelMapReady';script.async=true;
  window.aseelMapReady=()=>{delete window.aseelMapReady;resolve()};window.gm_authFailure=()=>{window.dispatchEvent(new Event('aseel-map-auth-failure'));reject(Error('راجع مفتاح خرائط جوجل وإعدادات الفوترة'))};script.onerror=()=>{loading=null;reject(Error('تعذر تحميل خريطة جوجل'))};document.head.append(script);
 });return loading;
}
export function GoogleMap({point,branch,radius,onChange,onReady}){
 const el=useRef(null),refs=useRef({}),onPick=useRef(onChange),ready=useRef(onReady),latest=useRef({point,branch,radius}),[error,setError]=useState('');
 onPick.current=onChange;ready.current=onReady;latest.current={point,branch,radius};
 useEffect(()=>{let dead=false,cleanup=[];const authFailure=()=>{setError('لم يتم تفعيل خرائط جوجل أو المفتاح غير صالح');ready.current?.(false)};window.addEventListener('aseel-map-auth-failure',authFailure);load().then(async()=>{
  const {Map,Circle}=await google.maps.importLibrary('maps');const {AdvancedMarkerElement}=await google.maps.importLibrary('marker');if(dead)return;
  const {point,branch,radius}=latest.current;
  const map=new Map(el.current,{center:point,zoom:16,mapId:config.mapsId,streetViewControl:false,gestureHandling:'greedy',mapTypeControl:true,fullscreenControl:true,mapTypeId:"roadmap"});
  const marker=new AdvancedMarkerElement({map,position:point,gmpDraggable:true,title:'موقع التوصيل'});
  const circle=branch&&radius?new Circle({map,center:branch,radius:radius*1000,fillOpacity:.08,strokeColor:'#20385c',strokeOpacity:.6,strokeWeight:2}):null;
  refs.current={map,marker,circle};
  const choose=p=>{const lat=typeof p.lat==='function'?p.lat():p.lat,lng=typeof p.lng==='function'?p.lng():p.lng;marker.position={lat,lng};onPick.current({lat,lng})};
  cleanup.push(map.addListener('click',e=>choose(e.latLng)),marker.addListener('dragend',e=>choose(e.latLng||marker.position)));
  ready.current?.(true);
 }).catch(e=>{if(!dead){setError(e.message);ready.current?.(false)}});return()=>{dead=true;window.removeEventListener('aseel-map-auth-failure',authFailure);cleanup.forEach(x=>x.remove());if(refs.current.marker)refs.current.marker.map=null;refs.current.circle?.setMap(null);refs.current={};};},[]);
 useEffect(()=>{const {marker,map,circle}=refs.current;if(marker){marker.position=point;map.panTo(point);if(circle&&branch){circle.setCenter(branch);circle.setRadius(radius*1000)}}},[point.lat,point.lng,branch?.lat,branch?.lng,radius]);
 return <>{error&&<div className="error-line">{error}</div>}<div ref={el} className="google-map" aria-label="خريطة تحديد الموقع" style={{height:330,borderRadius:12,background:'#f2f4f7'}}/></>
}
