/* Global app controller */
(() => {
  const d3 = window.d3;

  // Cache page elements
  const chartContainer = d3.select("#chart");
  const selectedMonthDisplay = d3.select("#selected-month");
  const timelineContainer = d3.select("#timeline");

  // Store app state
  const state = {
    prices: [],
    baselineIndex: 0,
    firstSliderIndex: 0,
    lastSliderIndex: 0,
    selectedIndex: 0
  };

  // Timeline settings
  const timelineWidth = 860;
  const timelineHeight = 128;
  const timelineMargin = { top: 32, right: 12, bottom: 36, left: 12 };
  const histogramTop = timelineMargin.top;
  const histogramBottom = 86;
  const timelineColor = "#9a2d22";
  const labeledYears = new Set([2022, 2023, 2024, 2025, 2026]);
  const timelineEvents = [
    {
      year: 2022,
      month: 1,
      label: "Begin of Russia-Ukraine War"
    },
    {
      year: 2023,
      month: 9,
      label: "Begin of Israel-Hamas War"
    },
    {
      year: 2026,
      month: 1,
      label: "Begin of the Iran War",
      labelAnchor: "end",
      labelOffset: -5
    }
  ];

  // Format timeline values
  const formatMonth = d3.utcFormat("%B %Y");
  const formatSelectedMonth = d3.utcFormat("%B, %Y");
  const formatCurrency = d3.format("$,.2f");

  // Find a record for an exact month
  function findMonthIndex(prices, year, month) {
    return prices.findIndex(
      (price) =>
        price.date.getUTCFullYear() === year && price.date.getUTCMonth() === month
    );
  }

  // Get the monthly records available in the timeline
  function getTimelineMonths() {
    return state.prices
      .slice(state.firstSliderIndex, state.lastSliderIndex + 1)
      .map((price, offset) => ({
        ...price,
        index: state.firstSliderIndex + offset
      }));
  }

  // Get the current barrel fill
  function getComparison() {
    const baseline = state.prices[state.baselineIndex];
    const selected = state.prices[state.selectedIndex];

    return {
      baseline,
      selected,
      purchasingPower: baseline.price / selected.price
    };
  }

  // Find the nearest month to a timeline pointer position
  function getNearestMonth(event, svg, x, timelineMonths) {
    const [pointerX] = d3.pointer(event, svg.node());

    return d3.least(
      timelineMonths,
      (month) => Math.abs(x(month.index) - pointerX)
    );
  }

  // Render the narrow monthly histogram and point selector
  function renderTimeline() {
    const timelineMonths = getTimelineMonths();
    const x = d3
      .scalePoint()
      .domain(timelineMonths.map((month) => month.index))
      .range([timelineMargin.left, timelineWidth - timelineMargin.right]);
    const y = d3
      .scaleLinear()
      .domain(d3.extent(timelineMonths, (month) => month.price))
      .nice()
      .range([histogramBottom, histogramTop]);
    const selectedX = x(state.selectedIndex);
    const yearLabels = timelineMonths.filter(
      (month) =>
        month.date.getUTCMonth() === 0 &&
        labeledYears.has(month.date.getUTCFullYear())
    );
    const eventMarkers = timelineEvents
      .map((event) => {
        const matchingMonth = timelineMonths.find(
          (month) =>
            month.date.getUTCFullYear() === event.year &&
            month.date.getUTCMonth() === event.month
        );

        return matchingMonth
          ? { ...event, index: matchingMonth.index }
          : null;
      })
      .filter(Boolean);

    timelineContainer.selectAll("*").remove();

    const svg = timelineContainer
      .append("svg")
      .attr("width", timelineWidth)
      .attr("height", timelineHeight)
      .attr("viewBox", `0 0 ${timelineWidth} ${timelineHeight}`)
      .attr("role", "img")
      .attr(
        "aria-label",
        `Monthly oil-price selector from ${formatMonth(timelineMonths[0].date)} to ${formatMonth(timelineMonths[timelineMonths.length - 1].date)}. Markers identify February 2022, the beginning of the Russia-Ukraine War; October 2023, the beginning of the Israel-Hamas War; and February 2026, the beginning of the Iran War.`
      );

    // Draw the compact area histogram
    const histogramArea = d3
      .area()
      .x((month) => x(month.index))
      .y0(histogramBottom)
      .y1((month) => y(month.price));

    svg
      .append("path")
      .datum(timelineMonths)
      .attr("class", "timeline-histogram")
      .attr("d", histogramArea)
      .attr("fill", timelineColor);

    svg
      .append("line")
      .attr("class", "timeline-baseline")
      .attr("x1", timelineMargin.left)
      .attr("x2", timelineWidth - timelineMargin.right)
      .attr("y1", histogramBottom)
      .attr("y2", histogramBottom);

    // Draw one small tick for each monthly record.
    const monthTicks = svg
      .append("g")
      .attr("class", "timeline-axis")
      .selectAll(".timeline-month")
      .data(timelineMonths)
      .join("g")
      .attr("class", "timeline-month");

    monthTicks
      .append("line")
      .attr("class", "timeline-tick")
      .attr("x1", (month) => x(month.index))
      .attr("x2", (month) => x(month.index))
      .attr("y1", histogramBottom)
      .attr("y2", histogramBottom + 6);

    // Label only the January tick for each requested year.
    svg
      .append("g")
      .attr("class", "timeline-year-axis")
      .selectAll(".timeline-year-label")
      .data(yearLabels)
      .join("text")
      .attr("class", "timeline-year-label")
      .attr("x", (month) => x(month.index))
      .attr("y", histogramBottom + 25)
      .attr("text-anchor", "middle")
      .text((month) => month.date.getUTCFullYear());

    // Add static dotted conflict markers above the interactive selector.
    const eventLayer = svg
      .append("g")
      .attr("class", "timeline-events")
      .attr("aria-hidden", "true");

    eventLayer
      .selectAll(".timeline-event-marker")
      .data(eventMarkers)
      .join("line")
      .attr("class", "timeline-event-marker")
      .attr("x1", (event) => x(event.index))
      .attr("x2", (event) => x(event.index))
      .attr("y1", histogramTop)
      .attr("y2", histogramBottom + 6);

    eventLayer
      .selectAll(".timeline-event-label")
      .data(eventMarkers)
      .join("text")
      .attr("class", "timeline-event-label")
      .attr("x", (event) => x(event.index) + (event.labelOffset ?? 5))
      .attr("y", histogramTop - 2)
      .attr("text-anchor", (event) => event.labelAnchor || "start")
      .text((event) => event.label);

    // Place a visible vertical line at the active month
    const selectorLine = svg
      .append("line")
      .attr("class", "timeline-selector")
      .attr("x1", selectedX)
      .attr("x2", selectedX)
      .attr("y1", histogramTop)
      .attr("y2", histogramBottom + 7);

    // Use a transparent area for direct clicks on the histogram
    const interactionLayer = svg
      .append("rect")
      .attr("class", "timeline-interaction")
      .attr("x", timelineMargin.left)
      .attr("y", histogramTop)
      .attr("width", timelineWidth - timelineMargin.left - timelineMargin.right)
      .attr("height", histogramBottom - histogramTop + 8)
      .attr("fill", "transparent");

    // Use a wider invisible target so the selector line is easy to drag
    const selectorHitArea = svg
      .append("line")
      .attr("class", "timeline-selector-hit")
      .attr("x1", selectedX)
      .attr("x2", selectedX)
      .attr("y1", histogramTop)
      .attr("y2", histogramBottom + 7)
      .attr("stroke", "transparent")
      .attr("stroke-width", 18);

    // Move only the selector while the user is dragging it
    function previewSelection(event) {
      const month = getNearestMonth(event, svg, x, timelineMonths);
      const monthX = x(month.index);

      selectorLine.attr("x1", monthX).attr("x2", monthX);
      selectorHitArea.attr("x1", monthX).attr("x2", monthX);
    }

    // Commit the selected point after a click or drag release
    function selectMonth(event) {
      const month = getNearestMonth(event, svg, x, timelineMonths);

      state.selectedIndex = month.index;
      render();
    }

    interactionLayer.on("click", (event) => {
      if (!event.defaultPrevented) {
        selectMonth(event);
      }
    });

    selectorHitArea.call(
      d3
        .drag()
        .on("start", previewSelection)
        .on("drag", previewSelection)
        .on("end", selectMonth)
    );
  }

  // Render the barrel and its timeline selector
  function render() {
    const comparison = getComparison();

    window.renderOilBarrelChart(chartContainer, comparison);
    selectedMonthDisplay.text(formatSelectedMonth(comparison.selected.date));
    renderTimeline();
  }

  // Render after resizing
  let resizeTimeout;

  function handleResize() {
    window.clearTimeout(resizeTimeout);
    resizeTimeout = window.setTimeout(render, 120);
  }

  // Initialize page
  function initialize() {
    state.prices = window.loadUnitedStatesOilPrices();
    state.baselineIndex = findMonthIndex(state.prices, 2021, 11);
    state.firstSliderIndex = state.baselineIndex;
    state.lastSliderIndex = findMonthIndex(state.prices, 2026, 8);
    state.selectedIndex = state.firstSliderIndex;

    render();
  }

  // Register page events
  window.addEventListener("resize", handleResize);

  initialize();
})();
