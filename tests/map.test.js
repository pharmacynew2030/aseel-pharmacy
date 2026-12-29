import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deliveryCircle} from '../src/mapGeometry.js';
import {distanceKm} from '../src/domain.js';
test('delivery circle boundary agrees with the geofence distance',()=>{
 const center={lat:26.32,lng:43.97};
 const ring=deliveryCircle(center,7).features[0].geometry.coordinates[0];
 assert.equal(ring.length,97);
 assert.deepEqual(ring[0],ring.at(-1));
 for(const [lng,lat] of ring)assert.ok(Math.abs(distanceKm(center,{lat,lng})-7)<1e-7);
});
test('no invalid or zero radius produces a plotted range',()=>{
 for(const value of [0,-1,NaN,undefined])assert.deepEqual(deliveryCircle({lat:26.3,lng:43.9},value).features,[]);
});
