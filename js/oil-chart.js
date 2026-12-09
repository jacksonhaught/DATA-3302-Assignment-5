/* Global D3 chart renderer */
(() => {
  const d3 = window.d3;

  // Barrel settings
  const singleBarrelChartWidth = 420;
  const overflowChartWidth = 688;
  const chartHeight = 440;
  const overflowBarrelOffset = 268;
  const barrelCenterX = singleBarrelChartWidth / 2;
  const barrelColor = "#bf392a";
  const barrelOutlineColor = "#9a2d22";
  const fillableTop = 47;
  const fillableBottom = 402.5;
  const innerBarrelPath =
    "M 98 62 C 98 42, 322 42, 322 62 L 322 386 C 322 408, 98 408, 98 386 Z";
  const outerBarrelPath =
    "M 86 51 C 86 31, 334 31, 334 51 L 334 393 C 334 425, 86 425, 86 393 Z";

  // Create a separate pair of clipping paths for each barrel
  function createDefinitions(svg, barrelOffsets) {
    const defs = svg.append("defs");

    barrelOffsets.forEach((xOffset, index) => {
      defs
        .append("clipPath")
        .attr("id", `barrel-interior-clip-${index}`)
        .attr("clipPathUnits", "userSpaceOnUse")
        .append("path")
        .attr("d", innerBarrelPath)
        .attr("transform", `translate(${xOffset}, 0)`);

      defs
        .append("clipPath")
        .attr("id", `barrel-outline-clip-${index}`)
        .attr("clipPathUnits", "userSpaceOnUse")
        .append("path")
        .attr("d", outerBarrelPath)
        .attr("transform", `translate(${xOffset}, 0)`);
    });
  }

  // Draw a thin drum ring inside the barrel boundary
  function drawRing(layer, y, xOffset) {
    layer
      .append("path")
      .attr(
        "d",
        `M ${88 + xOffset} ${y} C ${150 + xOffset} ${y + 12}, ${270 + xOffset} ${y + 12}, ${332 + xOffset} ${y}`
      )
      .attr("fill", "none")
      .attr("stroke", barrelColor)
      .attr("stroke-width", 8)
      .attr("stroke-linecap", "butt");
  }

  // Draw the text-only oil label at the requested barrel fill level
  function drawOilLabel(layer, centerY, xOffset) {
    const labelHeight = 58;
    const label = layer
      .append("g")
      .attr("transform", `translate(${144 + xOffset}, ${centerY - labelHeight / 2})`);

    label
      .append("rect")
      .attr("width", 132)
      .attr("height", 58)
      .attr("rx", 12)
      .attr("fill", "#08090a");

    label
      .append("rect")
      .attr("x", 5)
      .attr("y", 5)
      .attr("width", 122)
      .attr("height", 48)
      .attr("rx", 8)
      .attr("fill", "#ffd827")
      .attr("stroke", "#b38f08")
      .attr("stroke-width", 2);

    label
      .append("text")
      .attr("class", "oil-label-text")
      .attr("x", 66)
      .attr("y", 40)
      .text("OIL");
  }

  // Draw a five-step scale beside the first barrel
  function drawFillScale(svg) {
    const scaleX = 70;
    const fillScale = d3
      .scaleLinear()
      .domain([0, 100])
      .range([fillableBottom, fillableTop]);
    const fillLevels = [0, 25, 50, 75, 100];
    const scaleLayer = svg
      .append("g")
      .attr("class", "barrel-fill-scale")
      .attr("aria-hidden", "true");

    scaleLayer
      .append("line")
      .attr("x1", scaleX)
      .attr("x2", scaleX)
      .attr("y1", fillableTop)
      .attr("y2", fillableBottom)
      .attr("stroke", barrelOutlineColor)
      .attr("stroke-width", 1.5);

    const ticks = scaleLayer
      .selectAll(".barrel-fill-scale-tick")
      .data(fillLevels)
      .join("g")
      .attr("class", "barrel-fill-scale-tick")
      .attr("transform", (level) => `translate(0, ${fillScale(level)})`);

    ticks
      .append("line")
      .attr("x1", scaleX)
      .attr("x2", scaleX + 8)
      .attr("stroke", barrelOutlineColor)
      .attr("stroke-width", 1.5);

    ticks
      .append("text")
      .attr("x", scaleX - 13)
      .attr("y", 4)
      .attr("fill", barrelOutlineColor)
      .attr("font-size", 12)
      .attr("font-weight", 700)
      .attr("text-anchor", "end")
      .text((level) => `${level}%`);
  }

  // Draw and animate one oil barrel
  function drawBarrel(svg, fillRatio, startingFillRatio, xOffset, barrelIndex) {
    const safeFillRatio = Math.max(0, Math.min(fillRatio, 1));
    const safeStartingFillRatio = Math.max(0, Math.min(startingFillRatio, 1));
    const fillHeight = (fillableBottom - fillableTop) * safeFillRatio;
    const fillY = fillableBottom - fillHeight;
    const startingFillHeight =
      (fillableBottom - fillableTop) * safeStartingFillRatio;
    const startingFillY = fillableBottom - startingFillHeight;
    const shellLayer = svg
      .append("g")
      .attr("class", "barrel-shell")
      .attr("transform", `translate(${xOffset}, 0)`);
    const oilLayer = svg
      .append("g")
      .attr("class", "oil-layer")
      .attr("clip-path", `url(#barrel-interior-clip-${barrelIndex})`);
    const foregroundLayer = svg.append("g").attr("class", "barrel-foreground");

    // Draw the flat red drum shell, dark red outline, and gray empty interior
    shellLayer
      .append("path")
      .attr("d", outerBarrelPath)
      .attr("fill", barrelColor)
      .attr("stroke", barrelOutlineColor)
      .attr("stroke-width", 4);

    shellLayer
      .append("ellipse")
      .attr("cx", barrelCenterX)
      .attr("cy", 51)
      .attr("rx", 124)
      .attr("ry", 20)
      .attr("fill", barrelColor)
      .attr("stroke", barrelOutlineColor)
      .attr("stroke-width", 4);

    shellLayer
      .append("path")
      .attr("d", innerBarrelPath)
      .attr("fill", "#aeb4ba")
      .attr("stroke", "#5c636a")
      .attr("stroke-width", 1.5);

    // Place the bottom oval behind the oil fill
    shellLayer
      .append("ellipse")
      .attr("cx", barrelCenterX)
      .attr("cy", 397)
      .attr("rx", 123)
      .attr("ry", 19)
      .attr("fill", "none")
      .attr("stroke", barrelOutlineColor)
      .attr("stroke-width", 7);

    // Animate the flat near-black oil fill
    const oil = oilLayer
      .append("rect")
      .attr("x", 92 + xOffset)
      .attr("y", startingFillY)
      .attr("width", 236)
      .attr("height", startingFillHeight)
      .attr("class", "oil-fill")
      .attr("fill", "#101214");

    const oilSurface = oilLayer
      .append("line")
      .attr("x1", 98 + xOffset)
      .attr("x2", 322 + xOffset)
      .attr("y1", startingFillY)
      .attr("y2", startingFillY)
      .attr("stroke", "#101214")
      .attr("stroke-width", 2)
      .attr("opacity", safeStartingFillRatio > 0 ? 1 : 0);

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      oil.attr("y", fillY).attr("height", fillHeight);
      oilSurface
        .attr("y1", fillY)
        .attr("y2", fillY)
        .attr("opacity", safeFillRatio > 0 ? 1 : 0);
    } else {
      oil
        .transition()
        .duration(1200)
        .ease(d3.easeCubicOut)
        .attr("y", fillY)
        .attr("height", fillHeight);

      oilSurface
        .transition()
        .duration(1200)
        .ease(d3.easeCubicOut)
        .attr("y1", fillY)
        .attr("y2", fillY)
        .attr("opacity", safeFillRatio > 0 ? 1 : 0);
    }

    // Keep both thin rings inside the drum outline
    const ringLayer = foregroundLayer
      .append("g")
      .attr("clip-path", `url(#barrel-outline-clip-${barrelIndex})`);

    drawRing(ringLayer, 154, xOffset);
    drawRing(ringLayer, 288, xOffset);

    foregroundLayer
      .append("path")
      .attr("d", innerBarrelPath)
      .attr("transform", `translate(${xOffset}, 0)`)
      .attr("fill", "none")
      .attr("stroke", "#5c636a")
      .attr("stroke-width", 1.2);

    drawOilLabel(foregroundLayer, (fillableTop + fillableBottom) / 2, xOffset);
  }

  // Render oil barrel chart
  window.renderOilBarrelChart = (container, { baseline, selected, purchasingPower }) => {
    const totalFillRatio = Math.max(0, purchasingPower);
    const hasOverflow = totalFillRatio > 1;
    const barrelFillRatios = hasOverflow
      ? [1, Math.min(totalFillRatio - 1, 1)]
      : [Math.min(totalFillRatio, 1)];
    const barrelOffsets = barrelFillRatios.map(
      (_, index) => index * overflowBarrelOffset
    );
    const existingFillRatios = container
      .selectAll(".oil-fill")
      .nodes()
      .map((oil) => {
        const height = Number(oil.getAttribute("height"));
        const fillableHeight = fillableBottom - fillableTop;

        return Number.isFinite(height)
          ? Math.max(0, Math.min(height / fillableHeight, 1))
          : NaN;
      });
    const svgWidth = hasOverflow ? overflowChartWidth : singleBarrelChartWidth;
    const titleId = "barrel-chart-title";
    const descriptionId = "barrel-chart-description";

    // Clear chart container and update its responsive width
    container.classed("has-overflow", hasOverflow);
    container.selectAll("*").remove();

    // Create SVG canvas
    const svg = container
      .append("svg")
      .attr("width", svgWidth)
      .attr("height", chartHeight)
      .attr("viewBox", `0 0 ${svgWidth} ${chartHeight}`)
      .attr("role", "img")
      .attr("aria-labelledby", `${titleId} ${descriptionId}`);

    svg
      .append("title")
      .attr("id", titleId)
      .text(hasOverflow ? "Oil barrels" : "Oil barrel");
    svg
      .append("desc")
      .attr("id", descriptionId)
      .text(
        `The barrels show the amount of oil that ${baseline.price.toFixed(2)} dollars buys at the selected price of ${selected.price.toFixed(2)} dollars per barrel.`
      );

    createDefinitions(svg, barrelOffsets);
    drawFillScale(svg);

    barrelFillRatios.forEach((barrelFillRatio, index) => {
      const previousFillRatio = existingFillRatios[index];
      const startingFillRatio = Number.isFinite(previousFillRatio)
        ? previousFillRatio
        : index === 0
          ? barrelFillRatio
          : 0;

      drawBarrel(
        svg,
        barrelFillRatio,
        startingFillRatio,
        barrelOffsets[index],
        index
      );
    });
  };
})();
