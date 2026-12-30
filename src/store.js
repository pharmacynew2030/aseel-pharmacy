import {useSyncExternalStore} from 'react';
import {collection,doc,onSnapshot,query,where,orderBy,limit,startAfter,getDocs} from 'firebase/firestore';
import {auth,db,configured,adminMode,onIdTokenChanged,call,signOut} from './firebase';
export const defaults={name:'صيدلية أسيل الدواء الطبية',nameEn:'ASEEL ALDAWAA MEDICAL PHARMACY',logo:'',phone:'',branch:{lat:0,lng:0},deliveryReady:false,radiusKm:5,deliveryFee:0,freeThreshold:10000,vipOrders:5,payments:[{id:'cash',label:'الدفع عند الاستلام',enabled:true},{id:'card',label:'الدفع بالبطاقة البنكية عند التوصيل',enabled:true}]};
const base=()=>({settings:{...defaults},settingsReady:false,homeReady:false,homePreview:null,categories:[],products:[],offers:[],banners:[],coupons:[],customers:[],orders:[],notifications:[],staff:[],ratings:[],catalogVersion:null,profileReady:false,moreOrders:false,moreNotifications:false});
let state=base(),session={configured,ready:!configured,user:null,staff:null,error:''};
const listeners=new Set();const emit=()=>listeners.forEach(fn=>fn());const patch=x=>{state={...state,...x};emit()};const sess=x=>{session={...session,...x};emit()};
const sub=fn=>{listeners.add(fn);return()=>listeners.delete(fn)};
export const useData=()=>useSyncExternalStore(sub,()=>state);
export const useSession=()=>useSyncExternalStore(sub,()=>session);
const publicLive=new Set();
let publicStops=[],privateStops=[],staffStop=null,customerStops=[],publicCoupons=[],personalCoupons=[];
let orderRecent=[],orderActive=[],orderArchive=[],orderDetail=[],noticeRecent=[],noticeUnread=[],noticeArchive=[],orderCursor=null,noticeCursor=null,detailStop=null,historyUid=null,historyEpoch=0;
const HISTORY_SIZE=30;
const union=(...lists)=>[...new Map(lists.flatMap(list=>list.map(x=>[x.id,x]))).values()].sort((a,b)=>(b.created||b.at||0)-(a.created||a.at||0));
const emitOrders=()=>patch({orders:union(orderArchive,orderRecent,orderActive,orderDetail)});
const emitNotices=()=>patch({notifications:union(noticeArchive,noticeRecent,noticeUnread)});
function resetHistory(){historyEpoch++;historyUid=null;orderRecent=[];orderActive=[];orderArchive=[];orderDetail=[];noticeRecent=[];noticeUnread=[];noticeArchive=[];orderCursor=null;noticeCursor=null;if(detailStop)detailStop();detailStop=null;}
function customerHistory(uid){
 historyUid=uid;
 listen(query(collection(db,'orders'),where('userId','==',uid),orderBy('created','desc'),limit(HISTORY_SIZE)),s=>{orderRecent=rows(s);if(!orderArchive.length){orderCursor=s.docs.at(-1)||null;patch({moreOrders:s.size===HISTORY_SIZE})}emitOrders()},customerStops);
 listen(query(collection(db,'orders'),where('userId','==',uid),where('status','in',['review','amend','approved','accepted','delivery'])),s=>{orderActive=rows(s);emitOrders()},customerStops);
 listen(query(collection(db,'notifications'),where('recipient','==',uid),orderBy('at','desc'),limit(HISTORY_SIZE)),s=>{noticeRecent=rows(s);if(!noticeArchive.length){noticeCursor=s.docs.at(-1)||null;patch({moreNotifications:s.size===HISTORY_SIZE})}emitNotices()},customerStops);
 listen(query(collection(db,'notifications'),where('recipient','==',uid),where('read','==',false)),s=>{const next=rows(s),remaining=new Set(next.map(n=>n.id)),removed=new Set(noticeUnread.filter(n=>!remaining.has(n.id)).map(n=>n.id));noticeArchive=noticeArchive.map(n=>removed.has(n.id)?{...n,read:true}:n);noticeRecent=noticeRecent.map(n=>removed.has(n.id)?{...n,read:true}:n);noticeUnread=next;emitNotices()},customerStops);
}
export async function loadHistory(kind){
 if(!historyUid)return;const uid=historyUid,epoch=historyEpoch,orders=kind==='orders',cursor=orders?orderCursor:noticeCursor;
 if(!cursor)return;const s=await getDocs(query(collection(db,kind),where(orders?'userId':'recipient','==',uid),orderBy(orders?'created':'at','desc'),startAfter(cursor),limit(HISTORY_SIZE)));
 if(epoch!==historyEpoch)return;
 if(orders){orderArchive=union(orderArchive,rows(s));orderCursor=s.docs.at(-1)||null;patch({moreOrders:s.size===HISTORY_SIZE});emitOrders()}
 else{noticeArchive=union(noticeArchive,rows(s));noticeCursor=s.docs.at(-1)||null;patch({moreNotifications:s.size===HISTORY_SIZE});emitNotices()}
}
export function watchOrderDetail(uid,orderId){
 if(adminMode||!uid||!orderId||uid!==historyUid)return()=>{};
 if(detailStop)detailStop();orderDetail=[];
 const epoch=historyEpoch;
 const unsub=onSnapshot(doc(db,'orders',orderId),s=>{if(epoch!==historyEpoch)return;orderDetail=s.exists()&&s.data().userId===uid?[{...s.data(),id:s.id}]:[];emitOrders()},()=>{if(epoch===historyEpoch){orderDetail=[];emitOrders()}});
 detailStop=unsub;return()=>{unsub();if(detailStop===unsub){detailStop=null;orderDetail=[];emitOrders()}};
}

