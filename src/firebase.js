import {initializeApp} from 'firebase/app';
import {getAuth, connectAuthEmulator, onIdTokenChanged, GoogleAuthProvider, signInWithPopup, createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, setPersistence, browserSessionPersistence} from 'firebase/auth';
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
 if(!storage||!auth?.currentUser)throw Error('سجّل الدخول أولاً');
 if(blob.size>500000)throw Error('الصورة كبيرة بعد الضغط');
 const object=ref(storage,'media/'+auth.currentUser.uid+'/'+crypto.randomUUID()+'.webp');
 await uploadBytes(object,blob,{contentType:'image/webp',cacheControl:'public,max-age=31536000,immutable'});
 return getDownloadURL(object);
}
