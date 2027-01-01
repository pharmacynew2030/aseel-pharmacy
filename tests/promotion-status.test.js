import test from 'node:test';
import assert from 'node:assert/strict';
import {offerStatus,bannerStatus,nextPromotionBoundary} from '../src/promotion-status.js';
import {active} from '../src/domain.js';
const now=Date.parse('2027-01-01T00:00:00+03:00');
const old={id:'offer',enabled:true,start:'',end:'2026-12-31T23:59:00+03:00'};
const banner={id:'b',enabled:true,offerId:'offer'};
test('expired offer and its linked banner show expired even though enabled',()=>{
 assert.equal(offerStatus(old,now),'expired');
 assert.equal(offerStatus({...old,enabled:false},now),'expired');
 assert.deepEqual(bannerStatus(banner,[old],true,now),{phase:'expired',reason:'linked-expired'});
 assert.equal(bannerStatus({...banner,enabled:false},[old],true,now).phase,'expired');
 assert.equal(active(old,now),false);
});
test('editing the end date restores active without changing either enabled flag',()=>{
 const renewed={...old,end:'2027-01-07T23:59:00+03:00'};
 assert.equal(offerStatus(renewed,now),'active');
 assert.equal(bannerStatus(banner,[renewed],true,now).phase,'active');
 assert.equal(offerStatus({...renewed,enabled:false},now),'disabled');
 assert.equal(bannerStatus({...banner,enabled:false},[renewed],true,now).phase,'disabled');
 assert.equal(bannerStatus(banner,[renewed],false,now).phase,'hidden');
 assert.equal(active(renewed,now),true);
});
test('future, missing, disabled and malformed linked offers are not described as active',()=>{
 const future={...old,start:'2027-01-02T00:00:00+03:00',end:''};
 assert.equal(offerStatus(future,now),'scheduled');
 assert.equal(bannerStatus(banner,[future],true,now).phase,'scheduled');
 assert.equal(bannerStatus(banner,[],true,now).phase,'missing');
 assert.equal(bannerStatus(banner,[{...old,end:'',enabled:false}],true,now).phase,'disabled');
 assert.equal(offerStatus({...old,end:'invalid'},now),'invalid');
 assert.equal(bannerStatus(banner,[{...old,end:'',demo:true}],true,now).phase,'hidden');
});
test('clock updates across actual starting and ending times, including the exact end instant',()=>{
 const start=now+60000,end=now+120000;
 const offer={id:'new',enabled:true,start:new Date(start).toISOString(),end:new Date(end).toISOString()};
 assert.equal(nextPromotionBoundary([old,offer],now),start);
 assert.equal(offerStatus(offer,start),'active');
 assert.equal(nextPromotionBoundary([offer],start),end+1);
 assert.equal(offerStatus(offer,end),'active');
 assert.equal(offerStatus(offer,end+1),'expired');
 assert.equal(nextPromotionBoundary([offer],end+1),null);
});