const stop=xs=>xs.splice(0).forEach(x=>x());
const listen=(q,fn,arr)=>arr.push(onSnapshot(q,s=>fn(s),e=>{console.warn('sync failed',e.code);sess({error:'تعذر مزامنة بعض البيانات. تحقق من الاتصال والصلاحيات.'})}));
const rows=s=>s.docs.map(d=>({...d.data(),id:d.id})).sort((a,b)=>(b.created||b.at||0)-(a.created||a.at||0));
const watch=(name,key,arr,filters=[])=>listen(query(collection(db,name),...filters),s=>patch({[key]:rows(s)}),arr);
// Bootstrap only the public, read-only home screen. Live Firestore fields
// always win, including when a slower cached response arrives afterwards.
const homeFields=['settings','categories','offers','banners','catalogVersion'];
function publicField(key,value,extra={}){
 publicLive.add(key);
 patch({[key]:value,...extra,homeReady:state.homeReady||homeFields.every(k=>publicLive.has(k))});
}
function seedHome(v){
 if(adminMode||!v||v.schema!==1||!v.settings||!Array.isArray(v.products)||v.products.length>6||!Number.isFinite(v.catalogVersion))return;
 const next={homeReady:true,homePreview:{rows:v.products,version:v.catalogVersion,demo:!!v.demo}};
 for(const key of homeFields)if(!publicLive.has(key)&&v[key]!==undefined)next[key]=key==='settings'?{...defaults,...v.settings}:v[key];
 patch(next);
}
function publicData(){
 stop(publicStops);
 listen(doc(db,'settings','main'),s=>publicField('settings',s.exists()?{...defaults,...s.data()}:defaults,{settingsReady:s.exists()}),publicStops);
 listen(collection(db,'categories'),s=>publicField('categories',rows(s)),publicStops);listen(doc(db,'catalogMeta','main'),s=>publicField('catalogVersion',s.exists()?s.data().version:0),publicStops);
 listen(collection(db,'offers'),s=>publicField('offers',rows(s)),publicStops);listen(collection(db,'banners'),s=>publicField('banners',rows(s)),publicStops);
 listen(query(collection(db,'coupons'),where('phone','==','')),s=>{publicCoupons=rows(s);patch({coupons:[...publicCoupons,...personalCoupons]})},publicStops);
}
function staffData(staff,uid){
 stop(privateStops);stop(publicStops);const p=staff?.permissions||[];const allowed=x=>staff?.role==='owner'||p.includes(x);
 listen(doc(db,'settings','main'),s=>patch({settings:s.exists()?{...defaults,...s.data()}:defaults,settingsReady:s.exists()}),privateStops);
 for(const name of ['categories','offers','banners'])watch(name,name,privateStops);
 listen(doc(db,'catalogMeta','main'),s=>patch({catalogVersion:s.exists()?s.data().version:0}),privateStops);
 if(allowed('coupons'))watch('coupons','coupons',privateStops);else listen(query(collection(db,'coupons'),where('phone','==','')),s=>patch({coupons:rows(s)}),privateStops);
 if(['home','orders','customers','reviews','reports'].some(allowed))watch('orders','orders',privateStops);
 if(allowed('customers'))watch('customers','customers',privateStops);
 if(allowed('notifications'))watch('notifications','notifications',privateStops,[where('recipient','==','admin')]);
 if(allowed('users'))watch('staff','staff',privateStops);
 
}
if(configured){
 if(!adminMode){seedHome(window.__ASEEL_HOME_CACHED__);publicData();Promise.resolve(window.__ASEEL_HOME_FETCH__).then(seedHome).catch(()=>{})}
 onIdTokenChanged(auth,user=>{
  stop(privateStops);stop(customerStops);resetHistory();if(staffStop)staffStop();staffStop=null;personalCoupons=[];
  if(adminMode)state=base();else state={...state,customers:[],orders:[],notifications:[],profileReady:false,moreOrders:false,moreNotifications:false,coupons:publicCoupons};
  sess({user,staff:null,ready:!adminMode||!user,error:''});
  if(!user){if(adminMode)publicData();return}
  if(adminMode){staffStop=onSnapshot(doc(db,'staff',user.uid),s=>{const staff=s.exists()&&s.data().active?{id:s.id,...s.data()}:null;sess({staff,ready:true});if(staff)staffData(staff,user.uid);else {stop(privateStops);state=base();emit();}},()=>sess({ready:true,staff:null,error:'لا يمكن التحقق من صلاحيات الحساب'}));return}
  listen(doc(db,'customers',user.uid),s=>patch({customers:s.exists()?[{id:s.id,...s.data()}]:[],profileReady:true}),customerStops);
  customerHistory(user.uid);
  listen(query(collection(db,'coupons'),where('customerId','==',user.uid)),s=>{personalCoupons=rows(s);patch({coupons:[...publicCoupons,...personalCoupons]})},customerStops);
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
 if(JSON.stringify(old.settings)!==JSON.stringify(next.settings)){if(!old.settingsReady)throw Error('جارٍ التحميل...');changes.push({collection:'settings',id:'main',value:next.settings});}
 if(changes.length)await call('catalogChanges',{changes});
 return next;
}
export const markRead=(ids)=>call('markRead',{ids});
export const getLocal=(k,initial)=>{try{return JSON.parse(localStorage.getItem(k))??initial}catch{return initial}};
export const putLocal=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
export const logout=async()=>{if(!auth)return;try{const {disablePush}=await import('./push');await disablePush()}catch{}return signOut(auth)};

if(configured)setInterval(()=>{if(!session.user)return;const due=state.orders.filter(o=>o.status==='amend'&&Date.now()>=o.revision?.expiresAt);for(const o of due.slice(0,10))if(!pendingExpiry.has(o.id)){pendingExpiry.add(o.id);call('expire',{orderId:o.id}).catch(()=>{}).finally(()=>setTimeout(()=>pendingExpiry.delete(o.id),5000))}},1000);
const pendingExpiry=new Set();
