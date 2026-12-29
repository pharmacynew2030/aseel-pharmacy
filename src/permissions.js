export const canAction=(staff,module,action)=>!!staff?.active&&(staff.role==='owner'||staff.permissions?.includes(module)&&staff.actions?.includes(module+':'+action));
const crud={create:'إضافة',edit:'تعديل',delete:'حذف'};
export const actionLabels={products:crud,categories:crud,offers:crud,coupons:crud,orders:{accept:'قبول الطلب',amend:'إرسال تعديل للعميل',dispatch:'خرج للتوصيل',deliver:'تم التسليم',cancel:'إلغاء الطلب'},customers:{whatsapp:'إرسال عرض واتساب'},notifications:{read:'تحديد الكل كمقروء'},reports:{export:'تصدير Excel'}};
