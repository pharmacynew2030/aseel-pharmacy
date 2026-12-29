import {tr,useLanguage,language,setLanguage,locale,nameOf} from '../i18n';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Users,MessageCircle,Tag,Search,Eye,CalendarDays,CheckCircle2,Info,ExternalLink} from 'lucide-react';
import {active,money,STATUS} from '../domain';
import {Button,Empty,Modal,Badge} from './shared';
const types={vip:'كبار العملاء',returning:'عميل دائم',new:'عميل جديد'};
export function customerRows(data){
 const ordersByUser=new Map();
 for(const o of data.orders.filter(o=>!o.demo)){const list=ordersByUser.get(o.userId)||[];list.push(o);ordersByUser.set(o.userId,list)}
 return data.customers.filter(c=>ordersByUser.has(c.id)).map(c=>{
  const orders=[...ordersByUser.get(c.id)].sort((a,b)=>b.created-a.created),completed=orders.filter(o=>o.status==='delivered');
  return {...c,orders,completed:completed.length,total:completed.reduce((a,o)=>a+(o.bill?.total||0),0),last:orders[0]?.created,kind:completed.length>=(data.settings.vipOrders||5)?'vip':completed.length>1?'returning':'new'};
 });
}
const date=v=>v?new Date(v).toLocaleDateString(locale(),{calendar:'gregory'}):'—';
const whatsappUrl=(phone,message)=>'https://wa.me/'+String(phone||'').replace(/[^0-9]/g,'')+(message?'?text='+encodeURIComponent(message):'');
export default function Customers({data,onCoupon,go,canOrders,canWhatsapp=true,autoCompose=false}){
 const clients=useMemo(()=>customerRows(data),[data.customers,data.orders,data.settings.vipOrders]);
 const [selected,setSelected]=useState([]),[message,setMessage]=useState(''),[offer,setOffer]=useState(''),[query,setQuery]=useState(''),[kind,setKind]=useState('all'),[detail,setDetail]=useState(null),[opened,setOpened]=useState(null),[done,setDone]=useState({});const composer=useRef(null);
 const shown=clients.filter(c=>(kind==='all'||c.kind===kind)&&[c.name,c.phone].some(v=>String(v||'').toLowerCase().includes(query.trim().toLowerCase())));
 useEffect(()=>{if(autoCompose)composer.current?.scrollIntoView({block:'nearest'})},[autoCompose]);
 const eligible=shown.filter(c=>canWhatsapp&&c.whatsappOptIn&&c.phone);
 const target=clients.filter(c=>canWhatsapp&&selected.includes(c.id)&&c.whatsappOptIn&&c.phone);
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
  <div className="section-head admin-title"><div><h1><Users size={31}/> {tr("إدارة العملاء")}</h1><p>{tr("عرض سجل العملاء وإرسال العروض والكوبونات للمحددين.")}</p></div></div>
  <section className="panel customer-panel">
   <div className="customer-toolbar">
    <Button disabled={!canWhatsapp} variant="whatsapp" onClick={showComposer}><MessageCircle size={21}/> {tr("إرسال عرض عبر واتساب")}</Button>
    {tr(onCoupon&&<Button variant="secondary" disabled={target.length!==1} onClick={()=>onCoupon(target[0].phone)} title={tr("اختر عميلاً واحداً لإضافة كوبون خاص")}><Tag size={19}/> {tr("إضافة كوبون خاص")}</Button>)}
    <label className="select-all"><input type="checkbox" checked={eligible.length>0&&eligible.every(c=>selected.includes(c.id))} disabled={!eligible.length} onChange={selectAll}/> {tr("تحديد كل الموافقين")}</label>
    <span className="selection-count">{tr("العملاء المحددون:")} <strong>{tr(target.length)}</strong></span>
   </div>
   <div className="filters customer-filters"><div className="input-with-icon"><Search size={19}/><input aria-label={tr("البحث باسم العميل أو رقم الجوال")} value={query} onChange={e=>setQuery(e.target.value)} placeholder={tr("البحث باسم العميل أو رقم الجوال...")}/></div><select aria-label={tr("تصنيف العميل")} value={kind} onChange={e=>setKind(e.target.value)}><option value="all">{tr("تصنيف العميل: الكل")}</option>{tr(Object.entries(types).map(([k,v])=><option key={k} value={k}>{tr(v)}</option>))}</select></div>
   <div className="table-scroll"><table className="customers-table"><thead><tr><th>{tr("تحديد")}</th><th>{tr("اسم العميل")}</th><th>{tr("رقم الجوال")}</th><th>{tr("الطلبات المكتملة")}</th><th>{tr("إجمالي المشتريات")}</th><th>{tr("آخر طلب")}</th><th>{tr("تصنيف التفاعل")}</th><th>{tr("الإجراءات")}</th></tr></thead><tbody>{tr(shown.map(c=><tr key={c.id}>
    <td><input aria-label={tr('تحديد '+c.name)} type="checkbox" title={tr(c.whatsappOptIn?'تحديد لإرسال العرض':'لم يوافق على عروض واتساب')} disabled={!canWhatsapp||!c.whatsappOptIn||!c.phone} checked={target.some(t=>t.id===c.id)} onChange={e=>choose(e.target.checked?[...selected,c.id]:selected.filter(i=>i!==c.id))}/></td>
    <td><strong>{tr(c.name)}</strong></td><td dir="ltr">{tr(c.phone)}</td><td><span className="count-pill">{tr(c.completed)}</span></td><td>{tr(money(c.total))}</td><td>{tr(date(c.last))}</td><td><span className={'customer-kind '+c.kind}>{tr(types[c.kind])}</span></td>
    <td><div className="customer-row-actions">{tr(onCoupon&&<Button variant="secondary" disabled={!c.phone} onClick={()=>onCoupon(c.phone)}><Tag size={15}/> {tr("كوبون")}</Button>)}<Button variant="whatsapp" disabled={!canWhatsapp||!c.whatsappOptIn||!c.phone} title={tr(c.whatsappOptIn?'تجهيز عرض عبر واتساب':'لم يوافق على العروض')} onClick={()=>composeFor(c)} aria-label={tr('عرض واتساب لـ '+c.name)}><MessageCircle size={18}/></Button><Button variant="secondary" onClick={()=>setDetail(c.id)}><Eye size={16}/> {tr("عرض")}</Button></div></td>
   </tr>))}</tbody></table>{tr(!shown.length&&<Empty>{tr(clients.length?'لا توجد نتائج للبحث.':'لا يوجد عملاء بطلبات بعد. سيظهر العملاء هنا تلقائياً بعد تسجيل أول طلب.')}</Empty>)}</div>
   {tr(!clients.length&&<p className="admin-help"><Info size={17}/> {tr("اختيار العملاء وإرسال العروض يتفعّلان تلقائياً عند وجود عملاء وافقوا على عروض واتساب.")}</p>)}
   {tr(clients.length>0&&!eligible.length&&<p className="admin-help"><Info size={17}/> {tr("لا يوجد عملاء موافقون على عروض واتساب ضمن نتائج البحث الحالية.")}</p>)}
  </section>
  {tr(canWhatsapp&&<section className="panel whatsapp-composer" ref={composer} aria-label={tr("إرسال العروض عبر واتساب يدوياً")}>
   <div className="section-head"><h2><MessageCircle size={23}/> {tr("إرسال العروض عبر واتساب يدوياً")}</h2><span className="selection-count">{tr(target.length)} {tr("محدد")}</span></div>
   <div className="whatsapp-grid"><div>
    <label>{tr("اختيار عرض من العروض")}<select value={offer} onChange={e=>{const id=e.target.value;setOffer(id);const o=offers.find(x=>x.id===id);if(o)setMessage(o.name+' — خصم '+(o.type==='fixed'?money(o.value):o.value+'%'));resetProgress()}}><option value="">{tr("رسالة مخصصة أو اختيار عرض...")}</option>{tr(offers.map(o=><option key={o.id} value={o.id}>{nameOf(o)}</option>))}</select></label>
    <label>{tr("رسالة العرض")}<textarea value={message} onChange={e=>{setMessage(e.target.value);resetProgress()}} placeholder={tr("اكتب رسالة العرض للعملاء هنا...")}/></label>
   </div><div className="notice manual-send-info"><h3><Info size={19}/> {tr("إرسال يدوي، محادثة تلو الأخرى")}</h3><p>{tr("ستفتح محادثة واتساب لكل عميل موافق. اضغط إرسال بنفسك في واتساب ثم ارجع لتأكيد الإرسال هنا. لا يوجد إرسال آلي أو جماعي.")}</p>{tr(message.trim()&&<div className="message-preview"><strong>{tr("معاينة الرسالة")}</strong><p>{tr(message)}</p></div>)}</div></div>
   <div className="whatsapp-footer"><div aria-live="polite"><strong>{tr("تم تأكيد الإرسال:")} {tr(sent)} {tr("من")} {tr(target.length)}</strong>{tr(skipped>0&&<small> {tr("· تم تخطي")} {tr(skipped)}</small>)}{tr(next&&<p>{tr("العميل التالي:")} {tr(next.name)}</p>)}{tr(!target.length?<p>{tr("حدد أولاً عميلاً وافق على تلقي العروض.")}</p>:!message.trim()?<p>{tr("اختر عرضاً أو اكتب رسالة لتفعيل الزر.")}</p>:!next?<p>{tr("انتهت قائمة المحادثات المحددة.")}</p>:null)}</div>
    <div className="action-wrap"><Button variant="whatsapp" disabled={!next||!message.trim()} onClick={open}><MessageCircle size={20}/>{tr(opened===next?.id?'إعادة فتح واتساب':'فتح واتساب للعميل التالي')}<ExternalLink size={16}/></Button>{tr(next&&opened===next.id&&<><Button onClick={()=>mark('sent')}><CheckCircle2 size={18}/> {tr("تأكيد الإرسال يدوياً")}</Button><Button variant="secondary" onClick={()=>mark('skipped')}>{tr("تخطي العميل")}</Button></>)}</div>
   </div>
  </section>)}
  {tr(chosenCustomer&&<Modal title={tr('سجل العميل: '+chosenCustomer.name)} onClose={()=>setDetail(null)}><div className="customer-profile"><p dir="ltr">{tr(chosenCustomer.phone)}</p><p>{tr(chosenCustomer.completed)} {tr("طلب مكتمل ·")} {tr(money(chosenCustomer.total))}</p>{tr(canWhatsapp&&<a className="btn whatsapp" href={whatsappUrl(chosenCustomer.phone)} target="_blank" rel="noreferrer"><MessageCircle size={18}/> {tr("تواصل مع العميل بشأن طلباته")}</a>)}</div><div className="table-scroll"><table><thead><tr><th>{tr("الطلب")}</th><th>{tr("التاريخ")}</th><th>{tr("الحالة")}</th><th>{tr("القيمة")}</th>{tr(canOrders&&<th>{tr("الإجراءات")}</th>)}</tr></thead><tbody>{tr(chosenCustomer.orders.map(o=><tr key={o.id}><td>#{tr(o.number)}</td><td>{tr(date(o.created))}</td><td><Badge status={o.status}/></td><td>{tr(money(o.bill?.total||0))}</td>{tr(canOrders&&<td><Button variant="secondary" onClick={()=>{setDetail(null);go('order/'+o.id)}}>{tr("عرض الطلب")}</Button></td>)}</tr>))}</tbody></table></div></Modal>)}
 </>;
}
