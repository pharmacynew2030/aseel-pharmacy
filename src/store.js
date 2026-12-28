import {useSyncExternalStore} from 'react';
import {collection,doc,onSnapshot,query,where} from 'firebase/firestore';
import {auth,db,configured,adminMode,onIdTokenChanged,call,signOut} from './firebase';
export const defaults={name:'صيدلية أسيل الدواء الطبية',nameEn:'ASEEL ALDAWAA MEDICAL PHARMACY',logo:'',phone:'',branch:{lat:0,lng:0},deliveryReady:false,radiusKm:5,deliveryFee:0,freeThreshold:10000,vipOrders:5,payments:[{id:'cash',label:'الدفع عند الاستلام',enabled:true},{id:'card',label:'الدفع بالبطاقة البنكية عند التوصيل',enabled:true}]};
const base=()=>({settings:{...defaults},categories:[],products:[],offers:[],banners:[],coupons:[],customers:[],orders:[],notifications:[],staff:[],ratings:[]});
let state=base(),session={configured,ready:!configured,user:null,staff:null,error:''};
const listeners=new Set();const emit=()=>listeners.forEach(fn=>fn());const patch=x=>{state={...state,...x};emit()};const sess=x=>{session={...session,...x};emit()};
const sub=fn=>{listeners.add(fn);return()=>listeners.delete(fn)};
export const useData=()=>useSyncExternalStore(sub,()=>state);
export const useSession=()=>useSyncExternalStore(sub,()=>session);
let publicStops=[],privateStops=[],staffStop=null,customerStops=[],publicCoupons=[],personalCoupons=[];
const stop=xs=>xs.splice(0).forEach(x=>x());
const listen=(q,fn,arr)=>arr.push(onSnapshot(q,s=>fn(s),e=>{console.warn('sync failed',e.code);sess({error:'تعذر مزامنة بعض البيانات. تحقق من الاتصال والصلاحيات.'})}));
const rows=s=>s.docs.map(d=>({...d.data(),id:d.id})).sort((a,b)=>(b.created||b.at||0)-(a.created||a.at||0));
const watch=(name,key,arr,filters=[])=>listen(query(collection(db,name),...filters),s=>patch({[key]:rows(s)}),arr);
function publicData(){
 stop(publicStops);
 listen(doc(db,'settings','main'),s=>patch({settings:s.exists()?{...defaults,...s.data()}:defaults}),publicStops);
 watch('categories','categories',publicStops);watch('products','products',publicStops,[where('visible','==',true)]);
 watch('offers','offers',publicStops);watch('banners','banners',publicStops);watch('ratings','ratings',publicStops);
 listen(query(collection(db,'coupons'),where('phone','==','')),s=>{publicCoupons=rows(s);patch({coupons:[...publicCoupons,...personalCoupons]})},publicStops);
}
function staffData(staff,uid){
 stop(privateStops);stop(publicStops);const p=staff?.permissions||[];const allowed=x=>staff?.role==='owner'||p.includes(x);
 listen(doc(db,'settings','main'),s=>patch({settings:s.exists()?{...defaults,...s.data()}:defaults}),privateStops);
 for(const name of ['categories','products','offers','banners'])watch(name,name,privateStops,name==='products'&&!allowed('products')?[where('visible','==',true)]:[]);
 if(allowed('coupons'))watch('coupons','coupons',privateStops);else listen(query(collection(db,'coupons'),where('phone','==','')),s=>patch({coupons:rows(s)}),privateStops);
 if(['home','orders','customers','reviews','reports'].some(allowed))watch('orders','orders',privateStops);
 if(allowed('customers'))watch('customers','customers',privateStops);
 if(allowed('notifications'))watch('notifications','notifications',privateStops,[where('recipient','==','admin')]);
 if(allowed('users'))watch('staff','staff',privateStops);
 watch('ratings','ratings',privateStops);
}
if(configured){
 if(!adminMode)publicData();
 onIdTokenChanged(auth,user=>{
  stop(privateStops);stop(customerStops);if(staffStop)staffStop();staffStop=null;personalCoupons=[];
  if(adminMode)state=base();else state={...state,customers:[],orders:[],notifications:[],coupons:publicCoupons};
  sess({user,staff:null,ready:!adminMode||!user,error:''});
  if(!user){if(adminMode)publicData();return}
  if(adminMode){staffStop=onSnapshot(doc(db,'staff',user.uid),s=>{const staff=s.exists()&&s.data().active?{id:s.id,...s.data()}:null;sess({staff,ready:true});if(staff)staffData(staff,user.uid);else {stop(privateStops);state=base();emit();}},()=>sess({ready:true,staff:null,error:'لا يمكن التحقق من صلاحيات الحساب'}));return}
  listen(doc(db,'customers',user.uid),s=>patch({customers:s.exists()?[{id:s.id,...s.data()}]:[]}),customerStops);
  watch('orders','orders',customerStops,[where('userId','==',user.uid)]);
  watch('notifications','notifications',customerStops,[where('recipient','==',user.uid)]);
  if(user.phoneNumber)listen(query(collection(db,'coupons'),where('phone','==',user.phoneNumber)),s=>{personalCoupons=rows(s);patch({coupons:[...publicCoupons,...personalCoupons]})},customerStops);
 });
}
export async function update(fn){
 if(!adminMode||!session.staff)throw Error('غير مسموح');
 const old=state,next=fn(old),changes=[];
 for(const k of ['products','categories','offers','banners','coupons']){
  const before=new Map(old[k].map(r=>[r.id,r])),after=new Map(next[k].map(r=>[r.id,r]));
  for(const [id,row] of after)if(JSON.stringify(before.get(id))!==JSON.stringify(row))changes.push({collection:k,id,value:row});
  for(const id of before.keys())if(!after.has(id))changes.push({collection:k,id,value:null});
 }
 if(JSON.stringify(old.settings)!==JSON.stringify(next.settings))changes.push({collection:'settings',id:'main',value:next.settings});
 if(changes.length)await call('catalogChanges',{changes});
 return next;
}
export const markRead=(ids)=>call('markRead',{ids});
export const getLocal=(k,initial)=>{try{return JSON.parse(localStorage.getItem(k))??initial}catch{return initial}};
export const putLocal=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
export const logout=()=>auth?signOut(auth):Promise.resolve();

if(configured)setInterval(()=>{if(!session.user)return;const due=state.orders.filter(o=>o.status==='amend'&&Date.now()>=o.revision?.expiresAt);for(const o of due.slice(0,10))if(!pendingExpiry.has(o.id)){pendingExpiry.add(o.id);call('expire',{orderId:o.id}).catch(()=>{}).finally(()=>setTimeout(()=>pendingExpiry.delete(o.id),5000))}},1000);
const pendingExpiry=new Set();
