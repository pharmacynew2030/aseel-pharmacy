import {initializeApp} from 'firebase/app';
import {getAuth, connectAuthEmulator, onIdTokenChanged, GoogleAuthProvider, signInWithPopup, signInWithPhoneNumber, linkWithPhoneNumber, RecaptchaVerifier, signInWithEmailAndPassword, signOut, setPersistence, browserSessionPersistence} from 'firebase/auth';
import {getFirestore,connectFirestoreEmulator} from 'firebase/firestore';
import {getFunctions, httpsCallable,connectFunctionsEmulator} from 'firebase/functions';
import {getStorage, ref, uploadBytes, getDownloadURL,connectStorageEmulator} from 'firebase/storage';

export const config=window.ASEEL_CONFIG||{};
export const configured=!!(config.firebase?.apiKey&&config.firebase?.projectId&&config.firebase?.authDomain&&config.firebase?.appId);
export const adminMode=location.pathname.endsWith('/admin.html');
export const app=configured?initializeApp(config.firebase,adminMode?'aseel-admin':'aseel-customer'):null;
export const auth=app?getAuth(app):null;
export const db=app?getFirestore(app):null;
export const functions=app?getFunctions(app,config.region||'me-central2'):null;
export const storage=app?getStorage(app):null;
if(config.emulator===true&&['localhost','127.0.0.1'].includes(location.hostname)&&config.firebase.projectId.startsWith('demo-')){connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});connectFirestoreEmulator(db,'127.0.0.1',8080);connectFunctionsEmulator(functions,'127.0.0.1',5001);connectStorageEmulator(storage,'127.0.0.1',9199);}
if(auth&&adminMode)setPersistence(auth,browserSessionPersistence).catch(()=>{});
export {onIdTokenChanged,signOut};
export async function call(action,payload={}){
 if(!functions)throw Error('لم يتم إعداد اتصال Firebase بعد');
 try{return (await httpsCallable(functions,'api')({action,...payload})).data}
 catch(e){throw Error(e.message?.replace(/^Firebase:\s*/,'')||'تعذر الاتصال بالخادم')}
}
export async function loginAdmin(username,password){
 if(!auth)throw Error('لم يتم إعداد اتصال Firebase بعد');
 const email=username.trim().includes('@')?username.trim():username.trim().toLowerCase()+'@aseel-admin.invalid';
 try{return (await signInWithEmailAndPassword(auth,email,password)).user}
 catch{throw Error('اسم المستخدم أو كلمة المرور غير صحيحة، أو الحساب غير مفعل')}
}
export async function loginGoogle(){if(!auth)throw Error('لم يتم إعداد Firebase');return (await signInWithPopup(auth,new GoogleAuthProvider())).user}
export function normalizePhone(raw){const p=String(raw||'').replace(/\s|\(|\)|-/g,'').replace(/^00/,'+');if(/^05\d{8}$/.test(p))return '+966'+p.slice(1);if(/^5\d{8}$/.test(p))return '+966'+p;if(/^9665\d{8}$/.test(p))return '+'+p;if(/^\+[1-9]\d{8,14}$/.test(p))return p;throw Error('أدخل رقم جوال صحيحاً مع مفتاح الدولة')}
export function makeCaptcha(element){return new RecaptchaVerifier(auth,element,{size:'normal'})}
export async function sendCode(raw,captcha){const phone=normalizePhone(raw);return auth.currentUser&&!auth.currentUser.phoneNumber?linkWithPhoneNumber(auth.currentUser,phone,captcha):signInWithPhoneNumber(auth,phone,captcha)}
export async function uploadPhoto(blob){
 if(!storage||!auth?.currentUser)throw Error('سجّل الدخول أولاً');
 if(blob.size>500000)throw Error('الصورة كبيرة بعد الضغط');
 const object=ref(storage,'media/'+auth.currentUser.uid+'/'+crypto.randomUUID()+'.webp');
 await uploadBytes(object,blob,{contentType:'image/webp'});
 return getDownloadURL(object);
}
