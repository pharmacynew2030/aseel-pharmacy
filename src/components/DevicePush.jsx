import React,{useEffect,useRef,useState} from 'react';
import {BellRing,Smartphone,CheckCircle} from 'lucide-react';
import {useLanguage} from '../i18n';
import {preparePush,enablePush,disablePush,pushState,pushSupported,needsHomeScreen,sendPushTest,refreshPush} from '../push';
import './device-push.css';
export function DevicePush({uid,admin=false}){
 const en=useLanguage()==='en',t=(ar,english)=>en?english:ar;
 const [enabled,setEnabled]=useState(()=>pushState(uid)),[busy,setBusy]=useState(false),[message,setMessage]=useState(null),[ready,setReady]=useState(false);
 const prep=useRef(null);
 const ios=needsHomeScreen(),supported=pushSupported(),blocked=supported&&Notification.permission==='denied';
 useEffect(()=>{let alive=true;setEnabled(pushState(uid));setReady(false);prep.current=null;if(supported&&!blocked&&uid){const p=preparePush();prep.current=p;p.then(()=>alive&&setReady(true)).catch(()=>{});refreshPush(uid).catch(()=>{});}return()=>{alive=false}},[uid,supported,blocked]);
 const toggle=async()=>{setBusy(true);setMessage(null);try{
  if(enabled){await disablePush();setEnabled(false);setMessage({ok:true,text:t('تم إيقاف إشعارات الجهاز. الإشعارات داخل الموقع مستمرة.','Device notifications disabled. In-site alerts remain active.')})}
  else{await enablePush(ready?prep.current:null);setEnabled(true);setMessage({ok:true,text:t('تم تفعيل إشعارات هذا الجهاز.','Notifications enabled on this device.')})}
 }catch(e){setMessage({ok:false,text:t(e.message||'تعذر تفعيل الإشعارات','Could not enable notifications. Check your browser permissions and connection.')})}finally{setBusy(false)}};
 const test=async()=>{setBusy(true);setMessage(null);try{await sendPushTest();setMessage({ok:true,text:t('أُرسل الإشعار التجريبي. تحقق من إشعارات الجهاز.','Test notification sent. Check your device notifications.')})}catch(e){setMessage({ok:false,text:t(e.message,'Test notification could not be sent.')})}finally{setBusy(false)}};
 return <section className="panel device-push" aria-label={t('إشعارات الجهاز','Device notifications')}>
  <div className="device-push-head"><span className="device-push-icon"><BellRing size={23}/></span><div><h3>{t('إشعارات الجهاز','Device notifications')}</h3><p>{admin?t('استقبل تنبيهات الطلبات الجديدة والتحديثات حتى عند إغلاق الصفحة.','Receive new order alerts and updates even when the page is closed.'):t('تابع حالة طلبك حتى عند إغلاق الصفحة أو قفل الشاشة.','Follow order updates even when the page is closed or the screen is locked.')}</p></div></div>
  {ios?<p className="device-push-hint"><Smartphone size={19}/>{t('للآيفون: افتح المتجر في Safari، اضغط مشاركة ثم إضافة إلى الشاشة الرئيسية، وافتحه من الأيقونة لتفعيل الإشعارات.','On iPhone: open in Safari, tap Share then Add to Home Screen, and open the icon to enable notifications.')}</p>:!supported?<p className="device-push-hint">{t('افتح الموقع في متصفح يدعم إشعارات الويب مثل Chrome أو Edge.','Open the site in a browser supporting web push, such as Chrome or Edge.')}</p>:blocked?<p className="device-push-hint">{t('الإشعارات محظورة. اسمح بها من إعدادات الموقع في المتصفح ثم أعد فتح الصفحة.','Notifications are blocked. Allow them in the browser site settings, then reopen this page.')}</p>:<div className="device-push-actions"><button type="button" className={'btn '+(enabled?'outline':'primary')} disabled={busy} onClick={toggle}>{busy?t('جارٍ التنفيذ...','Working...'):enabled?t('إيقاف إشعارات الجهاز','Disable device notifications'):t('تفعيل إشعارات الجهاز','Enable device notifications')}</button>{enabled&&<button type="button" className="btn secondary" disabled={busy} onClick={test}>{t('إرسال إشعار تجريبي','Send test notification')}</button>}</div>}
  {message&&<p role="status" className={message.ok?'success-line':'error-line'}>{message.ok&&<CheckCircle size={16}/>} {message.text}</p>}
  <small>{t('الإشعارات داخل الموقع تعمل سواء فعّلت هذا الخيار أو لا. صوت إشعارات الجهاز حسب إعدادات الهاتف.','In-site alerts work whether or not this is enabled. Device sound follows system settings.')}</small>
 </section>
}
