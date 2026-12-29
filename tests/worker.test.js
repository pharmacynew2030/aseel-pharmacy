import test from 'node:test';
import assert from 'node:assert/strict';
import {googleCredentials} from '../worker/google-auth.js';
import {createWorker} from '../worker/index.js';

const b64=o=>Buffer.from(typeof o==='string'?o:JSON.stringify(o)).toString('base64url');
test('verify signed Firebase tokens, reject forged/expired and revoked tokens; OAuth stays in Worker',async()=>{
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const jwk=await crypto.subtle.exportKey('jwk',pair.publicKey);jwk.kid='unit-key';
 const pkcs8=Buffer.from(await crypto.subtle.exportKey('pkcs8',pair.privateKey)).toString('base64');
 const env={FIREBASE_PROJECT:'demo-aseel',FIREBASE_SERVICE_ACCOUNT:JSON.stringify({project_id:'demo-aseel',client_email:'test@demo-aseel.iam.gserviceaccount.com',private_key:'-----BEGIN PRIVATE KEY-----\n'+pkcs8+'\n-----END PRIVATE KEY-----'})};
 const n=Math.floor(Date.now()/1000);let disabled=false,validSince=0;
 const mock=async(url,options)=>{
  if(url.includes('/jwk/'))return Response.json({keys:[jwk]});
  if(url.includes('oauth2')){assert(options.body.get('assertion').split('.').length===3);return Response.json({access_token:'server-only-token',expires_in:3600})}
  assert.equal(options.headers.Authorization,'Bearer server-only-token');assert(url.endsWith(':lookup'));
  return Response.json({users:[{localId:'uid',disabled,validSince:String(validSince)}]});
 };
 const g=googleCredentials(env,mock);
 const claims={aud:'demo-aseel',iss:'https://securetoken.google.com/demo-aseel',sub:'uid',iat:n,auth_time:n,exp:n+3600};
 async function token(c=claims){const p=b64({alg:'RS256',kid:'unit-key'})+'.'+b64(c);return p+'.'+Buffer.from(await crypto.subtle.sign({name:'RSASSA-PKCS1-v1_5'},pair.privateKey,new TextEncoder().encode(p))).toString('base64url')}
 const valid=await token();assert.equal((await g.verifyToken(valid)).uid,'uid');
 await assert.rejects(g.verifyToken(valid.split('.').slice(0,2).join('.')+'.c2ln'));
 await assert.rejects(g.verifyToken(await token({...claims,exp:n-1})));
 await assert.rejects(g.verifyToken(await token({...claims,aud:'other-project'})));
 disabled=true;await assert.rejects(g.verifyToken(valid));disabled=false;validSince=n+1;await assert.rejects(g.verifyToken(valid));
});
test('Worker rejects unauthenticated and foreign origin and verifies upload permissions and signs server-side',async()=>{
 const env={ALLOWED_ORIGINS:'https://pharmacynew2030.github.io',CLOUDINARY_CLOUD_NAME:'mock',CLOUDINARY_API_KEY:'mock-key',CLOUDINARY_API_SECRET:'mock-secret'};
 let staff=false,uploaded=0;
 const mock=async(url,opts)=>{
  if(url.includes('batchGet')){const name=JSON.parse(opts.body).documents[0];return Response.json([staff?{found:{name,fields:{active:{booleanValue:true},role:{stringValue:'employee'},permissions:{arrayValue:{values:[{stringValue:'products'}]}},actions:{arrayValue:{values:[{stringValue:'products:create'}]}}}}}:{missing:name}])}
  assert(url.includes('api.cloudinary.com/v1_1/mock/image/upload'));uploaded++;
  const params=['overwrite','public_id','timestamp'].map(k=>k+'='+opts.body.get(k)).join('&')+'mock-secret';
  assert.equal(opts.body.get('signature'),Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(params))).toString('hex'));
  assert.equal(opts.body.get('api_key'),'mock-key');
  assert.equal(opts.body.get('file').type,'image/webp');
  return Response.json({secure_url:'https://res.cloudinary.com/mock/image/upload/v1/aseel/test.webp'});
 };
 const w=createWorker({google:{project:'demo-aseel',accessToken:async()=>'owner',verifyToken:async()=>({uid:'test'})},fetcher:mock});
 const body=new Uint8Array(20);body.set(new TextEncoder().encode('RIFFxxxxWEBP'));
 const req=(auth=true,origin=env.ALLOWED_ORIGINS,file=body)=>new Request('https://example.invalid/upload',{method:'POST',headers:{Origin:origin,'Content-Type':'image/webp',...(auth?{Authorization:'Bearer mock'}:{})},body:file});
 assert.equal((await w.fetch(req(false),env)).status,401);
 assert.equal((await w.fetch(req(true,'https://evil.invalid'),env)).status,403);
 assert.equal((await w.fetch(req(),env)).status,403);
 staff=true;assert.equal((await w.fetch(req(true,env.ALLOWED_ORIGINS,new Uint8Array(20)),env)).status,400);
 const out=await w.fetch(req(),env);assert.equal(out.status,200);assert.equal((await out.json()).result.url,'https://res.cloudinary.com/mock/image/upload/v1/aseel/test.webp');assert.equal(uploaded,1);
});

test('Image account settings tolerate quoted or copied cloud names without exposing credentials',async()=>{
 const {cloudinaryName}=await import('../worker/index.js');
 for(const input of ['mock',' mock  ','"mock"','CLOUDINARY_CLOUD_NAME="mock"','https://res.cloudinary.com/mock/image/upload/file.webp','cloudinary://fake:secret@mock','CLOUDINARY_URL=cloudinary://fake:secret@mock'])assert.equal(cloudinaryName(input),'mock');
 for(const input of ['',null,'invalid cloud','https://evil.example/mock','mock/other','../mock'])assert.equal(cloudinaryName(input),'');
 const worker=createWorker();
 const out=await worker.fetch(new Request('https://example.invalid/health'),{FIREBASE_SERVICE_ACCOUNT:'configured',CLOUDINARY_CLOUD_NAME:'invalid cloud',CLOUDINARY_API_KEY:'key',CLOUDINARY_API_SECRET:'secret'});
 const d=await out.json();
 assert.equal(d.imageService,'invalid-cloud-name');assert.equal(d.configured,false);
 assert(!JSON.stringify(d).includes('secret'));
});
