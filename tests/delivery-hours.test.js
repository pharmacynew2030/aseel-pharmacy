import test from 'node:test';
import assert from 'node:assert/strict';
import {deliveryAvailability,normalizeDeliveryHours,defaultDeliveryHours,CLOSED_MESSAGE,PAUSED_MESSAGE} from '../functions/delivery-hours.js';
import {normalizeMapProvider,tomtomRequest,tomtomStyle} from '../functions/map-provider.js';
import {canConfirmVisiblePin} from '../src/precise-location.js';
const at=s=>Date.parse(s+'+03:00');
test('Initial Saudi twelve-hour example opens exactly at noon and closes at midnight',()=>{
 assert.equal(deliveryAvailability(undefined,at('2026-12-30T11:59:59')).open,false);
 assert.equal(deliveryAvailability(undefined,at('2026-12-30T11:59:59')).next,at('2026-12-30T12:00:00'));
 assert.equal(deliveryAvailability(undefined,at('2026-12-30T12:00:00')).open,true);
 assert.equal(deliveryAvailability(undefined,at('2026-12-30T23:59:59')).open,true);
 assert.equal(deliveryAvailability(undefined,at('2026-12-31T00:00:00')).open,false);
});
test('Per-day hours, overnight shifts, Friday off and reopening next week',()=>{
 const h=defaultDeliveryHours();h.days.forEach(d=>d.open=false);
 h.days[4]={open:true,start:'20:00',end:'02:00'}; // Thursday night -> Friday
 h.days[6]={open:true,start:'08:00',end:'20:00'};
 assert.equal(deliveryAvailability(h,at('2026-12-31T20:00:00')).open,true);
 assert.equal(deliveryAvailability(h,at('2027-01-01T01:59:59')).open,true);
 assert.equal(deliveryAvailability(h,at('2027-01-01T02:00:00')).open,false);
 assert.equal(deliveryAvailability(h,at('2027-01-01T02:00:00')).next,at('2027-01-02T08:00:00'));
});
test('Pause beats schedule; disable restores ordering; invalid and all closed fail closed',()=>{
 const h=defaultDeliveryHours();
 assert.equal(deliveryAvailability({...h,paused:true,enabled:false}).message,PAUSED_MESSAGE);
 assert.equal(deliveryAvailability({...h,enabled:false}).open,true);
 assert.equal(normalizeDeliveryHours({...h,days:[]}),null);
 h.days[0].end=h.days[0].start;
 assert.equal(normalizeDeliveryHours(h),null);
 assert.equal(deliveryAvailability(h).open,false);
 const closed=defaultDeliveryHours();closed.days.forEach(d=>d.open=false);
 assert.deepEqual(deliveryAvailability(closed,at('2026-12-30T15:00:00')),{open:false,paused:false,enabled:true,next:null,message:CLOSED_MESSAGE});
});
test('Map provider requires public scoped browser key, uses only official styles and sends header only to TomTom',()=>{
 const key='test-browser-key-123456789';
 assert.equal(normalizeMapProvider(null).provider,'openfreemap');
 assert.equal(normalizeMapProvider({provider:'tomtom',tomtomBrowserKey:''}),null);
 assert.equal(normalizeMapProvider({provider:'tomtom',tomtomBrowserKey:key}).provider,'tomtom');
 assert.equal(normalizeMapProvider({provider:'unknown',tomtomBrowserKey:key}),null);
 const url=tomtomStyle('satellite');assert.match(url,/basic_street-satellite$/);
 assert.deepEqual(tomtomRequest(url,key),{url,headers:{'TomTom-Api-Key':key}});
 assert.deepEqual(tomtomRequest('https://api.tomtom.com.evil.example/a',key),{url:'https://api.tomtom.com.evil.example/a'});
});
test('Optional user confirmation only when the accuracy circle is wholly inside the delivery boundary',()=>{
 const s={branch:{lat:26.3,lng:43.9},radiusKm:5,deliveryReady:true};
 assert(canConfirmVisiblePin(13,s.branch,s));
 assert(!canConfirmVisiblePin(50,s.branch,s));
 assert(!canConfirmVisiblePin(13,{lat:26.6,lng:43.9},s));
 const near={lat:s.branch.lat+4.996/6371*180/Math.PI,lng:s.branch.lng};
 assert(!canConfirmVisiblePin(13,near,s));
});
