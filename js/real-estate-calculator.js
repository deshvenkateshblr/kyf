(function () {
      "use strict";

      const residexData = window.KYF_RESIDEX || {};
      let activeCity = "Bengaluru";

      function formatNumber(num, decimals = 1) {
        if (num === null || num === undefined || isNaN(num)) return "—";
        return Number(num).toLocaleString("en-IN", {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals
        });
      }

      function formatInrLakhCrore(amount) {
        if (amount === null || amount === undefined || isNaN(amount)) return "—";
        const val = Math.abs(amount);
        const sign = amount < 0 ? "-" : "";
        if (val >= 10000000) {
          return `${sign}₹${(val / 10000000).toFixed(2)} Cr`;
        } else if (val >= 100000) {
          return `${sign}₹${(val / 100000).toFixed(2)} L`;
        }
        return `${sign}₹${formatNumber(Math.round(val), 0)}`;
      }

      function updateCalculator() {
        const citySelect = document.getElementById("reCalcCity");
        const tierSelect = document.getElementById("reCalcTier");
        const carpetSlider = document.getElementById("reCalcCarpetSlider");
        const loadingSlider = document.getElementById("reCalcLoadingSlider");

        if (!citySelect || !tierSelect || !carpetSlider || !loadingSlider) return;

        const cityName = citySelect.value || activeCity || "Bengaluru";
        const tierKey = tierSelect.value || "composite";
        const carpetArea = Number(carpetSlider.value) || 1000;
        const loadingPct = Number(loadingSlider.value) || 35;

        const carpetBadge = document.getElementById("reCalcCarpetVal");
        if (carpetBadge) carpetBadge.textContent = `${formatNumber(carpetArea, 0)} sq.ft.`;
        const loadingBadge = document.getElementById("reCalcLoadingVal");
        if (loadingBadge) loadingBadge.textContent = `${loadingPct}%`;

        const cityObj = residexData.cities?.[cityName] || {};
        const qtr = cityObj.summary?.latest_quarter || "Jun 2026";
        let carpetRate = 0;

        if (tierKey === "composite") {
          carpetRate = cityObj.summary?.carpet_price_sqft || 0;
        } else {
          carpetRate = cityObj.carpet_price_sqft_by2024?.[tierKey]?.[qtr] || cityObj.summary?.carpet_price_sqft || 0;
        }

        if (!carpetRate) carpetRate = 10000;

        const L = loadingPct / 100;
        const sbuaArea = Math.round(carpetArea * (1 + L));
        // Only a rate the person typed is ever called a builder's quote.
        const quote = Math.max(0, Number(document.getElementById("reCalcQuote")?.value) || 0);
        const onCarpet = document.getElementById("reCalcBasis")?.value === "carpet";
        const quotedCarpetRate = quote ? Math.round(onCarpet ? quote : quote * (1 + L)) : 0;
        const usedRate = quotedCarpetRate || carpetRate;
        const commonArea = sbuaArea - carpetArea;
        const baseCost = carpetArea * usedRate;
        const commonCost = Math.round(baseCost * (L / (1 + L)));
        const frictionCost = Math.round(baseCost * 0.07);
        const totalCost = baseCost + frictionCost;
        const effectiveCarpetRate = Math.round(totalCost / carpetArea);
        const vsCityPct = ((usedRate - carpetRate) / carpetRate) * 100;

        const brokerRateEl = document.getElementById("reCalcBrokerRate");
        if (brokerRateEl) brokerRateEl.textContent = quote ? `₹${formatNumber(quote, 0)} / sq.ft.` : "—";
        const brokerSubEl = document.getElementById("reCalcBrokerSub");
        if (brokerSubEl) brokerSubEl.textContent = !quote ? "Type a quoted rate to compare"
          : onCarpet ? `On ${formatNumber(carpetArea, 0)} sq.ft. carpet area`
          : `On ${formatNumber(sbuaArea, 0)} sq.ft. super built-up = ₹${formatNumber(quotedCarpetRate, 0)} per carpet sq.ft.`;

        const carpetRateEl = document.getElementById("reCalcCarpetRate");
        if (carpetRateEl) carpetRateEl.textContent = `₹${formatNumber(carpetRate, 0)} / sq.ft.`;
        const carpetSubEl = document.getElementById("reCalcCarpetSub");
        if (carpetSubEl) carpetSubEl.textContent = `NHB RESIDEX, ${cityName}`;

        const livingAreaEl = document.getElementById("reCalcLivingAreaText");
        if (livingAreaEl) livingAreaEl.textContent = `${formatNumber(carpetArea, 0)} sq.ft. (${formatInrLakhCrore(baseCost - commonCost)})`;

        const commonAreaEl = document.getElementById("reCalcCommonAreaText");
        if (commonAreaEl) commonAreaEl.textContent = `+${formatNumber(commonArea, 0)} sq.ft. (${formatInrLakhCrore(commonCost)})`;

        const baseCostEl = document.getElementById("reCalcBaseCostText");
        if (baseCostEl) baseCostEl.textContent = formatInrLakhCrore(baseCost);

        const frictionEl = document.getElementById("reCalcFrictionText");
        if (frictionEl) frictionEl.textContent = `+${formatInrLakhCrore(frictionCost)}`;

        const totalCostEl = document.getElementById("reCalcTotalCostText");
        if (totalCostEl) totalCostEl.textContent = formatInrLakhCrore(totalCost);

        const insightEl = document.getElementById("reCalcInsightText");
        if (insightEl) {
          const allIn = `<strong>₹${formatNumber(effectiveCarpetRate, 0)}/sq.ft.</strong>`;
          const duty = "about 7% stamp duty and registration (it varies by state)";
          const gap = Math.abs(vsCityPct) < 0.5 ? "in line with"
            : `<strong>${Math.abs(vsCityPct).toFixed(1)}% ${vsCityPct > 0 ? "above" : "below"}</strong>`;
          insightEl.innerHTML = quote
            ? `💡 <strong>KYF Reality Check:</strong> With ${duty}, this quote costs you ${allIn} of usable space. Before those charges it is ${gap} the ${cityName} benchmark of ₹${formatNumber(carpetRate, 0)}. Location, builder and age of the building can explain a gap, so ask.`
            : `💡 <strong>KYF Reality Check:</strong> At the ${cityName} benchmark, with ${duty}, usable space costs about ${allIn}. Type your builder's quoted rate to see how it compares.`;
        }
      }

      function init() {
        const citySelect = document.getElementById("reCalcCity");
        const cities = residexData.cities || {};
        const cityNames = Object.keys(cities);

        // Check URL params for preselected city or carpet
        const params = new URLSearchParams(window.location.search);
        const paramCity = params.get("city");
        const paramCarpet = params.get("carpet");
        const paramLoading = params.get("loading");
        const paramTier = params.get("tier");

        const quoteInput = document.getElementById("reCalcQuote");
        const basisSelect = document.getElementById("reCalcBasis");
        if (quoteInput) {
          if (params.get("quote")) quoteInput.value = params.get("quote");
          quoteInput.addEventListener("input", updateCalculator);
        }
        if (basisSelect) {
          if (params.get("basis") === "carpet") basisSelect.value = "carpet";
          basisSelect.addEventListener("change", updateCalculator);
        }

        if (paramCity && cities[paramCity]) {
          activeCity = paramCity;
        }

        if (citySelect) {
          citySelect.innerHTML = cityNames.map(c => `<option value="${c}" ${c === activeCity ? 'selected' : ''}>${c} (${cities[c].state || ''})</option>`).join("");
          citySelect.addEventListener("change", function () {
            activeCity = this.value;
            updateCalculator();
          });
        }

        const tierSelect = document.getElementById("reCalcTier");
        if (tierSelect) {
          if (paramTier) tierSelect.value = paramTier;
          tierSelect.addEventListener("change", updateCalculator);
        }

        const carpetSlider = document.getElementById("reCalcCarpetSlider");
        if (carpetSlider) {
          if (paramCarpet) carpetSlider.value = paramCarpet;
          carpetSlider.addEventListener("input", updateCalculator);
        }

        const loadingSlider = document.getElementById("reCalcLoadingSlider");
        if (loadingSlider) {
          if (paramLoading) loadingSlider.value = paramLoading;
          loadingSlider.addEventListener("input", updateCalculator);
        }

        // Preset chips
        document.querySelectorAll(".preset-chip").forEach(btn => {
          btn.addEventListener("click", function () {
            const c = this.dataset.carpet;
            const l = this.dataset.loading;
            const t = this.dataset.tier;
            if (c && carpetSlider) carpetSlider.value = c;
            if (l && loadingSlider) loadingSlider.value = l;
            if (t && tierSelect) tierSelect.value = t;
            updateCalculator();
          });
        });

        updateCalculator();

        if (window.KYF_VAULT) {
          window.KYF_VAULT.bindPageUI({
            fileInputId: "kyfFileInput",
            openBtnId: "navOpenFileBtn",
            saveBtnId: "navSaveDataBtn"
          });
        }
      }

      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
      } else {
        init();
      }
    })();