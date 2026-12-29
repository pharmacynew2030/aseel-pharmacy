import test from 'node:test';
import assert from 'node:assert/strict';
import {accountDestination,checkoutDestination} from '../src/account-flow.js';
test('account always stays on profile for existing customers without addresses',()=>{
 assert.equal(accountDestination('account',true,true,false,false),null);
 assert.equal(accountDestination('account',true,true,false,true),null);
});
test('login waits for profile then follows deliberate checkout intent',()=>{
 assert.equal(accountDestination('login',true,false,true,true),null);
 assert.equal(accountDestination('login',true,true,false,true),'addresses');
 assert.equal(accountDestination('login',true,true,true,true),'checkout');
 assert.equal(accountDestination('login',true,true,true,false),'account');
});
test('checkout requires authentication and a valid saved address',()=>{
 assert.equal(checkoutDestination(false,false),'login');
 assert.equal(checkoutDestination(true,false),'addresses');
 assert.equal(checkoutDestination(true,true),'checkout');
});
