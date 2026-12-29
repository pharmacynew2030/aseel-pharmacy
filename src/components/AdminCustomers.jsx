import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Users,MessageCircle,Tag,Search,Eye,CalendarDays,CheckCircle2,Info,ExternalLink} from 'lucide-react';
import {active,money,STATUS} from '../domain';
import {Button,Empty,Modal,Badge} from './shared';
const types={vip:'كبار العملاء',returning:'عميل دائم',new:'عميل جديد'};
export function customerRows(data){
 const ordersByUser=new Map();
 for(const o of data.orders){const list=ordersByUser.get(o.userId)||[];list.push(o);ordersByUser.set(o.userId,list)}
 return data.customers.filter(c=>ordersByUser.has(c.id)).map(c=>{
  const orders=[...ordersByUser.get(c.id)].sort((a,b)=>b.created-a.created),completed=orders.filter(o=>o.status==='delivered');
  return {...c,orders,completed:completed.length,total:completed.reduce((a,o)=>a+(o.bill?.total||0),0),last:orders[0]?.created,kind:completed.length>=(data.settings.vipOrders||5)?'vip':completed.length>1?'returning':'new'};
 });
}
const date=v=>v?new Date(v).toLocaleDateString('ar-SA',{calendar:'gregory'}):'—';
const whatsappUrl=(phone,message)=>'https://wa.me/'+String(phone||'').replace(/[^0-9]/g,'')+(message?'?text='+encodeURIComponent(message):'');
export default function Customers({data,onCoupon,go,canOrders,autoCompose=false}){
 const clients=useMemo(()=>customerRows(data),[data.customers,data.orders,data.settings.vipOrders]);
 const [selected,setSelected]=useState([]),[message,setMessage]=useState(''),[offer,setOffer]=useState(''),[query,setQuery]=useState(''),[kind,setKind]=useState('all'),[detail,setDetail]=useState(null),[opened,setOpened]=useState(null),[done,setDone]=useState({});const composer=useRef(null);
 const shown=clients.filter(c=>(kind==='all'||c.kind===kind)&&[c.name,c.phone].some(v=>String(v||'').toLowerCase().includes(query.trim().toLowerCase())));
 useEffect(()=>{if(autoCompose)composer.current?.scrollIntoView({block:'nearest'})},[autoCompose]);
 const eligible=shown.filter(c=>c.whatsappOptIn&&c.phone);
 const target=clients.filter(c=>selected.includes(c.id)&&c.whatsappOptIn&&c.phone);
 const next=target.find(c=>!done[c.id]),sent=target.filter(c=>done[c.id]==='sent').length,skipped=target.filter(c=>done[c.id]==='skipped').length;
 const resetProgress=()=>{setOpened(null);setDone({})};
 const choose=ids=>{setSelected(ids);resetProgress()};
 const selectAll=()=>choose(eligible.every(c=>selected.includes(c.id))?selected.filter(id=>!eligible.some(c=>c.id===id)):[...new Set([...selected,...eligible.map(c=>c.id)])]);
 const showComposer=()=>composer.current?.scrollIntoView({behavior:'smooth',block:'nearest'});
 const composeFor=c=>{choose([c.id]);showComposer()};
 const open=()=>{if(!next||!message.trim())return;window.open(whatsappUrl(next.phone,message.trim()),'_blank','noopener,noreferrer');setOpened(next.id)};
 const mark=status=>{if(!next||opened!==next.id)return;setDone(d=>({...d,[next.id]:status}));setOpened(null)};
 const offers=data.offers.filter(o=>active(o));
 const chosenCustomer=clients.find(c=>c.id===detail);
 return <>
  <div className="section-head admin-title"><div><h1><Users size={31}/> إدارة العملاء</h1><p>عرض سجل العملاء وإرسال العروض والكوبونات للمحددين.</p></div></div>
  <section className="panel customer-panel">
   <div className="customer-toolbar">
    <Button variant="whatsapp" onClick={showComposer}><MessageCircle size={21}/> إرسال عرض عبر واتساب</Button>
    {onCoupon&&<Button variant="secondary" disabled={target.length!==1} onClick={()=>onCoupon(target[0].phone)} title="اختر عميلاً واحداً لإضافة كوبون خاص"><Tag size={19}/> إضافة كوبون خاص</Button>}
    <label className="select-all"><input type="checkbox" checked={eligible.length>0&&eligible.every(c=>selected.includes(c.id))} disabled={!eligible.length} onChange={selectAll}/> تحديد كل الموافقين</label>
    <span className="selection-count">العملاء المحددون: <strong>{target.length}</strong></span>
   </div>
   <div className="filters customer-filters"><div className="input-with-icon"><Search size={19}/><input aria-label="البحث باسم العميل أو رقم الجوال" value={query} onChange={e=>setQuery(e.target.value)} placeholder="البحث باسم العميل أو رقم الجوال..."/></div><select aria-label="تصنيف العميل" value={kind} onChange={e=>setKind(e.target.value)}><option value="all">تصنيف العميل: الكل</option>{Object.entries(types).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div>
   <div className="table-scroll"><table className="customers-table"><thead><tr><th>تحديد</th><th>اسم العميل</th><th>رقم الجوال</th><th>الطلبات المكتملة</th><th>إجمالي المشتريات</th><th>آخر طلب</th><th>تصنيف التفاعل</th><th>الإجراءات</th></tr></thead><tbody>{shown.map(c=><tr key={c.id}>
    <td><input aria-label={'تحديد '+c.name} type="checkbox" title={c.whatsappOptIn?'تحديد لإرسال العرض':'لم يوافق على عروض واتساب'} disabled={!c.whatsappOptIn||!c.phone} checked={target.some(t=>t.id===c.id)} onChange={e=>choose(e.target.checked?[...selected,c.id]:selected.filter(i=>i!==c.id))}/></td>
    <td><strong>{c.name}</strong></td><td dir="ltr">{c.phone}</td><td><span className="count-pill">{c.completed}</span></td><td>{money(c.total)}</td><td>{date(c.last)}</td><td><span className={'customer-kind '+c.kind}>{types[c.kind]}</span></td>
    <td><div className="customer-row-actions">{onCoupon&&<Button variant="secondary" disabled={!c.phone} onClick={()=>onCoupon(c.phone)}><Tag size={15}/> كوبون</Button>}<Button variant="whatsapp" disabled={!c.whatsappOptIn||!c.phone} title={c.whatsappOptIn?'تجهيز عرض عبر واتساب':'لم يوافق على العروض'} onClick={()=>composeFor(c)} aria-label={'عرض واتساب لـ '+c.name}><MessageCircle size={18}/></Button><Button variant="secondary" onClick={()=>setDetail(c.id)}><Eye size={16}/> عرض</Button></div></td>
   </tr>)}</tbody></table>{!shown.length&&<Empty>{clients.length?'لا توجد نتائج للبحث.':'لا يوجد عملاء بطلبات بعد. سيظهر العملاء هنا تلقائياً بعد تسجيل أول طلب.'}</Empty>}</div>
   {!clients.length&&<p className="admin-help"><Info size={17}/> اختيار العملاء وإرسال العروض يتفعّلان تلقائياً عند وجود عملاء وافقوا على عروض واتساب.</p>}
   {clients.length>0&&!eligible.length&&<p className="admin-help"><Info size={17}/> لا يوجد عملاء موافقون على عروض واتساب ضمن نتائج البحث الحالية.</p>}
  </section>
  <section className="panel whatsapp-composer" ref={composer} aria-label="إرسال العروض عبر واتساب يدوياً">
   <div className="section-head"><h2><MessageCircle size={23}/> إرسال العروض عبر واتساب يدوياً</h2><span className="selection-count">{target.length} محدد</span></div>
   <div className="whatsapp-grid"><div>
    <label>اختيار عرض من العروض<select value={offer} onChange={e=>{const id=e.target.value;setOffer(id);const o=offers.find(x=>x.id===id);if(o)setMessage(o.name+' — خصم '+(o.type==='fixed'?money(o.value):o.value+'%'));resetProgress()}}><option value="">رسالة مخصصة أو اختيار عرض...</option>{offers.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
    <label>رسالة العرض<textarea value={message} onChange={e=>{setMessage(e.target.value);resetProgress()}} placeholder="اكتب رسالة العرض للعملاء هنا..."/></label>
   </div><div className="notice manual-send-info"><h3><Info size={19}/> إرسال يدوي، محادثة تلو الأخرى</h3><p>ستفتح محادثة واتساب لكل عميل موافق. اضغط إرسال بنفسك في واتساب ثم ارجع لتأكيد الإرسال هنا. لا يوجد إرسال آلي أو جماعي.</p>{message.trim()&&<div className="message-preview"><strong>معاينة الرسالة</strong><p>{message}</p></div>}</div></div>
   <div className="whatsapp-footer"><div aria-live="polite"><strong>تم تأكيد الإرسال: {sent} من {target.length}</strong>{skipped>0&&<small> · تم تخطي {skipped}</small>}{next&&<p>العميل التالي: {next.name}</p>}{!target.length?<p>حدد أولاً عميلاً وافق على تلقي العروض.</p>:!message.trim()?<p>اختر عرضاً أو اكتب رسالة لتفعيل الزر.</p>:!next?<p>انتهت قائمة المحادثات المحددة.</p>:null}</div>
    <div className="action-wrap"><Button variant="whatsapp" disabled={!next||!message.trim()} onClick={open}><MessageCircle size={20}/>{opened===next?.id?'إعادة فتح واتساب':'فتح واتساب للعميل التالي'}<ExternalLink size={16}/></Button>{next&&opened===next.id&&<><Button onClick={()=>mark('sent')}><CheckCircle2 size={18}/> تأكيد الإرسال يدوياً</Button><Button variant="secondary" onClick={()=>mark('skipped')}>تخطي العميل</Button></>}</div>
   </div>
  </section>
  {chosenCustomer&&<Modal title={'سجل العميل: '+chosenCustomer.name} onClose={()=>setDetail(null)}><div className="customer-profile"><p dir="ltr">{chosenCustomer.phone}</p><p>{chosenCustomer.completed} طلب مكتمل · {money(chosenCustomer.total)}</p><a className="btn whatsapp" href={whatsappUrl(chosenCustomer.phone)} target="_blank" rel="noreferrer"><MessageCircle size={18}/> تواصل مع العميل بشأن طلباته</a></div><div className="table-scroll"><table><thead><tr><th>الطلب</th><th>التاريخ</th><th>الحالة</th><th>القيمة</th>{canOrders&&<th>الإجراءات</th>}</tr></thead><tbody>{chosenCustomer.orders.map(o=><tr key={o.id}><td>#{o.number}</td><td>{date(o.created)}</td><td><Badge status={o.status}/></td><td>{money(o.bill?.total||0)}</td>{canOrders&&<td><Button variant="secondary" onClick={()=>{setDetail(null);go('order/'+o.id)}}>عرض الطلب</Button></td>}</tr>)}</tbody></table></div></Modal>}
 </>;
}
