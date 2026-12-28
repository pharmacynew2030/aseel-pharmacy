import {initializeApp, applicationDefault} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
const project=process.env.GOOGLE_CLOUD_PROJECT, username=process.env.ASEEL_OWNER_USERNAME, password=process.env.ASEEL_OWNER_PASSWORD;
if(!project||!username||!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(username)||!password||password.length<12)throw Error('Set GOOGLE_CLOUD_PROJECT, ASEEL_OWNER_USERNAME, ASEEL_OWNER_PASSWORD (12+ characters) in the local environment. Never commit them.');
initializeApp({credential:applicationDefault(),projectId:project});
const db=getFirestore(),a=getAuth();
const existing=await db.collection('staff').where('role','==','owner').limit(1).get();if(!existing.empty)throw Error('Owner already exists; refusing to overwrite');
const user=await a.createUser({email:username+'@aseel-admin.invalid',password,displayName:'مدير النظام'});
try{await db.collection('staff').doc(user.uid).create({role:'owner',username,name:'مدير النظام',active:true,permissions:[]})}catch(e){await a.deleteUser(user.uid);throw e}
console.log('Owner created in '+project+'. Configure real settings from admin before accepting orders.');
