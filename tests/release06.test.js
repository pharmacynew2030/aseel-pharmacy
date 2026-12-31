import test from 'node:test';
import assert from 'node:assert/strict';
import {createService} from '../functions/service.js';
import {defaultDeliveryHours} from '../functions/delivery-hours.js';
import {demoProducts,testAddress} from '../functions/demo-mode.js';
const copy=x=>structuredClone(x);
function memoryDb(){
 const docs=new Map();let auto=0;
 const snap=ref=>({ref,id:ref.id,exists:docs.has(ref.path),data:()=>copy(docs.get(ref.path))});
 const ref=path=>({id:path.split('/').at(-1),path,get:async()=>snap(ref(path))});
 function query(name,filters=[],max=Infinity){return {name,filters,max,doc:(id='auto-'+(++auto))=>ref(name+'/'+id),where:(k,op,v)=>query(name,[...filters,[k,op,v]],max),limit:n=>query(name,filters,n),get:async()=>select(query(name,filters,max))}}
 function select(q){const ds=[...docs.entries()].filter(([k,v])=>k.startsWith(q.name+'/')&&q.filters.every(([f,op,w])=>op==='=='?v[f]===w:false)).slice(0,q.max).map(([k])=>snap(ref(k)));return {docs:ds,size:ds.length,empty:!ds.length}}
 const merge=(old,patch)=>Object.fromEntries([...Object.entries(old||{}),...Object.entries(patch).map(([k,v])=>[k,v&&typeof v==='object'&&'$inc' in v?(old?.[k]||0)+v.$inc:copy(v)])]);
 return {docs,collection:query,runTransaction:async fn=>{
  const writes=[];const t={get:async r=>r.path?snap(r):select(r),getAll:async(...rs)=>rs.map(snap),create:(r,v)=>writes.push(()=>{assert(!docs.has(r.path));docs.set(r.path,copy(v))}),set:(r,v,opt)=>writes.push(()=>docs.set(r.path,merge(opt?.merge?docs.get(r.path):{},v))),update:(r,v)=>writes.push(()=>{assert(docs.has(r.path));docs.set(r.path,merge(docs.get(r.path),v))}),delete:r=>writes.push(()=>docs.delete(r.path))};
  const out=await fn(t);writes.forEach(fn=>fn());return out;
 }};
}
class HttpsError extends Error{constructor(code,message){super(message);this.code=code}}
test('Three demo orders: delivered and reviewed, revision approved, cancelled; test mode remains isolated',async()=>{
 const dispatched=[];const db=memoryDb(),svc=createService({db,auth:{},HttpsError,increment:x=>({$inc:x}),validImage:()=>true,onNotices:notices=>{dispatched.push(...notices);throw new Error('push unavailable')}});
 db.docs.set('staff/owner',{role:'owner',active:true,permissions:[]});
 db.docs.set('staff/readonly',{role:'employee',active:true,permissions:['products','orders'],actions:[]});
 const owner=(action,p={})=>svc.api({auth:{uid:'owner'},data:{action,...p}});
 const readonly=(action,p={})=>svc.api({auth:{uid:'readonly'},data:{action,...p}});
 const client=(action,p={})=>svc.api({auth:{uid:'customer',token:{email:'test@example.invalid',firebase:{sign_in_provider:'password'}}},data:{action,...p}});
 await owner('setDemoMode',{enabled:true});
 assert.equal([...db.docs].filter(([k,v])=>k.startsWith('products/')&&v.visible&&v.demo).length,6);
 assert.equal(db.docs.get('settings/main').deliveryReady,false);
 db.docs.set('settings/main',{...db.docs.get('settings/main'),deliveryHours:{...defaultDeliveryHours(),enabled:false}});
 await client('profile',{name:'Test customer',phone:'+966500000001'});
 const submit=(requestId,cart)=>client('submit',{requestId,cart,addressId:testAddress.id,payment:'cash'});
 const cart=[{id:demoProducts[0].id,qty:1},{id:demoProducts[1].id,qty:1}];
 const first=await submit('1',cart);
 assert.equal(db.docs.get('orders/'+first.id).bill.coupon.id,'aseel-test-coupon');
 assert.equal(db.docs.get('coupons/aseel-test-coupon').usedCount,1);
 assert.equal(dispatched.length,2);assert.equal((await submit('1',cart)).id,first.id);assert.equal(dispatched.length,2);assert.equal([...db.docs.keys()].filter(k=>k.startsWith('notifications/')).length,2);
 assert.equal(db.docs.get('coupons/aseel-test-coupon').usedCount,1);
 await assert.rejects(readonly('transition',{orderId:first.id,next:'accepted'}),/صلاحية/);
 for(const next of ['accepted','delivery','delivered'])await owner('transition',{orderId:first.id,next});
 const reviewItems=cart.map((x,i)=>({id:x.id,stars:5-i,comment:i?'Great product':'منتج ممتاز'}));
 const reviewComment='توصيل سريع وتعامل ممتاز';
 await client('review',{orderId:first.id,service:5,items:reviewItems,comment:reviewComment});
 assert.equal(db.docs.get('orders/'+first.id).review.comment,reviewComment);
 assert.deepEqual(db.docs.get('orders/'+first.id).review.items,reviewItems);
 assert.equal(db.docs.get('orders/'+first.id).status,'delivered');
 assert.equal([...db.docs.keys()].filter(k=>k.startsWith('ratings/')).length,0);
 const second=await submit('2',cart);
 await owner('amend',{orderId:second.id,cart:[cart[0]],note:'test'});
 assert.equal(db.docs.get('orders/'+second.id).status,'amend');
 assert.equal(db.docs.get('orders/'+second.id).revision.bill.coupon.id,'aseel-test-coupon');
 await client('respond',{orderId:second.id,accept:true});
 assert.equal(db.docs.get('orders/'+second.id).status,'approved');
 const third=await submit('3',cart);
 await owner('transition',{orderId:third.id,next:'cancelled',reason:'test'});
 assert.equal(db.docs.get('orders/'+third.id).status,'cancelled');
 assert.equal(db.docs.get('coupons/aseel-test-coupon').usedCount,3);
 assert([...db.docs].filter(([k])=>k.startsWith('orders/')).every(([,v])=>v.demo));
 await owner('setDemoMode',{enabled:false});
 assert.equal([...db.docs].filter(([k,v])=>k.startsWith('products/')&&v.visible).length,0);
 await assert.rejects(submit('4',cart));
});
test('Coupon global and per-customer usage limits are enforced by order calculation and amendments',async()=>{
 const {calculate,amendOrder,createOrder}=await import('../functions/domain.js');
 const customer={id:'c',name:'Test',phone:'+966500000001',couponUses:{c:1}};
 const products=[{id:'p',name:'P',price:1000,visible:true,category:'cat'}];
 const settings={branch:{lat:1,lng:1},radiusKm:2,deliveryReady:true,deliveryFee:0,freeThreshold:0,payments:[{id:'cash',enabled:true}]};
 const coupon={id:'c',name:'C',type:'percent',value:10,min:0,phone:'',enabled:true,maxUses:2,usedCount:2,maxPerCustomer:1};
 const data={products,categories:[],coupons:[coupon],offers:[],orders:[],settings};
 const cart=[{id:'p',qty:1}];
 assert.equal(calculate(cart,data,customer).coupon,null);
 assert.equal(calculate(cart,data,customer,null,Date.now(),'c').coupon?.id,'c');
 assert.equal(calculate(cart,{...data,coupons:[{...coupon,usedCount:0}]},customer).coupon,null);
 assert.equal(calculate(cart,{...data,coupons:[{...coupon,usedCount:0}]},{...customer,couponUses:{}}).coupon?.id,'c');
});

