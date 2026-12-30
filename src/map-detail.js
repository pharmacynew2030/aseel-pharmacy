// Close-up view for finding entrances and businesses, distinct from the delivery-area overview.
export const DETAIL_ZOOM=18.5;
export const PIN_ZOOM=19;
export const POI_ZOOM=18;
export const gpsZoom=accuracy=>accuracy<=30?PIN_ZOOM:accuracy<=150?17:15;

// OpenFreeMap uses the OpenMapTiles poi layer. At close zoom, include lower-rank
// named businesses that the base style would hide. Never fabricate a POI.
export function enhanceLocalDetail(map,lang='ar'){
 const layers=map.getStyle().layers||[];
 const poi=layers.filter(l=>l.type==='symbol'&&l['source-layer']==='poi');
 const base=poi.find(l=>l.layout?.['text-field']&&l.source);
 if(!base)return false;
 const names=lang==='en'?['name:en','name_en','name','name:ar']:['name:ar','name','name:en','name_en'];
 const validName=k=>['!=',['coalesce',['get',k],''],''];
 const label=['case',...names.flatMap(k=>[validName(k),['get',k]]),''];
 // Other labels (street names, building numbers) retain collision protection.
 // The original layers remain unchanged below zoom 18.
 for(const layer of poi){
  if((layer.minzoom??0)>=POI_ZOOM||!layer.layout?.['text-field'])continue;
  if((layer.maxzoom??24)>POI_ZOOM)map.setLayerZoomRange(layer.id,layer.minzoom??0,POI_ZOOM);
 }
 const layout={'text-field':label,'text-font':base.layout['text-font']||['Noto Sans Regular'],'text-size':['interpolate',['linear'],['zoom'],18,11,20,13],'text-anchor':'top','text-offset':[0,0.4],'text-max-width':11,'text-padding':1,'text-allow-overlap':false,'symbol-sort-key':['coalesce',['get','rank'],999]};
 // Retain sprites where supported; missing sprites must not hide business names.
 const symbol=poi.find(l=>l.layout?.['icon-image'])?.layout;
 if(symbol){layout['icon-image']=symbol['icon-image'];layout['icon-size']=0.75;layout['icon-optional']=true;layout['icon-padding']=1}
 map.addLayer({id:'aseel-local-poi',type:'symbol',source:base.source,'source-layer':'poi',minzoom:POI_ZOOM,filter:['any',...names.map(validName)],layout,paint:{'text-color':'#2e5961','text-halo-color':'#fff','text-halo-width':1.5,'text-halo-blur':0.2}});
 return true;
}
