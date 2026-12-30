import {normalizeSearch} from './catalog-keys.js';

export const PHOTO_BATCH_SCHEMA='aseel-photo-batch-v1';
const str=(value,max)=>typeof value==='string'&&value.trim()&&value.length<=max;
const fail=(message)=>{throw Error(message)};
export function categoryPath(categories,id){
 const byId=new Map(categories.map(c=>[c.id,c])),names=[],seen=new Set();
 let c=byId.get(id);
 while(c){if(seen.has(c.id))return [];seen.add(c.id);names.unshift(c.name);if(!c.parent)return names;c=byId.get(c.parent)}
 return [];
}
export function readPhotoBatch(batch,categories){
 if(batch?.schema!==PHOTO_BATCH_SCHEMA||!Array.isArray(batch.products)||!batch.products.length||batch.products.length>250)fail('ملف دفعة غير صالح؛ الحد الأقصى 250 منتجاً');
 const ids=new Set(),ar=new Set(),en=new Set(),photos=new Set();
 return batch.products.map((p,i)=>{
  const row=i+1,invalid=()=>fail('راجع بيانات وصورة الصنف رقم '+row);
  if(!p||!/^aseel-stock-[a-f0-9]{24}$/.test(p.id)||!str(p.name,200)||!str(p.en,200)||!Number.isSafeInteger(p.price)||p.price<1||typeof p.brand!=='string'||p.brand.length>100||typeof p.category!=='string')invalid();
  const path=categoryPath(categories,p.category);
  if(!path.length||!Array.isArray(p.category_path)||JSON.stringify(path)!==JSON.stringify(p.category_path))fail('القسم غير مطابق للصنف: '+p.name);
  if(categories.some(c=>c.parent===p.category))fail('اختر القسم الفرعي الأخير للصنف: '+p.name);
  const a=normalizeSearch(p.name),e=normalizeSearch(p.en);
  if(!a||!e||ids.has(p.id)||ar.has(a)||en.has(e))fail('صنف متكرر في الدفعة: '+p.name);
  ids.add(p.id);ar.add(a);en.add(e);
  if(typeof p.image_webp!=='string'||p.image_webp.length>90000||p.image_webp.length<28||!/^[A-Za-z0-9+/]+={0,2}$/.test(p.image_webp))invalid();
  let raw;try{raw=atob(p.image_webp)}catch{invalid()}
  if(raw.length>61440||raw.slice(0,4)!=='RIFF'||raw.slice(8,12)!=='WEBP'||photos.has(p.image_webp))invalid();
  photos.add(p.image_webp);
  const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
  return {product:{id:p.id,name:p.name.trim(),en:p.en.trim(),price:p.price,category:p.category,brand:p.brand.trim(),barcode:'',description:'',descriptionEn:'',images:[],visible:true,asset:null},path,bytes,preview:'data:image/webp;base64,'+p.image_webp};
 });
}
export function sameImportedProduct(existing,product){
 return existing?.id===product.id&&existing.name===product.name&&existing.en===product.en&&existing.price===product.price&&existing.category===product.category&&existing.brand===product.brand&&existing.visible===true&&typeof existing.image==='string'&&existing.image.startsWith('https://res.cloudinary.com/');
}
