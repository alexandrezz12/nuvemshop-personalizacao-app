/**
 * Loader Nuvemshop -> Vercel (PersonalizaPro App ID 23812)
 * Suba este arquivo no Painel de Parceiros da Nuvemshop UMA ÚNICA VEZ.
 * Ele carrega sempre a versão mais recente do storefront-widget.js direto da sua Vercel!
 */
(function () {
  var s = document.createElement("script");
  var storeId = (window.LS && window.LS.store && window.LS.store.id) || "8509530";
  s.src =
    "https://nuvemshop-personalizacao-app-mu.vercel.app/storefront-widget.js?store_id=" +
    encodeURIComponent(storeId) +
    "&v=" +
    Date.now();
  s.async = true;
  document.head.appendChild(s);
})();
