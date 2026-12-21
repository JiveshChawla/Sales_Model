"""
Reproducible training script derived from the uploaded notebook (Untitled8_(2).ipynb).

Trains separate scikit-learn LinearRegression models for each product category
(Electronics, Apparel, Home & Kitchen) plus an optional seasonal harmonic model
(Month + sin/cos) and exports data/model_data.json & data/model_data.js for the web dashboard.

Usage:
    pip install numpy pandas scikit-learn
    python model/train_model.py
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score


CATEGORY_SPECS = [
    {
        "id": "electronics",
        "name": "Electronics",
        "color": "#2563eb",
        "soft": "rgba(37, 99, 235, 0.14)",
        "base": 8000,
        "trend": 250,
        "season": 800,
        "noiseStd": 150,
    },
    {
        "id": "apparel",
        "name": "Apparel",
        "color": "#f97316",
        "soft": "rgba(249, 115, 22, 0.14)",
        "base": 4000,
        "trend": 100,
        "season": 1200,
        "noiseStd": 150,
    },
    {
        "id": "home_kitchen",
        "name": "Home & Kitchen",
        "color": "#10b981",
        "soft": "rgba(16, 185, 129, 0.14)",
        "base": 5000,
        "trend": 150,
        "season": 400,
        "noiseStd": 150,
    },
]


def fit_linear_model(months: np.ndarray, values: np.ndarray) -> dict:
    X = pd.DataFrame({"Month": months})
    model = LinearRegression()
    model.fit(X, values)
    preds = model.predict(X)
    residuals = values - preds
    n = len(months)
    mean_x = float(np.mean(months))
    sxx = float(np.sum((months - mean_x) ** 2))
    std_res = float(np.sqrt(np.sum(residuals ** 2) / (n - 2)))
    return {
        "type": "linear",
        "slope": round(float(model.coef_[0]), 10),
        "intercept": round(float(model.intercept_), 10),
        "r2": round(float(r2_score(values, preds)), 6),
        "rmse": round(float(np.sqrt(mean_squared_error(values, preds))), 4),
        "mae": round(float(mean_absolute_error(values, preds)), 4),
        "stdRes": round(std_res, 4),
        "meanX": round(mean_x, 6),
        "sxx": round(sxx, 6),
        "n": n,
    }


def fit_seasonal_model(months: np.ndarray, values: np.ndarray) -> dict:
    X = pd.DataFrame(
        {
            "Month": months,
            "sin_m": np.sin(2 * np.pi * months / 12),
            "cos_m": np.cos(2 * np.pi * months / 12),
        }
    )
    model = LinearRegression()
    model.fit(X, values)
    preds = model.predict(X)
    residuals = values - preds
    n = len(months)
    std_res = float(np.sqrt(np.sum(residuals ** 2) / (n - 4)))
    return {
        "type": "seasonal",
        "intercept": round(float(model.intercept_), 10),
        "slope": round(float(model.coef_[0]), 10),
        "sinCoef": round(float(model.coef_[1]), 10),
        "cosCoef": round(float(model.coef_[2]), 10),
        "r2": round(float(r2_score(values, preds)), 6),
        "rmse": round(float(np.sqrt(mean_squared_error(values, preds))), 4),
        "mae": round(float(mean_absolute_error(values, preds)), 4),
        "stdRes": round(std_res, 4),
        "n": n,
    }


def summarize(values: np.ndarray) -> dict:
    return {
        "min": round(float(np.min(values)), 2),
        "q1": round(float(np.percentile(values, 25)), 2),
        "median": round(float(np.median(values)), 2),
        "q3": round(float(np.percentile(values, 75)), 2),
        "max": round(float(np.max(values)), 2),
        "mean": round(float(np.mean(values)), 2),
        "std": round(float(np.std(values, ddof=1)), 2),
        "total": round(float(np.sum(values)), 2),
    }


def main() -> None:
    months = np.arange(1, 37)

    # Initial single-series model (notebook cells 0-2)
    np.random.seed(42)
    baseline_sales = 5000 + 150 * months + 300 * np.sin(2 * np.pi * months / 12) + np.random.normal(0, 100, len(months))
    baseline_model = fit_linear_model(months, baseline_sales)

    # Multi-category dataset (notebook cells 4-10)
    np.random.seed(42)
    history = {}
    models_linear = {}
    models_seasonal = {}
    stats = {}

    for spec in CATEGORY_SPECS:
        name = spec["name"]
        trend = spec["trend"] * months
        seasonality = spec["season"] * np.sin(2 * np.pi * months / 12)
        noise = np.random.normal(0, spec["noiseStd"], len(months))
        sales = np.maximum(0, spec["base"] + trend + seasonality + noise)

        history[name] = [round(float(v), 6) for v in sales]
        models_linear[name] = fit_linear_model(months, sales)
        models_seasonal[name] = fit_seasonal_model(months, sales)
        stats[name] = summarize(sales)

    total_history = np.sum(np.vstack([history[s["name"]] for s in CATEGORY_SPECS]), axis=0)

    payload = {
        "meta": {
            "sourceNotebook": "Untitled8_(2).ipynb",
            "seed": 42,
            "historicalMonths": 36,
            "lastHistoricalMonth": 36,
            "baseCalendarYear": 2024,
            "baseCalendarMonth": 1,
            "algorithm": "scikit-learn LinearRegression (OLS)",
            "defaultForecastMonths": [39, 42, 48],
        },
        "categories": CATEGORY_SPECS,
        "months": [int(m) for m in months],
        "history": history,
        "totalHistory": [round(float(v), 6) for v in total_history],
        "stats": stats,
        "totalStats": summarize(total_history),
        "models": {
            "linear": models_linear,
            "seasonal": models_seasonal,
            "totalLinear": fit_linear_model(months, total_history),
            "totalSeasonal": fit_seasonal_model(months, total_history),
        },
        "baselineSingleSeries": {
            "sales": [round(float(v), 6) for v in baseline_sales],
            "model": baseline_model,
        },
    }

    out_dir = Path(__file__).resolve().parent.parent / "data"
    out_dir.mkdir(parents=True, exist_ok=True)

    (out_dir / "model_data.json").write_text(json.dumps(payload, indent=2), encoding="utf-8")
    (out_dir / "model_data.js").write_text(
        "// Auto-generated by model/train_model.py\nwindow.SALES_MODEL_DATA = "
        + json.dumps(payload)
        + ";\n",
        encoding="utf-8",
    )

    print("Exported data/model_data.json and data/model_data.js")
    for spec in CATEGORY_SPECS:
        name = spec["name"]
        m = models_linear[name]
        p39 = m["intercept"] + m["slope"] * 39
        p42 = m["intercept"] + m["slope"] * 42
        p48 = m["intercept"] + m["slope"] * 48
        print(f"  {name:15s} | M39: ${p39:,.2f} | M42: ${p42:,.2f} | M48: ${p48:,.2f} | R²={m['r2']:.4f}")


if __name__ == "__main__":
    main()
