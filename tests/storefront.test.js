import test from 'node:test';
import assert from 'node:assert/strict';
import {loadStorefront,cachedStorefront,evictStorefront} from '../worker/storefront.js';

function fixture({demo=false}={}){
 const calls=[];
 const tables={
  settings:{main:{name:'Aseel',nameEn:'Aseel',demoMode:demo,phone:'+966500000000',internalSecret:'never'}},
  catalogMeta:{main:{version:14}},
  categories:{c:{name:'C',en:'C',parent:null},d:{name:'Demo',parent:null,demo:true}},
  offers:{o:{enabled:true,name:'Offer',type:'percent',value:10,start:'',end:'',products:[]}},
  banners:{b:{enabled:true,title:'Offer',offerId:'o',image:'https://res.cloudinary.com/mock/image/upload/one.webp'}},
  products:Object.fromEntries([
   ...Array.from({length:4000},(_,i)=>['p'+String(i).padStart(5,'0'),{visible:true,outOfStock:i===0,name:'Product '+i,price:1000,category:'c',image:'',barcode:'not needed',description:'not needed',privateNote:'never'}]),
   ...Array.from({length:6},(_,i)=>['aseel-test-'+i,{visible:true,demo:true,category:'aseel-test-category',name:'Demo '+i,price:1000}]),
   ['000-draft',{visible:false,name:'hidden',privateNote:'never'}]
  ])
 };
 const doc=(id,v)=>({id,exists:!!v,data:()=>v});
 const collection=(name,filters=[],limit=null)=>({
  doc:id=>({get:async()=>{calls.push({name,doc:id});return doc(id,tables[name]?.[id])}}),
  where:(key,op,value)=>{assert.equal(op,'==');return collection(name,[...filters,[key,value]],limit)},
  limit:n=>collection(name,filters,n),
  get:async()=>{calls.push({name,filters,limit});let matches=Object.entries(tables[name]||{}).sort(([a],[b])=>a.localeCompare(b)).filter(([,v])=>filters.every(([k,w])=>v[k]===w));return {docs:matches.slice(0,limit??matches.length).map(([id,v])=>doc(id,v))}}
 });
 return {db:{collection},calls};
}
test('public homepage with 4000 products reads a bounded page; no private records or product detail fields',async()=>{
 const {db,calls}=fixture(),v=await loadStorefront(db,1700000000000);
 assert.equal(v.products.length,6);assert(v.products.every(p=>!p.demo&&p.visible));assert.equal(v.products[0].outOfStock,true);assert.equal(v.products[1].outOfStock,false);
 assert(!JSON.stringify(v).includes('privateNote'));assert(!JSON.stringify(v).includes('internalSecret'));assert(!JSON.stringify(v).includes('barcode'));
 assert.equal(v.catalogVersion,14);assert.equal(v.firstImage,'https://res.cloudinary.com/mock/image/upload/one.webp');
 assert.deepEqual(calls.filter(c=>c.name==='products').map(c=>c.limit),[12]);
 assert(calls.every(c=>!['customers','staff','orders','notifications','coupons'].includes(c.name)));
});
test('demo home isolated, with explicit bounded query and without live offer banner',async()=>{
 const {db,calls}=fixture({demo:true}),v=await loadStorefront(db);
 assert.equal(v.products.length,6);assert(v.products.every(p=>p.demo));assert.equal(v.firstImage,'');
 assert.deepEqual(calls.filter(c=>c.name==='products').map(c=>c.limit),[12,6]);
});
test('edge cache shares public response and invalidates after edits',async()=>{
 const records=new Map(),cache={match:async k=>records.get(k.url)?.clone(),put:async(k,v)=>records.set(k.url,v.clone()),delete:async k=>records.delete(k.url)};
 const origin='https://example.invalid';let loads=0;
 const load=async()=>({schema:1,version:++loads});
 const first=await cachedStorefront({origin,cache,load});assert.equal(first.hit,false);assert.equal((await first.response.json()).version,1);
 const second=await cachedStorefront({origin,cache,load});assert.equal(second.hit,true);assert.equal((await second.response.json()).version,1);assert.equal(loads,1);
 await evictStorefront(cache,origin);assert.equal((await (await cachedStorefront({origin,cache,load})).response.json()).version,2);
});
