import test from 'node:test';
import assert from 'node:assert/strict';
import {locatePrecisely,locationAccuracyError,addressSelectionError,GPS_LOW,GPS_BOUNDARY,GPS_DENIED,GPS_PENDING} from '../src/precise-location.js';
import {OUTSIDE,distanceKm} from '../src/domain.js';
const settings={branch:{lat:26.3,lng:43.9},radiusKm:5,deliveryReady:true};
const fix=(lat,lng,accuracy,timestamp=Date.now())=>({coords:{latitude:lat,longitude:lng,accuracy},timestamp});
function device(){
 let success,error,opts,cleared=[];
 return {geo:{watchPosition(s,e,o){success=s;error=e;opts=o;return 0},clearWatch(id){cleared.push(id)}},get options(){return opts},get cleared(){return cleared},emit:p=>success(p),fail:e=>error(e)}
}
test('Precise GPS asks for fresh high accuracy, ignores stale cached fixes and keeps best real fix',async()=>{
 const mock=device(),progress=[];
 const result=new Promise((onResult,onError)=>locatePrecisely(mock.geo,{onProgress:n=>progress.push(n),onResult,onError,windowMs:100,targetMetres:5}));
 assert.equal(mock.options.enableHighAccuracy,true);assert.equal(mock.options.maximumAge,0);
 mock.emit(fix(0,0,1,Date.now()-120000));
 mock.emit(fix(26.3004,43.9,55));
 mock.emit(fix(26.30004,43.9,7));
 mock.emit(fix(26.3002,43.9,30));
 mock.emit(fix(26.30001,43.9,4));
 assert.deepEqual(await result,{point:{lat:26.30001,lng:43.9},accuracy:4});
 assert.deepEqual(progress,[55,7,4]);assert.deepEqual(mock.cleared,[0]);
});
test('When 5 metre target cannot be reached, return best reading at the deadline and stop watching',async()=>{
 const mock=device();
 const r=new Promise((onResult,onError)=>locatePrecisely(mock.geo,{onResult,onError,windowMs:20}));
 mock.emit(fix(26.3004,43.9,45));mock.emit(fix(26.30007,43.9,7));mock.emit(fix(26.3003,43.9,22));
 assert.deepEqual(await r,{point:{lat:26.30007,lng:43.9},accuracy:7});assert.deepEqual(mock.cleared,[0]);
});
test('Denied permission stops monitoring; manual pin selection cancels late GPS results',async()=>{
 const mock=device();let result=null;
 locatePrecisely(mock.geo,{onResult:r=>result=r,onError:e=>result=e,windowMs:100});
 mock.fail({code:1});assert.equal(result,GPS_DENIED);assert.deepEqual(mock.cleared,[0]);
 const m=device();let selected=false;
 const cancel=locatePrecisely(m.geo,{onResult:()=>selected=true,windowMs:100});
 cancel();m.emit(fix(1,1,1));assert.equal(selected,false);assert.deepEqual(m.cleared,[0]);
});
test('Customer selection refuses outside point with exact red-message text; requires manual confirmation for inaccurate/near-boundary GPS',()=>{
 const base={settings,chosen:true,mapReady:true};
 const far={lat:26.6,lng:43.9};assert(distanceKm(settings.branch,far)>33);
 assert.equal(addressSelectionError({...base,point:far,accuracy:4}),OUTSIDE);
 assert.equal(addressSelectionError({...base,point:settings.branch,accuracy:25}),GPS_LOW);
 assert.equal(addressSelectionError({...base,point:settings.branch,accuracy:4.5}), '');
 assert.equal(addressSelectionError({...base,point:settings.branch,locating:true}),GPS_PENDING);
 // 4 metres within the 5-km boundary: uncertainty of +-8m needs a manual pin.
 const near={lat:settings.branch.lat+4.996/6371*180/Math.PI,lng:settings.branch.lng};
 assert.equal(locationAccuracyError(5,near,settings),GPS_BOUNDARY);
 assert.equal(locationAccuracyError(7,settings.branch,settings),GPS_LOW);
 assert.equal(addressSelectionError({...base,point:near,accuracy:null}),'');
});
