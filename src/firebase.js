import {initializeApp} from 'firebase/app';
import {getAuth, connectAuthEmulator, onIdTokenChanged, GoogleAuthProvider, signInWithPopup, createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, setPersistence, browserSessionPersistence} from 'firebase/auth';
import {getFirestore,connectFirestoreEmulator} from 'firebase/firestore';

export const config=window.ASEEL_CONFIG||{};
export const configured=!!(config.firebase?.apiKey&&config.firebase?.projectId&&config.firebase?.authDomain&&config.firebase?.appId);
export const adminMode=location.pathname.endsWith('/admin.html');
export const app=configured?initializeApp(config.firebase,adminMode?'aseel-admin':'aseel-customer'):null;
export const auth=app?getAuth(app):null;
export const db=app?getFirestore(app):null;
const local=config.emulator===true&&['localhost','127.0.0.1'].includes(location.hostname)&&config.firebase?.projectId.startsWith('demo-');
if(local){connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});connectFirestoreEmulator(db,'127.0.0.1',8080)}
const workerUrl=local?'http://127.0.0.1:5001':typeof config.workerUrl==='string'&&/^https:\/\/[A-Za-z0-9.-]+$/.test(config.workerUrl)?config.workerUrl:'';
if(auth&&adminMode)setPersistence(auth,browserSessionPersistence).catch(()=>{});
export {onIdTokenChanged,signOut};
async function workerRequest(path,body,contentType){
 if(!workerUrl)throw Error('لم يتم ربط خادم الصيدلية بعد');
 if(!auth?.currentUser)throw Error('سجّل الدخول أولاً');
 const token=await auth.currentUser.getIdToken();
 let res;try{res=await fetch(workerUrl+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':contentType},body})}catch{throw Error('تعذر الاتصال بالخادم، حاول مرة أخرى')}
 let data;try{data=await res.json()}catch{throw Error('الخدمة غير متاحة مؤقتاً، حاول لاحقاً')}
 if(!res.ok||data.error)throw Error(data.error?.message||'تعذر إتمام العملية');
 return data.result;
}
export function call(action,payload={}){return workerRequest('/api',JSON.stringify({action,...payload}),'application/json')}
export async function loginAdmin(username,password){
 if(!auth)throw Error('لم يتم إعداد اتصال Firebase بعد');
 const email=username.trim().includes('@')?username.trim():username.trim().toLowerCase()+'@aseel-admin.invalid';
 try{return (await signInWithEmailAndPassword(auth,email,password)).user}
 catch(e){
  const code=String(e?.code||'');
  if(code.includes('api-key')||/API key not valid/i.test(String(e?.message||'')))throw Error('إعداد اتصال Firebase غير صحيح، تواصل مع الدعم');
  if(code==='auth/network-request-failed')throw Error('تعذر الاتصال بخدمة تسجيل الدخول، تحقق من الإنترنت');
  if(code==='auth/too-many-requests')throw Error('محاولات كثيرة، حاول مرة أخرى لاحقاً');
  if(code==='auth/operation-not-allowed')throw Error('طريقة تسجيل الدخول غير مفعلة في إعدادات Firebase');
  throw Error('اسم المستخدم أو كلمة المرور غير صحيحة، أو الحساب غير مفعل');
 }
}
export async function loginGoogle(){
 if(!auth)throw Error('لم يتم إعداد Firebase');
 try{return (await signInWithPopup(auth,new GoogleAuthProvider())).user}
 catch(e){
  const messages={
   'auth/unauthorized-domain':'تسجيل Google غير مفعّل لنطاق المتجر الحالي. يرجى التواصل مع إدارة الصيدلية.',
   'auth/operation-not-allowed':'تسجيل Google غير مفعّل حالياً. يمكنك الدخول بالبريد الإلكتروني.',
   'auth/popup-blocked':'تعذر فتح نافذة Google. افتح المتجر في Chrome أو اسمح بالنوافذ المنبثقة.',
   'auth/popup-closed-by-user':'تم إغلاق نافذة Google قبل إتمام التسجيل.',
   'auth/cancelled-popup-request':'تم إلغاء طلب تسجيل Google. حاول مرة أخرى.',
   'auth/network-request-failed':'تعذر الاتصال بخدمة تسجيل الدخول، تحقق من الإنترنت',
   'auth/account-exists-with-different-credential':'هذا البريد مسجل بطريقة دخول أخرى. سجّل الدخول بالطريقة الأصلية.'
  };
  throw Error(messages[e?.code]||'تعذر تسجيل الدخول باستخدام Google. جرّب مجدداً أو استخدم البريد الإلكتروني.');
 }
}
export {normalizePhone} from './catalog-keys';
export async function loginCustomer(email,password,register=false){
 if(!auth)throw Error('لم يتم إعداد Firebase');
 try{
  const result=await (register?createUserWithEmailAndPassword(auth,email.trim(),password):signInWithEmailAndPassword(auth,email.trim(),password));
  return result.user;
 }catch(e){const messages={'auth/email-already-in-use':'البريد مسجل بالفعل، سجّل الدخول','auth/invalid-email':'أدخل بريداً إلكترونياً صحيحاً','auth/weak-password':'كلمة المرور يجب أن تكون 8 أحرف على الأقل','auth/too-many-requests':'محاولات كثيرة، حاول لاحقاً'};throw Error(messages[e.code]||'تعذر تسجيل الدخول. راجع البريد وكلمة المرور.')}
}
export async function resetCustomerPassword(email){if(!auth)throw Error('لم يتم إعداد Firebase');await sendPasswordResetEmail(auth,email.trim())}
export async function uploadPhoto(blob){
 if(blob.size>500000)throw Error('الصورة كبيرة بعد الضغط');
 return (await workerRequest('/upload',blob,'image/webp')).url;
}
