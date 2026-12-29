// Spherical circle matching the server's 6371 km distance calculation.
export function deliveryCircle(center,radiusKm,steps=96){
 const feature={type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[]}};
 if(!center||!Number.isFinite(center.lat)||!Number.isFinite(center.lng)||!Number.isFinite(radiusKm)||radiusKm<=0)return {type:'FeatureCollection',features:[]};
 const toRad=Math.PI/180,lat=center.lat*toRad,lng=center.lng*toRad,d=radiusKm/6371;
 const ring=[];
 for(let i=0;i<steps;i++){
  const a=2*Math.PI*i/steps;
  const phi=Math.asin(Math.sin(lat)*Math.cos(d)+Math.cos(lat)*Math.sin(d)*Math.cos(a));
  const lambda=lng+Math.atan2(Math.sin(a)*Math.sin(d)*Math.cos(lat),Math.cos(d)-Math.sin(lat)*Math.sin(phi));
  ring.push([lambda/toRad,phi/toRad]);
 }
 ring.push(ring[0]);
 feature.geometry.coordinates=[ring];
 return {type:'FeatureCollection',features:[feature]};
}
