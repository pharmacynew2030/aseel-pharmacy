export const STATUS={review:'قيد المراجعة',amend:'بانتظار موافقة العميل',approved:'وافق العميل على التعديل',accepted:'تم استلام الطلب من قبل المتجر',delivery:'خرج للتوصيل',delivered:'تم التسليم',cancelled:'تم الإلغاء'};
export const REASON='تم تعديل الطلب من قبل الصيدلية لعدم توفر المنتج أو الكمية المطلوبة';
export const OUTSIDE='هذا الموقع خارج نطاق توصيل الصيدلية';
export const TIMEOUT='تم إلغاء الطلب لتجاوز الوقت المسموح به للموافقة على التعديلات';
export const id=()=>globalThis.crypto?.randomUUID?.()??Math.random().toString(36).slice(2)+Date.now();
const currencyFormatters={ar:new Intl.NumberFormat('ar-SA',{style:'currency',currency:'SAR',maximumFractionDigits:2}),en:new Intl.NumberFormat('en-SA',{style:'currency',currency:'SAR',maximumFractionDigits:2})};
export const money=n=>currencyFormatters[globalThis.document?.documentElement.lang==='en'?'en':'ar'].format(n/100);
export const validQuantity=q=>Number.isInteger(q)&&q>0&&q<=999;
export const productAvailable=p=>!!p&&p.visible!==false&&p.outOfStock!==true;
export const OUT_OF_STOCK='بعض المنتجات نفدت كميتها. راجع السلة.';
export function distanceKm(a,b){const r=x=>Math.PI*x/180;const dlat=r(b.lat-a.lat),dlon=r(b.lng-a.lng);const s=Math.sin(dlat/2)**2+Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(dlon/2)**2;return 6371*2*Math.atan2(Math.sqrt(Math.min(s,1)),Math.sqrt(Math.max(0,1-s)));}
export function inRange(address,settings){return settings.deliveryReady!==false&&!!address&&Number.isFinite(address.lat)&&Number.isFinite(address.lng)&&Math.abs(address.lat)<=90&&Math.abs(address.lng)<=180&&distanceKm(settings.branch,address)<=settings.radiusKm;}
export function childrenOf(categories,parent){return categories.filter(c=>c.parent===parent).sort((a,b)=>(a.sort??0)-(b.sort??0));}
export function descendantIds(categories,root){let seen=new Set();function visit(x){if(seen.has(x))return;seen.add(x);childrenOf(categories,x).forEach(c=>visit(c.id))} visit(root);return seen;}
export function active(rule,now=Date.now()){return rule.enabled!==false&&(!rule.start||Date.parse(rule.start)<=now)&&(!rule.end||now<=Date.parse(rule.end));}
export function matches(rule,p,categories){return ((!rule.products?.length&&!rule.categories?.length)||rule.products?.includes(p.id)||rule.categories?.some(c=>descendantIds(categories,c).has(p.category))); }
export function discount(rule,base){return Math.min(base,Math.max(0,rule.type==='fixed'?Math.round(rule.value):Math.round(base*rule.value/100)));}
export function calculate(cart,data,user=null,selected=null,now=Date.now(),reserved=null){
 const lines=cart.flatMap(row=>{const p=data.products.find(x=>x.id===row.id&&productAvailable(x));if(!p||!validQuantity(row.qty))return [];let subtotal=p.price*row.qty;let offerDiscount=Math.max(0,...data.offers.filter(o=>active(o,now)&&matches(o,p,data.categories)).map(o=>discount(o,subtotal)));return [{id:p.id,name:p.name,en:p.en||'',price:p.price,qty:row.qty,subtotal,offerDiscount,net:subtotal-offerDiscount,asset:p.asset??null,image:p.image??null}]});
 const subtotal=lines.reduce((a,b)=>a+b.subtotal,0),offerDiscount=lines.reduce((a,b)=>a+b.offerDiscount,0),net=subtotal-offerDiscount;
 const visibleCoupons=data.coupons.filter(c=>active(c,now)&&(!c.phone||!!user?.id&&c.customerId===user.id));
 const applicable=visibleCoupons.filter(c=>(reserved===null||c.id===reserved)&&(!c.maxUses||(c.usedCount||0)-(reserved===c.id?1:0)<c.maxUses)&&(!c.maxPerCustomer||(user?.couponUses?.[c.id]||0)-(reserved===c.id?1:0)<c.maxPerCustomer)&&net>=c.min&&lines.some(l=>matches(c,data.products.find(p=>p.id===l.id),data.categories))).map(c=>({...c,amount:discount(c,lines.filter(l=>matches(c,data.products.find(p=>p.id===l.id),data.categories)).reduce((a,b)=>a+b.net,0))})).filter(c=>c.amount>0).sort((a,b)=>b.amount-a.amount||a.id.localeCompare(b.id));
 const coupon=applicable.find(c=>c.id===selected)||applicable[0]||null;
 const shipping=lines.length&&net<data.settings.freeThreshold?data.settings.deliveryFee:0;
 return {lines,subtotal,offerDiscount,net,visibleCoupons,applicable,coupon,couponDiscount:coupon?.amount||0,shipping,total:net-(coupon?.amount||0)+shipping,remaining:shipping>0?Math.max(0,data.settings.freeThreshold-net):0};
}
export function addItem(cart,productId,qty){if(!validQuantity(qty))throw Error('كمية غير صالحة');const old=cart.find(x=>x.id===productId);if(old){const n=old.qty+qty;if(!validQuantity(n))throw Error('الكمية كبيرة');return cart.map(x=>x.id===productId?{...x,qty:n}:x);}return [...cart,{id:productId,qty}];}
export function createOrder({cart,user,address,payment,data,selected,now=Date.now()}){
 if(!user)throw Error('سجّل الدخول أولاً');if(!inRange(address,data.settings))throw Error(OUTSIDE);if(!data.settings.payments.some(p=>p.id===payment&&p.enabled))throw Error('طريقة دفع غير متاحة');if(cart.some(row=>data.products.some(p=>p.id===row.id&&p.outOfStock===true)))throw Error(OUT_OF_STOCK);const bill=calculate(cart,data,user,selected,now);if(!bill.lines.length||bill.lines.length!==cart.length)throw Error('راجع المنتجات في السلة');
 return {id:id(),number:String(100001+data.orders.length),userId:user.id,customer:{name:user.name,phone:user.phone},address:{...address},payment,status:'review',created:now,lines:bill.lines,bill,history:[{status:'review',at:now}],original:null,revision:null};
}
const move=(o,status,now,extra={})=>({...o,...extra,status,history:[...o.history,{status,at:now}]});
export function amendOrder(o,cart,data,note='',now=Date.now()){
 if(!['review','approved'].includes(o.status))throw Error('لا يمكن تعديل الطلب في هذه الحالة');const bill=calculate(cart,data,{...o.customer,id:o.userId},o.bill.coupon?.id,now,o.bill.coupon?.id||'');if(!bill.lines.length||bill.lines.length!==cart.length)throw Error('احذف الطلب عبر الإلغاء مع السبب عند عدم توفر كل الأصناف');
 return move(o,'amend',now,{original:{lines:o.lines,bill:o.bill},revision:{lines:bill.lines,bill,note,reason:REASON,expiresAt:now+300000}});
}
export function expire(o,now=Date.now()){return o.status==='amend'&&now>=o.revision.expiresAt?move(o,'cancelled',now,{cancelReason:TIMEOUT}):o;}
export function respond(o,accept,now=Date.now()){if(o.status!=='amend')throw Error('لا يوجد تعديل بانتظار العميل');if(now>=o.revision.expiresAt)return expire(o,now);return accept?move(o,'approved',now,{lines:o.revision.lines,bill:o.revision.bill}):move(o,'cancelled',now,{cancelReason:'رفض العميل تعديل الطلب'});}
export function adminTransition(o,next,reason='',now=Date.now()){const allowed={review:['accepted','cancelled'],approved:['accepted','cancelled'],amend:['cancelled'],accepted:['delivery','cancelled'],delivery:['delivered','cancelled']};if(!allowed[o.status]?.includes(next))throw Error('تغيير حالة غير مسموح');if(next==='cancelled'&&!reason.trim())throw Error('سبب الإلغاء مطلوب');return move(o,next,now,next==='cancelled'?{cancelReason:reason.trim()}:{});}
export const blankReviewItems=lines=>lines.map(l=>({id:l.id,stars:0,comment:''}));
export const reviewSelectionsReady=(service,items,lines)=>Number.isInteger(service)&&service>=1&&service<=5&&items.length===lines.length&&new Set(items.map(r=>r.id)).size===items.length&&items.every(r=>Number.isInteger(r.stars)&&r.stars>=1&&r.stars<=5&&lines.some(l=>l.id===r.id));
export function reviewOrder(o,service,items,comment='',now=Date.now()){const score=x=>Number.isInteger(x)&&x>=1&&x<=5;if(o.status!=='delivered'||o.review)throw Error('التقييم للطلبات المسلمة فقط ومرة واحدة');if(!score(service)||items.length!==o.lines.length||new Set(items.map(x=>x.id)).size!==items.length||items.some(x=>!score(x.stars)||!o.lines.some(l=>l.id===x.id)))throw Error('راجع التقييمات');return {...o,review:{service,comment,items,at:now}};}
export function productRatings(data,productId){const reviews=data.ratings?data.ratings.filter(r=>r.productId===productId):data.orders.flatMap(o=>o.review?.items.filter(x=>x.id===productId).map(x=>({...x,name:o.customer.name,at:o.review.at}))||[]);const product=data.products.find(p=>p.id===productId);return {reviews,count:product?.ratingCount??reviews.length,avg:product?.ratingCount?product.ratingSum/product.ratingCount:reviews.length?reviews.reduce((a,b)=>a+b.stars,0)/reviews.length:0};}
