import {active} from '../functions/domain.js';
import {bannerSlides} from '../functions/banner-slides.js';
import {testCategory} from '../functions/demo-mode.js';

export const HOME_SIZE=6,HOME_TTL_SECONDS=30;
const select=(row,fields)=>Object.fromEntries(fields.filter(k=>row[k]!==undefined).map(k=>[k,row[k]]));
const rows=(s,fields)=>s.docs.map(d=>({id:d.id,...select(d.data(),fields)})).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
const SETTINGS=['mapProvider','deliveryHours','name','nameEn','logo','phone','branch','deliveryReady','radiusKm','deliveryFee','freeThreshold','vipOrders','payments','homeLayout','demoMode'];
const CATEGORY=['name','en','parent','image','asset','sort','demo','created','at'];
const OFFER=['name','nameEn','type','value','enabled','categories','products','start','end','demo','created','at'];
const BANNER=['title','titleEn','subtitle','subtitleEn','enabled','offerId','image','images','asset','created','at'];
const PRODUCT=['name','en','price','category','visible','outOfStock','image','asset','demo'];
const byDate=(a,b)=>(b.created||b.at||0)-(a.created||a.at||0)||a.id.localeCompare(b.id);

// Read-only, public fields only. The first screen never reads the whole product collection.
export async function loadStorefront(db,now=Date.now()){
 const [settingsDoc,catalogDoc,cats,offers,banners,normal]=await Promise.all([
  db.collection('settings').doc('main').get(),db.collection('catalogMeta').doc('main').get(),
  db.collection('categories').get(),db.collection('offers').get(),db.collection('banners').get(),
  // At most 6 demo products may share the visible collection; get up to 12 and omit them.
  db.collection('products').where('visible','==',true).limit(HOME_SIZE*2).get()
 ]);
 if(!settingsDoc.exists)throw Error('Storefront settings unavailable');
 const settings=select(settingsDoc.data(),SETTINGS),demo=settings.demoMode===true;
 const categories=rows(cats,CATEGORY).sort(byDate);
 const publicOffers=rows(offers,OFFER).sort(byDate),publicBanners=rows(banners,BANNER).sort(byDate);
 const source=demo?await db.collection('products').where('visible','==',true).where('category','==',testCategory).limit(HOME_SIZE).get():normal;
 const products=rows(source,PRODUCT).filter(p=>p.visible===true&&!!p.demo===demo).slice(0,HOME_SIZE);
 const eligible=demo||settings.homeLayout?.find(x=>x.id==='banner')?.enabled===false?[]:
  publicBanners.filter(b=>b.enabled&&publicOffers.some(o=>o.id===b.offerId&&!o.demo&&active(o,now)));
 return {schema:1,generatedAt:now,settings,categories,offers:publicOffers,banners:publicBanners,
  catalogVersion:catalogDoc.exists?catalogDoc.data().version??0:0,demo,products,firstImage:bannerSlides(eligible)[0]?.image||''};
}

const pending=new Map();
export const storefrontCacheKey=origin=>new Request(origin+'/storefront');
export async function cachedStorefront({origin,cache,load,ctx}){
 const key=storefrontCacheKey(origin);
 if(cache){try{const hit=await cache.match(key);if(hit)return {response:hit,hit:true}}catch{}}
 if(!pending.has(origin))pending.set(origin,(async()=>{
  const value=await load();
  const r=Response.json(value,{headers:{'Cache-Control':'public, max-age='+HOME_TTL_SECONDS,'X-Content-Type-Options':'nosniff'}});
  if(cache){try{const work=cache.put(key,r.clone()).catch(()=>{});if(ctx?.waitUntil)ctx.waitUntil(work);else await work}catch{}}
  return r;
 })().finally(()=>pending.delete(origin)));
 return {response:(await pending.get(origin)).clone(),hit:false};
}
export async function evictStorefront(cache,origin){if(cache)try{await cache.delete(storefrontCacheKey(origin))}catch{}}