test('Admin saves, updates and validates banner galleries without changing products',async()=>{
 const db=memoryDb(),trusted='https://res.cloudinary.com/test/image/upload/',svc=createService({db,auth:{},HttpsError,increment:x=>({$inc:x}),validImage:x=>x.startsWith(trusted)});
 db.docs.set('staff/owner',{role:'owner',active:true,permissions:[]});
 db.docs.set('offers/offer-a',{id:'offer-a',name:'Test offer',enabled:true});
 const product={id:'product-a',image:trusted+'product.jpg',images:[trusted+'product2.jpg']};
 db.docs.set('products/product-a',product);
 const save=value=>svc.api({auth:{uid:'owner'},data:{action:'catalogChanges',changes:[{collection:'banners',id:'banner-a',value}]}});
 const common={title:'Test banner',subtitle:'',offerId:'offer-a',enabled:true};
 await save({...common,image:trusted+'legacy.jpg'});
 assert.deepEqual(db.docs.get('banners/banner-a').images,[]);
 await save({...common,image:trusted+'first.jpg',images:[trusted+'second.jpg',trusted+'third.jpg']});
 assert.deepEqual(db.docs.get('banners/banner-a').images,[trusted+'second.jpg',trusted+'third.jpg']);
 await save({...common,image:trusted+'third.jpg',images:[trusted+'first.jpg']});
 assert.equal(db.docs.get('banners/banner-a').image,trusted+'third.jpg');
 assert.deepEqual(db.docs.get('banners/banner-a').images,[trusted+'first.jpg']);
 await assert.rejects(save({...common,image:trusted+'first.jpg',images:['https://untrusted.example/a']}),/راجع بيانات البانر/);
 assert.deepEqual(db.docs.get('products/product-a'),product);
});

