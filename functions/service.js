import {isCategoryArtwork} from './category-catalog.js';
import {normalizeMapProvider} from './map-provider.js';
import {normalizeDeliveryHours,deliveryAvailability,HOURS_INVALID} from './delivery-hours.js';
import {validBannerImages,bannerImageFields,bannerImageList} from './banner-slides.js';
import {demoSettings,demoProducts,testAddress,testCategory} from './demo-mode.js';
import {normalizeBarcode,validateIntake} from './product-intake.js';
import {createOrder,amendOrder,adminTransition,respond,expire,reviewOrder,STATUS,REASON,OUTSIDE,inRange,distanceKm,validQuantity,descendantIds} from './domain.js';
import {normalizePhone,searchKeys} from './catalog-keys.js';

// One-time retirement of the explicitly identified test catalogue. Never delete real orders,
 // customers, offers, banners or unrelated products. Only the scheduled Worker invokes this.
const RETIRED_TEST_PRODUCTS={
 '4613a013-987f-471d-998c-0838fca613f6':'تجريبي — فرشاة أسنان',
 '5d9f0c2b-0b83-4f56-9d84-fc21eb169720':'تجريبي — كريم مرطب',
 'aa1e64f0-620e-4b1f-9647-8bc844a13913':'تجريبي — غسول يدين',
 'c9ab8cbb-b687-4c43-bcfe-59dd82324f0d':'تجريبي — واقي شمس',
 'ea1433d7-b54a-4460-b7ab-925f12f377b1':'تجريبي — شامبو أطفال',
 'ef882471-0df1-462e-95bf-a7a45d041c51':'تجريبي — مناديل مبللة'
};
const RETIRED_TEST_CATEGORY='d2fbb764-a0ce-4df6-850d-90ace652cae4';
const TEST_COUPON_NAMES=['كوبون تجريبي','كوبون تجريبي 10%','Demo 10% coupon'];
export async function retireDemoCatalog(db,increment){
 const ref=(c,id)=>db.collection(c).doc(id),meta=ref('catalogMeta','main'),settings=ref('settings','main');
 return db.runTransaction(async t=>{
  const prior=await t.get(meta);
  if(prior.data()?.demoRetirement?.done)return prior.data().demoRetirement;
  const productIds=[...Object.keys(RETIRED_TEST_PRODUCTS),...demoProducts.map(p=>p.id)];
  const catIds=[RETIRED_TEST_CATEGORY,testCategory];
  const [cfg,...products]=await t.getAll(settings,...productIds.map(id=>ref('products',id)));
  const categories=await t.getAll(...catIds.map(id=>ref('categories',id)));
  const [coupon,flagged,...named]=await Promise.all([
   t.get(ref('coupons','aseel-test-coupon')),
   t.get(db.collection('coupons').where('demo','==',true).limit(100)),
   ...TEST_COUPON_NAMES.map(name=>t.get(db.collection('coupons').where('name','==',name).limit(100)))
  ]);
  const deletable=products.filter(d=>d.exists&&(Object.hasOwn(RETIRED_TEST_PRODUCTS,d.id)?d.data().name===RETIRED_TEST_PRODUCTS[d.id]:d.data().demo===true));
  const deleting=new Set(deletable.map(d=>d.id));
  const coupons=[...new Map([coupon,...flagged.docs,...named.flatMap(q=>q.docs)].filter(d=>d.exists&&(d.data().demo===true||TEST_COUPON_NAMES.includes(d.data().name))).map(d=>[d.id,d])).values()];
  const removableCategories=[];
  for(const d of categories){
   if(!d.exists||!(d.id===RETIRED_TEST_CATEGORY?d.data().name==='أصناف تجريبية':d.data().demo===true))continue;
   const [contents,children]=await Promise.all([t.get(db.collection('products').where('category','==',d.id).limit(30)),t.get(db.collection('categories').where('parent','==',d.id).limit(1))]);
   if(!children.docs.length&&contents.docs.every(p=>deleting.has(p.id)))removableCategories.push(d);
  }
  // Preserve the exact offer's product IDs: removing the IDs would turn it into a store-wide offer.
  for(const d of [...deletable,...coupons,...removableCategories])t.delete(d.ref);
  if(cfg.exists&&cfg.data().demoMode===true)t.update(settings,{demoMode:false});
  const result={done:true,products:deletable.length,coupons:coupons.length,categories:removableCategories.length,skippedProducts:products.filter(d=>d.exists&&!deleting.has(d.id)).length,at:Date.now()};
  t.set(meta,{version:increment(1),demoRetirement:result},{merge:true});
  return result;
 });
}

