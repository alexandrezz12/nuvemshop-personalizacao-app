/**
 * PersonalizaPro - Storefront Widget Oficial para Nuvemshop (App ID: 23812)
 * Compatível com todos os temas Nuvemshop (incluindo Recife, Amazonas, Atlantico, Rio, Simple, etc.)
 *
 * Como funciona:
 * 1. Detecta o produto atual (`LS.product.id`) e a loja (`LS.store.id`).
 * 2. Busca a regra de personalização ativa na API do PersonalizaPro.
 * 3. Se o produto JÁ possui os botões nativos da variante (ex: "Deseja fazer gravação nas alianças?"),
 *    conecta-se diretamente aos botões nativos do tema! Quando o cliente clica em "Sim", abre
 *    imediatamente os campos de escrita (Gravação 1, Gravação 2, Símbolos, Fonte, ou Nome/Número da Camisa).
 * 4. Se o produto ainda não tiver os botões nativos, renderiza o seletor Sim/Não completo.
 */
(function () {
  "use strict";

  var currentScript =
    document.currentScript ||
    document.querySelector('script[src*="storefront-widget.js"]');
  var scriptUrl = currentScript ? new URL(currentScript.src) : null;
  var APP_BASE_URL = scriptUrl
    ? scriptUrl.origin
    : "https://nuvemshop-personalizacao-app-mu.vercel.app";

  function initWidget() {
    var LS_OBJ = window.LS || {};
    var storeId =
      (scriptUrl && scriptUrl.searchParams.get("store_id")) ||
      (LS_OBJ.store && String(LS_OBJ.store.id)) ||
      "8509530";

    var addToCartInput = document.querySelector('input[name="add_to_cart"]');
    var productId =
      (LS_OBJ.product && String(LS_OBJ.product.id)) ||
      (addToCartInput && String(addToCartInput.value)) ||
      "";

    if (!productId) return;

    var productForm =
      document.querySelector("#product_form") ||
      document.querySelector("form.js-product-form") ||
      document.querySelector('form[action*="/comprar"]');

    if (!productForm) return;

    fetch(
      APP_BASE_URL +
        "/api/storefront/config?store_id=" +
        encodeURIComponent(storeId) +
        "&product_id=" +
        encodeURIComponent(productId)
    )
      .then(function (res) {
        return res.json();
      })
      .then(function (data) {
        if (!data || !data.matched || !data.rule) return;
        mountCustomizationWidget(productForm, data.rule, storeId, productId);
      })
      .catch(function (err) {
        console.warn("[PersonalizaPro] Erro ao carregar configuração:", err);
      });
  }

  function formatBRL(val) {
    return Number(val || 0).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
    });
  }

  function mountCustomizationWidget(formEl, rule, storeId, productId) {
    if (document.getElementById("personalizapro-widget-root")) return;

    var state = {
      wantsCustomization: false,
      values: {},
      lastFocusedTextInput: null,
    };

    // Verifica se o tema da Nuvemshop (ex: Recife) já está exibindo os botões nativos da variante Sim/Não
    var nativeVariantButtons = formEl.querySelectorAll(
      "a.js-insta-variant, button.js-insta-variant, [data-option]"
    );
    var hasNativeVariantSelector = false;
    var initialNativeYesSelected = false;

    nativeVariantButtons.forEach(function (btn) {
      var optText = (
        btn.getAttribute("data-option") ||
        btn.textContent ||
        ""
      ).toLowerCase();
      if (
        optText.indexOf(rule.optionYesLabel.toLowerCase()) !== -1 ||
        optText.indexOf("sim, gravar") !== -1 ||
        optText.indexOf("sim, quero") !== -1
      ) {
        hasNativeVariantSelector = true;
        if (btn.classList.contains("selected")) {
          initialNativeYesSelected = true;
        }
      }
    });

    var container = document.createElement("div");
    container.id = "personalizapro-widget-root";
    container.style.cssText =
      "margin: 14px 0 18px 0; font-family: inherit; clear: both;";

    var extraBadge =
      rule.extraPrice > 0
        ? ' <span style="color:#0050c8;font-weight:700;">(+ ' +
          formatBRL(rule.extraPrice) +
          ")</span>"
        : "";

    // Se o tema já renderiza os botões Sim/Não nativos, criamos apenas o painel dos campos de escrita!
    if (hasNativeVariantSelector) {
      container.innerHTML =
        '<div id="ppro-fields-panel" style="display: none; padding: 16px; border: 1.5px solid #1e293b; border-radius: 10px; background: #f8fafc; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">' +
        '  <div style="font-weight: 700; font-size: 13px; color: #0f172a; margin-bottom: 12px; display: flex; align-items: center; justify-content: space-between;">' +
        "    <span>✏️ Preencha os dados da sua personalização:</span>" +
        '    <span style="font-size: 11px; color: #059669; background: #d1fae5; padding: 2px 8px; border-radius: 99px; font-weight: 600;">Gravação Ativa</span>' +
        "  </div>" +
        '  <div id="ppro-fields-list"></div>' +
        "</div>";
    } else {
      container.innerHTML =
        '<div style="padding: 16px; border: 1.5px solid #e2e8f0; border-radius: 12px; background: #ffffff;">' +
        '  <div style="font-weight: 700; font-size: 14px; color: #1e293b; margin-bottom: 10px;">' +
        rule.variantQuestionLabel +
        "  </div>" +
        '  <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 4px;">' +
        '    <button type="button" id="ppro-btn-no" style="padding: 10px 12px; border-radius: 8px; border: 2px solid #0050c8; background: #f0f5ff; color: #0050c8; font-weight: 600; font-size: 13px; cursor: pointer;">' +
        rule.optionNoLabel +
        "    </button>" +
        '    <button type="button" id="ppro-btn-yes" style="padding: 10px 12px; border-radius: 8px; border: 1.5px solid #cbd5e1; background: #ffffff; color: #334155; font-weight: 600; font-size: 13px; cursor: pointer;">' +
        rule.optionYesLabel +
        extraBadge +
        "    </button>" +
        "  </div>" +
        '  <div id="ppro-fields-panel" style="display: none; margin-top: 14px; padding-top: 14px; border-top: 1px dashed #cbd5e1;">' +
        '    <div id="ppro-fields-list"></div>' +
        "  </div>" +
        "</div>";
    }

    // Posiciona logo após o grupo de variantes (`.js-product-variants`) ou antes do botão Comprar
    var variantsWrapper = formEl.querySelector(".js-product-variants");
    var submitBtn =
      formEl.querySelector(".js-prod-submit-form") ||
      formEl.querySelector('input[type="submit"]') ||
      formEl.querySelector('button[type="submit"]');

    if (variantsWrapper && variantsWrapper.parentNode) {
      variantsWrapper.parentNode.insertBefore(
        container,
        variantsWrapper.nextSibling
      );
    } else if (submitBtn && submitBtn.parentNode) {
      submitBtn.parentNode.insertBefore(container, submitBtn);
    } else {
      formEl.appendChild(container);
    }

    var fieldsPanel = container.querySelector("#ppro-fields-panel");
    var fieldsList = container.querySelector("#ppro-fields-list");

    // Cria cada campo configurado pelo lojista (ex: Gravação Aliança 1, Aliança 2, Símbolos, Fonte, Nome/Número)
    rule.fields.forEach(function (field) {
      var wrapper = document.createElement("div");
      wrapper.style.cssText = "margin-bottom: 12px;";

      var labelEl = document.createElement("label");
      labelEl.style.cssText =
        "display: flex; justify-content: space-between; font-size: 13px; font-weight: 600; color: #1e293b; margin-bottom: 5px;";
      labelEl.innerHTML =
        "<span>" +
        field.label +
        (field.required ? ' <strong style="color:#ef4444">*</strong>' : "") +
        "</span>" +
        (field.maxLength
          ? '<span id="ppro-count-' +
            field.id +
            '" style="font-size:11px;color:#64748b;font-weight:500;">0/' +
            field.maxLength +
            "</span>"
          : "");
      wrapper.appendChild(labelEl);

      if (field.type === "text" || field.type === "number") {
        var input = document.createElement("input");
        input.type = "text";
        input.placeholder = field.placeholder || "";
        if (field.maxLength) input.maxLength = field.maxLength;
        input.style.cssText =
          "width: 100%; padding: 10px 12px; border: 1.5px solid #cbd5e1; border-radius: 8px; font-size: 14px; background: #ffffff; color: #0f172a; box-sizing: border-box; outline: none;";

        input.addEventListener("focus", function () {
          state.lastFocusedTextInput = input;
          input.style.borderColor = "#0f172a";
        });
        input.addEventListener("blur", function () {
          input.style.borderColor = "#cbd5e1";
        });

        input.addEventListener("input", function () {
          var v = input.value;
          if (field.type === "number") {
            v = v.replace(/[^0-9]/g, "");
          }
          if (field.uppercaseOnly) {
            v = v.toUpperCase();
          }
          if (field.maxLength && v.length > field.maxLength) {
            v = v.slice(0, field.maxLength);
          }
          input.value = v;
          state.values[field.label] = v;

          var counterEl = container.querySelector("#ppro-count-" + field.id);
          if (counterEl && field.maxLength) {
            counterEl.textContent = v.length + "/" + field.maxLength;
          }
        });

        wrapper.appendChild(input);
      } else if (field.type === "select") {
        var select = document.createElement("select");
        select.style.cssText =
          "width: 100%; padding: 10px 12px; border: 1.5px solid #cbd5e1; border-radius: 8px; font-size: 14px; background: #fff; color: #0f172a;";
        (field.options || []).forEach(function (opt) {
          var o = document.createElement("option");
          o.value = opt;
          o.textContent = opt;
          select.appendChild(o);
        });
        state.values[field.label] = (field.options && field.options[0]) || "";
        select.addEventListener("change", function () {
          state.values[field.label] = select.value;
        });
        wrapper.appendChild(select);
      } else if (field.type === "symbols") {
        var symRow = document.createElement("div");
        symRow.style.cssText = "display: flex; gap: 6px; flex-wrap: wrap;";
        (field.options || ["❤️", "∞", "★", "💍", "&"]).forEach(function (sym) {
          var sBtn = document.createElement("button");
          sBtn.type = "button";
          sBtn.textContent = sym;
          sBtn.style.cssText =
            "padding: 6px 12px; border: 1px solid #cbd5e1; border-radius: 6px; background: #ffffff; cursor: pointer; font-size: 15px;";
          sBtn.addEventListener("click", function () {
            var targetInput =
              state.lastFocusedTextInput ||
              fieldsList.querySelector('input[type="text"]');
            if (targetInput) {
              targetInput.value = targetInput.value + sym;
              targetInput.dispatchEvent(new Event("input"));
              targetInput.focus();
            }
          });
          symRow.appendChild(sBtn);
        });
        wrapper.appendChild(symRow);
      }

      if (field.helperText) {
        var help = document.createElement("div");
        help.style.cssText = "font-size: 11px; color: #64748b; margin-top: 4px;";
        help.textContent = field.helperText;
        wrapper.appendChild(help);
      }

      fieldsList.appendChild(wrapper);
    });

    function setMode(wantsYes) {
      state.wantsCustomization = wantsYes;
      if (wantsYes) {
        fieldsPanel.style.display = "block";
      } else {
        fieldsPanel.style.display = "none";
      }

      var btnNo = container.querySelector("#ppro-btn-no");
      var btnYes = container.querySelector("#ppro-btn-yes");
      if (btnNo && btnYes) {
        if (wantsYes) {
          btnYes.style.border = "2px solid #0050c8";
          btnYes.style.background = "#f0f5ff";
          btnYes.style.color = "#0050c8";
          btnNo.style.border = "1.5px solid #cbd5e1";
          btnNo.style.background = "#ffffff";
          btnNo.style.color = "#334155";
        } else {
          btnNo.style.border = "2px solid #0050c8";
          btnNo.style.background = "#f0f5ff";
          btnNo.style.color = "#0050c8";
          btnYes.style.border = "1.5px solid #cbd5e1";
          btnYes.style.background = "#ffffff";
          btnYes.style.color = "#334155";
        }
      }
    }

    // Se já veio com a variante "Sim" selecionada ao carregar a página, mostra os campos
    if (initialNativeYesSelected) {
      setMode(true);
    }

    // Escuta cliques nos botões nativos de variante do tema Nuvemshop (`.js-insta-variant` e `<select class="js-variation-option">`)
    document.addEventListener("click", function (ev) {
      var btn =
        ev.target &&
        ev.target.closest &&
        ev.target.closest("a.js-insta-variant, button.js-insta-variant, [data-option]");
      if (!btn) return;
      var txt = (
        btn.getAttribute("data-option") ||
        btn.textContent ||
        ""
      ).toLowerCase();
      if (
        txt.indexOf(rule.optionYesLabel.toLowerCase()) !== -1 ||
        txt.indexOf("sim, gravar") !== -1 ||
        txt.indexOf("sim, quero") !== -1
      ) {
        setMode(true);
      } else if (
        txt.indexOf(rule.optionNoLabel.toLowerCase()) !== -1 ||
        txt.indexOf("não, enviar") !== -1 ||
        txt.indexOf("não, sem") !== -1
      ) {
        setMode(false);
      }
    });

    formEl.addEventListener("change", function (ev) {
      var t = ev.target;
      if (t && t.tagName === "SELECT") {
        var valText = (t.value || "").toLowerCase();
        if (
          valText.indexOf(rule.optionYesLabel.toLowerCase()) !== -1 ||
          valText.indexOf("sim, gravar") !== -1
        ) {
          setMode(true);
        } else if (
          valText.indexOf(rule.optionNoLabel.toLowerCase()) !== -1 ||
          valText.indexOf("não, enviar") !== -1
        ) {
          setMode(false);
        }
      }
    });

    var btnNoEl = container.querySelector("#ppro-btn-no");
    var btnYesEl = container.querySelector("#ppro-btn-yes");
    if (btnNoEl && btnYesEl) {
      btnNoEl.addEventListener("click", function () {
        setMode(false);
      });
      btnYesEl.addEventListener("click", function () {
        setMode(true);
      });
    }

    // Valida e envia os textos digitados quando o cliente clica em "Comprar"
    var submitHandler = function (e) {
      if (!state.wantsCustomization) return;

      for (var i = 0; i < rule.fields.length; i++) {
        var f = rule.fields[i];
        if (f.required && (f.type === "text" || f.type === "number")) {
          var val = (state.values[f.label] || "").trim();
          if (!val) {
            e.preventDefault();
            e.stopPropagation();
            alert('Por favor, preencha o campo obrigatório: "' + f.label + '"');
            return false;
          }
        }
      }

      var LS_NOW = window.LS || {};
      var payload = {
        storeId: storeId,
        cartId: (LS_NOW.cart && LS_NOW.cart.id) || "",
        productId: productId,
        productName: document.title,
        variantSelected:
          rule.optionYesLabel +
          (rule.extraPrice > 0 ? " (+ " + formatBRL(rule.extraPrice) + ")" : ""),
        ruleId: rule.id,
        ruleName: rule.name,
        extraPrice: rule.extraPrice,
        values: state.values,
      };

      try {
        fetch(APP_BASE_URL + "/api/storefront/config", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          keepalive: true,
        });
      } catch (err) {
        console.warn("[PersonalizaPro] Erro ao salvar personalização:", err);
      }
    };

    formEl.addEventListener("submit", submitHandler, true);
    if (submitBtn) {
      submitBtn.addEventListener("click", submitHandler, true);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initWidget);
  } else {
    initWidget();
  }
})();