test('Delivery geofence rejects NEW and EDITED out-of-range addresses before writing, and rechecks checkout',async()=>{
 const db=memoryDb(),svc=createService({db,auth:{},HttpsError,increment:x=>({$inc:x}),validImage:()=>true});
 const settings={branch:{lat:26.3,lng:43.9},radiusKm:5,deliveryReady:true,deliveryFee:1000,freeThreshold:10000,payments:[{id:'cash',label:'Cash',enabled:true}]};
 db.docs.set('settings/main',settings);db.docs.set('staff/geo-owner',{role:'owner',active:true,permissions:[]});db.docs.set('products/test-product',{id:'test-product',name:'Test',en:'Test',price:1000,visible:true,category:'test'});
 const customer=(action,p={})=>svc.api({auth:{uid:'geo-client',token:{email:'geo@test.invalid',firebase:{sign_in_provider:'password'}}},data:{action,...p}});
 await customer('profile',{name:'Isolated geofence test',phone:'+966500000101'});
 const save=addresses=>customer('addresses',{addresses});
 const before=structuredClone([...db.docs]);
 const diagnostic=await svc.api({auth:{uid:'geo-owner'},data:{action:'testDeliveryRange'}});
 assert.equal(diagnostic.radius,5);assert(diagnostic.inside.allowed);assert(!diagnostic.outside.allowed);
 assert.equal(diagnostic.outside.message,'هذا الموقع خارج نطاق توصيل الصيدلية');assert(Math.abs(diagnostic.outside.distance-30)<1e-8);assert.deepEqual([...db.docs],before);
 await assert.rejects(customer('testDeliveryRange'),/صلاحية/);
 const home={id:'home',name:'Home',lat:26.3,lng:43.9},far={id:'far',name:'Outside',lat:26.6,lng:43.9};
 const exact='هذا الموقع خارج نطاق توصيل الصيدلية';
 await assert.rejects(save([far]),e=>e.message===exact);
 assert.deepEqual(db.docs.get('customers/geo-client').addresses,[]);
 await save([home]);assert.deepEqual(db.docs.get('customers/geo-client').addresses,[home]);
 // Both adding a second far address and editing the existing address fail atomically.
 await assert.rejects(save([home,far]),e=>e.message===exact);
 await assert.rejects(save([{...far,id:'home'}]),e=>e.message===exact);
 assert.deepEqual(db.docs.get('customers/geo-client').addresses,[home]);
 // Simulate a later admin range/location change; checkout must independently reject old outside addresses.
 db.docs.set('settings/main',{...settings,branch:{lat:26.6,lng:43.9}});
 await assert.rejects(customer('submit',{cart:[{id:'test-product',qty:1}],requestId:'attempt',addressId:'home',payment:'cash'}),e=>e.message===exact);
 assert(![...db.docs.keys()].some(k=>k.startsWith('orders/')));
});

