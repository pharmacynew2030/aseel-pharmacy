import React,{useState} from 'react';
import {MapPin,AlertCircle} from 'lucide-react';
import {normalizeMapProvider} from '../../functions/map-provider';
import {language} from '../i18n';
const t=(ar,en)=>language()==='en'?en:ar;
export default function MapProviderSettings({value,onChange}){
 const v=value||normalizeMapProvider(null),[show,setShow]=useState(false);
 return <div className="map-provider-settings">
 <h3><MapPin size={19}/> {t('مزود الخرائط','Map provider')}</h3>
 <label>{t('خريطة العميل والأدمن','Customer and admin map')}<select value={v.provider} onChange={e=>onChange({...v,provider:e.target.value})}><option value="openfreemap">OpenFreeMap ({t('الحالية','current')})</option><option value="tomtom">TomTom ({t('شوارع وأقمار صناعية','streets and satellite')})</option></select></label>
 {v.provider==='tomtom'&&<><label>{t('مفتاح TomTom المخصص للمتصفح','TomTom browser map key')}<input autoComplete="off" type={show?'text':'password'} required value={v.tomtomBrowserKey} placeholder={t('مفتاح مقيّد بنطاق المتجر فقط','Use a domain-restricted browser key')} onChange={e=>onChange({...v,tomtomBrowserKey:e.target.value})}/></label><button type="button" className="btn secondary" onClick={()=>setShow(x=>!x)}>{show?t('إخفاء المفتاح','Hide key'):t('إظهار المفتاح','Show key')}</button>
 <p className="notice"><AlertCircle size={16}/> {t('استخدم خطة Freemium ومفتاح عرض خرائط عامّ مقيّد بنطاق المتجر فقط، وليس مفتاحاً سرياً. لا تضف بطاقة بنكية. في حال تعذر تحميل TomTom، تظهر الخريطة الحالية تلقائياً.','Use a Freemium, domain-restricted public map key, never an account or server secret. Do not add a payment card. OpenFreeMap is the fallback if TomTom is unavailable.')}</p></>}
 </div>
}
