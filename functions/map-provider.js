// A browser map key is intentionally public. Never put a server/account secret here.
// Only a domain-restricted TomTom browser key is accepted; no arbitrary style URLs.
export const normalizeMapProvider=value=>{
 if(value==null)return {provider:'openfreemap',tomtomBrowserKey:''};
 if(!['openfreemap','tomtom'].includes(value.provider)||typeof value.tomtomBrowserKey!=='string')return null;
 const key=value.tomtomBrowserKey.trim();
 if(key&&!/^[A-Za-z0-9_-]{12,128}$/.test(key))return null;
 if(value.provider==='tomtom'&&!key)return null;
 return {provider:value.provider,tomtomBrowserKey:key};
};
export const tomtomStyle=mode=>'https://api.tomtom.com/maps/orbis/assets/styles/0.*/style?apiVersion=1&map='+(mode==='satellite'?'basic_street-satellite':'basic_street-light');
export function tomtomRequest(url,key){
 try{
  const u=new URL(url);
  if(u.protocol==='https:'&&(u.hostname==='api.tomtom.com'||u.hostname.endsWith('.api.tomtom.com')))return {url,headers:{'TomTom-Api-Key':key}};
 }catch{}
 return {url};
}
