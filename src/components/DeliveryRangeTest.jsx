import React,{useState} from 'react';
import {CheckCircle,AlertTriangle,MapPin} from 'lucide-react';
import {call} from '../firebase';
import {tr,locale} from '../i18n';
import {Button} from './shared';
export function DeliveryRangeTest(){
 const [result,setResult]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const km=n=>new Intl.NumberFormat(locale(),{maximumFractionDigits:1}).format(n)+' '+tr('كم');
 async function run(){setError('');setBusy(true);setResult(null);try{setResult(await call('testDeliveryRange'))}catch(e){setError(e.message)}finally{setBusy(false)}}
 return <div className="range-diagnostic">
  <Button variant="outline" disabled={busy} onClick={run}><MapPin size={18}/>{tr(busy?'جارٍ اختبار النطاق...':'اختبار نطاق التوصيل المحفوظ')}</Button>
  {result&&<div className="range-diagnostic-result" role="status">
   <p><strong>{tr('النطاق المحفوظ')}: {km(result.radius)}</strong></p>
   <div className={result.inside.allowed?'success-line':'error-line'}><CheckCircle size={18}/> {km(result.inside.distance)} — {tr(result.inside.message)}</div>
   <div className={!result.outside.allowed?'error-line':'success-line'}><AlertTriangle size={18}/> {km(result.outside.distance)} — {tr(result.outside.message)}</div>
   <small>{tr('اختبار فقط — لم يتم حفظ أي عنوان أو تعديل موقع الصيدلية.')}</small>
  </div>}
  {error&&<p className="error-line" role="alert">{tr(error)}</p>}
 </div>;
}
