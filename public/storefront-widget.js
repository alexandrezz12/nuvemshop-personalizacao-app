/**
 * PersonalizaPro - Storefront Widget Oficial para Nuvemshop (App ID: 23812)
 * Suporta múltiplas opções de variante com valores diferentes (ex: Sem estampa R$ 0, Pequena +R$ 30, Grande +R$ 50)
 * Compatível com o CDN da Nuvemshop (apps-scripts.tiendanube.com) e todos os temas (Recife, Amazonas, etc.)
 */
(function () {
  "use strict";

  var VERCEL_APP_URL = "https://nuvemshop-personalizacao-app-mu.vercel.app";

  var currentScript =
    document.currentScript ||
    document.querySelector('script[src*="storefront-widget.js"]') ||
    document.querySelector('script[src*="personalis-script"]');

  var scriptUrl = null;
  try {
    scriptUrl = currentScript && currentScript.src ? new URL(currentScript.src) : null;
  } catch (e) {}

  // IMPORTANTE: Quando o script roda pelo CDN da Nuvemshop (apps-scripts.tiendanube.com),
  // a API deve continuar apontando para o servidor da Vercel!
  var APP_BASE_URL = VERCEL_APP_URL;
  if (
    scriptUrl &&
    scriptUrl.origin &&
    scriptUrl.origin.indexOf("tiendanube.com") === -1 &&
    scriptUrl.origin.indexOf("mitiendanube.com") === -1 &&
    scriptUrl.origin.indexOf("nuvemshop.com") === -1
  ) {
    APP_BASE_URL = scriptUrl.origin;
  }

  function formatBRL(val) {
    return Number(val || 0).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
    });
  }

  function formatOptionDisplay(opt) {
    var extra = Number(opt.extraPrice || 0);
    if (extra > 0) {
      return opt.label + " (+R$ " + extra.toFixed(2).replace(".", ",") + ")";
    }
    return opt.label;
  }

  function getRuleOptions(rule) {
    if (rule && Array.isArray(rule.variantOptions) && rule.variantOptions.length > 0) {
      return rule.variantOptions.map(function (o, idx) {
        return {
          id: o.id || "opt-" + idx,
          label: String(o.label || (o.opensFields ? "Sim" : "Não")),
          extraPrice: Number(o.extraPrice || 0),
          opensFields: Boolean(o.opensFields),
        };
      });
    }
    return [
      {
        id: "opt-no",
        label: (rule && rule.optionNoLabel) || "Não",
        extraPrice: 0,
        opensFields: false,
      },
      {
        id: "opt-yes",
        label: (rule && rule.optionYesLabel) || "Sim",
        extraPrice: Number((rule && rule.extraPrice) || 0),
        opensFields: true,
      },
    ];
  }

  function findMatchingOption(txt, options) {
    var lower = String(txt || "").toLowerCase().trim();
    if (!lower) return null;

    // 1. Correspondência exata com o texto formatado (ex: "personalização grande (+r$ 50,00)")
    for (var i = 0; i < options.length; i++) {
      var fmt = formatOptionDisplay(options[i]).toLowerCase().trim();
      var lbl = options[i].label.toLowerCase().trim();
      if (lower === fmt || lower === lbl) return options[i];
    }

    // 2. Correspondência parcial (ordena pelo label mais longo primeiro para evitar colisões)
    var sorted = options.slice().sort(function (a, b) {
      return b.label.length - a.label.length;
    });
    for (var j = 0; j < sorted.length; j++) {
      var l = sorted[j].label.toLowerCase().trim();
      if (l && lower.indexOf(l) !== -1) return sorted[j];
    }

    // 3. Fallback heurístico para variantes com "+R$", "Sim (...)", "Sim, ..." ou "Não"
    if (
      lower.indexOf("(+r$") !== -1 ||
      /^sim\b/i.test(lower) ||
      lower.indexOf("com grava") !== -1 ||
      lower.indexOf("com personaliza") !== -1
    ) {
      for (var k = 0; k < options.length; k++) {
        if (options[k].opensFields) {
          return {
            id: options[k].id,
            label: String(txt || options[k].label).trim(),
            extraPrice: options[k].extraPrice,
            opensFields: true,
          };
        }
      }
    }
    if (
      /^n[aã]o\b/i.test(lower) ||
      lower.indexOf("sem grava") !== -1 ||
      lower.indexOf("sem estampa") !== -1 ||
      lower.indexOf("sem personaliza") !== -1
    ) {
      for (var m = 0; m < options.length; m++) {
        if (!options[m].opensFields) return options[m];
      }
    }

    return null;
  }

  function detectSelectedNativeOption(formEl, options) {
    var selectedBtns = formEl.querySelectorAll(
      "a.js-insta-variant.selected, button.js-insta-variant.selected, .btn-variant.selected"
    );
    for (var i = 0; i < selectedBtns.length; i++) {
      var t = selectedBtns[i].getAttribute("data-option") || selectedBtns[i].textContent || "";
      var matched = findMatchingOption(t, options);
      if (matched) return matched;
    }

    var selects = formEl.querySelectorAll("select.js-variation-option, select[name^='variation']");
    for (var j = 0; j < selects.length; j++) {
      var matchedSel = findMatchingOption(selects[j].value, options);
      if (matchedSel) return matchedSel;
    }

    var labels = formEl.querySelectorAll(".js-insta-variation-label");
    for (var k = 0; k < labels.length; k++) {
      var matchedLbl = findMatchingOption(labels[k].textContent, options);
      if (matchedLbl) return matchedLbl;
    }

    return null;
  }

  function initWidget() {
    var LS_OBJ = window.LS || {};
    var storeId =
      (scriptUrl && scriptUrl.searchParams.get("store")) ||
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

    // Coleta category_ids da URL (ex: ?entry_category_id=38852539) e da pergunta nativa de variante na página
    var pageParams = new URLSearchParams(window.location.search || "");
    var detectedCategoryIds = [];
    var entryCatId = pageParams.get("entry_category_id");
    if (entryCatId) detectedCategoryIds.push(entryCatId);

    var detectedVariantQuestion = "";
    var formLabels = productForm.querySelectorAll("label.form-label, label");
    formLabels.forEach(function (lbl) {
      var t = (lbl.textContent || "").toLowerCase();
      if (
        t.indexOf("personaliza") !== -1 ||
        t.indexOf("grava") !== -1 ||
        t.indexOf("estampa") !== -1 ||
        t.indexOf("nome") !== -1
      ) {
        detectedVariantQuestion = lbl.textContent.trim();
      }
    });

    // Extrai nomes das categorias no breadcrumb da página (ex: "CAMISETA DE TIME")
    var breadcrumbNames = [];
    document.querySelectorAll(".breadcrumbs a, .breadcrumb a, nav[aria-label*='bread'] a").forEach(function (a) {
      var txt = (a.textContent || "").trim();
      if (txt && txt.toLowerCase() !== "início" && txt.toLowerCase() !== "inicio") {
        breadcrumbNames.push(txt);
      }
    });

    var queryUrl =
      APP_BASE_URL +
      "/api/storefront/config?store_id=" +
      encodeURIComponent(storeId) +
      "&product_id=" +
      encodeURIComponent(productId);

    if (detectedCategoryIds.length > 0) {
      queryUrl += "&category_ids=" + encodeURIComponent(detectedCategoryIds.join(","));
    }
    if (breadcrumbNames.length > 0) {
      queryUrl += "&category_names=" + encodeURIComponent(breadcrumbNames.join(","));
    }
    if (detectedVariantQuestion) {
      queryUrl += "&variant_question=" + encodeURIComponent(detectedVariantQuestion);
    }

    fetch(queryUrl)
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

  function mountCustomizationWidget(formEl, rule, storeId, productId) {
    if (document.getElementById("personalizapro-widget-root")) return;

    var options = getRuleOptions(rule);

    var state = {
      selectedOption: options[0] || null,
      values: {},
      lastFocusedTextInput: null,
    };

    // Verifica se o cliente selecionou uma variante que contém "frase" para mostrar/ajustar o campo de texto se existir
    var nativeVariantButtons = formEl.querySelectorAll(
      "a.js-insta-variant, button.js-insta-variant, .btn-variant, [data-option]"
    );
    var hasNativeVariantSelector = false;

    nativeVariantButtons.forEach(function (btn) {
      var optText = btn.getAttribute("data-option") || btn.textContent || "";
      var matched = findMatchingOption(optText, options);
      if (matched && matched.opensFields) {
        hasNativeVariantSelector = true;
      }
    });

    var initialNativeOption = detectSelectedNativeOption(formEl, options);
    if (initialNativeOption) {
      state.selectedOption = initialNativeOption;
    }

    var container = document.createElement("div");
    container.id = "personalizapro-widget-root";
    container.style.cssText =
      "margin: 14px 0 18px 0; font-family: inherit; clear: both; width: 100%;";

    if (hasNativeVariantSelector) {
      container.innerHTML =
        '<div id="ppro-fields-panel" style="display: none; padding: 16px; border: 1.5px solid #1e293b; border-radius: 10px; background: #f8fafc; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">' +
        '  <div style="font-weight: 700; font-size: 13px; color: #0f172a; margin-bottom: 12px; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">' +
        "    <span>✏️ Preencha os dados da sua personalização:</span>" +
        '    <span id="ppro-active-badge" style="font-size: 11px; color: #059669; background: #d1fae5; padding: 2px 8px; border-radius: 99px; font-weight: 600;">Personalização Ativa</span>' +
        "  </div>" +
        '  <div id="ppro-fields-list"></div>' +
        "</div>";
    } else {
      var buttonsHtml = options
        .map(function (opt) {
          var badge =
            opt.extraPrice > 0
              ? ' <span style="color:#0050c8;font-weight:700;">(+ ' +
                formatBRL(opt.extraPrice) +
                ")</span>"
              : "";
          return (
            '<button type="button" class="ppro-opt-btn" data-ppro-opt-id="' +
            opt.id +
            '" style="padding: 10px 12px; border-radius: 8px; border: 1.5px solid #cbd5e1; background: #ffffff; color: #334155; font-weight: 600; font-size: 13px; cursor: pointer; text-align: left;">' +
            opt.label +
            badge +
            "</button>"
          );
        })
        .join("");

      container.innerHTML =
        '<div style="padding: 16px; border: 1.5px solid #e2e8f0; border-radius: 12px; background: #ffffff;">' +
        '  <div style="font-weight: 700; font-size: 14px; color: #1e293b; margin-bottom: 10px;">' +
        rule.variantQuestionLabel +
        "  </div>" +
        '  <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-bottom: 4px;">' +
        buttonsHtml +
        "  </div>" +
        '  <div id="ppro-fields-panel" style="display: none; margin-top: 14px; padding-top: 14px; border-top: 1px dashed #cbd5e1;">' +
        '    <div style="margin-bottom: 10px; display: flex; justify-content: flex-end;">' +
        '      <span id="ppro-active-badge" style="font-size: 11px; color: #059669; background: #d1fae5; padding: 2px 8px; border-radius: 99px; font-weight: 600;">Personalização Ativa</span>' +
        "    </div>" +
        '    <div id="ppro-fields-list"></div>' +
        "  </div>" +
        "</div>";
    }

    var variantsGroup =
      formEl.querySelector(".js-product-variants") ||
      formEl.querySelector(".js-product-variants-group");
    var submitBtn =
      formEl.querySelector(".js-prod-submit-form") ||
      formEl.querySelector('input[type="submit"]') ||
      formEl.querySelector('button[type="submit"]');

    if (variantsGroup && variantsGroup.parentNode) {
      variantsGroup.parentNode.insertBefore(container, variantsGroup.nextSibling);
    } else if (submitBtn && submitBtn.parentNode) {
      submitBtn.parentNode.insertBefore(container, submitBtn);
    } else {
      formEl.appendChild(container);
    }

    var fieldsPanel = container.querySelector("#ppro-fields-panel");
    var fieldsList = container.querySelector("#ppro-fields-list");
    var activeBadge = container.querySelector("#ppro-active-badge");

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

    function applySelectedOption(opt) {
      state.selectedOption = opt;
      var shouldOpen = Boolean(opt && opt.opensFields);

      fieldsPanel.style.display = shouldOpen ? "block" : "none";

      if (activeBadge && opt) {
        activeBadge.textContent =
          opt.extraPrice > 0
            ? opt.label + " (+ " + formatBRL(opt.extraPrice) + ")"
            : opt.label;
      }

      var customBtns = container.querySelectorAll(".ppro-opt-btn");
      customBtns.forEach(function (b) {
        var isSel = opt && b.getAttribute("data-ppro-opt-id") === opt.id;
        b.style.border = isSel ? "2px solid #0050c8" : "1.5px solid #cbd5e1";
        b.style.background = isSel ? "#f0f5ff" : "#ffffff";
        b.style.color = isSel ? "#0050c8" : "#334155";
      });
    }

    // Inicializa estado visual com a opção atualmente ativa
    applySelectedOption(state.selectedOption);

    // Cliques nos botões do próprio widget (quando não há variante nativa)
    container.querySelectorAll(".ppro-opt-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        var optId = b.getAttribute("data-ppro-opt-id");
        var found = options.find(function (o) {
          return o.id === optId;
        });
        if (found) applySelectedOption(found);
      });
    });

    // Monitora cliques nos botões nativos do tema (ex: Recife `.js-insta-variant`)
    document.addEventListener("click", function (ev) {
      var btn =
        ev.target &&
        ev.target.closest &&
        ev.target.closest(
          "a.js-insta-variant, button.js-insta-variant, .btn-variant, [data-option]"
        );
      if (!btn) return;
      var txt = btn.getAttribute("data-option") || btn.textContent || "";
      var matched = findMatchingOption(txt, options);
      if (matched) {
        applySelectedOption(matched);
      }
    });

    formEl.addEventListener("change", function (ev) {
      var t = ev.target;
      if (t && t.tagName === "SELECT") {
        var matched = findMatchingOption(t.value || "", options);
        if (matched) {
          applySelectedOption(matched);
        }
      }
    });

    var submitHandler = function (e) {
      var opt = state.selectedOption;
      if (!opt || !opt.opensFields) return;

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
        variantSelected: formatOptionDisplay(opt),
        ruleId: rule.id,
        ruleName: rule.name,
        extraPrice: Number(opt.extraPrice || 0),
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