test('Delivery schedule blocks new requests on the server without consuming coupons or creating histories; existing orders remain accessible',async()=>{
 const db=memoryDb(),svc=createService({db,auth:{},HttpsError,increment:x=>({$inc:x}),validImage:()=>true});
 db.docs.set('staff/owner',{role:'owner',active:true,permissions:[]});
 const owner=(action,p={})=>svc.api({auth:{uid:'owner'},data:{action,...p}});
 const client=(action,p={})=>svc.api({auth:{uid:'schedule-customer',token:{email:'schedule@test.invalid',firebase:{sign_in_provider:'password'}}},data:{action,...p}});
 await owner('setDemoMode',{enabled:true});
 await client('profile',{name:'Schedule test',phone:'+966500000005'});
 const hours=defaultDeliveryHours();hours.days.forEach(d=>d.open=false);
 const settings=db.docs.get('settings/main');
 db.docs.set('settings/main',{...settings,deliveryHours:hours});
 const cart=[{id:demoProducts[0].id,qty:1}],submit=requestId=>client('submit',{requestId,cart,addressId:testAddress.id,payment:'cash'});
 const before=structuredClone([...db.docs]);
 await assert.rejects(submit('closed'),/خارج مواعيد التوصيل/);
 assert.deepEqual([...db.docs],before);
 db.docs.set('settings/main',{...settings,deliveryHours:{...hours,enabled:false}});
 const order=await submit('open');
 db.docs.set('settings/main',{...settings,deliveryHours:{...hours,paused:true}});
 await assert.rejects(submit('paused'),/متوقف مؤقتاً/);
 assert.equal((await submit('open')).id,order.id); // idempotent retry
 await owner('transition',{orderId:order.id,next:'accepted'});
 assert.equal(db.docs.get('orders/'+order.id).status,'accepted');
});


test('Delivered real order preserves Arabic and English comments, product ratings and admin notice; rejects invalid and duplicate reviews',async()=>{
 const db=memoryDb(),svc=createService({db,auth:{},HttpsError,increment:x=>({$inc:x}),validImage:()=>true});
 const order={id:'order-1',number:1,userId:'customer',status:'delivered',demo:false,lines:[{id:'p1',name:'Product 1'},{id:'p2',name:'Product 2'}],bill:{total:0},history:[]};
 db.docs.set('orders/order-1',order);
 db.docs.set('products/p1',{id:'p1',ratingCount:0,ratingSum:0});
 db.docs.set('products/p2',{id:'p2',ratingCount:0,ratingSum:0});
 const items=[{id:'p1',stars:5,comment:'منتج ممتاز، شكراً'},{id:'p2',stars:3,comment:'Good product, thank you.'}];
 const comment='التوصيل ممتاز\nExcellent service!';
 const review=(uid='customer',extra={})=>svc.api({auth:{uid},data:{action:'review',orderId:order.id,service:4,items,comment,...extra}});
 await assert.rejects(review('other'),e=>e.code==='permission-denied');
 await assert.rejects(review('customer',{service:0}));
 await assert.rejects(review('customer',{items:[{...items[0],stars:0},items[1]]}));
 await assert.rejects(review('customer',{comment:'x'.repeat(2001)}));
 await assert.rejects(review('customer',{items:[{...items[0],comment:'x'.repeat(1001)},items[1]]}));
 assert.equal(db.docs.get('orders/order-1').review,undefined);
 await review();
 const saved=db.docs.get('orders/order-1').review;
 assert.equal(saved.comment,comment);
 assert.deepEqual(saved.items,items);
 assert.equal(saved.service,4);
 const ratings=[...db.docs].filter(([k])=>k.startsWith('ratings/')).map(([,v])=>({id:v.productId,stars:v.stars,comment:v.comment}));
 assert.deepEqual(ratings,items);
 assert.equal(db.docs.get('products/p1').ratingSum,5);
 assert.equal(db.docs.get('products/p1').ratingCount,1);
 assert.equal(db.docs.get('products/p2').ratingSum,3);
 assert([...db.docs].some(([k,v])=>k.startsWith('notifications/')&&v.recipient==='admin'&&v.orderId===order.id));
 await assert.rejects(review());
 assert.equal([...db.docs.keys()].filter(k=>k.startsWith('ratings/')).length,2);
});

