// Local emulator compatibility only. Production uses worker/index.js.
import {initializeApp} from 'firebase-admin/app';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {getAuth} from 'firebase-admin/auth';
import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {onSchedule} from 'firebase-functions/v2/scheduler';
import {createService} from './service.js';
initializeApp();
const service=createService({db:getFirestore(),auth:getAuth(),HttpsError,increment:FieldValue.increment,validImage:x=>/^https:\/\/res\.cloudinary\.com\//.test(x)});
export const api=onCall({region:'me-central2',timeoutSeconds:60,maxInstances:10},service.api);
export const expireOrders=onSchedule({region:'me-central2',schedule:'every 1 minutes'},service.expireOrders);