export function createService({db,auth,HttpsError,increment,validImage,push=null,onNotices=()=>{},demoToolsEnabled=true}){
const perms=['home','orders','products','categories','offers','coupons','customers','reviews','notifications','reports','settings','users'];
const fail=(m,code='invalid-argument')=>{throw new HttpsError(code,m)};
const demand=(c,m,code)=>{if(!c)fail(m,code)};
const str=(x,max=300)=>typeof x==='string'&&x.trim().length>0&&x.length<=max;
const safeId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const integer=(x,min=0,max=100000000)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const phone=x=>typeof x==='string'&&/^\+[1-9]\d{8,14}$/.test(x);
const txt=(x,max=2000)=>typeof x==='string'&&x.length<=max;
const image=x=>!x||typeof x==='string'&&x.length<=2000&&validImage(x);
const bool=x=>typeof x==='boolean';
const coll=(n)=>db.collection(n),doc=(n,id)=>coll(n).doc(id);
const userOf=req=>{demand(req.auth?.uid,'سجّل الدخول أولاً','unauthenticated');return req.auth.uid};
const readStaff=async uid=>{const s=await doc('staff',uid).get();return s.exists&&s.data().active?s.data():null};
const can=(staff,p)=>staff?.active&&(staff.role==='owner'||(!['settings','users'].includes(p)&&staff.permissions?.includes(p)));
const canAct=(staff,p,a)=>can(staff,p)&&(staff.role==='owner'||staff.actions?.includes(p+':'+a));
const actionMap={products:['create','edit','delete'],categories:['create','edit','delete'],offers:['create','edit','delete'],coupons:['create','edit','delete'],orders:['accept','amend','dispatch','deliver','cancel'],notifications:['read'],customers:['whatsapp'],reports:['export']};
const requireStaff=async(uid,p)=>{const s=await readStaff(uid);demand(can(s,p),'لا تملك صلاحية هذه العملية','permission-denied');return s};
const getAll=(t,refs)=>refs.length?t.getAll(...refs):Promise.resolve([]);
const clean=o=>JSON.parse(JSON.stringify(o));
function snapRows(s){return s.docs.map(d=>({id:d.id,...d.data()}))}
function point(x){return x&&Number.isFinite(x.lat)&&Number.isFinite(x.lng)&&Math.abs(x.lat)<=90&&Math.abs(x.lng)<=180}
function merchantSettings(s,allowUnconfigured=false){
 demand(s&&str(s.name,120)&&str(s.nameEn,120)&&image(s.logo)&&(!s.phone||phone(s.phone)),'راجع الاسم والشعار ورقم التواصل');
 demand(point(s.branch)&&bool(s.deliveryReady)&&((s.branch.lat!==0||s.branch.lng!==0)||(allowUnconfigured&&!s.deliveryReady)),'حدد موقع الصيدلية على الخريطة أولاً');
 demand(Number.isFinite(s.radiusKm)&&s.radiusKm>0&&s.radiusKm<=200,'نطاق التوصيل يجب أن يكون أكبر من صفر وحتى 200 كم');
 demand(integer(s.deliveryFee)&&integer(s.freeThreshold),'رسوم التوصيل والحد المجاني يجب أن يكونا صفراً أو أكثر');
 demand(Array.isArray(s.payments)&&s.payments.length>0&&s.payments.length<=12&&new Set(s.payments.map(p=>p.id)).size===s.payments.length&&s.payments.every(p=>safeId(p.id)&&str(p.label,150)&&bool(p.enabled)),'راجع طرق الدفع');
 const defaultLayout=[{id:'banner',enabled:true,title:'',titleEn:''},{id:'categories',enabled:true,title:'الأقسام الرئيسية',titleEn:'Main categories'},{id:'products',enabled:true,title:'منتجات الصيدلية',titleEn:'Pharmacy products'}];
 const homeLayout=s.homeLayout??defaultLayout;
 demand(Array.isArray(homeLayout)&&homeLayout.length===3&&new Set(homeLayout.map(x=>x.id)).size===3&&homeLayout.every(x=>['banner','categories','products'].includes(x.id)&&bool(x.enabled)&&txt(x.title,100)&&txt(x.titleEn,100)),'راجع إعدادات واجهة العميل');
 const deliveryHours=normalizeDeliveryHours(s.deliveryHours);demand(deliveryHours,HOURS_INVALID);
 const mapProvider=normalizeMapProvider(s.mapProvider);demand(mapProvider,'راجع إعدادات مزود الخرائط ومفتاح المتصفح');
 return {mapProvider,deliveryHours,homeLayout:homeLayout.map(({id,enabled,title,titleEn})=>({id,enabled,title,titleEn})),name:s.name,nameEn:s.nameEn,logo:s.logo||'',phone:s.phone||'',branch:{lat:s.branch.lat,lng:s.branch.lng},deliveryReady:s.deliveryReady,radiusKm:s.radiusKm,deliveryFee:s.deliveryFee,freeThreshold:s.freeThreshold,vipOrders:integer(s.vipOrders,1,10000)?s.vipOrders:5,payments:s.payments.map(p=>({id:p.id,label:p.label,enabled:p.enabled}))};
}
function discountFields(x){
 demand(str(x.name,120)&&['percent','fixed'].includes(x.type)&&integer(x.value,1,x.type==='percent'?100:100000000)&&bool(x.enabled),'راجع بيانات الخصم');
 const arr=v=>v===undefined||Array.isArray(v)&&v.length<=500&&v.every(safeId);
 demand(arr(x.categories)&&arr(x.products),'راجع الأصناف والأقسام المختارة');
 const dates=[x.start,x.end];demand(dates.every(v=>!v||typeof v==='string'&&Number.isFinite(Date.parse(v)))&&(!x.start||!x.end||Date.parse(x.start)<=Date.parse(x.end)),'تاريخ العرض غير صحيح');
 return {name:x.name,nameEn:txt(x.nameEn||'',120)?x.nameEn||'':'',type:x.type,value:x.value,enabled:x.enabled,categories:[...new Set(x.categories||[])],products:[...new Set(x.products||[])],start:x.start||'',end:x.end||''};
}
function catalogValue(c,x,id){
 if(c==='settings')return merchantSettings(x);
 if(c==='products'){
  const barcode=normalizeBarcode(x.barcode);
  demand(txt(x.name,200)&&txt(x.en,200)&&integer(x.price,x.visible?1:0)&&(safeId(x.category)||(!x.visible&&x.category===''))&&bool(x.visible)&&(x.outOfStock===undefined||bool(x.outOfStock))&&image(x.image)&&txt(x.description||'')&&txt(x.brand||'',100)&&(!x.barcode||barcode),'راجع بيانات المنتج');
  demand(Array.isArray(x.images||[])&&(x.images||[]).length<=5&&(x.images||[]).every(i=>i&&image(i))&&txt(x.descriptionEn||''),'راجع الصور والوصف');
  demand(!validateIntake({...x,barcode}),validateIntake({...x,barcode})||'راجع بيانات المنتج');
  return {id,name:x.name.trim(),en:x.en.trim(),price:x.price,category:x.category,visible:x.visible,...(x.outOfStock===undefined?{}:{outOfStock:x.outOfStock}),image:x.image||'',images:[...new Set(x.images||[])],description:x.description||'',descriptionEn:x.descriptionEn||'',brand:x.brand||'',barcode,asset:null,searchKeys:searchKeys(x)};
 }
 if(c==='categories'){
  demand(str(x.name,100)&&str(x.en,100)&&(x.parent===null||safeId(x.parent))&&x.parent!==id&&(image(x.image)||isCategoryArtwork(x.image)),'راجع بيانات القسم');
  return {id,name:x.name,en:x.en,parent:x.parent,image:x.parent? '':x.image||'',sort:integer(x.sort)?x.sort:0,asset:null};
 }
 if(c==='offers')return {id,...discountFields(x)};
 if(c==='coupons'){demand(integer(x.min)&&integer(x.maxUses??0,0,1000000)&&integer(x.maxPerCustomer??0,0,1000000)&&(!x.phone||phone(x.phone)),'راجع الحد الأدنى أو رقم العميل');return {id,...discountFields(x),min:x.min,maxUses:x.maxUses??0,maxPerCustomer:x.maxPerCustomer??0,phone:x.phone||'',customerId:''}}
 if(c==='banners'){demand(str(x.title,150)&&txt(x.subtitle||'',250)&&safeId(x.offerId)&&bool(x.enabled)&&validBannerImages(x,image),'راجع بيانات البانر');return {id,title:x.title,subtitle:x.subtitle||'',titleEn:txt(x.titleEn||'',150)?x.titleEn||'':'',subtitleEn:txt(x.subtitleEn||'',250)?x.subtitleEn||'':'',offerId:x.offerId,enabled:x.enabled,...bannerImageFields(bannerImageList(x)),asset:null}}
 fail('قسم غير متاح');
}
const mapPerm={settings:'settings',products:'products',categories:'categories',offers:'offers',banners:'offers',coupons:'coupons'};
async function catalogChanges(uid,changes){
 demand(Array.isArray(changes)&&changes.length>0&&changes.length<=25,'حد التغييرات 25 عملية في الدفعة');
 const staff=await readStaff(uid),keys=new Set();
 const ops=changes.map(x=>{demand(mapPerm[x.collection]&&safeId(x.id)&&can(staff,mapPerm[x.collection]),'لا تملك صلاحية التعديل','permission-denied');demand(!keys.has(x.collection+'/'+x.id),'تغييرات مكررة');keys.add(x.collection+'/'+x.id);if(x.collection==='settings')demand(x.id==='main'&&x.value,'لا يمكن حذف الإعدادات');return {...x,value:x.value===null?null:catalogValue(x.collection,x.value,x.id)}});
 await db.runTransaction(async t=>{
  const previous=await getAll(t,ops.map(x=>doc(x.collection,x.id)));
  for(const [i,x] of ops.entries()){
   const old=previous[i],prior=old.data();
   demand(canAct(staff,mapPerm[x.collection],x.value===null?'delete':old.exists?'edit':'create'),'لا تملك صلاحية هذه العملية','permission-denied');
   demand(!prior?.demo&& !x.id.startsWith('aseel-test-'),'تتم إدارة بيانات الاختبار من وضع الاختبار');
   if(x.collection==='coupons'&&x.value)x.value.usedCount=prior?.usedCount||0;
   if(x.collection==='settings'&&x.value)x.value.demoMode=demoToolsEnabled&&prior?.demoMode===true;
  }
  const changed=ops.map(o=>o.collection),needsCats=changed.some(x=>x==='products'||x==='categories'),needsBanners=changed.some(x=>x==='offers'||x==='banners');
  const empty={docs:[]};
  const [cats,offers,banners]=await Promise.all([needsCats?t.get(coll('categories')):empty,needsBanners?t.get(coll('offers')):empty,needsBanners?t.get(coll('banners')):empty]);
  const maps={categories:new Map(snapRows(cats).map(x=>[x.id,x])),offers:new Map(snapRows(offers).map(x=>[x.id,x])),banners:new Map(snapRows(banners).map(x=>[x.id,x]))};
  const changedProducts=new Map(ops.filter(x=>x.collection==='products').map(x=>[x.id,x.value]));
  for(const x of ops){const m=maps[x.collection];if(m)x.value===null?m.delete(x.id):m.set(x.id,x.value)}
  const c=[...maps.categories.values()];for(const x of c){demand(!x.parent||maps.categories.has(x.parent),'القسم الأب غير موجود');demand(!x.parent||!descendantIds(c,x.id).has(x.parent),'لا يمكن إنشاء حلقة في الأقسام')}
  for(const p of changedProducts.values())if(p&&(p.visible||p.category))demand(maps.categories.has(p.category),'القسم غير موجود');
  const barcodeOwners=new Map();
  for(const [id,p] of changedProducts)if(p?.barcode){
   demand(!barcodeOwners.has(p.barcode),'الباركود مكرر في الدفعة');
   barcodeOwners.set(p.barcode,id);
  }
  const existingCodes=await Promise.all([...barcodeOwners.keys()].map(code=>t.get(coll('products').where('barcode','==',code).limit(26))));
  for(const [i,[barcode,owner]] of [...barcodeOwners.entries()].entries())demand(existingCodes[i].docs.every(d=>d.id===owner||(changedProducts.has(d.id)&&changedProducts.get(d.id)?.barcode!==barcode)),'هذا الباركود مسجل لصنف آخر');
  demand(ops.filter(r=>r.collection==='categories'&&r.value===null).length<=1,'احذف قسماً واحداً في كل مرة');
  for(const x of ops.filter(r=>r.collection==='categories'&&r.value===null)){
   const rs=await t.get(coll('products').where('category','==',x.id).limit(26));
   demand(rs.docs.every(p=>changedProducts.has(p.id)&&(!changedProducts.get(p.id)||changedProducts.get(p.id).category!==x.id)),'انقل المنتجات قبل حذف القسم');
  }
  for(const b of maps.banners.values())demand(maps.offers.has(b.offerId),'احذف أو عدل البانر المرتبط بالعرض أولاً');
  // Resolve the admin-entered phone to the existing account once; never authorize by phone alone.
  const personal=ops.filter(r=>r.collection==='coupons'&&r.value?.phone);
  const owners=await getAll(t,personal.map(x=>doc('phoneOwners',x.value.phone)));
  const clients=await getAll(t,owners.filter(x=>x.exists).map(x=>doc('customers',x.data().uid)));
  for(const [i,x] of personal.entries()){
   const owner=owners[i];
   demand(owner.exists,'لا يوجد حساب مسجل بهذا الرقم. تأكد من تسجيل العميل أولاً');
   const client=clients.find(c=>c.id===owner.data().uid);
   demand(client?.exists&&client.data().phone===x.value.phone,'رقم العميل غير مرتبط بحساب صالح');
   x.value.customerId=owner.data().uid;
  }
  for(const x of ops){const ref=doc(x.collection,x.id);if(x.value===null)t.delete(ref);else if(x.collection==='products')t.set(ref,x.value,{merge:true});else t.set(ref,x.value);}
  if(ops.some(x=>x.collection==='products'))t.set(doc('catalogMeta','main'),{version:increment(1)},{merge:true});
 });return {ok:true}
}
async function catalog(t,customerId,cart){
 const [s,p,c,o,cp,pvt]=await Promise.all([t.get(doc('settings','main')),getAll(t,cart.map(x=>doc('products',x.id))),t.get(coll('categories')),t.get(coll('offers')),t.get(coll('coupons').where('phone','==','')),customerId?t.get(coll('coupons').where('customerId','==',customerId)):Promise.resolve(null)]);
 demand(s.exists&&(s.data().deliveryReady||s.data().demoMode),'نطاق التوصيل غير مضبوط بعد','failed-precondition');
 const settings=demoSettings(s.data()),demo=settings.demoMode===true;
 return {settings,products:p.filter(x=>x.exists&&!!x.data().demo===demo).map(x=>({id:x.id,...x.data()})),categories:snapRows(c),offers:demo?[]:snapRows(o).filter(x=>!x.demo),coupons:[...snapRows(cp),...(pvt?snapRows(pvt):[])].filter(x=>!!x.demo===demo),orders:[]};
}
const brief=b=>{const {visibleCoupons,applicable,...rest}=b;return {...rest,coupon:rest.coupon?{id:rest.coupon.id,name:rest.coupon.name,nameEn:rest.coupon.nameEn||'',amount:rest.coupon.amount}:null}};
function trimOrder(o){return clean({...o,bill:brief(o.bill),original:o.original?{...o.original,bill:brief(o.original.bill)}:null,revision:o.revision?{...o.revision,bill:brief(o.revision.bill)}:null})}
// Collect notices only from the successful transaction attempt. Push runs after commit,
 // and errors never change the successful order operation or the Firestore notification.
 async function noticeTransaction(fn){
  let notices=[];
  const result=await db.runTransaction(async t=>{notices=[];return fn(t,notices)});
  if(notices.length)try{onNotices(notices)}catch(e){console.warn('Push dispatch unavailable')}
  return result;
 }
 function notice(t,notices,o,recipient,title,body='#'+o.number){const r=coll('notifications').doc(),n={id:r.id,recipient,orderId:o.id,title,body,demo:!!o.demo,at:Date.now(),read:false};t.create(r,n);notices.push(n)}
function validateCart(cart){demand(Array.isArray(cart)&&cart.length>0&&cart.length<=100&&new Set(cart.map(x=>x.id)).size===cart.length&&cart.every(x=>safeId(x.id)&&validQuantity(x.qty)),'راجع الأصناف والكميات')}
async function submit(req,uid,p){
 validateCart(p.cart);demand(safeId(p.requestId)&&safeId(p.addressId)&&safeId(p.payment),'بيانات الطلب ناقصة');demand(!p.selected||safeId(p.selected),'كوبون غير صالح');
 demand(customerAuth(req),'سجّل الدخول بالبريد أو Google','failed-precondition');
 const ref=doc('orders',uid+'_'+p.requestId),counter=doc('private','orderCounter');
 return noticeTransaction(async (t,notices)=>{
  const [prior,profile,seq]=await getAll(t,[ref,doc('customers',uid),counter]);
  if(prior.exists)return {id:prior.id,number:prior.data().number};
  demand(profile.exists&&phone(profile.data().phone)&&str(profile.data().name,100)&&profile.data().email===req.auth.token.email,'أكمل بيانات الحساب أولاً');
  const customer={id:uid,...profile.data()},data=await catalog(t,uid,p.cart),demo=data.settings.demoMode===true,address=demo&&p.addressId===testAddress.id?testAddress:!demo?customer.addresses?.find(a=>a.id===p.addressId):null;demand(address,'اختر موقع التوصيل المحفوظ');
  demand(inRange(address,data.settings),OUTSIDE);const availability=deliveryAvailability(data.settings.deliveryHours);demand(availability.open,availability.message,'failed-precondition');
  const o=trimOrder({...createOrder({cart:p.cart,user:customer,address,payment:p.payment,data,selected:p.selected,now:Date.now()}),id:ref.id,demo,number:String((seq.data()?.next||100001))});
  if(o.bill.coupon){const cid=o.bill.coupon.id;const uses={...(customer.couponUses||{}),[cid]:(customer.couponUses?.[cid]||0)+1};t.update(doc('customers',uid),{couponUses:uses});t.update(doc('coupons',cid),{usedCount:(data.coupons.find(c=>c.id===cid)?.usedCount||0)+1});}
  t.set(counter,{next:Number(o.number)+1});t.create(ref,o);notice(t,notices,o,'admin','طلب جديد بانتظار المراجعة');notice(t,notices,o,uid,'طلبك تحت المراجعة');return {id:ref.id,number:o.number};
 });
}
async function mutateOrder(uid,p,type){
 demand(safeId(p.orderId),'الطلب غير موجود');
 if(['amend','transition'].includes(type)){const staff=await requireStaff(uid,'orders');demand(canAct(staff,'orders',type==='amend'?'amend':({accepted:'accept',delivery:'dispatch',delivered:'deliver',cancelled:'cancel'})[p.next]),'لا تملك صلاحية هذه العملية','permission-denied')}
 if(type==='amend'){validateCart(p.cart);demand(txt(p.note||''),'الملاحظة طويلة')}
 if(type==='transition')demand(txt(p.reason||'')&&['accepted','delivery','delivered','cancelled'].includes(p.next),'الحالة غير صالحة');
 if(type==='respond')demand(bool(p.accept),'الرد غير صالح');
 if(type==='review')demand(Array.isArray(p.items)&&p.items.length<=100&&p.items.every(i=>safeId(i.id)&&txt(i.comment||'',1000))&&txt(p.comment||'',2000),'راجع التقييمات');
 return noticeTransaction(async (t,notices)=>{
  const ref=doc('orders',p.orderId),s=await t.get(ref);demand(s.exists,'الطلب غير موجود','not-found');const o=s.data();
  if(['respond','review'].includes(type))demand(o.userId===uid,'غير مصرح','permission-denied');
  let n;
  if(type==='amend'){const d=await catalog(t,o.userId,p.cart);demand(!!o.demo===!!d.settings.demoMode,'لا يمكن تعديل طلب من وضع تشغيل مختلف');n=amendOrder(o,p.cart,d,p.note||'',Date.now());}
  if(type==='transition')n=expire(o,Date.now())!==o?expire(o,Date.now()):adminTransition(o,p.next,p.reason||'',Date.now());
  if(type==='respond')n=respond(o,p.accept,Date.now());
  if(type==='review')n=reviewOrder(o,p.service,p.items.map(i=>({id:i.id,stars:i.stars,comment:i.comment||''})),p.comment||'',Date.now());
  const ratedProducts=type==='review'?await getAll(t,n.review.items.map(item=>doc('products',item.id))):[];
  n=trimOrder(n);t.set(ref,n);
  if(type==='amend')notice(t,notices,n,o.userId,REASON,n.revision.note||'#'+o.number);
  if(type==='transition')notice(t,notices,n,o.userId,STATUS[n.status],n.cancelReason||'#'+n.number);
  if(type==='respond'){notice(t,notices,n,'admin',n.status==='approved'?'وافق العميل على تعديل الطلب':'تم إلغاء الطلب',n.cancelReason||'#'+n.number);if(n.status==='cancelled')notice(t,notices,n,uid,STATUS.cancelled,n.cancelReason)}
  if(type==='review'){notice(t,notices,n,'admin','تقييم جديد لطلب تم تسليمه');if(!n.demo)for(const item of n.review.items){const r=coll('ratings').doc();t.create(r,{id:r.id,productId:item.id,stars:item.stars,comment:item.comment,at:n.review.at});if(ratedProducts.find(p=>p.id===item.id)?.exists)t.update(doc('products',item.id),{ratingCount:increment(1),ratingSum:increment(item.stars)})}}
  return {status:n.status};
 });
}
const customerAuth=req=>str(req.auth?.token.email,254)&&!req.auth.token.email.endsWith('@aseel-admin.invalid')&&['password','google.com'].includes(req.auth.token.firebase?.sign_in_provider);
async function profile(req,uid,p){
 demand(customerAuth(req)&&str(p.name,100),'أدخل الاسم وسجّل الدخول بالبريد أو Google');
 const number=normalizePhone(p.phone);
 await db.runTransaction(async t=>{
  const r=doc('customers',uid),owner=doc('phoneOwners',number),[s,claimed,staff]=await getAll(t,[r,owner,doc('staff',uid)]);
  demand(!staff.exists,'حساب الإدارة منفصل عن حساب العميل','permission-denied');
  demand(!s.exists||s.data().phone===number,'رقم الجوال مرتبط بالحساب. تواصل مع الصيدلية لتغييره');
  demand(!claimed.exists||claimed.data().uid===uid,'رقم الجوال مرتبط بحساب آخر. تواصل مع الصيدلية لاستعادة الحساب','already-exists');
  t.set(owner,{uid});t.set(r,{name:p.name.trim(),phone:number,email:req.auth.token.email,addresses:s.data()?.addresses||[],couponUses:s.data()?.couponUses||{},whatsappOptIn:p.whatsappOptIn===true,updated:Date.now()});
 });return {ok:true};
}
// Use the same strict check for address writes and the owner's read-only range diagnostic.
 function validateDeliveryAddress(a,cfg){demand(inRange(a,cfg),OUTSIDE)}
 async function testDeliveryRange(uid){
  await requireStaff(uid,'settings');
  const cfg=(await doc('settings','main').get()).data();
  demand(cfg?.deliveryReady&&point(cfg.branch)&&Number.isFinite(cfg.radiusKm)&&cfg.radiusKm>0,'نطاق التوصيل لم يضبط بعد','failed-precondition');
  const direction=cfg.branch.lat>0?-1:1;
  const sample=km=>({lat:cfg.branch.lat+direction*km/6371*180/Math.PI,lng:cfg.branch.lng});
  const inspect=p=>{try{validateDeliveryAddress(p,cfg);return {allowed:true,message:'الموقع داخل نطاق التوصيل',distance:distanceKm(cfg.branch,p)}}catch(e){if(e.message!==OUTSIDE)throw e;return {allowed:false,message:e.message,distance:distanceKm(cfg.branch,p)}}};
  return {radius:cfg.radiusKm,inside:inspect(sample(cfg.radiusKm/2)),outside:inspect(sample(cfg.radiusKm+Math.max(25,cfg.radiusKm)))};
 }
 async function addresses(req,uid,p){
 demand(Array.isArray(p.addresses)&&p.addresses.length<=20&&new Set(p.addresses.map(a=>a.id)).size===p.addresses.length,'حد المواقع المحفوظة 20');
 demand(p.addresses.every(a=>safeId(a.id)&&str(a.name,80)&&point(a)), 'راجع بيانات الموقع');
 await db.runTransaction(async t=>{const r=doc('customers',uid),[s,setting]=await getAll(t,[r,doc('settings','main')]);
 demand(customerAuth(req)&&s.exists&&phone(s.data().phone)&&s.data().email===req.auth.token.email,'أكمل البيانات أولاً');
 const old=s.data().addresses||[],cfg=setting.data();demand(cfg?.deliveryReady,'نطاق التوصيل لم يضبط بعد');
 for(const a of p.addresses){const existing=old.find(x=>x.id===a.id);if(!existing||existing.lat!==a.lat||existing.lng!==a.lng||existing.name!==a.name)validateDeliveryAddress(a,cfg)}
 t.update(r,{addresses:p.addresses.map(a=>({id:a.id,name:a.name,lat:a.lat,lng:a.lng}))})});return {ok:true};
}
async function markRead(uid,ids){
 demand(Array.isArray(ids)&&ids.length<=100&&ids.every(safeId),'راجع الإشعارات');
 const staff=await readStaff(uid);await db.runTransaction(async t=>{const rs=await getAll(t,[...new Set(ids)].map(i=>doc('notifications',i)));for(const s of rs){demand(s.exists&&(s.data().recipient===uid||s.data().recipient==='admin'&&canAct(staff,'notifications','read')),'غير مسموح','permission-denied');t.update(s.ref,{read:true})}});return {ok:true};
}
function staffFields(p){
 demand(str(p.name,100)&&typeof p.username==='string'&&/^[a-z0-9][a-z0-9._-]{2,39}$/.test(p.username)&&Array.isArray(p.permissions)&&p.permissions.every(x=>perms.includes(x)&&!['settings','users'].includes(x))&&Array.isArray(p.actions||[])&&(p.actions||[]).every(x=>{const [m,a]=x.split(':');return p.permissions.includes(m)&&actionMap[m]?.includes(a)}),'راجع اسم المستخدم والصلاحيات');
 return {name:p.name,username:p.username,role:'employee',permissions:[...new Set(p.permissions)],actions:[...new Set(p.actions||[])],active:p.active!==false};
}
async function manageStaff(uid,p,type){
 const s=await requireStaff(uid,'users');demand(s.role==='owner','إدارة الحسابات للمالك فقط','permission-denied');
 if(type==='createStaff'){
  const fields=staffFields(p);demand(typeof p.password==='string'&&p.password.length>=12&&p.password.length<=128,'كلمة المرور 12 حرفاً على الأقل');
  const u=await auth.createUser({email:fields.username+'@aseel-admin.invalid',password:p.password,displayName:fields.name,disabled:!fields.active});
  try{await doc('staff',u.uid).create(fields)}catch(e){await auth.deleteUser(u.uid);throw e}return {uid:u.uid};
 }
 demand(safeId(p.uid)&&p.uid!==uid,'لا يمكن تعديل حساب المالك هنا');
 const target=await doc('staff',p.uid).get();demand(target.exists&&target.data().role==='employee','حساب غير متاح');
 if(type==='updateStaff'){const fields=staffFields({...p,username:target.data().username});await doc('staff',p.uid).set(fields);await auth.updateUser(p.uid,{displayName:fields.name,disabled:!fields.active});if(!fields.active)await auth.revokeRefreshTokens(p.uid)}
 if(type==='passwordStaff'){demand(typeof p.password==='string'&&p.password.length>=12&&p.password.length<=128,'كلمة المرور 12 حرفاً على الأقل');await auth.updateUser(p.uid,{password:p.password});await auth.revokeRefreshTokens(p.uid)}
 return {ok:true};
}
async function expireOne(uid,orderId){
 demand(safeId(orderId),'الطلب غير موجود');
 const staff=await readStaff(uid);return noticeTransaction(async (t,notices)=>{
  const ref=doc('orders',orderId),s=await t.get(ref);demand(s.exists,'الطلب غير موجود','not-found');const o=s.data();
  demand(o.userId===uid||can(staff,'orders'),'غير مصرح','permission-denied');
  const n=expire(o,Date.now());if(n!==o){t.set(ref,n);notice(t,notices,n,n.userId,STATUS.cancelled,n.cancelReason);notice(t,notices,n,'admin','انتهت مهلة الموافقة',n.cancelReason)}return {status:n.status};
 });
}
async function setDemoMode(uid,enabled){
 const staff=await requireStaff(uid,'settings');demand(staff.role==='owner'&&bool(enabled),'إدارة الاختبار للمالك فقط','permission-denied');
 await db.runTransaction(async t=>{
  const ref=doc('settings','main'),s=await t.get(ref);
  const couponRef=doc('coupons','aseel-test-coupon'),couponOld=await t.get(couponRef);
  if(s.exists)t.update(ref,{demoMode:enabled});else t.create(ref,{...merchantSettings({name:'صيدلية أسيل الدواء الطبية',nameEn:'ASEEL ALDAWAA MEDICAL PHARMACY',logo:'',phone:'',branch:{lat:0,lng:0},deliveryReady:false,radiusKm:5,deliveryFee:0,freeThreshold:10000,payments:[{id:'cash',label:'الدفع عند الاستلام',enabled:true},{id:'card',label:'الدفع بالبطاقة البنكية عند التوصيل',enabled:true}]},true),demoMode:enabled});
  t.set(doc('categories',testCategory),{id:testCategory,name:'منتجات اختبار',en:'Demo products',parent:null,image:'',demo:true});
  for(const p of demoProducts)t.set(doc('products',p.id),{...p,visible:enabled,searchKeys:searchKeys(p)},{merge:true});
  t.set(couponRef,{id:'aseel-test-coupon',name:'كوبون تجريبي 10%',nameEn:'Demo 10% coupon',demo:true,type:'percent',value:10,min:0,phone:'',customerId:'',enabled,maxUses:0,maxPerCustomer:0,usedCount:couponOld.data()?.usedCount||0,products:demoProducts.map(p=>p.id),categories:[],start:'',end:''});
  t.set(doc('catalogMeta','main'),{version:increment(1)},{merge:true});
 });return {ok:true,enabled};
}
async function api(req){
 try{
  const uid=userOf(req),p=req.data||{};
  switch(p.action){
   case 'setDemoMode':demand(demoToolsEnabled,'تم إنهاء وضع الاختبار','failed-precondition');return await setDemoMode(uid,p.enabled);
   case 'profile':return await profile(req,uid,p);
   case 'addresses':return await addresses(req,uid,p);
   case 'testDeliveryRange':demand(demoToolsEnabled,'تم إنهاء وضع الاختبار','failed-precondition');return await testDeliveryRange(uid);
   case 'submit':return await submit(req,uid,p);
   case 'amend':case 'transition':case 'respond':case 'review':return await mutateOrder(uid,p,p.action);
   case 'catalogChanges':return await catalogChanges(uid,p.changes);
   case 'expire':return await expireOne(uid,p.orderId);
   case 'pushKey':case 'pushSubscribe':case 'pushRemove':case 'pushTest':{
    demand(!!push,'إشعارات الجهاز غير متاحة حالياً','failed-precondition');
    if(p.action==='pushRemove')return await push.remove(uid,p.endpoint);
    demand(['customer','admin'].includes(p.mode),'نوع الجهاز غير صالح');
    if(p.mode==='admin')await requireStaff(uid,'notifications');
    else {demand(customerAuth(req),'سجّل الدخول كعميل','permission-denied');const c=await doc('customers',uid).get();demand(c.exists,'أكمل بيانات الحساب أولاً','failed-precondition')}
    if(p.action==='pushKey')return await push.publicKey();
    if(p.action==='pushTest')return await push.test(uid,p.endpoint,p.mode);
    try{return await push.register(uid,p.mode,p.lang,p.subscription)}catch(e){console.warn('Push registration failed',e.code||e.name);fail('تعذر تسجيل إشعارات الجهاز، حاول مجدداً','failed-precondition')}
   }
   case 'markRead':return await markRead(uid,p.ids);
   case 'createStaff':case 'updateStaff':case 'passwordStaff':return await manageStaff(uid,p,p.action);
   default:fail('طلب غير معروف');
  }
 }catch(e){if(e instanceof HttpsError)throw e;console.error('API failure',e.code||e.name);if(e.message&&/[\u0600-\u06ff]/.test(e.message))throw new HttpsError('failed-precondition',e.message);throw new HttpsError('internal','تعذر إتمام العملية، حاول مرة أخرى');}
}
async function expireOrders(){
  return noticeTransaction(async (t,notices)=>{
    const s=await t.get(coll('orders').where('status','==','amend').where('revision.expiresAt','<=',Date.now()).limit(15));
    for(const d of s.docs){const o=d.data(),n=expire(o,Date.now());if(n!==o){ // expire returns the original object if not due
      if(n.status!=='cancelled')continue;
      t.set(d.ref,n);notice(t,notices,n,n.userId,STATUS.cancelled,n.cancelReason);notice(t,notices,n,'admin','انتهت مهلة الموافقة',n.cancelReason);
    }}
    return {scanned:s.size};
  });
}
async function authorizeUpload(uid){const s=await readStaff(uid);demand(['products','categories','offers','settings'].some(p=>canAct(s,p,'create')||canAct(s,p,'edit')),'لا تملك صلاحية رفع الصور','permission-denied')}
return {api,expireOrders,authorizeUpload};
}