test('Admin saves zero delivery fee and a configurable free threshold; invalid location and fees report separately',async()=>{
 const db=memoryDb(),svc=createService({db,auth:{},HttpsError,increment:x=>({$inc:x}),validImage:()=>true});
 db.docs.set('staff/owner',{role:'owner',active:true,permissions:[]});
 const owner=(action,p={})=>svc.api({auth:{uid:'owner'},data:{action,...p}});
 await owner('setDemoMode',{enabled:true});
 const base={...db.docs.get('settings/main'),branch:{lat:26.3,lng:43.9},deliveryReady:true,radiusKm:5,deliveryFee:0,freeThreshold:10000,deliveryHours:{...defaultDeliveryHours(),enabled:false}};
 const save=value=>owner('catalogChanges',{changes:[{collection:'settings',id:'main',value}]});
 await assert.rejects(save({...base,branch:{lat:0,lng:0},deliveryReady:false}),/حدد موقع الصيدلية/);
 await assert.rejects(save({...base,radiusKm:1000}),/نطاق التوصيل/);
 await assert.rejects(save({...base,deliveryFee:-1}),/رسوم التوصيل/);
 await save(base);
 assert.equal(db.docs.get('settings/main').deliveryFee,0);
 assert.equal(db.docs.get('settings/main').freeThreshold,10000);
 const client=(action,p={})=>svc.api({auth:{uid:'customer',token:{email:'test@example.invalid',firebase:{sign_in_provider:'password'}}},data:{action,...p}});
 await client('profile',{name:'Test customer',phone:'+966500000001'});
 const submit=async(requestId,qty)=>{const {id}=await client('submit',{requestId,cart:[{id:demoProducts[0].id,qty}],addressId:testAddress.id,payment:'cash'});return db.docs.get('orders/'+id).bill};
 assert.equal((await submit('free-1',1)).shipping,0);
 assert.equal((await submit('free-2',1)).remaining,0);
 await save({...base,deliveryFee:1000});
 assert.equal((await submit('paid',1)).shipping,1000);
 assert.equal((await submit('above',3)).shipping,0);
 await save({...base,deliveryFee:1000,freeThreshold:0});
 assert.equal((await submit('zero-threshold',1)).shipping,0);
});

test('Delivery calculation is consistent on client and server at 99.99, 100 and above, including free-for-all',async()=>{
 for(const path of ['../src/domain.js','../functions/domain.js']){
  const {calculate}=await import(path);
  const data={products:[{id:'p',price:9999,visible:true}],categories:[],offers:[],coupons:[],settings:{deliveryFee:1000,freeThreshold:10000}};
  const cart=[{id:'p',qty:1}];
  assert.equal(calculate(cart,data).shipping,1000);
  assert.equal(calculate(cart,data).remaining,1);
  data.products[0].price=10000;
  assert.equal(calculate(cart,data).shipping,0);
  assert.equal(calculate(cart,data).remaining,0);
  data.products[0].price=10001;
  assert.equal(calculate(cart,data).shipping,0);
  data.products[0].price=500;
  data.settings.deliveryFee=0;
  assert.equal(calculate(cart,data).shipping,0);
  assert.equal(calculate(cart,data).remaining,0);
  data.settings.deliveryFee=1000;data.settings.freeThreshold=0;
  assert.equal(calculate(cart,data).shipping,0);
  assert.equal(calculate(cart,data).remaining,0);
 }
});

