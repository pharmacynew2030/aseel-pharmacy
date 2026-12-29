import React,{useState} from 'react';
import {ArrowDown,ArrowUp,ImagePlus,Trash2} from 'lucide-react';
import {bannerImageFields,bannerImageList,MAX_BANNER_IMAGES,BANNER_INTERVAL_MS} from '../../functions/banner-slides';
import {Photo} from './shared';
import {tr} from '../i18n';

export default function BannerImagesEditor({banner,setEdit,uploadPhoto,uploading,setUploading,say,saving}){
 const [uploadError,setUploadError]=useState('');
 const urls=bannerImageList(banner),busy=uploading||saving;
 const replace=next=>setEdit(x=>({...x,...bannerImageFields(next)}));
 const move=(i,direction)=>{
  const next=[...urls],j=i+direction;
  if(j<0||j>=next.length)return;
  [next[i],next[j]]=[next[j],next[i]];
  replace(next);
 };
 async function upload(event){
  const files=[...event.target.files];event.target.value='';
  if(busy||!files.length)return;
  if(files.length>MAX_BANNER_IMAGES-urls.length){setUploadError('الحد الأقصى 8 صور لكل بانر');return}
  setUploadError('');setUploading(true);
  try{
   for(const file of files){
    const url=await uploadPhoto(file);
    if(url)setEdit(x=>({...x,...bannerImageFields([...bannerImageList(x),url])}));
   }
  }catch(error){setUploadError(error.message||'تعذر رفع الصورة');say(error.message)}finally{setUploading(false)}
 }
 return <fieldset className="banner-image-editor" disabled={busy}>
  <legend>{tr('صور البانر')} <small>{urls.length}/{MAX_BANNER_IMAGES}</small></legend>
  <p className="muted">{tr('تتبدل الصور تلقائياً بالترتيب كل')} {BANNER_INTERVAL_MS/1000} {tr('ثوانٍ. يمكنك تغيير ترتيب الصور قبل الحفظ.')}</p>
  {urls.length>0&&<div className="banner-image-grid">{urls.map((url,i)=><div className="banner-image-preview" key={url}>
   <Photo image={url}/>
   <div className="banner-image-actions"><strong>{i+1}</strong><button type="button" className="icon" title={tr('نقل لأعلى')} aria-label={tr('نقل لأعلى')} disabled={i===0} onClick={()=>move(i,-1)}><ArrowUp size={17}/></button><button type="button" className="icon" title={tr('نقل لأسفل')} aria-label={tr('نقل لأسفل')} disabled={i===urls.length-1} onClick={()=>move(i,1)}><ArrowDown size={17}/></button><button type="button" className="icon red" aria-label={tr('حذف الصورة')} title={tr('حذف الصورة')} onClick={()=>replace(urls.filter((_,j)=>j!==i))}><Trash2 size={17}/></button></div>
  </div>)}</div>}
  {uploadError&&<p className="error-line" role="alert">{tr(uploadError)}</p>}
  <label className="banner-upload-label"><ImagePlus size={20}/><span>{tr(uploading?'جار رفع الصور...':'اختر صور البانر')}</span><input type="file" accept="image/*" multiple disabled={busy||urls.length>=MAX_BANNER_IMAGES} onChange={upload}/></label>
 </fieldset>
}
