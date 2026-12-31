import test from 'node:test';import assert from 'node:assert/strict';import {demoData} from '../src/demo.js';import {calculate,addItem,createOrder,amendOrder,respond,expire,adminTransition,inRange,OUTSIDE,REASON,TIMEOUT,reviewOrder,productRatings,descendantIds} from '../src/domain.js';
const d=()=>structuredClone(demoData);const customer={id:'test',name:'عميل تجريبي',phone:'0500000000'};const address={id:'addr',name:'المنزل',lat:24.7136,lng:46.6753};const make=(data=d(),cart=[{id:'p1',qty:2},{id:'p4',qty:2}])=>createOrder({cart,user:customer,address,payment:'cash',data,now:1000});
test('repeated item increments quantity, no stock model',()=>{assert.deepEqual(addItem(addItem([],'p1',1),'p1',2),[{id:'p1',qty:3}]);assert(!('stock' in d().products[0]))});
test('offers and coupons calculated separately; best valid coupon automatically',()=>{const x=d();const b=calculate([{id:'p1',qty:5},{id:'p4',qty:2}],x,customer);assert.equal(b.subtotal,32100);assert.equal(b.offerDiscount,4500);assert.equal(b.coupon.id,'c1');assert.equal(b.couponDiscount,5520);assert.equal(b.total,22080);assert.equal(b.shipping,0)});
test('manual valid coupon replaces automatic, invalid selection falls back',()=>{const x=d();const cart=[{id:'p1',qty:5},{id:'p4',qty:2}];assert.equal(calculate(cart,x,customer,'c2').coupon.id,'c2');assert.equal(calculate(cart,x,customer,'missing').coupon.id,'c1')});
test('private coupon is visible only to assigned account, never by phone',()=>{const x=d();x.coupons.push({id:'private',name:'PRIVATE',phone:customer.phone,customerId:customer.id,min:0,value:50,type:'percent'});const cart=[{id:'p1',qty:1}];assert.equal(calculate(cart,x,customer).coupon.id,'private');assert(!calculate(cart,x,null).visibleCoupons.some(c=>c.id==='private'));assert(!calculate(cart,x,{...customer,id:'imposter'}).visibleCoupons.some(c=>c.id==='private'))});
test('dynamic delivery threshold and exact range validation',()=>{const x=d();const b=calculate([{id:'p1',qty:1}],x);assert.equal(b.net,3600);assert.equal(b.remaining,6400);assert.equal(b.shipping,1000);assert(inRange(address,x.settings));assert(!inRange({lat:0,lng:0},x.settings));assert.throws(()=>createOrder({cart:[{id:'p1',qty:1}],user:customer,address:{lat:0,lng:0},payment:'cash',data:x}),new RegExp(OUTSIDE))});
test('checkout needs customer and only enabled delivery payment',()=>{const x=d();assert.throws(()=>createOrder({cart:[{id:'p1',qty:1}],user:null,address,payment:'cash',data:x}));assert.throws(()=>createOrder({cart:[{id:'p1',qty:1}],user:customer,address,payment:'mada',data:x}));assert.equal(make(x).status,'review')});
test('amend before/after with note, manual admin confirmation, then delivery',()=>{const x=d();let o=make(x);o=amendOrder(o,[{id:'p1',qty:1}],x,'صنف غير متوفر',2000);assert.equal(o.revision.reason,REASON);assert.equal(o.revision.expiresAt,302000);assert.equal(o.original.lines.length,2);assert.equal(o.revision.lines.length,1);o=respond(o,true,3000);assert.equal(o.status,'approved');assert.throws(()=>adminTransition(o,'delivery'));o=adminTransition(o,'accepted','',4000);o=adminTransition(o,'delivery','',5000);o=adminTransition(o,'delivered','',6000);assert.equal(o.status,'delivered')});
test('reject or five minute expiry cancel and preserve order',()=>{let o=amendOrder(make(),[{id:'p1',qty:1}],d(),'',2000);assert.equal(respond(o,false,3000).status,'cancelled');assert.equal(expire(o,301999).status,'amend');assert.equal(expire(o,302000).cancelReason,TIMEOUT);assert.equal(respond(o,true,302000).status,'cancelled');assert.throws(()=>adminTransition(make(),'cancelled',''));assert.throws(()=>amendOrder(make(),[],d()))});
test('order review separate from item review, once and delivered only',()=>{const x=d();let o=make(x,[{id:'p1',qty:1}]);assert.throws(()=>reviewOrder(o,1,[{id:'p1',stars:5}]));for(const s of ['accepted','delivery','delivered'])o=adminTransition(o,s);o=reviewOrder(o,1,[{id:'p1',stars:5,comment:'جيد'}],'التوصيل');x.orders=[o];assert.equal(productRatings(x,'p1').avg,5);assert.throws(()=>reviewOrder(o,5,[{id:'p1',stars:5}]))});
test('recursive categories',()=>assert(descendantIds(d().categories,'baby').has('similac')));

import {normalizePhone,normalizeSearch,searchKeys} from '../src/catalog-keys.js';
test('Saudi phones are canonical without SMS including Arabic digits',()=>{for(const p of ['0501234567','501234567','+966501234567','00966501234567','٠٥٠١٢٣٤٥٦٧'])assert.equal(normalizePhone(p),'+966501234567');assert.throws(()=>normalizePhone('123'))});
test('search supports Arabic normalization, English words and brand prefixes',()=>{const keys=searchKeys({name:'أبتاميل حليب أطفال',en:'Aptamil Baby Milk',brand:'Nutricia'});for(const q of ['ابتام','حليب اط','baby m','nutri','apt'])assert(keys.includes(normalizeSearch(q)));assert(!keys.includes('unrelated'))});

test('Out-of-stock products stay published but are excluded from the customer bill; legacy products stay available', async()=>{
 const server=await import('../functions/domain.js'),client=await import('../src/domain.js'),x=d();
 for(const domain of [client,server]){
  const data=structuredClone(x),p=data.products.find(p=>p.id==='p1');
  assert(domain.productAvailable(p));p.outOfStock=true;
  assert.equal(p.visible,true);assert(!domain.productAvailable(p));
  const bill=domain.calculate([{id:'p1',qty:1},{id:'p4',qty:1}],data);
  assert.deepEqual(bill.lines.map(l=>l.id),['p4']);
  assert.throws(()=>domain.createOrder({cart:[{id:'p1',qty:1},{id:'p4',qty:1}],user:customer,address,payment:'cash',data}),/نفدت كميتها/);
  p.outOfStock=false;assert(domain.productAvailable(p));assert.equal(domain.calculate([{id:'p1',qty:1}],data).lines.length,1);
 }
});
test('Start every review with zero stars; submit becomes available only after explicit selection for every item',async()=>{
 const {blankReviewItems,reviewSelectionsReady}=await import('../src/domain.js');
 const lines=[{id:'a'},{id:'b'}],items=blankReviewItems(lines);
 assert.deepEqual(items.map(i=>i.stars),[0,0]);
 assert.equal(reviewSelectionsReady(0,items,lines),false);
 items[0].stars=3;assert.equal(reviewSelectionsReady(4,items,lines),false);
 items[1].stars=1;assert.equal(reviewSelectionsReady(4,items,lines),true);
 assert.equal(reviewSelectionsReady(0,items,lines),false);
});
