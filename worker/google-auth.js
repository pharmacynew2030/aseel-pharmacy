const enc=new TextEncoder();
const b64=bytes=>btoa(Array.from(bytes,b=>String.fromCharCode(b)).join('')).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));
const json=s=>JSON.parse(new TextDecoder().decode(unb64(s)));
const now=()=>Math.floor(Date.now()/1000);
const alg={name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'};
let oauthCache,keysCache;
export class HttpsError extends Error{constructor(code,message){super(message);this.code=code}}
const unauthorized=()=>new HttpsError('unauthenticated','سجّل الدخول من جديد');
export function googleCredentials(env,fetcher=fetch){
 const project=env.FIREBASE_PROJECT;
 if(!/^[a-z][a-z0-9-]{4,29}$/.test(project))throw Error('Invalid project config');
 const sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT||'{}');
 if(sa.project_id!==project||!sa.client_email||!sa.private_key)throw Error('Missing service account');
 async function accessToken(){
  if(oauthCache?.email===sa.client_email&&oauthCache.expires>now()+90)return oauthCache.token;
  const key=await crypto.subtle.importKey('pkcs8',unb64(sa.private_key.replace(/-----[^-]+-----|\s/g,'')),alg,false,['sign']);
  const part=[{alg:'RS256',typ:'JWT'},{iss:sa.client_email,scope:'https://www.googleapis.com/auth/cloud-platform',aud:'https://oauth2.googleapis.com/token',iat:now(),exp:now()+3600}].map(o=>b64(enc.encode(JSON.stringify(o)))).join('.');
  const sig=b64(new Uint8Array(await crypto.subtle.sign(alg,key,enc.encode(part))));
  const res=await fetcher('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:part+'.'+sig})});
  const d=await res.json();if(!res.ok||!d.access_token)throw Error('Google authorization failed');
  oauthCache={email:sa.client_email,token:d.access_token,expires:now()+Number(d.expires_in||3600)};return d.access_token;
 }
 async function identity(method,body){
  const res=await fetcher('https://identitytoolkit.googleapis.com/v1/projects/'+project+'/accounts'+method,{method:'POST',headers:{Authorization:'Bearer '+await accessToken(),'Content-Type':'application/json'},body:JSON.stringify(body)});
  const d=await res.json();if(!res.ok){if(d.error?.message==='EMAIL_EXISTS')throw new HttpsError('already-exists','اسم المستخدم مسجل بالفعل');throw Error('Identity request failed')}
  return d;
 }
 const auth={
  async createUser({disabled,...v}){const d=await identity('',{...v,disabled:!!disabled});return {uid:d.localId}},
  async updateUser(uid,{disabled,...v}){return identity(':update',{localId:uid,...v,...(disabled===undefined?{}:{disableUser:disabled})})},
  deleteUser:uid=>identity(':delete',{localId:uid}),
  revokeRefreshTokens:uid=>identity(':update',{localId:uid,validSince:String(now())})
 };
 async function verifyToken(token){
  try{
   if(token.length>10000)throw unauthorized();
   const parts=token.split('.');if(parts.length!==3)throw unauthorized();
   const [h,p,s]=parts,header=json(h),claims=json(p);
   if(header.alg!=='RS256'||typeof header.kid!=='string'||claims.aud!==project||claims.iss!=='https://securetoken.google.com/'+project||!claims.sub||typeof claims.sub!=='string'||claims.sub.length>128||!Number.isInteger(claims.exp)||claims.exp<=now()||!Number.isInteger(claims.iat)||claims.iat>now()+30||!Number.isInteger(claims.auth_time)||claims.auth_time>now()+30)throw unauthorized();
   if(!keysCache||keysCache.expires<now()){
    const r=await fetcher('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');if(!r.ok)throw Error('Verification keys unavailable');
    const d=await r.json(),ttl=Number(r.headers.get('cache-control')?.match(/max-age=(\d+)/)?.[1]||300);
    keysCache={keys:d.keys,expires:now()+Math.min(ttl,21600)};
   }
   const jwk=keysCache.keys.find(k=>k.kid===header.kid);if(!jwk)throw unauthorized();
   const key=await crypto.subtle.importKey('jwk',jwk,alg,false,['verify']);
   if(!await crypto.subtle.verify(alg,key,unb64(s),enc.encode(h+'.'+p)))throw unauthorized();
   // Verify disabled/revoked accounts before privileged writes or reading private data.
   const {users}=await identity(':lookup',{localId:[claims.sub]});
   const u=users?.[0];if(!u||u.disabled||Number(u.validSince||0)>claims.auth_time)throw unauthorized();
   return {uid:claims.sub,token:claims};
  }catch(e){if(e instanceof HttpsError)throw e;throw unauthorized()}
 }
 return {project,accessToken,auth,verifyToken};
}
