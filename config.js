/* 網站公開設定。頁面是否需登入由這裡與 auth.js 的 data-auth 共同決定，不以網域後綴判斷。
   AUTH_REQUIRED：true 時未登入會轉到登入頁。
   PUBLIC_DEMO_MODE：true 時首頁開放免登入示範（高興／快樂統計與 COCT 原句學習單）。 */
window.COCT_CONFIG = {
  AUTH_REQUIRED: false,
  PUBLIC_DEMO_MODE: true,
};
