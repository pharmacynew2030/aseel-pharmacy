import test from 'node:test';
import assert from 'node:assert/strict';
import {DETAIL_ZOOM,PIN_ZOOM,POI_ZOOM,gpsZoom,enhanceLocalDetail} from '../src/map-detail.js';
test('map defaults to building-level view and GPS with 30m or less zooms to the pin',()=>{
 assert(DETAIL_ZOOM>=18);assert.equal(PIN_ZOOM,19);assert.equal(gpsZoom(13),19);assert.equal(gpsZoom(100),17);assert.equal(gpsZoom(500),15);
});
test('close zoom exposes all named POIs without fabricating names, preserving other layers',()=>{
 const changes=[],added=[];
 const map={getStyle:()=>({layers:[{id:'roads',type:'symbol','source-layer':'transportation_name',source:'v'},{id:'poi',type:'symbol','source-layer':'poi',source:'v',minzoom:14,layout:{'text-field':['get','name'],'text-font':['Noto Sans Regular'],'icon-image':['get','class']},filter:['==',['get','rank'],1]}]}),setLayerZoomRange:(...a)=>changes.push(a),addLayer:l=>added.push(l)};
 assert(enhanceLocalDetail(map,'ar'));assert.deepEqual(changes,[['poi',14,POI_ZOOM]]);assert.equal(added[0]['source-layer'],'poi');assert.equal(added[0].minzoom,18);assert.equal(added[0].layout['icon-optional'],true);assert.equal(added[0].layout['text-allow-overlap'],false);assert(JSON.stringify(added[0].filter).includes('name:ar'));assert(!JSON.stringify(added[0].filter).includes('rank'));
 assert.equal(enhanceLocalDetail({...map,getStyle:()=>({layers:[]})}),false);
});