test('One-time retirement removes only the confirmed demo products and coupons while preserving the banner and its exact offer',async()=>{
 const {retireDemoCatalog}=await import('../functions/service.js');
 const db=memoryDb(),inc=x=>({$inc:x});
 const ids=[
  ['4613a013-987f-471d-998c-0838fca613f6','تجريبي — فرشاة أسنان'],
  ['5d9f0c2b-0b83-4f56-9d84-fc21eb169720','تجريبي — كريم مرطب'],
  ['aa1e64f0-620e-4b1f-9647-8bc844a13913','تجريبي — غسول يدين'],
  ['c9ab8cbb-b687-4c43-bcfe-59dd82324f0d','تجريبي — واقي شمس'],
  ['ea1433d7-b54a-4460-b7ab-925f12f377b1','تجريبي — شامبو أطفال'],
  ['ef882471-0df1-462e-95bf-a7a45d041c51','تجريبي — مناديل مبللة']
 ];
 const category='d2fbb764-a0ce-4df6-850d-90ace652cae4';
 const offer={id:'offer',enabled:true,products:ids.map(([id])=>id),categories:[],value:10};
 const banner={id:'banner',enabled:true,offerId:'offer',images:['a','b']};
 db.docs.set('settings/main',{demoMode:true,deliveryFee:0,branch:{lat:26.3,lng:43.9}});
 db.docs.set('catalogMeta/main',{version:6});
 db.docs.set('categories/'+category,{name:'أصناف تجريبية',parent:null});
 db.docs.set('categories/aseel-test-category',{name:'Demo',demo:true,parent:null});
 db.docs.set('categories/real',{name:'Real'});
 db.docs.set('products/real',{name:'Real product',category:'real'});
 for(const [id,name] of ids)db.docs.set('products/'+id,{id,name,category});
 for(const p of demoProducts)db.docs.set('products/'+p.id,p);
 db.docs.set('coupons/aseel-test-coupon',{name:'كوبون تجريبي 10%',demo:true});
 db.docs.set('coupons/test-manual',{name:'كوبون تجريبي'});
 db.docs.set('coupons/real',{name:'Real voucher'});
 db.docs.set('offers/offer',offer);
 db.docs.set('banners/banner',banner);
 db.docs.set('orders/historical',{demo:true,number:1});
 db.docs.set('customers/real',{name:'Real customer'});
 const result=await retireDemoCatalog(db,inc);
 assert.equal(result.products,12);assert.equal(result.coupons,2);assert.equal(result.categories,2);assert.equal(result.skippedProducts,0);
 assert.equal(db.docs.get('settings/main').demoMode,false);assert.equal(db.docs.get('settings/main').deliveryFee,0);
 assert.equal(db.docs.get('catalogMeta/main').version,7);
 assert.deepEqual(db.docs.get('offers/offer'),offer);assert.deepEqual(db.docs.get('banners/banner'),banner);
 assert.deepEqual([...db.docs.keys()].filter(k=>k.startsWith('products/')),['products/real']);
 assert.deepEqual([...db.docs.keys()].filter(k=>k.startsWith('coupons/')),['coupons/real']);
 assert(db.docs.has('orders/historical'));assert(db.docs.has('customers/real'));
 assert.deepEqual(await retireDemoCatalog(db,inc),result);assert.equal(db.docs.get('catalogMeta/main').version,7);
});

test('Retirement does not delete a changed product or its occupied category, and production disables test actions',async()=>{
 const {retireDemoCatalog}=await import('../functions/service.js');
 const db=memoryDb(),category='d2fbb764-a0ce-4df6-850d-90ace652cae4',id='4613a013-987f-471d-998c-0838fca613f6';
 db.docs.set('categories/'+category,{name:'أصناف تجريبية'});
 db.docs.set('products/'+id,{id,name:'Real renamed product',category});
 db.docs.set('staff/owner',{role:'owner',active:true,permissions:[]});
 const svc=createService({db,auth:{},HttpsError,increment:x=>({$inc:x}),validImage:()=>true,demoToolsEnabled:false});
 for(const action of ['setDemoMode','testDeliveryRange'])await assert.rejects(svc.api({auth:{uid:'owner'},data:{action,enabled:true}}),/تم إنهاء وضع الاختبار/);
 const result=await retireDemoCatalog(db,x=>({$inc:x}));
 assert.equal(result.products,0);assert.equal(result.skippedProducts,1);
 assert(db.docs.has('products/'+id));assert(db.docs.has('categories/'+category));
});

