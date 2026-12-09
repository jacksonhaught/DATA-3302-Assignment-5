/* Global D3 chart renderer */
(() => {
  const d3 = window.d3;

  // Format values consistently in the chart, summary, and tooltip.
  function formatCompactNumber(value) {
    const absoluteValue = Math.abs(value);

    if (absoluteValue >= 100) {
      return d3.format(".0f")(value);
    }

    if (absoluteValue >= 10) {
      return d3.format(".1f")(value);
    }

    return d3.format(".2f")(value);
  }

  function formatCompactCurrency(value) {
    const absoluteValue = Math.abs(value);

    if (absoluteValue >= 1e12) {
      return `$${formatCompactNumber(value / 1e12)}T`;
    }

    if (absoluteValue >= 1e9) {
      return `$${formatCompactNumber(value / 1e9)}B`;
    }

    if (absoluteValue >= 1e6) {
      return `$${formatCompactNumber(value / 1e6)}M`;
    }

    if (absoluteValue >= 1e3) {
      return `$${formatCompactNumber(value / 1e3)}K`;
    }

    return d3.format("$,.0f")(value);
  }

  function formatMetricValue(value, metric, compact = false) {
    switch (metric.format) {
      case "currencyLarge":
        return compact
          ? formatCompactCurrency(value)
          : d3.format("$,.0f")(value);
      case "currencyPerPerson":
        return compact
          ? formatCompactCurrency(value)
          : `${d3.format("$,.0f")(value)} per person`;
      case "population":
        return compact
          ? `${formatCompactNumber(value / 1e6)}M`
          : `${d3.format(",.0f")(value)} people`;
      case "percent":
        return `${d3.format(".2f")(value)}%`;
      default:
        return d3.format(",.2f")(value);
    }
  }

  // Expose formatting so the app controller can use exactly the same labels.
  if (d3) {
    window.formatMilitaryEconomyValue = formatMetricValue;
  }

  if (!d3) {
    return;
  }

  // Update selection styling without rebuilding the SVG and causing a visual flash.
  window.updateMilitaryEconomyHistogramSelection = (
    container,
    selectedYear,
    restoreSelectedBarFocus = false
  ) => {
    const chartContainer = container.selectAll ? container : d3.select(container);
    const tooltip = document.querySelector("#military-histogram-tooltip");

    if (tooltip) {
      tooltip.hidden = true;
      tooltip.setAttribute("aria-hidden", "true");
    }

    const bars = chartContainer
      .selectAll(".histogram-bar")
      .classed("is-selected", (record) => record.year === selectedYear)
      .attr("aria-pressed", (record) => record.year === selectedYear);

    if (restoreSelectedBarFocus) {
      bars
        .filter((record) => record.year === selectedYear)
        .node()
        ?.focus();
    }
  };

  function isAvailable(value) {
    return Number.isFinite(value);
  }

  // Format the selected measure for short y-axis tick labels.
  function formatAxisTick(value, metric) {
    if (metric.format === "percent") {
      return `${formatCompactNumber(value)}%`;
    }

    if (metric.format === "population") {
      return `${formatCompactNumber(value / 1e6)}M`;
    }

    return formatCompactCurrency(value);
  }

  // Keep the tooltip within the chart frame and near its active bar.
  function moveTooltip(tooltip, chartFrame, target) {
    const frameBounds = chartFrame.getBoundingClientRect();
    const targetBounds = target.getBoundingClientRect();
    const horizontalPosition = Math.max(
      72,
      Math.min(
        frameBounds.width - 72,
        targetBounds.left - frameBounds.left + targetBounds.width / 2
      )
    );
    const verticalPosition = Math.max(
      tooltip.offsetHeight + 10,
      targetBounds.top - frameBounds.top - 8
    );

    tooltip.style.left = `${horizontalPosition}px`;
    tooltip.style.top = `${verticalPosition}px`;
  }

  // Render the annual histogram for the selected country or regional average.
  window.renderMilitaryEconomyHistogram = (
    container,
    {
      records,
      metric,
      selectedYear,
      scopeLabel,
      isRegional,
      memberCount,
      onSelect
    }
  ) => {
    const chartContainer = container.selectAll ? container : d3.select(container);
    const chartWidth = 920;
    const chartHeight = 540;
    const margin = { top: 54, right: 28, bottom: 84, left: 124 };
    const innerWidth = chartWidth - margin.left - margin.right;
    const innerHeight = chartHeight - margin.top - margin.bottom;
    const validRecords = records.filter((record) =>
      isAvailable(record[metric.id])
    );
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const tooltip = document.querySelector("#military-histogram-tooltip");
    const chartFrame = tooltip.parentElement;
    const minimumValue = Math.min(
      0,
      d3.min(validRecords, (record) => record[metric.id]) ?? 0
    );
    const maximumValue = Math.max(
      0,
      d3.max(validRecords, (record) => record[metric.id]) ?? 0
    );
    const yDomain =
      minimumValue === maximumValue
        ? [minimumValue - 1, maximumValue + 1]
        : [minimumValue, maximumValue];
    const x = d3
      .scaleBand()
      .domain(records.map((record) => record.year))
      .range([0, innerWidth])
      .paddingInner(0.18)
      .paddingOuter(0.08);
    const y = d3.scaleLinear().domain(yDomain).nice(5).range([innerHeight, 0]);
    const zeroY = y(0);

    // Hide a previous tooltip and clear the old chart before drawing the active measure.
    tooltip.hidden = true;
    tooltip.setAttribute("aria-hidden", "true");
    chartContainer.selectAll("*").remove();

    const descriptionId = "military-histogram-svg-description";
    const measureName = isRegional
      ? `average ${metric.label.toLowerCase()}`
      : metric.label.toLowerCase();
    const svg = chartContainer
      .append("svg")
      .attr("width", chartWidth)
      .attr("height", chartHeight)
      .attr("viewBox", `0 0 ${chartWidth} ${chartHeight}`)
      .attr("role", "group")
      .attr("aria-label", `${scopeLabel}: ${metric.label}`)
      .attr("aria-describedby", descriptionId);

    svg
      .append("desc")
      .attr("id", descriptionId)
      .text(
        validRecords.length
          ? `Annual histogram of ${measureName} for ${scopeLabel} from 2015 through 2025. ${validRecords.length} of 11 years have available source values.`
          : `No source values are available for ${metric.label.toLowerCase()} in ${scopeLabel} from 2015 through 2025.`
      );

    const chart = svg
      .append("g")
      .attr("transform", `translate(${margin.left}, ${margin.top})`);

    // Draw horizontal gridlines and axes before the data marks.
    chart
      .append("g")
      .attr("class", "histogram-grid")
      .call(d3.axisLeft(y).ticks(5).tickSize(-innerWidth).tickFormat(""));

    chart
      .append("g")
      .attr("class", "histogram-axis histogram-y-axis")
      .call(
        d3
          .axisLeft(y)
          .ticks(5)
          .tickFormat((value) => formatAxisTick(value, metric))
      )
      .call((axis) => axis.select(".domain").remove());

    chart
      .append("line")
      .attr("class", "histogram-zero-line")
      .attr("x1", 0)
      .attr("x2", innerWidth)
      .attr("y1", zeroY)
      .attr("y2", zeroY);

    chart
      .append("g")
      .attr("class", "histogram-axis histogram-x-axis")
      .attr("transform", `translate(0, ${innerHeight})`)
      .call(d3.axisBottom(x).tickSizeOuter(0));

    chart
      .append("text")
      .attr("class", "histogram-y-label")
      .attr("transform", "rotate(-90)")
      .attr("x", -innerHeight / 2)
      .attr("y", -88)
      .attr("text-anchor", "middle")
      .text(isRegional ? `Average ${metric.axisLabel}` : metric.axisLabel);

    chart
      .append("text")
      .attr("class", "histogram-x-label")
      .attr("x", innerWidth / 2)
      .attr("y", innerHeight + 58)
      .attr("text-anchor", "middle")
      .text("Year");

    if (!validRecords.length) {
      chart
        .append("text")
        .attr("class", "histogram-empty-state")
        .attr("x", innerWidth / 2)
        .attr("y", innerHeight / 2)
        .attr("text-anchor", "middle")
        .text(`No source values available for ${scopeLabel}.`);
      return;
    }

    // Reveal the exact value only while the pointer is directly over a bar.
    function showTooltip(event, record) {
      const target = event.currentTarget;
      const sampleCount = isRegional ? record.sampleCounts[metric.id] : 1;

      tooltip.hidden = false;
      tooltip.setAttribute("aria-hidden", "false");
      tooltip.querySelector(".histogram-tooltip-year").textContent = record.year;
      tooltip.querySelector(".histogram-tooltip-value").textContent =
        formatMetricValue(record[metric.id], metric);
      tooltip.querySelector(".histogram-tooltip-detail").textContent = isRegional
        ? `Unweighted mean · n = ${sampleCount} of ${memberCount}`
        : scopeLabel;
      moveTooltip(tooltip, chartFrame, target);
    }

    function hideTooltip() {
      tooltip.hidden = true;
      tooltip.setAttribute("aria-hidden", "true");
    }

    // Hide the custom tooltip whenever the pointer moves to chart whitespace,
    // an axis, or outside the SVG. No SVG <title> or title attributes are
    // created, so Safari has no native chart tooltip to display.
    svg
      .on("pointermove", (event) => {
        if (!event.target.classList?.contains("histogram-bar")) {
          hideTooltip();
        }
      })
      .on("pointerleave", hideTooltip)
      .on("pointercancel", hideTooltip);

    // Start bars at the zero baseline so metric changes animate into new heights.
    const bars = chart
      .append("g")
      .attr("class", "histogram-bars")
      .selectAll("rect")
      .data(validRecords, (record) => record.year)
      .join("rect")
      .attr("class", (record) =>
        record.year === selectedYear
          ? "histogram-bar is-selected"
          : "histogram-bar"
      )
      .attr("x", (record) => x(record.year))
      .attr("y", zeroY)
      .attr("width", x.bandwidth())
      .attr("height", 0)
      .attr("tabindex", 0)
      .attr("role", "button")
      .attr("aria-pressed", (record) => record.year === selectedYear)
      .attr("data-year", (record) => record.year)
      .attr(
        "aria-label",
        (record) => {
          const prefix = isRegional ? `${scopeLabel} average` : scopeLabel;
          const count = isRegional
            ? `, based on ${record.sampleCounts[metric.id]} of ${memberCount} countries`
            : "";

          return `${record.year}, ${prefix} ${metric.label}: ${formatMetricValue(record[metric.id], metric)}${count}.`;
        }
      )
      .on("pointerenter", showTooltip)
      .on("pointermove", showTooltip)
      .on("pointerleave", hideTooltip)
      .on("click", (_, record) => onSelect(record.year, false))
      .on("keydown", (event, record) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect(record.year, true);
        }
      });

    bars
      .transition()
      .duration(prefersReducedMotion ? 0 : 300)
      .ease(d3.easeCubicOut)
      .attr("y", (record) =>
        record[metric.id] >= 0 ? y(record[metric.id]) : zeroY
      )
      .attr("height", (record) => Math.abs(y(record[metric.id]) - zeroY));
  };
})();
