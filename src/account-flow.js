// Account access and checkout are separate: a missing address never replaces the profile.
export function accountDestination(route, authenticated, profileReady, hasAddress, checkoutIntent=false){
 if(route!=='login'||!authenticated||!profileReady)return null;
 return !hasAddress?'addresses':checkoutIntent?'checkout':'account';
}
export function checkoutDestination(authenticated, hasAddress){
 return !authenticated?'login':hasAddress?'checkout':'addresses';
}