test('Approved bilingual catalog contains the exact three-level structure and corrected brands',async()=>{
 const {categoryRows,isCategoryArtwork}=await import('../functions/category-catalog.js');
 const {childrenOf,descendantIds}=await import('../functions/domain.js');
 const {statSync}=await import('node:fs');
 const rows=categoryRows(),roots=childrenOf(rows,null);
 assert.equal(rows.length,79);
 assert.equal(new Set(rows.map(r=>r.id)).size,79);
 assert.deepEqual(roots.map(r=>r.name),['الأدوية اللاوصفية','العناية بالطفل والأم','الفيتامينات والمكملات','العناية التجميلية','العناية الشخصية','العناية النسائية','العناية الرجالية','العناية بالشعر','العناية بالفم والأسنان','العناية بكبار السن','الأجهزة والمستلزمات الطبية']);
 assert.deepEqual(roots.map(r=>childrenOf(rows,r.id).length),[0,2,8,4,5,4,3,4,5,2,6]);
 const milk=childrenOf(rows,'aseel-cat-baby-milk'),diapers=childrenOf(rows,'aseel-cat-baby-diapers');
 assert.deepEqual(milk.map(r=>r.name),['سيميلاك','إيزيلاك','هيومانا','بيدياشور','رونالاك','توبراميل','إس-26','سيريلاك','نان','بريمالاك','بيبيلاك','أبتاميل','بايوميل','نيورالاك (المراعي)','فابي ميلك','بليميل','نيدو','سويسلاك','نوفالاك']);
 assert.deepEqual(diapers.map(r=>r.name),['فاين','بامبي','تيمو','هجيز','بامبرز','بيبي جوي']);
 assert.equal(milk.find(r=>r.name==='إيزيلاك').en,'Isilac');
 assert.equal(milk.find(r=>r.name==='توبراميل').en,'Tobramil');
 assert.equal(diapers.find(r=>r.name==='بامبي').en,'Bambi');
 assert.equal(descendantIds(rows,'aseel-cat-baby').size,28);
 assert(rows.every(r=>r.en&&r.name&&(!r.parent||rows.some(p=>p.id===r.parent))));
 for(const r of rows){
  assert(!r.parent||r.image==='');
  if(!r.parent){assert(isCategoryArtwork(r.image));assert(statSync(new URL('../public'+new URL(r.image).pathname,import.meta.url)).size<50000)}
 }
 assert(!isCategoryArtwork('https://untrusted.example/otc.webp'));
 assert(!isCategoryArtwork(roots[0].image+'?x=1'));
});

test('Category installation adds real categories only once, preserving products, offers, banners and later owner edits',async()=>{
 const {categoryRows,installCategoryCatalog}=await import('../functions/category-catalog.js');
 const db=memoryDb(),increment=x=>({$inc:x});
 const banner={id:'banner',images:['one','two'],offerId:'offer'},offer={id:'offer',products:['deleted-demo'],enabled:true};
 db.docs.set('banners/banner',banner);db.docs.set('offers/offer',offer);
 db.docs.set('catalogMeta/main',{version:7,demoRetirement:{done:true}});
 const first=await installCategoryCatalog(db,increment);
 assert.equal(first.inserted,79);assert.equal(first.roots,11);
 assert.equal(db.docs.get('catalogMeta/main').version,8);
 assert.deepEqual(db.docs.get('catalogMeta/main').demoRetirement,{done:true});
 for(const r of categoryRows())assert.deepEqual(db.docs.get('categories/'+r.id),r);
 const edited={...db.docs.get('categories/aseel-cat-otc'),name:'اسم عدله المدير'};
 db.docs.set('categories/aseel-cat-otc',edited);
 db.docs.delete('categories/aseel-cat-baby-milk-isilac');
 assert.deepEqual(await installCategoryCatalog(db,increment),first);
 assert.deepEqual(db.docs.get('categories/aseel-cat-otc'),edited);
 assert.equal(db.docs.has('categories/aseel-cat-baby-milk-isilac'),false);
 assert.deepEqual(db.docs.get('banners/banner'),banner);
 assert.deepEqual(db.docs.get('offers/offer'),offer);
 assert.equal([...db.docs.keys()].filter(k=>k.startsWith('products/')).length,0);
 assert.equal(db.docs.get('catalogMeta/main').version,8);
 const conflict=memoryDb();conflict.docs.set('categories/aseel-cat-otc',{name:'Existing category',parent:null,en:'Existing'});
 await assert.rejects(installCategoryCatalog(conflict,increment),/conflicts/);
 assert.equal(conflict.docs.size,1);
});

