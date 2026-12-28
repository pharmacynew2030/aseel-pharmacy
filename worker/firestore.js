// Small Firestore REST adapter for the shared business service. No Admin SDK in the Worker.
const TRANSFORM=Symbol('increment');
export const increment=n=>({[TRANSFORM]:n});
function value(x){
 if(x===null)return {nullValue:null};
 if(typeof x==='boolean')return {booleanValue:x};
 if(typeof x==='number'){if(!Number.isFinite(x))throw Error('Invalid numeric value');return Number.isSafeInteger(x)?{integerValue:String(x)}:{doubleValue:x}}
 if(typeof x==='string')return {stringValue:x};
 if(Array.isArray(x))return {arrayValue:{values:x.map(value)}};
 if(x&&typeof x==='object')return {mapValue:{fields:fields(x)}};
 throw Error('Unsupported Firestore value');
}
function fields(o){return Object.fromEntries(Object.entries(o).map(([k,v])=>[k,value(v)]))}
function decode(v){if('nullValue'in v)return null;if('booleanValue'in v)return v.booleanValue;if('integerValue'in v)return Number(v.integerValue);if('doubleValue'in v)return Number(v.doubleValue);if('stringValue'in v)return v.stringValue;if('timestampValue'in v)return v.timestampValue;if('arrayValue'in v)return (v.arrayValue.values||[]).map(decode);if('mapValue'in v)return unpack(v.mapValue.fields);throw Error('Unsupported Firestore data')}
function unpack(f){return Object.fromEntries(Object.entries(f||{}).map(([k,v])=>[k,decode(v)]))}
const fieldPath=k=>k.split('.').map(p=>/^[A-Za-z_][A-Za-z0-9_]*$/.test(p)?p:'`'+p.replace(/[`\\]/g,'\\$&')+'`').join('.');
export function firestore({project,accessToken,base='https://firestore.googleapis.com/v1',fetcher=fetch}){
 const root='projects/'+project+'/databases/(default)/documents';
 const url=base+'/'+root;
 async function request(suffix,payload){
  const token=await accessToken();
  const res=await fetcher(url+suffix,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(payload)});
  const body=await res.text();let data;try{data=JSON.parse(body)}catch{try{data=body.trim().split(/\r?\n/).map(line=>JSON.parse(line))}catch{throw Error('Invalid Firestore response')}}
  if(!res.ok){const e=Error(data.error?.message||'Firestore request failed');e.code=data.error?.status||String(res.status);throw e}
  return data;
 }
 class Ref{
  constructor(path){this.path=path;this.id=path.split('/').at(-1);this.name=root+'/'+path}
  get(){return getAll([this]).then(r=>r[0])}
  create(x){return request(':commit',{writes:[write('create',this,x)]})}
  set(x,opts){return request(':commit',{writes:[write('set',this,x,opts)]})}
  update(x){return request(':commit',{writes:[write('update',this,x)]})}
 }
 class Query{
  constructor(collection,filters=[],max){this.collection=collection;this.filters=filters;this.max=max}
  doc(id=crypto.randomUUID().replace(/-/g,'')){if(typeof id!=='string'||id.includes('/')||!id)throw Error('Invalid document ID');return new Ref(this.collection+'/'+id)}
  where(field,op,v){const ops={'==':'EQUAL','<=':'LESS_THAN_OR_EQUAL','<':'LESS_THAN','>=':'GREATER_THAN_OR_EQUAL','>':'GREATER_THAN'};if(!ops[op])throw Error('Unsupported filter');return new Query(this.collection,[...this.filters,{fieldFilter:{field:{fieldPath:field},op:ops[op],value:value(v)}}],this.max)}
  limit(n){return new Query(this.collection,this.filters,n)}
  get(){return query(this)}
 }
 function snapshot(name,doc){const ref=new Ref(name.slice(root.length+1)),data=doc?unpack(doc.fields):undefined;return {id:ref.id,ref,exists:!!doc,data:()=>data}}
 async function getAll(refs,transaction){
  if(!refs.length)return [];
  const rows=await request(':batchGet',{documents:[...new Set(refs.map(r=>r.name))],...(transaction?{transaction}:{})});
  const result=new Map(rows.filter(r=>r.found||r.missing).map(r=>[r.found?.name||r.missing,snapshot(r.found?.name||r.missing,r.found)]));
  return refs.map(r=>{if(!result.has(r.name))throw Error('Missing batchGet response');return result.get(r.name)});
 }
 async function query(q,transaction){
  const structuredQuery={from:[{collectionId:q.collection}],...(q.filters.length?{where:q.filters.length===1?q.filters[0]:{compositeFilter:{op:'AND',filters:q.filters}}}:{}),...(q.max?{limit:q.max}:{})};
  const rows=await request(':runQuery',{structuredQuery,...(transaction?{transaction}:{})});
  const docs=rows.filter(r=>r.document).map(r=>snapshot(r.document.name,r.document));return {docs,size:docs.length,empty:docs.length===0};
 }
 function write(kind,ref,object,opts){
  if(kind==='delete')return {delete:ref.name};
  const regular={},transforms=[];
  for(const [k,v] of Object.entries(object)){if(v&&v[TRANSFORM]!==undefined)transforms.push({fieldPath:fieldPath(k),increment:value(v[TRANSFORM])});else regular[k]=v}
  const w={update:{name:ref.name,fields:fields(regular)}};
  if(kind==='create')w.currentDocument={exists:false};
  if(kind==='update')w.currentDocument={exists:true};
  if(kind==='update'||opts?.merge)w.updateMask={fieldPaths:Object.keys(regular).map(fieldPath)};
  if(transforms.length)w.updateTransforms=transforms;
  return w;
 }
 async function runTransaction(fn){
  for(let attempt=0;attempt<3;attempt++){
   const {transaction}=await request(':beginTransaction',{options:{readWrite:{}}});
   const writes=[];
   const t={get:r=>r instanceof Ref?getAll([r],transaction).then(a=>a[0]):query(r,transaction),getAll:(...r)=>getAll(r,transaction)};
   for(const kind of ['create','update','set','delete'])t[kind]=(r,v,o)=>{writes.push(write(kind,r,v,o));return t};
   try{const result=await fn(t);await request(':commit',{transaction,writes});return result}
   catch(e){try{await request(':rollback',{transaction})}catch{}if(e.code!=='ABORTED'||attempt===2)throw e}
  }
 }
 return {collection:n=>new Query(n),runTransaction};
}
