/**
 * PersonalizaPro - Storefront Widget Oficial para Nuvemshop (App ID: 23812)
 * Este script é injetado automaticamente na página de produto da loja Nuvemshop via API /scripts.
 *
 * Funcionalidades:
 * 1. Detecta o produto atual (`LS.product.id`) e categorias na loja Nuvemshop.
 * 2. Busca a regra de personalização ativa para aquele produto/categoria.
 * 3. Renderiza a variante condicional configurada pelo lojista:
 *    Ex: "Deseja fazer gravação?" -> [ Não ] | [ Sim (+ R$ 25,00) ]
 * 4. Ao clicar em "Sim", abre os campos de texto/número/símbolos/fonte com validação,
 *    atualiza o preço exibido na página (ou seleciona a variante com acréscimo sincronizada)
 *    e salva a personalização vinculada ao pedido quando o cliente clica em Comprar.
 */
(function () {
  "use strict";

  // Identifica a URL base do servidor do App a partir da tag <script src=".../storefront-widget.js">
  var currentScript =
    document.currentScript ||
    document.querySelector('script[src*="storefront-widget.js"]');
  var scriptUrl = currentScript ? new URL(currentScript.src) : null;
  var APP_BASE_URL = scriptUrl ? scriptUrl.origin : "http://localhost:3000";

  // Objeto global LS da Nuvemshop (disponível em todas as lojas Nuvemshop)
  var LS_OBJ = window.LS || {};
  var storeId =
    (scriptUrl && scriptUrl.searchParams.get("store_id")) ||
    (LS_OBJ.store && LS_OBJ.store.id) ||
    "demo-store";

  var productId =
    (LS_OBJ.product && LS_OBJ.product.id) ||
    document.querySelector('input[name="add_to_cart"]') &&
      document.querySelector('input[name="add_to_cart"]').value ||
    "";

  if (!productId) {
    // Não estamos em uma página de produto
    return;
  }

  function formatBRL(val) {
    return Number(val || 0).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
    });
  }

  // Encontra o formulário de compra na página de produto da Nuvemshop
  var productForm =
    document.querySelector("#product_form") ||
    document.querySelector('form.js-product-form') ||
    document.querySelector('form[action*="/comprar"]');

  if (!productForm) return;

  // Busca se este produto ou categoria possui regra de personalização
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
      mountCustomizationWidget(productForm, data.rule);
    })
    .catch(function (err) {
      console.warn("[PersonalizaPro] Erro ao carregar personalização:", err);
    });

  function mountCustomizationWidget(formEl, rule) {
    if (document.getElementById("personalizapro-widget-root")) return;

    var state = {
      wantsCustomization: false,
      values: {},
      lastFocusedTextInput: null,
    };

    var container = document.createElement("div");
    container.id = "personalizapro-widget-root";
    container.style.cssText =
      "margin: 18px 0; padding: 16px; border: 1.5px solid #e2e8f0; border-radius: 12px; background: #ffffff; font-family: inherit; box-shadow: 0 2px 8px rgba(0,0,0,0.04);";

    var extraBadge =
      rule.extraPrice > 0
        ? ' <span style="color:#0050c8;font-weight:700;">(+ ' +
          formatBRL(rule.extraPrice) +
          ")</span>"
        : "";

    // Verifica se o tema da Nuvemshop já está renderizando os botões nativos da variante (ex: .js-insta-variant)
    var hasNativeVariantButtons = false;
    var nativeOptions = formEl.querySelectorAll(
      ".js-insta-variant, .js-variation-option option, [data-option]"
    );
    nativeOptions.forEach(function (el) {
      var t = (el.getAttribute("data-option") || el.textContent || "").toLowerCase();
      if (t.indexOf(rule.optionYesLabel.toLowerCase()) !== -1) {
        hasNativeVariantButtons = true;
      }
    });

    var headerButtonsHtml = hasNativeVariantButtons
      ? '<div style="font-weight: 700; font-size: 13px; color: #0f172a; margin-bottom: 4px;">✨ Personalização (' +
        rule.name +
        ")</div>"
      : '<div style="font-weight: 700; font-size: 14px; color: #1e293b; margin-bottom: 10px;">' +
        rule.variantQuestionLabel +
        "</div>" +
        '<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 4px;">' +
        '  <button type="button" id="ppro-btn-no" style="padding: 10px 12px; border-radius: 8px; border: 2px solid #0050c8; background: #f0f5ff; color: #0050c8; font-weight: 600; font-size: 13px; cursor: pointer; transition: all 0.15s;">' +
        rule.optionNoLabel +
        "  </button>" +
        '  <button type="button" id="ppro-btn-yes" style="padding: 10px 12px; border-radius: 8px; border: 1.5px solid #cbd5e1; background: #ffffff; color: #334155; font-weight: 600; font-size: 13px; cursor: pointer; transition: all 0.15s;">' +
        rule.optionYesLabel +
        extraBadge +
        "  </button>" +
        "</div>";

    container.innerHTML =
      headerButtonsHtml +
      '<div id="ppro-fields-panel" style="display: none; margin-top: 10px; padding-top: 10px; border-top: 1px dashed #cbd5e1;"></div>';

    if (hasNativeVariantButtons) {
      container.style.display = "none";
    }

    // Insere antes do botão de Comprar da Nuvemshop
    var submitBtn =
      formEl.querySelector(".js-prod-submit-form") ||
      formEl.querySelector('input[type="submit"]') ||
      formEl.querySelector('button[type="submit"]');

    if (submitBtn && submitBtn.parentNode) {
      submitBtn.parentNode.insertBefore(container, submitBtn);
    } else {
      formEl.appendChild(container);
    }

    var btnNo = container.querySelector("#ppro-btn-no");
    var btnYes = container.querySelector("#ppro-btn-yes");
    var fieldsPanel = container.querySelector("#ppro-fields-panel");

    // Constrói os campos configurados pelo lojista
    rule.fields.forEach(function (field) {
      var wrapper = document.createElement("div");
      wrapper.style.cssText = "margin-bottom: 12px;";

      var labelEl = document.createElement("label");
      labelEl.style.cssText =
        "display: flex; justify-content: space-between; font-size: 13px; font-weight: 600; color: #334155; margin-bottom: 5px;";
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
        input.dataset.fieldId = field.id;
        input.dataset.fieldLabel = field.label;
        input.dataset.required = field.required ? "1" : "0";
        input.style.cssText =
          "width: 100%; padding: 9px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; box-sizing: border-box;";

        input.addEventListener("focus", function () {
          state.lastFocusedTextInput = input;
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
          "width: 100%; padding: 9px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; background: #fff;";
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
        (field.options || ["❤️", "∞", "★", "💍"]).forEach(function (sym) {
          var sBtn = document.createElement("button");
          sBtn.type = "button";
          sBtn.textContent = sym;
          sBtn.style.cssText =
            "padding: 6px 11px; border: 1px solid #cbd5e1; border-radius: 6px; background: #f8fafc; cursor: pointer; font-size: 15px;";
          sBtn.addEventListener("click", function () {
            var targetInput =
              state.lastFocusedTextInput ||
              fieldsPanel.querySelector('input[type="text"]');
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

      fieldsPanel.appendChild(wrapper);
    });

    function selectNativeNuvemshopVariant(wantsYes) {
      var targetPrefix = wantsYes ? rule.optionYesLabel : rule.optionNoLabel;
      // 1. Procura em <select> nativos do tema
      var selects = formEl.querySelectorAll("select");
      selects.forEach(function (sel) {
        for (var i = 0; i < sel.options.length; i++) {
          if (
            sel.options[i].text
              .toLowerCase()
              .indexOf(targetPrefix.toLowerCase()) !== -1
          ) {
            if (sel.selectedIndex !== i) {
              sel.selectedIndex = i;
              sel.dispatchEvent(new Event("change", { bubbles: true }));
            }
            break;
          }
        }
      });

      // 2. Procura em botões/links de variante do tema (ex: tema Recife / Amazonas / Atlantico)
      var variantButtons = formEl.querySelectorAll(
        "a.js-insta-variant, a.js-insta-variations, button.js-insta-variations, label.js-insta-variations, [data-option]"
      );
      variantButtons.forEach(function (btn) {
        var txt = (btn.getAttribute("data-option") || btn.textContent || "").toLowerCase();
        if (txt.indexOf(targetPrefix.toLowerCase()) !== -1) {
          btn.click();
        }
      });
    }

    // Escuta também cliques nas variantes nativas do tema da Nuvemshop para abrir/fechar os campos de escrita automaticamente!
    formEl.addEventListener("change", function (ev) {
      var t = ev.target;
      if (t && (t.tagName === "SELECT" || t.tagName === "INPUT")) {
        var valText = (t.value || "").toLowerCase();
        if (valText.indexOf(rule.optionYesLabel.toLowerCase()) !== -1) {
          setMode(true, true);
        } else if (valText.indexOf(rule.optionNoLabel.toLowerCase()) !== -1) {
          setMode(false, true);
        }
      }
    });

    formEl.addEventListener("click", function (ev) {
      var btn = ev.target.closest("a.js-insta-variant, a.js-insta-variations, button.js-insta-variations, [data-option]");
      if (!btn) return;
      var txt = (btn.getAttribute("data-option") || btn.textContent || "").toLowerCase();
      if (txt.indexOf(rule.optionYesLabel.toLowerCase()) !== -1) {
        setMode(true, true);
      } else if (txt.indexOf(rule.optionNoLabel.toLowerCase()) !== -1) {
        setMode(false, true);
      }
    });

    function setMode(wantsYes, skipNativeTrigger) {
      state.wantsCustomization = wantsYes;
      if (hasNativeVariantButtons) {
        container.style.display = wantsYes ? "block" : "none";
      }
      if (wantsYes) {
        fieldsPanel.style.display = "block";
        if (btnYes && btnNo) {
          btnYes.style.border = "2px solid #0050c8";
          btnYes.style.background = "#f0f5ff";
          btnYes.style.color = "#0050c8";
          btnNo.style.border = "1.5px solid #cbd5e1";
          btnNo.style.background = "#ffffff";
          btnNo.style.color = "#334155";
        }
      } else {
        fieldsPanel.style.display = "none";
        if (btnYes && btnNo) {
          btnNo.style.border = "2px solid #0050c8";
          btnNo.style.background = "#f0f5ff";
          btnNo.style.color = "#0050c8";
          btnYes.style.border = "1.5px solid #cbd5e1";
          btnYes.style.background = "#ffffff";
          btnYes.style.color = "#334155";
        }
      }
      if (!skipNativeTrigger) {
        selectNativeNuvemshopVariant(wantsYes);
      }
    }

    if (btnNo) {
      btnNo.addEventListener("click", function () {
        setMode(false);
      });
    }

    if (btnYes) {
      btnYes.addEventListener("click", function () {
        setMode(true);
      });
    }

    // Intercepta o envio ao carrinho para validar campos obrigatórios e salvar a personalização
    formEl.addEventListener("submit", function (e) {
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

      // Salva no backend do App e no localStorage para associar ao pedido no checkout
      var payload = {
        storeId: storeId,
        cartId: (LS_OBJ.cart && LS_OBJ.cart.id) || "",
        productId: productId,
        productName: (LS_OBJ.product && LS_OBJ.product.name) || document.title,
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
        console.warn("[PersonalizaPro] Erro ao enviar personalização:", err);
      }
    });
  }
})();

