# Sales Forecast Studio — ML-Powered Category Sales Prediction Dashboard

An interactive sales forecasting web application built directly around your uploaded ML notebook (`Untitled8_(2).ipynb`).

## What's Inside

- **`index.html`**, **`styles.css`**, **`app.js`**, **`charts.js`**: Zero-dependency, responsive web dashboard featuring interactive HiDPI SVG charts, light/dark theme toggle, and CSV export.
- **`data/model_data.js` & `data/model_data.json`**: Exact historical dataset (36 months × 3 categories) and verified `LinearRegression` coefficients matching your notebook outputs to 6+ decimal places.
- **`model/train_model.py`**: Clean, runnable Python script reproducing your notebook with zero scikit-learn warnings so you can re-train and re-export data anytime (e.g., if you replace synthetic data with real CSV sales data).

## Key Features

- **Select Any Future Months**:
  - **Range Mode**: Pick any start and end future month (`Month 37` up to `Month 240`, synced with calendar months where `Month 36 = Dec 2026`).
  - **Specific Months Mode**: Add or remove any custom list of future months via number input or calendar month picker.
  - **Quick Presets**: Notebook Default (`M39, M42, M48`), Next 6 Months (`M37–M42`), Next 12 Months (`M37–M48`), Next 24 Months (`M37–M60`), and 3-Year Milestones (`M48, M60, M72`).
- **Category-Wise Selection**: Toggle **Electronics**, **Apparel**, **Home & Kitchen**, and the **Combined Total** overlay.
- **Model Switcher**:
  - **Linear Regression (Notebook Default)** — Exact match to `Untitled8_(2).ipynb`:
    - Month 39: Electronics `$17,387.42` | Apparel `$7,552.64` | Home & Kitchen `$10,704.73`
    - Month 42: Electronics `$18,087.94` | Apparel `$7,802.83` | Home & Kitchen `$11,135.63`
    - Month 48: Electronics `$19,488.97` | Apparel `$8,303.19` | Home & Kitchen `$11,997.42`
  - **Seasonal Regression (Trend + sin/cos)** — Optional enhancement capturing the 12-month seasonality built into the dataset (raising Apparel's R² from `0.5321` to `0.9894`).
- **Interactive Charts**:
  1. History vs. Future Sales Projections (with Forecast Boundary at Month 36.5, optional 95% prediction interval band, trendline overlay, and hover tooltips)
  2. Category-Wise Predicted Sales Grouped Bar Chart
  3. Cumulative Category Contribution (Stacked Area Chart)
  4. Total Accumulated Sales & Category Share + Historical Distribution Box Plot
- **Forecast Table & Historical Explorer**: Sortable, searchable, exportable to CSV.

## Running Locally

Just open `index.html` directly in any browser — no server or build step required!

Or serve with any local static server, e.g.:
```bash
npx serve .
```

To re-generate data from Python after editing `model/train_model.py`:
```bash
pip install numpy pandas scikit-learn
python model/train_model.py
```
