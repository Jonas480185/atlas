# Data and imagery used in Atlas

Atlas is an independent simulation. Its MIT licence covers the project code. The underlying data, textures and other third-party material retain their own terms. Keep the credits below with copies and adaptations. Pass the OECD and World Bank acknowledgement requirements on to anyone you license the data to, including further sublicensees.

The bundled data are a snapshot. Running the app uses local copies. The [economic pipeline](pipeline/economy.py) aggregates inputs, and the [geographic pipeline](pipeline/imagery.py) resamples and encodes imagery. Calculated prices, ship paths and scenario results are outputs of Atlas. The original providers have not endorsed these results.

## Trade and population

- **OECD (2026), [Inter-Country Input-Output Tables](https://www.oecd.org/en/data/datasets/inter-country-input-output-tables.html).** Atlas uses the 2023 table from Lila Ballav Bhusal's [R-format release, version 1.0.0](https://doi.org/10.5281/zenodo.25008797), file `ICIO2026_2023.rds`. Record checked 29 December 2026. Transactions are aggregated to 92 economies and groups and 14 sectors. Some regional memberships are inferred. [OECD terms](https://www.oecd.org/en/about/terms-conditions.html) and [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) for the repackaged dataset.
- **CEPII, [BACI](https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37).** HS22, release V202501 (January 2025), reference year 2023. Gaulier, G. and Zignago, S. (2010), *BACI: International Trade Database at the Product-Level. The 1994–2007 Version*, CEPII Working Paper 2010-23. Atlas groups commodities by industry and ship class and estimates cargo weight per unit of value. [Etalab Open Licence 2.0](https://www.etalab.gouv.fr/wp-content/uploads/2018/11/open-licence.pdf).
- **The World Bank, World Development Indicators, [Population, total](https://data.worldbank.org/indicator/SP.POP.TOTL)** (`SP.POP.TOTL`, 2023). Sources include the UN Population Division, national statistical offices and Eurostat. Atlas sums population within groups. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and [World Bank dataset terms](https://data.worldbank.org/summary-terms-of-use).

## Stock and currency simulations

- Atlas groups the allocations reported by the [Vanguard 500 Index Fund](https://www.sec.gov/Archives/edgar/data/36405/000110465924029337/tm242570d1_ncsr.htm) on 31 December 2023 and the holdings of the [Global X DAX Germany ETF](https://www.sec.gov/Archives/edgar/data/1432353/000093041324000064/c107641_ncsr.htm) on 31 October 2023. The classifications and simulated paths are Atlas calculations. The S&P 500 and DAX names identify the respective benchmarks. No historical index series is distributed.
- European Central Bank, [euro reference rates of 29 December 2023](https://eur-lex.europa.eu/eli/C/2024/1/oj/eng/pdf), [terms of use](https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html). Atlas computes cross rates and subsequent changes from simulated consumer prices. [Assumptions and mapping](docs/MARKETS.md).

## Maritime traffic and comparisons

Source: International Monetary Fund, [PortWatch](https://portwatch.imf.org/). Atlas selects ports, weights routes by vessel class, aggregates daily chokepoint observations into monthly means and rounds the results. The historical view omits the last, partial month of the 2019–2026 extract. The simulation also changes routes and timing. These transformations and scenarios are Atlas's own. See the [IMF data terms](https://www.imf.org/en/about/copyright-and-terms) for reuse, including permission requests for commercial use. Original data are available free from the IMF.

For the comparison table, Atlas uses [UNCTAD's February 2024 shipping report](https://unctad.org/system/files/official-document/osginf2024d2_en.pdf#page=14), [EIA monthly Brent prices](https://www.eia.gov/dnav/pet/hist/RBRTEM.htm) and two reported [Suez queue](https://uk.investing.com/news/commodities-news/suez-canal-authority-says-stranded-ship-partially-refloated-2334533) and [backlog](https://www.timesofisrael.com/backlog-of-422-ships-at-suez-canal-cleared-after-stuck-boat-freed/) counts. The [model notes](docs/MODEL.md#5-historical-comparisons) explain dates, denominators and calibration.

## Globe

- **NASA Earth Observatory.** [Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/), Reto Stöckli, NASA Goddard Space Flight Center, July 2004 for the globe. [Black Marble](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/), 2016, NASA Earth Observatory, Joshua Stevens and Miguel Román, NASA GSFC, using Suomi NPP VIIRS data. Textures are resampled and compressed.
- **NASA Earth Science Data and Information System.** The [Global Imagery Browse Services](https://nasa-gibs.github.io/gibs-api-docs/) provide local Blue Marble views and VIIRS corrected reflectance from Suomi NPP. The cloud texture combines seven days in March and April 2024. [NASA image guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/).
- **[Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/).** Public-domain 1:10m and 1:50m data for coastlines, boundaries, place names and settlements. Atlas simplifies polygons, builds meshes and derives harbour orientations. Names and boundaries carry no political endorsement.
- **Mapzen / Tilezen, [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/).** Atlas reprojects and filters Terrarium elevation tiles for global and close-up relief. Heights and depths are exaggerated for display. [Provider credits and terms](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) follow.

### Terrain providers

| Coverage | Credit |
|---|---|
| ArcticDEM | Elevation models derived from DigitalGlobe, Inc. imagery with National Science Foundation funding under awards 1043681, 1559691 and 1542736 |
| Australia | © Commonwealth of Australia (Geoscience Australia) 2017 |
| Austria | © offene Daten Österreichs, Digitales Geländemodell (DGM) Österreich |
| Canada | Contains information licensed under the Open Government Licence – Canada |
| Europe | EU-DEM layers produced with Copernicus data and information funded by the European Union |
| Global bathymetry | ETOPO1, US National Oceanic and Atmospheric Administration |
| Mexico | INEGI, Continental relief, 2016 |
| New Zealand | Copyright 2011 Crown copyright (c) Land Information New Zealand and the New Zealand Government. All rights reserved. |
| Norway | © Kartverket |
| United Kingdom | © Environment Agency copyright and/or database right 2015. All rights reserved. |
| USA and global | US Geological Survey, 3DEP (formerly NED), GMTED2010 and SRTM |

The [source lists](pipeline/fetch.sh) and [image requests](pipeline/fetch_imagery.sh) record the inputs. The app runs with the prepared files under `public/`. Rebuilding the raw data is optional and upstream archives can change.
