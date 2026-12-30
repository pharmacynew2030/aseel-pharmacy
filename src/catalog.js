import {useEffect,useMemo,useRef,useState} from 'react';
import {catalogPending,createPageGate} from './catalog-state.js';
import {collection,query,where,orderBy,documentId,startAfter,limit,getDocs, onSnapshot} from 'firebase/firestore';
import {db,configured,config} from './firebase';
import {normalizeSearch} from './catalog-keys';
import {descendantIds} from './domain';
export const PAGE_SIZE=24;
const chunks=(values,n=30)=>Array.from({length:Math.ceil(values.length/n)},(_,i)=>values.slice(i*n,i*n+n));
const distinct=values=>[...new Set(values)].sort();
const compare=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
const CACHE='aseel-public-catalog-v3:'+config.firebase?.projectId,TTL=5*60*1000,MAX=60;
const memory=new Map(),inflight=new Map();
function readCache(key){
 try{const record=memory.get(key)||JSON.parse(localStorage.getItem(CACHE)||'{}')[key];if(record&&Date.now()-record.at<TTL)return record.value}catch{}
}
function saveCache(key,value){
 const record={at:Date.now(),value};memory.set(key,record);while(memory.size>MAX)memory.delete(memory.keys().next().value);
 try{const old=JSON.parse(localStorage.getItem(CACHE)||'{}');old[key]=record;const rows=Object.entries(old).filter(([,v])=>Date.now()-v.at<TTL).sort((a,b)=>b[1].at-a[1].at).slice(0,MAX);localStorage.setItem(CACHE,JSON.stringify(Object.fromEntries(rows)))}catch{}
}
const publicRow=d=>{const {searchKeys,...data}=d.data();return {...data,id:d.id}};
export function catalogSpec(route,categories,offers,search){
 const base={visible:true,size:PAGE_SIZE};
 if(route==='home')return {...base,size:6};
 if(route==='search')return {...base,search:normalizeSearch(search).slice(0,40)};
 if(route.startsWith('category/')&&route!=='category/all')return {...base,categories:distinct([...descendantIds(categories,route.split('/')[1])])};
 if(route.startsWith('offer/')){
  const offer=offers.find(o=>o.id===route.split('/')[1]);
  if(!offer)return {...base,empty:true};
  if(!offer.categories?.length&&!offer.products?.length)return base;
  return {...base,categories:distinct((offer.categories||[]).flatMap(c=>[...descendantIds(categories,c)])),ids:distinct(offer.products||[])};
 }
 if(route==='categories'||route==='category/all')return base;
 return null;
}
function groups(spec){
 if(spec.empty)return [];
 if(spec.categories||spec.ids)return chunks(spec.categories||[]).map(v=>where('category','in',v));
 return [null];
}
async function cached(key,loader,cache){
 if(cache){const prior=readCache(key);if(prior)return prior;if(inflight.has(key))return inflight.get(key)}
 const promise=loader().then(value=>{if(cache)saveCache(key,value);return value}).finally(()=>inflight.delete(key));
 if(cache)inflight.set(key,promise);
 return promise;
}
export async function fetchCatalogPage(spec,after,version){
 if(!configured||!spec)return {rows:[],more:false,cursor:null};
 const size=spec.size||PAGE_SIZE,key=JSON.stringify([version,spec,after]),isPublic=spec.visible===true&&version!==null;
 return cached(key,async()=>{
  const run=(g,cursor=after)=>getDocs(query(collection(db,'products'),...(spec.drafts?[where('visible','==',false)]:spec.visible?[where('visible','==',true)]:[]),...(spec.search?[where('searchKeys','array-contains',spec.search)]:[]),...(g?[g]:[]),orderBy(documentId()),...(cursor?[startAfter(cursor)]:[]),limit(size)));
  const sets=await Promise.all(groups(spec).map(g=>run(g)));
  // Explicit offer IDs are ordered locally; query just enough IDs for one page.
  // Use the indexed id field rather than documentId IN, because Firestore rules
  // may reject an entire documentId-IN query when any candidate is hidden.
  const explicit=distinct(spec.ids||[]).filter(id=>!after||id>after);let at=0,explicitRows=[];
  while(at<explicit.length&&explicitRows.length<size){
   const batch=explicit.slice(at,at+size-explicitRows.length);at+=batch.length;
   const snap=await run(where('id','in',batch),null);explicitRows.push(...snap.docs.map(publicRow));
  }
  const all=[...new Map([...sets.flatMap(s=>s.docs.map(publicRow)),...explicitRows].map(p=>[p.id,p])).values()].sort(compare);
  const rows=all.slice(0,size);return {rows,more:all.length>size||sets.some(s=>s.size===size)||at<explicit.length,cursor:rows.at(-1)?.id||after};

 },isPublic);
}
export async function fetchProductsByIds(ids,version,visible=true){
 if(!configured||!ids.length)return [];
 const sorted=distinct(ids),key=JSON.stringify([version,'ids',visible,sorted]);
 return cached(key,async()=>{
  const snapshots=await Promise.all(chunks(sorted).map(c=>getDocs(query(collection(db,'products'),...(visible?[where('visible','==',true)]:[]),where('id','in',c)))));
  return snapshots.flatMap(s=>s.docs.map(publicRow));
 },visible&&version!==null);
}
const idle={rows:[],more:false,cursor:null,busy:false,error:'',key:''};
export function useCatalogPage(spec,version){
 const key=JSON.stringify([spec,version]),[state,setState]=useState(idle),[retry,setRetry]=useState(0);
 const gateRef=useRef(null);if(!gateRef.current)gateRef.current=createPageGate();
 const gate=gateRef.current;
 useEffect(()=>{
  let alive=true;gate.reset();setState({...idle,key,busy:catalogPending(spec,configured)});
  if(spec&&version!==null)fetchCatalogPage(spec,null,version).then(value=>alive&&setState({...value,key,busy:false,error:''}),e=>alive&&setState({...idle,key,error:e.message}));
  return()=>{alive=false;gate.reset()};
 },[key,retry]);
 const loadMore=async()=>{
  if(state.busy||!state.more||state.key!==key)return;
  const token=gate.start(key);if(!token)return;
  setState(s=>({...s,busy:true,error:''}));
  try{const next=await fetchCatalogPage(spec,state.cursor,version);if(gate.owns(token))setState(s=>s.key===key?{...next,key,rows:[...new Map([...s.rows,...next.rows].map(p=>[p.id,p])).values()],busy:false,error:''}:s)}
  catch(e){if(gate.owns(token))setState(s=>s.key===key?{...s,busy:false,error:e.message}:s)}
  finally{gate.finish(token)}
 };
 return {...(state.key===key?state:{...idle,busy:catalogPending(spec,configured)}),loadMore,retry:()=>setRetry(n=>n+1)};
}
export function useProductsByIds(ids,version,visible=true){
 const list=distinct(ids),key=JSON.stringify([list,version,visible]),[state,setState]=useState({key:'',rows:[],error:''});
 useEffect(()=>{let alive=true;if(version!==null&&list.length)fetchProductsByIds(list,version,visible).then(rows=>alive&&setState({key,rows,error:''}),e=>alive&&setState({key,rows:[],error:e.message}));else setState({key,rows:[],error:''});return()=>{alive=false}},[key]);
 return state.key===key?{rows:state.rows,ready:version!==null,error:state.error}:{rows:[],ready:!list.length,error:''};
}
export function useProductReviews(productId){
 const [state,setState]=useState({id:'',rows:[],limit:24,error:''});
 const size=state.id===productId?state.limit:24;
 useEffect(()=>{if(!configured||!productId)return;return onSnapshot(query(collection(db,'ratings'),where('productId','==',productId),orderBy('at','desc'),limit(size)),s=>setState({id:productId,rows:s.docs.map(d=>d.data()),limit:size,error:''}),e=>setState({id:productId,rows:[],limit:size,error:e.message}));},[productId,size]);
 return {rows:state.id===productId?state.rows:[],more:state.id===productId&&state.rows.length>=size,error:state.id===productId?state.error:'',loadMore:()=>setState(s=>({...s,limit:size+24}))};
}
