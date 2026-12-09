#!/usr/bin/env python3
"""Build the browser-ready country data module from the supplied source files."""

from __future__ import annotations

import csv
import json
import numbers
from pathlib import Path

import openpyxl


YEARS = tuple(range(2015, 2026))
ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "source-data"
OUTPUT = ROOT / "js" / "data.js"

TOP_LEVEL_GROUPS = {
    "Africa",
    "Americas",
    "Asia & Oceania",
    "Europe",
    "Middle East",
}

SUBREGIONS = {
    "North Africa",
    "sub-Saharan Africa",
    "Central America and the Caribbean",
    "North America",
    "South America",
    "Oceania",
    "South Asia",
    "East Asia",
    "South East Asia",
    "Central Asia",
    "Central Europe",
    "Eastern Europe",
    "Western Europe",
}

LEGACY_OR_AGGREGATE_ROWS = {
    "Country",
    "Czechoslovakia",
    "European Union",
    "German Democratic Republic",
    "USSR",
    "Yemen, North",
    "Yugoslavia",
}

# SIPRI labels differ from World Bank country names in these rows. Taiwan has
# no corresponding World Bank population-growth row in the supplied CSV.
WORLD_BANK_ALIASES = {
    "Brunei": "Brunei Darussalam",
    "Cape Verde": "Cabo Verde",
    "Congo, DR": "Congo, Dem. Rep.",
    "Congo, Republic": "Congo, Rep.",
    "Egypt": "Egypt, Arab Rep.",
    "Iran": "Iran, Islamic Rep.",
    "Korea, North": "Korea, Dem. People's Rep.",
    "Korea, South": "Korea, Rep.",
    "Laos": "Lao PDR",
    "Russia": "Russian Federation",
    "Slovakia": "Slovak Republic",
    "Somalia": "Somalia, Fed. Rep.",
    "Syria": "Syrian Arab Republic",
    "Timor Leste": "Timor-Leste",
    "Türkiye": "Turkiye",
    "United States of America": "United States",
    "Venezuela": "Venezuela, RB",
    "Yemen": "Yemen, Rep.",
}

DISPLAY_NAMES = {
    "Congo, DR": "Democratic Republic of the Congo",
    "Congo, Republic": "Republic of the Congo",
    "Cote d'Ivoire": "Côte d’Ivoire",
    "Gambia, The": "The Gambia",
    "Korea, North": "North Korea",
    "Korea, South": "South Korea",
    "Kyrgyz Republic": "Kyrgyzstan",
    "Timor Leste": "Timor-Leste",
    "United States of America": "United States",
    "Viet Nam": "Vietnam",
}

# These four countries appear in SIPRI's Europe section but are classified as
# Asia here to keep continent choices geographically consistent.
ASIA_OVERRIDES = {"Armenia", "Azerbaijan", "Cyprus", "Georgia"}

NATO_SOURCE_NAMES = [
    "Albania",
    "Belgium",
    "Bulgaria",
    "Canada",
    "Croatia",
    "Czechia",
    "Denmark",
    "Estonia",
    "Finland",
    "France",
    "Germany",
    "Greece",
    "Hungary",
    "Iceland",
    "Italy",
    "Latvia",
    "Lithuania",
    "Luxembourg",
    "Montenegro",
    "Netherlands",
    "North Macedonia",
    "Norway",
    "Poland",
    "Portugal",
    "Romania",
    "Slovakia",
    "Slovenia",
    "Spain",
    "Sweden",
    "Türkiye",
    "United Kingdom",
    "United States of America",
]

UKRAINE_BORDER_SOURCE_NAMES = [
    "Belarus",
    "Hungary",
    "Moldova",
    "Poland",
    "Romania",
    "Russia",
    "Slovakia",
    "Ukraine",
]

ISRAEL_BORDER_SOURCE_NAMES = ["Egypt", "Israel", "Jordan", "Lebanon", "Syria"]


def numeric(value: object) -> float | None:
    """Return a finite numeric Excel/CSV value, or None for source gaps."""
    if isinstance(value, numbers.Real) and not isinstance(value, bool):
        return float(value)
    if isinstance(value, str):
        stripped = value.strip()
        if stripped:
            try:
                return float(stripped)
            except ValueError:
                return None
    return None


