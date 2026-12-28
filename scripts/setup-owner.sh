#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export GOOGLE_CLOUD_PROJECT=aseel-pharmacy
echo 'سيتم إنشاء حساب المالك داخل مشروع aseel-pharmacy فقط. تأكد من تفعيل Email/Password ومن اعتماد Google Cloud على حسابك.'
read -r -p 'اسم المستخدم (إنجليزي، 3 حروف على الأقل): ' ASEEL_OWNER_USERNAME
read -rs -p 'كلمة المرور (12 حرف على الأقل، لا تظهر أثناء الكتابة): ' ASEEL_OWNER_PASSWORD
printf '\n'
export ASEEL_OWNER_USERNAME ASEEL_OWNER_PASSWORD
trap 'unset ASEEL_OWNER_USERNAME ASEEL_OWNER_PASSWORD' EXIT
node functions/bootstrap.mjs
