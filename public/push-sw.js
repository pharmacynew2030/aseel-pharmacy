// No app shell caching: preserve instant releases and existing Firestore synchronization.
const admin=new URL(self.location.href).searchParams.get('mode')==='admin';
const mode=admin?'admin':'customer';
const base=new URL('./',self.location.href);
const appUrl=admin?new URL('admin.html',base):base;
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
function belongs(client){
 try{const url=new URL(client.url);return url.origin===appUrl.origin&&(admin?url.pathname===appUrl.pathname:(url.pathname===appUrl.pathname||url.pathname===new URL('index.html',base).pathname));}catch{return false}
}
self.addEventListener('push',event=>event.waitUntil((async()=>{
 let n;try{n=event.data.json()}catch{return}
 if(!n||n.mode!==mode||typeof n.title!=='string')return;
 const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
 // Always display the push as required by browser user-visible push policies.
 // In the foreground suppress the OS sound where supported; Firestore retains its original sound.
 const foreground=!n.test&&clients.some(c=>belongs(c)&&c.visibilityState==='visible'&&c.focused);
 const route=/^(?:order\/[A-Za-z0-9_-]+|reviews|notifications)$/.test(n.route)?n.route:'notifications';
 await self.registration.showNotification(n.title,{body:n.body,tag:'aseel-'+String(n.id),icon:new URL('aseel-icon-192.png',base).href,badge:new URL('aseel-icon-192.png',base).href,data:{route},silent:foreground});
})()));
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const route=event.notification.data?.route;
  const url=new URL(appUrl);url.hash=/^(?:order\/[A-Za-z0-9_-]+|reviews|notifications)$/.test(route)?route:'notifications';
  const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const client=clients.find(belongs);
  if(client){try{await client.navigate(url.href);await client.focus();return}catch{}}
  await self.clients.openWindow(url.href);
 })());
});