def read_sipri_sheet(workbook, sheet_name: str):
    """Read a SIPRI sheet while retaining every current-country row."""
    worksheet = workbook[sheet_name]
    header = next(
        list(row)
        for row in worksheet.iter_rows(values_only=True)
        if "Country" in row and 2015 in row
    )
    year_columns = {year: header.index(year) for year in YEARS}
    section = None
    subregion = None
    records = {}

    for row in worksheet.iter_rows(values_only=True):
        name = row[0] if row else None

        if not isinstance(name, str):
            continue
        if name in TOP_LEVEL_GROUPS:
            section = name
            subregion = None
            continue
        if name in SUBREGIONS:
            subregion = name
            continue
        if not section or name in LEGACY_OR_AGGREGATE_ROWS:
            continue

        records[name] = {
            "section": section,
            "subregion": subregion,
            "values": {year: numeric(row[year_columns[year]]) for year in YEARS},
        }

    return records


def read_population_growth():
    """Return supplied World Bank population-growth records keyed by name."""
    filename = SOURCE / "API_SP.POP.GROW_DS2_en_csv_v2_256443.csv"
    with filename.open(encoding="utf-8-sig", newline="") as source_file:
        rows = list(csv.reader(source_file))

    header = next(row for row in rows if len(row) > 1 and row[0] == "Country Name")
    year_columns = {year: header.index(str(year)) for year in YEARS}
    result = {}

    for row in rows:
        if len(row) <= 1 or not row[1]:
            continue
        result[row[0]] = {
            "code": row[1],
            "values": {
                year: numeric(row[year_columns[year]])
                if len(row) > year_columns[year]
                else None
                for year in YEARS
            },
        }

    return result


def continent_for(source_name: str, source_record: dict) -> str:
    """Map SIPRI geography to one of six selectable continents."""
    section = source_record["section"]
    subregion = source_record["subregion"]

    if source_name in ASIA_OVERRIDES:
        return "Asia"
    if section == "Africa" or (section == "Middle East" and source_name == "Egypt"):
        return "Africa"
    if section == "Americas":
        return "South America" if subregion == "South America" else "North America"
    if section == "Asia & Oceania":
        return "Oceania" if subregion == "Oceania" else "Asia"
    if section == "Middle East":
        return "Asia"
    if section == "Europe":
        return "Europe"
    raise ValueError(f"No continent rule for {source_name!r}")


def build_country_records():
    """Join SIPRI and World Bank values, preserving unavailable values as null."""
    workbook = openpyxl.load_workbook(
        SOURCE / "SIPRI-Milex-data-1949-2025_v1.2.xlsx",
        data_only=True,
        read_only=True,
    )
    current = read_sipri_sheet(workbook, "Current US$")
    share = read_sipri_sheet(workbook, "Share of GDP")
    per_capita = read_sipri_sheet(workbook, "Per capita")
    population_growth = read_population_growth()

    if set(current) != set(share) or set(current) != set(per_capita):
        raise ValueError("The current SIPRI country rows do not match across worksheets.")
    if len(current) != 168:
        raise ValueError(f"Expected 168 current SIPRI countries; found {len(current)}.")

    countries = []
    for source_name in current:
        world_bank_name = WORLD_BANK_ALIASES.get(source_name, source_name)
        world_bank_record = population_growth.get(world_bank_name)
        if world_bank_record is None and source_name != "Taiwan":
            raise ValueError(f"No World Bank population-growth match for {source_name}.")
        code = world_bank_record["code"] if world_bank_record else "TWN"
        continent = continent_for(source_name, current[source_name])
        annual_records = []

        for year in YEARS:
            military_spending_millions = current[source_name]["values"][year]
            share_of_gdp = share[source_name]["values"][year]
            spending_per_capita = per_capita[source_name]["values"][year]
            military_spending = (
                military_spending_millions * 1_000_000
                if military_spending_millions is not None
                else None
            )
            gdp = (
                military_spending / share_of_gdp
                if military_spending is not None and share_of_gdp not in (None, 0)
                else None
            )
            gdp_per_capita = (
                spending_per_capita / share_of_gdp
                if spending_per_capita is not None and share_of_gdp not in (None, 0)
                else None
            )
            population = (
                military_spending / spending_per_capita
                if military_spending is not None and spending_per_capita not in (None, 0)
                else None
            )
            annual_records.append(
                {
                    "year": year,
                    "militarySpending": military_spending,
                    "gdp": gdp,
                    "gdpPerCapita": gdp_per_capita,
                    "militarySpendingPerCapita": spending_per_capita,
                    "militarySpendingPctGdp": (
                        share_of_gdp * 100 if share_of_gdp is not None else None
                    ),
                    "militarySpendingPctGdpPerCapita": (
                        share_of_gdp * 100
                        if share_of_gdp is not None and spending_per_capita is not None
                        else None
                    ),
                    "population": population,
                    "populationGrowthRate": (
                        world_bank_record["values"][year]
                        if world_bank_record is not None
                        else None
                    ),
                }
            )

        countries.append(
            {
                "id": code,
                "name": DISPLAY_NAMES.get(source_name, source_name),
                "sourceName": source_name,
                "continent": continent,
                "records": annual_records,
            }
        )

    return sorted(countries, key=lambda country: country["name"].casefold())


