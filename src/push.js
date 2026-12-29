import {call,auth,adminMode} from './firebase';
import {language} from './i18n';
const mode=adminMode?'admin':'customer';
const key='aseel-device-push-'+mode;
const base=new URL('./',location.href);
const scope=adminMode?new URL('admin.html',base).pathname:base.pathname;
const script=new URL('push-sw.js?mode='+mode,base);
const ios=()=>/iPad|iPhone|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
export const needsHomeScreen=()=>ios()&&!navigator.standalone&&!matchMedia('(display-mode: standalone)').matches;
export const pushSupported=()=>isSecureContext&&'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window&&!needsHomeScreen();
function read(){try{return JSON.parse(localStorage.getItem(key)||'null')}catch{return null}}
function write(v){try{v?localStorage.setItem(key,JSON.stringify(v)):localStorage.removeItem(key)}catch{}}
const buf=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));
const registration=async()=>{const expected=new URL(scope,location.origin).href,r=await navigator.serviceWorker.getRegistration(expected);return r?.scope===expected?r:null};
async function activeRegistration(){
 const r=await navigator.serviceWorker.register(script,{scope,updateViaCache:'none'});
 if(r.active)return r;
 // The admin and customer have separate registrations; navigator.serviceWorker.ready
 // may resolve to a different scope, so wait for this registration specifically.
 const sw=r.installing||r.waiting;
 if(!sw)throw Error('تعذر تجهيز إشعارات الجهاز');
 await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('تعذر تجهيز إشعارات الجهاز')),12000);
  const check=()=>{if(sw.state==='activated'){clearTimeout(timer);resolve()}else if(sw.state==='redundant'){clearTimeout(timer);reject(Error('تعذر تجهيز إشعارات الجهاز'))}};
  sw.addEventListener('statechange',check);check();
 });
 return r;
}
export function pushState(uid){return !!uid&&read()?.uid===uid&&pushSupported()&&Notification.permission==='granted'}
export async function preparePush(){
 if(!pushSupported())throw Error('إشعارات الجهاز غير متاحة في هذا المتصفح');
 const [reg,server]=await Promise.all([activeRegistration(),call('pushKey',{mode})]);
 return {reg,applicationServerKey:buf(server.publicKey)};
}
export async function enablePush(prepared){
 if(!pushSupported())throw Error('إشعارات الجهاز غير متاحة في هذا المتصفح');
 const uid=auth.currentUser?.uid;if(!uid)throw Error('سجّل الدخول أولاً');
 // Must be triggered by the user's click, especially on iOS.
 const permission=await Notification.requestPermission();
 if(permission!=='granted')throw Error('لم يتم السماح بالإشعارات من إعدادات المتصفح');
 const {reg,applicationServerKey}=await (prepared||preparePush());
 if(uid!==auth.currentUser?.uid)throw Error('سجّل الدخول أولاً');
 let sub=await reg.pushManager.getSubscription();
 if(sub&&read()?.uid!==uid){await sub.unsubscribe();sub=null}
 if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey});
 if(uid!==auth.currentUser?.uid){await sub.unsubscribe();throw Error('سجّل الدخول أولاً')}
 try{await call('pushSubscribe',{mode,lang:language(),subscription:sub.toJSON()});write({uid,endpoint:sub.endpoint,lang:language(),at:Date.now()})}
 catch(e){await sub.unsubscribe().catch(()=>{});write(null);throw e}
 return true;
}
export async function disablePush(){
 const saved=read();write(null);
 let sub;try{if('serviceWorker'in navigator)sub=await (await registration())?.pushManager.getSubscription()}catch{}
 const endpoint=sub?.endpoint||saved?.endpoint;
 if(sub)await sub.unsubscribe().catch(()=>{});
 if(endpoint&&auth?.currentUser)await Promise.race([call('pushRemove',{endpoint}).catch(()=>{}),new Promise(resolve=>setTimeout(resolve,3000))]);
}
export async function refreshPush(uid,allowed=true){
 const saved=read();if(!saved)return;
 if(!uid)return; // background opt-in survives closing the browser; explicit logout revokes it.
 if(saved.uid!==uid||!allowed){await disablePush();return}
 if(!pushSupported()||Notification.permission!=='granted'){await disablePush();return}
 const r=await registration(),sub=await r?.pushManager.getSubscription();
 if(!sub){write(null);return}
 if(sub.endpoint!==saved.endpoint||saved.lang!==language()||Date.now()-saved.at>86400000){
  await call('pushSubscribe',{mode,lang:language(),subscription:sub.toJSON()});write({uid,endpoint:sub.endpoint,lang:language(),at:Date.now()});
 }
}
export async function sendPushTest(){const saved=read();if(!saved||saved.uid!==auth.currentUser?.uid)throw Error('فعّل إشعارات الجهاز أولاً');const r=await call('pushTest',{mode,endpoint:saved.endpoint});if(!r.ok)throw Error('تعذر إرسال الإشعار التجريبي، تحقق من إعدادات الجهاز');return true}
