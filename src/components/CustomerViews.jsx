import React,{useState} from 'react';
import {User,UserCircle,Package,Bell,Heart,MapPin,Tag,Lock,Pencil,Mail,Phone,Settings,LogOut,ChevronLeft,ChevronRight,Headset,MessageCircle,CheckCircle,Globe,PhoneCall,ArrowUpRight,ArrowUpLeft} from 'lucide-react';
import {tr,language,setLanguage} from '../i18n';
import {Button,Modal} from './shared';
import {DevicePush} from './DevicePush';
import {call,resetCustomerPassword} from '../firebase';

export function LanguageButton(){const en=language()==='en';return <button type="button" className="language-button" aria-label={en?'التبديل إلى العربية':'Switch to English'} onClick={()=>setLanguage(en?'ar':'en')}><Globe size={17}/><span>{en?'العربية':'English'}</span></button>}
export function PageHeading({title,icon:Icon,back,children}){const Arrow=language()==='en'?ChevronRight:ChevronLeft;return <div className="customer-page-title"><h1>{Icon&&<Icon aria-hidden size={30}/>} {tr(title)}</h1>{back&&<button className="page-back" onClick={back}>{tr("العودة")}<Arrow size={19}/></button>}{children}</div>}
export function AccountView({customer,session,unread,go,say,onLogout}){
 const [edit,setEdit]=useState(false),[name,setName]=useState(customer.name),[busy,setBusy]=useState(false),[error,setError]=useState(''),[reset,setReset]=useState(false);
 const offers=customer.whatsappOptIn===true;
 const save=async(nextName,nextOffers,close=false)=>{setBusy(true);setError('');try{await call('profile',{name:nextName.trim(),phone:customer.phone,whatsappOptIn:nextOffers});say('تم حفظ البيانات');if(close)setEdit(false)}catch(e){setError(e.message)}finally{setBusy(false)}};
 const provider=session.user?.providerData?.some(p=>p.providerId==='password');
 const links=[['account','الملف الشخصي',User],['orders','طلباتي',Package],['notifications','الإشعارات',Bell],['favorites','المفضلة',Heart],['addresses','مواقعي المحفوظة',MapPin],['coupons','كوبوناتي',Tag],['password','تغيير كلمة المرور',Lock]];
 return <><PageHeading title="الملف الشخصي" icon={User} back={()=>go('home')}/><div className="account-layout">
 <nav className="account-menu panel" aria-label={tr("حسابي")}>{links.map(([r,label,I])=><button key={r} type="button" className={r==='account'?'active':''} onClick={()=>r==='password'?setReset(true):go(r)}><I size={24}/><span>{tr(label)}</span>{r==='notifications'&&unread>0&&<b className="unread-count">{unread}</b>}</button>)}</nav>
 <div className="account-body">
 <section className="panel profile-summary"><div className="profile-avatar"><User size={55} fill="currentColor" strokeWidth={1.4}/></div><div className="profile-identity"><h2>{customer.name}</h2><p><Phone size={18}/><bdi>{customer.phone}</bdi></p><p><Mail size={18}/><bdi>{customer.email}</bdi></p></div><Button variant="outline" onClick={()=>{setName(customer.name);setError('');setEdit(true)}}><Pencil size={17}/>{tr("تعديل البيانات")}</Button></section>
 <section className="panel account-card"><h2><User size={23}/>{tr("البيانات الشخصية")}</h2>{[[User,'الاسم الكامل',customer.name],[Phone,'رقم الجوال',customer.phone],[Mail,'البريد الإلكتروني',customer.email]].map(([I,l,v])=><div className="profile-data-row" key={l}><span><I size={20}/>{tr(l)}</span><b><bdi>{v||'—'}</bdi></b></div>)}</section>
 <section className="panel account-card"><h2><Settings size={23}/>{tr("إعدادات الحساب")}</h2><div className="profile-data-row"><span><Bell size={20}/>{tr("إشعارات الطلبات")}</span><Button variant="outline" onClick={()=>go('notifications')}>{tr("عرض")}</Button></div><div className="profile-data-row"><span><MessageCircle size={20}/>{tr("استقبال العروض عبر واتساب")}</span><button type="button" role="switch" aria-label={tr("استقبال العروض عبر واتساب")} aria-checked={offers} disabled={busy} className={'account-switch '+(offers?'on':'')} onClick={()=>save(customer.name,!offers)}><i/></button></div>{error&&!edit&&<p className="error-line">{tr(error)}</p>}</section>
 <DevicePush uid={session.user?.uid}/>
 <Button variant="outline-danger" className="btn outline-danger logout-account" onClick={onLogout}><LogOut size={23}/>{tr("تسجيل الخروج")}</Button></div></div>
 {edit&&<Modal title={tr("تعديل الملف الشخصي")} onClose={()=>!busy&&setEdit(false)}><form onSubmit={e=>{e.preventDefault();save(name,offers,true)}}><label>{tr("الاسم الكامل")}<input required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label><label>{tr("رقم الجوال")}<input value={customer.phone} readOnly/></label><label>{tr("البريد الإلكتروني")}<input value={customer.email||''} readOnly/></label><p>{tr("لتغيير رقم الجوال المرتبط بحسابك، تواصل مع الصيدلية.")}</p>{error&&<p className="error-line">{tr(error)}</p>}<button className="btn primary" disabled={busy} type="submit">{tr("حفظ التعديلات")}</button></form></Modal>}
 {reset&&<Modal title={tr("تغيير كلمة المرور")} onClose={()=>setReset(false)}>{provider?<><p>{tr("سنرسل رابط تغيير كلمة المرور إلى بريدك الإلكتروني.")}</p><p><bdi>{customer.email}</bdi></p><Button disabled={busy} onClick={async()=>{setBusy(true);try{await resetCustomerPassword(customer.email);say('تم إرسال رابط إعادة تعيين كلمة المرور');setReset(false)}catch(e){setError(e.message)}finally{setBusy(false)}}}><Mail size={18}/>{tr("إرسال الرابط")}</Button>{error&&<p className="error-line">{tr(error)}</p>}</>:<p>{tr("تم تسجيل الدخول بحساب Google. غيّر كلمة المرور من إعدادات حساب Google.")}</p>}</Modal>}
 </>;
}
// WhatsApp's familiar handset inside the speech-bubble silhouette.
export function WhatsAppIcon({size=24,className=''}){return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" focusable="false"><path d="M12.1 2.2a9.7 9.7 0 0 0-8.38 14.57l-1.35 4.96 5.1-1.34A9.7 9.7 0 1 0 12.1 2.2Z" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round"/><path fill="currentColor" d="M17.05 14.06c-.28-.14-1.64-.81-1.9-.90-.25-.09-.44-.14-.62.14-.19.27-.72.9-.88 1.09-.16.18-.32.20-.60.07-.28-.14-1.17-.43-2.23-1.37-.83-.73-1.38-1.64-1.54-1.92-.16-.28-.02-.43.12-.56.13-.12.28-.32.41-.48.14-.16.19-.28.28-.46.09-.19.05-.35-.02-.49-.07-.14-.63-1.51-.86-2.07-.23-.54-.46-.46-.63-.47l-.53-.01c-.18 0-.48.07-.74.35-.25.27-.97.95-.97 2.32s.99 2.69 1.13 2.87c.14.19 1.95 2.98 4.73 4.18.66.29 1.18.46 1.58.59.67.21 1.27.18 1.75.11.53-.08 1.64-.67 1.87-1.32.23-.65.23-1.2.16-1.32-.07-.12-.25-.19-.53-.33Z"/></svg>}
export function ContactView({phone,whatsapp,go}){
 const Arrow=language()==='en'?ArrowUpRight:ArrowUpLeft;
 return <div className="contact-page">
  <PageHeading title="تواصل معنا" icon={Headset} back={()=>go('home')}/>
  <section className="contact-hero">
   <div className="contact-hero-emblem" aria-hidden="true"><div className="contact-hero-orbit"/><div className="contact-hero-tile"><Headset size={43} strokeWidth={1.9}/></div><span className="contact-hero-bubble"><MessageCircle size={21} fill="currentColor" strokeWidth={1.5}/><i/><i/><i/></span><span className="contact-hero-sparkle">✦</span></div>
   <div className="contact-hero-copy"><h2>{tr("نحن هنا لمساعدتك")}</h2><p>{tr("تواصل معنا لأي استفسار أو طلب مساعدة حول خدماتنا.")}</p></div>
  </section>
  <section className="contact-options" aria-label={tr("طرق التواصل السريعة")}>
   <h2 className="contact-options-heading">{tr("طرق التواصل السريعة")}</h2>
   {phone?<div className="contact-options-grid">
    <article className="contact-option contact-option-wa">
     <div className="contact-option-main"><span className="contact-option-symbol"><WhatsAppIcon size={37}/></span><div className="contact-option-copy"><h3>{tr("تواصل عبر واتساب")}</h3><p>{tr("تواصل مباشرة مع فريق الصيدلية.")}</p></div></div>
     <a className="contact-action contact-action-wa" href={whatsapp} target="_blank" rel="noreferrer"><WhatsAppIcon size={21}/><span>{tr("تواصل الآن")}</span><Arrow size={18} className="contact-action-arrow"/></a>
    </article>
    <article className="contact-option contact-option-phone">
     <div className="contact-option-main"><span className="contact-option-symbol"><PhoneCall size={34} strokeWidth={2}/></span><div className="contact-option-copy"><h3>{tr("اتصل بنا")}</h3><p>{tr("رقم الصيدلية")}</p><bdi className="contact-phone-number" dir="ltr">{phone}</bdi></div></div>
     <a className="contact-action contact-action-phone" href={'tel:'+phone}><PhoneCall size={20}/><span>{tr("اتصل الآن")}</span><Arrow size={18} className="contact-action-arrow"/></a>
    </article>
   </div>:<p className="notice">{tr("رقم التواصل غير مضبوط بعد من إعدادات الأدمن.")}</p>}
  </section>
 </div>
}