def write_data_module(countries):
    """Write one self-contained JavaScript module for browser use."""
    country_by_source_name = {country["sourceName"]: country for country in countries}
    ids_for = lambda names: [country_by_source_name[name]["id"] for name in names]
    continents = ["Africa", "Asia", "Europe", "North America", "Oceania", "South America"]
    regions = [
        {
            "id": "region-world",
            "label": "World",
            "type": "region",
            "memberIds": [country["id"] for country in countries],
        },
        *[
            {
                "id": f"region-{continent.lower().replace(' ', '-')}",
                "label": continent,
                "type": "region",
                "memberIds": [
                    country["id"]
                    for country in countries
                    if country["continent"] == continent
                ],
            }
            for continent in continents
        ],
        {
            "id": "region-nato",
            "label": "NATO",
            "type": "region",
            "memberIds": ids_for(NATO_SOURCE_NAMES),
        },
        {
            "id": "region-ukraine-border",
            "label": "Countries bordering Ukraine",
            "type": "region",
            "memberIds": ids_for(UKRAINE_BORDER_SOURCE_NAMES),
        },
        {
            "id": "region-israel-border",
            "label": "Countries bordering Israel",
            "type": "region",
            "memberIds": ids_for(ISRAEL_BORDER_SOURCE_NAMES),
        },
    ]
    metrics = [
        {
            "id": "militarySpending",
            "label": "Military spending",
            "axisLabel": "Current U.S. dollars",
            "format": "currencyLarge",
            "note": "SIPRI reports military-expenditure figures in current U.S. dollars; country reporting years may differ.",
        },
        {
            "id": "gdp",
            "label": "GDP",
            "axisLabel": "Current U.S. dollars",
            "format": "currencyLarge",
            "note": "GDP is implied from SIPRI military spending ÷ SIPRI military spending as a share of GDP.",
        },
        {
            "id": "gdpPerCapita",
            "label": "GDP per capita",
            "axisLabel": "Current U.S. dollars per person",
            "format": "currencyPerPerson",
            "note": "GDP per capita is implied from SIPRI per-capita military spending ÷ SIPRI military spending as a share of GDP.",
        },
        {
            "id": "militarySpendingPerCapita",
            "label": "Military spending per capita",
            "axisLabel": "Current U.S. dollars per person",
            "format": "currencyPerPerson",
            "note": "SIPRI reports military-expenditure per-capita figures in current U.S. dollars; country reporting years may differ.",
        },
        {
            "id": "militarySpendingPctGdp",
            "label": "Military spending as a percentage of GDP",
            "axisLabel": "Percent of GDP",
            "format": "percent",
            "note": "SIPRI reports country military spending as a share of GDP; country reporting years may differ.",
        },
        {
            "id": "militarySpendingPctGdpPerCapita",
            "label": "Military spending as a percentage of GDP per capita",
            "axisLabel": "Percent of GDP per capita",
            "format": "percent",
            "note": "Calculated from per-capita values. Because population cancels out, this ratio equals military spending as a percentage of GDP.",
        },
        {
            "id": "population",
            "label": "Population",
            "axisLabel": "People",
            "format": "population",
            "note": "Population is implied from SIPRI military spending ÷ SIPRI military spending per capita.",
        },
        {
            "id": "populationGrowthRate",
            "label": "Population growth rate",
            "axisLabel": "Annual percentage change",
            "format": "percent",
            "note": "World Bank World Development Indicators; calendar-year growth of midyear population.",
        },
    ]

    # Compact JSON keeps the all-country module small while preserving exact source values.
    encode = lambda value: json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    module = f'''/* Generated by scripts/build_data.py from the supplied source files. */
(() => {{
  const countryData = {encode(countries)};
  const regionDefinitions = {encode(regions)};
  const metricDefinitions = {encode(metrics)};

  window.loadMilitaryEconomyCountries = () =>
    countryData.map((country) => ({{
      ...country,
      records: country.records.map((record) => ({{ ...record }}))
    }}));

  window.loadMilitaryEconomyRegions = () =>
    regionDefinitions.map((region) => ({{
      ...region,
      memberIds: [...region.memberIds]
    }}));

  window.loadMilitaryEconomyMetrics = () =>
    metricDefinitions.map((metric) => ({{ ...metric }}));
}})();
'''
    OUTPUT.write_text(module, encoding="utf-8")


if __name__ == "__main__":
    country_records = build_country_records()
    write_data_module(country_records)
    print(f"Generated {OUTPUT.relative_to(ROOT)} for {len(country_records)} countries.")