test('Admin can edit approved category art and replace it with uploaded art; foreign image URLs are rejected',async()=>{
 const {categoryRows,installCategoryCatalog}=await import('../functions/category-catalog.js');
 const db=memoryDb(),increment=x=>({$inc:x}),trusted='https://res.cloudinary.com/test/image/upload/';
 db.docs.set('staff/owner',{role:'owner',active:true,permissions:[]});
 await installCategoryCatalog(db,increment);
 const root=categoryRows()[0],svc=createService({db,auth:{},HttpsError,increment,validImage:x=>x.startsWith(trusted)});
 const save=value=>svc.api({auth:{uid:'owner'},data:{action:'catalogChanges',changes:[{collection:'categories',id:root.id,value}]}});
 await save({...root,name:'الأدوية بدون وصفة'});
 assert.equal(db.docs.get('categories/'+root.id).image,root.image);
 await save({...root,image:trusted+'new.webp'});
 assert.equal(db.docs.get('categories/'+root.id).image,trusted+'new.webp');
 await assert.rejects(save({...root,image:'https://evil.example/otc.webp'}),/راجع بيانات القسم/);
});

test('Manual out-of-stock status is persisted separately from visibility, checkout is rejected atomically, and clearing it restores ordering',async()=>{
 const db=memoryDb(),svc=createService({db,auth:{},HttpsError,increment:x=>({$inc:x}),validImage:()=>true});
 db.docs.set('staff/owner',{role:'owner',active:true,permissions:[]});
 db.docs.set('staff/readonly',{role:'employee',active:true,permissions:['products'],actions:[]});
 db.docs.set('settings/main',{branch:{lat:26.3,lng:43.9},radiusKm:5,deliveryReady:true,deliveryFee:500,freeThreshold:10000,payments:[{id:'cash',label:'Cash',enabled:true}],deliveryHours:{...defaultDeliveryHours(),enabled:false}});
 db.docs.set('categories/milk',{id:'milk',name:'حليب',en:'Milk',parent:null});
 const legacy={id:'milk-1',name:'حليب 1',en:'Milk 1',price:5425,category:'milk',visible:true,image:'https://example.invalid/milk.webp',description:'',brand:'Brand',ratingSum:4,ratingCount:1};
 db.docs.set('products/milk-1',legacy);
 const owner=(value,uid='owner')=>svc.api({auth:{uid},data:{action:'catalogChanges',changes:[{collection:'products',id:'milk-1',value}]}});
 const client=(action,p={})=>svc.api({auth:{uid:'buyer',token:{email:'buyer@test.invalid',firebase:{sign_in_provider:'password'}}},data:{action,...p}});
 await client('profile',{name:'Customer',phone:'+966500000012'});
 await client('addresses',{addresses:[{id:'home',name:'Home',lat:26.3,lng:43.9}]});
 const submit=requestId=>client('submit',{requestId,addressId:'home',payment:'cash',cart:[{id:'milk-1',qty:1}]});
 const before=await submit('initial'),order=copy(db.docs.get('orders/'+before.id));
 await assert.rejects(owner({...legacy,outOfStock:true},'readonly'),e=>e.code==='permission-denied');
 await assert.rejects(owner({...legacy,outOfStock:'false'}),/راجع بيانات المنتج/);
 await owner({...legacy,outOfStock:true});
 const marked=db.docs.get('products/milk-1');
 assert.equal(marked.outOfStock,true);assert.equal(marked.visible,true);assert.equal(marked.price,legacy.price);assert.equal(marked.image,legacy.image);assert.equal(marked.ratingCount,1);
 assert.equal(db.docs.get('catalogMeta/main').version,1);
 // Old clients may omit this new field; merging must not silently clear it.
 await owner({...legacy,description:'Edited'});
 assert.equal(db.docs.get('products/milk-1').outOfStock,true);
 const saved=copy([...db.docs]);
 await assert.rejects(submit('blocked'),/نفدت كميتها/);
 assert.deepEqual([...db.docs],saved);
 assert.deepEqual(db.docs.get('orders/'+before.id),order);
 assert.equal((await submit('initial')).id,before.id);
 await owner({...marked,outOfStock:false});
 assert.equal(db.docs.get('products/milk-1').outOfStock,false);
 const available=await submit('restored');assert.equal(db.docs.get('orders/'+available.id).lines[0].price,5425);
});
