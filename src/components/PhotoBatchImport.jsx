import React,{useRef,useState} from 'react';
import {collection,query,where,documentId,getDocsFromServer} from 'firebase/firestore';
import {db,call,uploadPhoto} from '../firebase';
import {tr,language} from '../i18n';
import {Button,Modal} from './shared';
import {money} from '../domain';
import {readPhotoBatch,sameImportedProduct} from '../../functions/photo-batch';
import {normalizeSearch} from '../catalog-keys';

const chunk=(xs,n)=>Array.from({length:Math.ceil(xs.length/n)},(_,i)=>xs.slice(i*n,i*n+n));
async function findExisting(rows){
 const found=new Map(),products=collection(db,'products');
 // Compare exact bilingual names and deterministic IDs, including drafts.
 for(const [field,values] of [[documentId(),rows.map(r=>r.product.id)],['name',rows.map(r=>r.product.name)],['en',rows.map(r=>r.product.en)]])
  for(const part of chunk([...new Set(values)],25)){
   const snap=await getDocsFromServer(query(products,where(field,'in',part)));
   for(const d of snap.docs)found.set(d.id,{...d.data(),id:d.id});
  }
 return [...found.values()];
}
export default function PhotoBatchImport({categories,onClose,onDone}){
 const [rows,setRows]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[progress,setProgress]=useState(''),[saved,setSaved]=useState(0),[complete,setComplete]=useState(false);
 const uploaded=useRef(new Map());
 async function choose(file){
  setBusy(true);setRows([]);setError('');setProgress('');setSaved(0);setComplete(false);uploaded.current.clear();
  try{
   if(!file||file.size>25*1024*1024)throw Error('اختر ملف دفعة أصغر من 25 ميجابايت');
   const parsed=readPhotoBatch(JSON.parse(await file.text()),categories);
   for(const row of parsed){
    const bm=await createImageBitmap(new Blob([row.bytes],{type:'image/webp'}));
    try{if(bm.width!==512||bm.height!==512)throw Error('راجع أبعاد صورة: '+row.product.name)}finally{bm.close()}
   }
   setRows(parsed)
  }catch(e){setError(e.message)}finally{setBusy(false)}
 }
 async function save(){
  setBusy(true);setError('');setSaved(0);setProgress('مراجعة المنتجات الموجودة');
  try{
   const existing=await findExisting(rows),done=new Set();
   const existingById=new Map(existing.map(p=>[p.id,p]));
   const byName=new Map(),byEn=new Map();
   for(const p of existing){const a=normalizeSearch(p.name),e=normalizeSearch(p.en);byName.set(a,[...(byName.get(a)||[]),p]);byEn.set(e,[...(byEn.get(e)||[]),p])}
   for(const {product:p} of rows){
    const old=existingById.get(p.id);
    if(old){if(!sameImportedProduct(old,p))throw Error('معرف موجود ببيانات مختلفة: '+p.name);done.add(p.id)}
    const matches=[...(byName.get(normalizeSearch(p.name))||[]),...(byEn.get(normalizeSearch(p.en))||[])];
    if(matches.some(x=>x.id!==p.id))throw Error('يوجد صنف مشابه بالفعل؛ راجعه قبل الاستيراد: '+p.name);
   }
   setSaved(done.size);
   const remaining=rows.filter(r=>!done.has(r.product.id));
   for(const group of chunk(remaining,15)){
    // Three simultaneous compressed uploads; keep successful URLs on retry.
    for(const part of chunk(group,3)){
     setProgress('رفع الصور '+(done.size+group.indexOf(part[0])+1)+' / '+rows.length);
     const results=await Promise.allSettled(part.map(async row=>{
      const id=row.product.id;if(uploaded.current.has(id))return;
      const url=await uploadPhoto(new Blob([row.bytes],{type:'image/webp'}));uploaded.current.set(id,url);
     }));
     const failure=results.find(x=>x.status==='rejected');if(failure)throw failure.reason;
    }
    setProgress('حفظ المنتجات والتحقق منها');
    await call('catalogChanges',{changes:group.map(({product:p})=>({collection:'products',id:p.id,value:{...p,image:uploaded.current.get(p.id)}}))});
    const found=await getDocsFromServer(query(collection(db,'products'),where(documentId(),'in',group.map(r=>r.product.id))));
    const map=new Map(found.docs.map(d=>[d.id,{...d.data(),id:d.id}]));
    for(const {product:p} of group){
     if(!sameImportedProduct(map.get(p.id),p)||map.get(p.id).image!==uploaded.current.get(p.id))throw Error('تعذر التحقق من حفظ: '+p.name);
     done.add(p.id);
    }
    setSaved(done.size);
   }
   setProgress('اكتمل رفع المنتجات والتحقق منها');setComplete(true);
  }catch(e){setError(e.message);setProgress('يمكن إعادة المحاولة بدون تكرار الأصناف المحفوظة')}finally{setBusy(false)}
 }
 const en=language()==='en';
 return <Modal title={tr('استيراد دفعة بالصور')} onClose={busy?()=>{}:onClose}>
  <p>{tr('اختر ملف الدفعة المعتمدة؛ تتم مراجعة الاسم والسعر والقسم والصورة قبل النشر، دون تعديل المنتجات الموجودة.')}</p>
  <label>{tr('ملف الدفعة المصورة (JSON)')}<input type="file" accept=".json,application/json" disabled={busy} onChange={e=>choose(e.target.files[0])}/></label>
  {rows.length>0&&<><p><strong>{rows.length}</strong> {tr('صنف جاهز للمراجعة')} · <strong>{saved}/{rows.length}</strong> {tr('منتج منشور ومتحقق منه')}</p>
  <div className="table-scroll" style={{maxHeight:420,overflow:'auto'}}><table><thead><tr><th>{tr('الصورة')}</th><th>{tr('المنتج')}</th><th>{tr('القسم')}</th><th>{tr('السعر')}</th></tr></thead><tbody>{rows.map(({product:p,path,preview})=><tr key={p.id}><td><img src={preview} alt={p.name} width="62" height="62" loading="lazy" style={{objectFit:'contain',background:'#fff',borderRadius:8}}/></td><td>{en?p.en:p.name}</td><td><small>{path.join(' / ')}</small></td><td>{money(p.price)}</td></tr>)}</tbody></table></div>
  {complete?<Button onClick={()=>onDone(saved)}>{tr('عرض المنتجات المنشورة')}</Button>:<Button disabled={busy} onClick={save}>{tr('رفع الصور ونشر المنتجات')}</Button>}</>}
  {progress&&<p role="status">{tr(progress)}</p>}
  {error&&<p role="alert" className="error-line">{tr(error)}</p>}
 </Modal>
}
