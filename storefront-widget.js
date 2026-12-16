/**
 * LOADER OFICIAL PERSONALIZAPRO (App ID 23812)
 * Suba ESTE arquivo no Painel de Parceiros da Nuvemshop -> Scripts -> "personalis script" -> Nova Versão -> Publicar.
 * Ele carrega sempre a versão mais recente do widget direto da sua Vercel automaticamente!
 */
(function () {
  if (window.__personalizaProLoaderRan) return;
  window.__personalizaProLoaderRan = true;
  var s = document.createElement("script");
  var storeId = (window.LS && window.LS.store && window.LS.store.id) || "";
  s.src =
    "https://nuvemshop-personalizacao-app-mu.vercel.app/storefront-widget.js?store_id=" +
    encodeURIComponent(storeId) +
    "&v=" +
    Date.now();
  s.async = true;
  document.head.appendChild(s);
})();
