/* Global app controller */
(() => {
  const INFLATION_BASE_YEAR = 2025;
  const INFLATION_DATA_URL =
    "https://api.worldbank.org/v2/country/all/indicator/FP.CPI.TOTL.ZG?format=json&source=2&date=2015:2025&per_page=30000";
  const INFLATION_ADJUSTABLE_METRICS = new Set([
    "militarySpending",
    "gdp",
    "gdpPerCapita",
    "militarySpendingPerCapita"
  ]);
  const INFLATION_METRIC = {
    id: "inflationRate",
    label: "Inflation rate",
    axisLabel: "Annual percentage change",
    format: "percent",
    inflationAdjustable: false
  };

  // Cache page elements.
  const root = document.querySelector(".us-military-histogram");
  const chartContainer = document.querySelector("#military-histogram-chart");
  const scopeSelect = document.querySelector("#military-histogram-scope");
  const metricSelect = document.querySelector("#military-histogram-metric");
  const inflationToggle = document.querySelector(
    "#military-histogram-inflation-adjustment"
  );
  const inflationToggleLabel = document.querySelector(
    "#military-histogram-inflation-adjustment-label"
  );
  const metricUnit = document.querySelector("#military-histogram-unit");
  const selectedYear = document.querySelector("#military-histogram-selected-year");
  const selectedValue = document.querySelector("#military-histogram-selected-value");
  const selectedLabel = document.querySelector("#military-histogram-selected-label");

  // Store app state.
  const state = {
    countries: [],
    regions: [],
    metrics: [],
    scopeId: "USA",
    metricId: "militarySpending",
    selectedYear: 2025,
    adjustForInflation: false,
    inflationStatus: "loading",
    regionalRecordsCache: new Map()
  };

  function isAvailable(value) {
    return Number.isFinite(value);
  }

  function getActiveMetric() {
    return state.metrics.find((metric) => metric.id === state.metricId);
  }

  function getActiveScope() {
    const country = state.countries.find((item) => item.id === state.scopeId);

    if (country) {
      return { ...country, type: "country", memberIds: [country.id] };
    }

    return state.regions.find((item) => item.id === state.scopeId);
  }

  function getCountryById(countryId) {
    return state.countries.find((country) => country.id === countryId);
  }

  function isInflationAdjustmentApplied(metric) {
    return Boolean(metric?.inflationAdjustable && state.adjustForInflation);
  }

  // Convert a nominal dollar figure into the selected country's 2025 price terms.
  function getDisplayedValue(record, metric) {
    const value = record?.[metric.id];

    if (!isInflationAdjustmentApplied(metric) || !isAvailable(value)) {
      return value;
    }

    return isAvailable(record.inflationAdjustmentFactor)
      ? value * record.inflationAdjustmentFactor
      : null;
  }

  function getDisplayedMetric(metric) {
    if (!isInflationAdjustmentApplied(metric)) {
      return metric;
    }

    return {
      ...metric,
      label: `${metric.label} (${INFLATION_BASE_YEAR} prices)`,
      axisLabel: `${metric.axisLabel} (${INFLATION_BASE_YEAR} prices)`
    };
  }

  // Clone only the selected monetary measure when a country view is adjusted.
  function getCountryDisplayRecords(records, metric) {
    if (!isInflationAdjustmentApplied(metric)) {
      return records;
    }

    return records.map((record) => ({
      ...record,
      [metric.id]: getDisplayedValue(record, metric)
    }));
  }

  // Build one annual unweighted mean for the active metric in a regional group.
  function calculateRegionalRecords(scope, metric) {
    const cacheKey = `${scope.id}:${metric.id}:${isInflationAdjustmentApplied(metric)}`;
    const cachedRecords = state.regionalRecordsCache.get(cacheKey);

    if (cachedRecords) {
      return cachedRecords;
    }

    const members = scope.memberIds
      .map(getCountryById)
      .filter(Boolean);
    const records = state.countries[0].records.map(({ year }) => {
      const values = members
        .map((country) =>
          getDisplayedValue(
            country.records.find((record) => record.year === year),
            metric
          )
        )
        .filter(isAvailable);

      return {
        year,
        [metric.id]: values.length
          ? values.reduce((sum, value) => sum + value, 0) / values.length
          : null,
        sampleCounts: { [metric.id]: values.length }
      };
    });

    state.regionalRecordsCache.set(cacheKey, records);
    return records;
  }

  function getDisplayRecords(scope, metric) {
    return scope.type === "region"
      ? calculateRegionalRecords(scope, metric)
      : getCountryDisplayRecords(scope.records, metric);
  }

  function getSampleCount(scope, record, metric) {
    if (!record || !isAvailable(record[metric.id])) {
      return 0;
    }

    return scope.type === "region" ? record.sampleCounts[metric.id] : 1;
  }

  function findLatestAvailableYear(records, metric) {
    const availableRecord = [...records]
      .reverse()
      .find((record) => isAvailable(record[metric.id]));

    return availableRecord ? availableRecord.year : null;
  }

  function getSelectedRecord(records) {
    return records.find((record) => record.year === state.selectedYear) || null;
  }

  function formatCountryCount(count) {
    return `${count} ${count === 1 ? "country" : "countries"}`;
  }

  // Populate region choices first, followed by every source-country alphabetically.
  function populateScopeSelect() {
    const regionGroup = document.createElement("optgroup");
    regionGroup.label = "Regional averages";
    const countryGroup = document.createElement("optgroup");
    countryGroup.label = "Countries";

    state.regions.forEach((region) => {
      const option = document.createElement("option");
      option.value = region.id;
      option.textContent = region.label;
      regionGroup.append(option);
    });

    state.countries
      .slice()
      .sort((first, second) => first.name.localeCompare(second.name))
      .forEach((country) => {
        const option = document.createElement("option");
        option.value = country.id;
        option.textContent = country.name;
        countryGroup.append(option);
      });

    scopeSelect.replaceChildren(regionGroup, countryGroup);
    scopeSelect.value = state.scopeId;
  }

  function updateInflationToggle(metric) {
    const isDollarValueView = Boolean(metric?.inflationAdjustable);
    const canAdjust = isDollarValueView && state.inflationStatus === "ready";

    inflationToggle.disabled = !canAdjust;
    inflationToggle.checked = canAdjust && state.adjustForInflation;
    inflationToggle.title = !isDollarValueView
      ? "Inflation adjustment applies only to dollar-value views."
      : state.inflationStatus === "loading"
        ? "Inflation data are loading."
        : state.inflationStatus === "unavailable"
          ? "Inflation data are unavailable."
          : `Convert dollar-value views to ${INFLATION_BASE_YEAR} prices.`;
    inflationToggleLabel.classList.toggle("is-disabled", !canAdjust);
    inflationToggleLabel.title = inflationToggle.title;
  }

  // Update the selected-value summary and transparently identify regional means.
  function renderSummary(scope, metric, record) {
    const regionalView = scope.type === "region";
    const sampleCount = getSampleCount(scope, record, metric);
    metricUnit.textContent = regionalView
      ? `Average ${metric.axisLabel.toLowerCase()}`
      : metric.axisLabel;

    if (metric.id === "inflationRate" && state.inflationStatus === "loading") {
      selectedYear.textContent = "Loading";
      selectedValue.textContent = "…";
      selectedLabel.textContent = "Loading annual country inflation data";
      return;
    }

    if (metric.id === "inflationRate" && state.inflationStatus === "unavailable") {
      selectedYear.textContent = "Unavailable";
      selectedValue.textContent = "—";
      selectedLabel.textContent = "The annual country inflation data could not load";
      return;
    }

    if (!record || !isAvailable(record[metric.id])) {
      selectedYear.textContent = "No data";
      selectedValue.textContent = "—";
      selectedLabel.textContent = `${metric.label.toLowerCase()} is unavailable`;
      return;
    }

    selectedYear.textContent = record.year;
    selectedValue.textContent = window.formatMilitaryEconomyValue(
      record[metric.id],
      metric,
      true
    );
    selectedLabel.textContent = regionalView
      ? `average ${metric.label.toLowerCase()} across ${formatCountryCount(sampleCount)}`
      : `${scope.name} · ${metric.label.toLowerCase()}`;
  }

  // Draw the active metric and its selected annual value.
  function render(restoreSelectedBarFocus = false) {
    const scope = getActiveScope();
    const sourceMetric = getActiveMetric();
    const metric = getDisplayedMetric(sourceMetric);
    const records = getDisplayRecords(scope, sourceMetric);

    updateInflationToggle(sourceMetric);

    if (
      !records.some(
        (record) =>
          record.year === state.selectedYear && isAvailable(record[metric.id])
      )
    ) {
      state.selectedYear = findLatestAvailableYear(records, metric);
    }

    const record = getSelectedRecord(records);
    renderSummary(scope, metric, record);

    window.renderMilitaryEconomyHistogram(chartContainer, {
      records,
      metric,
      selectedYear: state.selectedYear,
      scopeLabel: scope.label || scope.name,
      isRegional: scope.type === "region",
      memberCount: scope.memberIds.length,
      onSelect: (year, shouldRestoreFocus) => {
        state.selectedYear = year;
        render(shouldRestoreFocus);
      }
    });

    if (restoreSelectedBarFocus && state.selectedYear !== null) {
      chartContainer
        .querySelector(`.histogram-bar[data-year="${state.selectedYear}"]`)
        ?.focus();
    }
  }

  function normalizeMetricDefinitions(metrics) {
    return [
      ...metrics
        .filter((metric) => metric.id !== "militarySpendingPctGdpPerCapita")
        .map((metric) => {
          const axisLabel =
            metric.id === "militarySpending" || metric.id === "gdp"
              ? "U.S. Dollars"
              : metric.id === "gdpPerCapita" ||
                  metric.id === "militarySpendingPerCapita"
                ? "U.S. Dollars per person"
                : metric.axisLabel;

          return {
            ...metric,
            axisLabel,
            inflationAdjustable: INFLATION_ADJUSTABLE_METRICS.has(metric.id)
          };
        }),
      INFLATION_METRIC
    ];
  }

  function applyInflationData(observations) {
    const ratesByCountry = new Map();

    observations.forEach((observation) => {
      const countryId = observation.countryiso3code;
      const year = Number(observation.date);
      const value =
        observation.value === null || observation.value === undefined
          ? null
          : Number(observation.value);

      if (!countryId || !Number.isInteger(year) || !isAvailable(value)) {
        return;
      }

      if (!ratesByCountry.has(countryId)) {
        ratesByCountry.set(countryId, new Map());
      }

      ratesByCountry.get(countryId).set(year, value);
    });

    let matchedCountryCount = 0;

    state.countries.forEach((country) => {
      const ratesByYear = ratesByCountry.get(country.id) || new Map();

      if (ratesByYear.size) {
        matchedCountryCount += 1;
      }

      country.records.forEach((record) => {
        record.inflationRate = ratesByYear.get(record.year) ?? null;
        record.inflationAdjustmentFactor = null;
      });

      let adjustmentFactor = 1;
      const recordsByYear = new Map(
        country.records.map((record) => [record.year, record])
      );

      for (let year = INFLATION_BASE_YEAR; year >= 2015; year -= 1) {
        const record = recordsByYear.get(year);

        if (year === INFLATION_BASE_YEAR) {
          record.inflationAdjustmentFactor = 1;
          continue;
        }

        const followingYearRate = ratesByYear.get(year + 1);
        adjustmentFactor =
          isAvailable(adjustmentFactor) &&
          isAvailable(followingYearRate) &&
          followingYearRate > -100
            ? adjustmentFactor * (1 + followingYearRate / 100)
            : null;
        record.inflationAdjustmentFactor = adjustmentFactor;
      }
    });

    if (!matchedCountryCount) {
      throw new Error("No World Bank inflation records matched the chart countries.");
    }
  }

  async function loadInflationData() {
    try {
      const response = await fetch(INFLATION_DATA_URL);

      if (!response.ok) {
        throw new Error(`Inflation request failed with status ${response.status}.`);
      }

      const responseData = await response.json();
      const observations = responseData?.[1];

      if (!Array.isArray(observations)) {
        throw new Error("Inflation data returned an unexpected response.");
      }

      applyInflationData(observations);
      state.inflationStatus = "ready";
      state.regionalRecordsCache.clear();
    } catch (error) {
      state.inflationStatus = "unavailable";
      console.warn("Unable to load World Bank inflation data.", error);
    }

    render();
  }

  // Render after resizing so this component can share a page with other charts.
  let resizeTimeout;

  function handleResize() {
    window.clearTimeout(resizeTimeout);
    resizeTimeout = window.setTimeout(render, 120);
  }

  // Initialize the page after D3 and data have loaded.
  function initialize() {
    state.countries = window.loadMilitaryEconomyCountries();
    state.regions = window.loadMilitaryEconomyRegions();
    state.metrics = normalizeMetricDefinitions(window.loadMilitaryEconomyMetrics());
    populateScopeSelect();

    if (!window.d3 || !window.renderMilitaryEconomyHistogram) {
      chartContainer.innerHTML =
        '<p class="metric-note">The D3 library could not load. Connect to the internet and reload this page.</p>';
      return;
    }

    metricSelect.value = state.metricId;
    scopeSelect.addEventListener("change", () => {
      state.scopeId = scopeSelect.value;
      const scope = getActiveScope();
      const metric = getActiveMetric();
      state.selectedYear = findLatestAvailableYear(
        getDisplayRecords(scope, metric),
        metric
      );
      render();
    });

    metricSelect.addEventListener("change", () => {
      state.metricId = metricSelect.value;
      const metric = getActiveMetric();
      state.selectedYear = findLatestAvailableYear(
        getDisplayRecords(getActiveScope(), metric),
        metric
      );
      render();
    });

    inflationToggle.addEventListener("change", () => {
      state.adjustForInflation = inflationToggle.checked;
      state.regionalRecordsCache.clear();
      const metric = getActiveMetric();
      state.selectedYear = findLatestAvailableYear(
        getDisplayRecords(getActiveScope(), metric),
        metric
      );
      render();
    });

    window.addEventListener("resize", handleResize);
    render();
    loadInflationData();
  }

  // Only initialize if this visualization is present on the current page.
  if (root) {
    initialize();
  }
})();
