# TitleAnalysis Studio

**YouTube Title Length Analytics, Distribution Explorer & Live Title Testing Studio**

[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![100% Client-Side](https://img.shields.io/badge/Processing-100%25_Local_Browser-10B981)](#privacy--local-first-architecture)

**TitleAnalysis Studio** helps YouTube creators, content strategists, and data researchers measure how video titles are distributed in real datasets, test new title drafts against empirical percentiles, and export clean statistical reports—completely inside your browser with zero server uploads.

Originally built as an exploratory Python/Jupyter notebook (`Title Analysis.ipynb`) studying 40,739 trending YouTube video titles, the project has evolved into a full interactive web analytics studio supporting custom CSV datasets up to **250,000 rows**.

![TitleAnalysis Studio Overview Dashboard in Dark Mode](docs/screenshots/overview-dark.png)

---

## Why Use TitleAnalysis Studio?

Most YouTube title tools only tell you a generic character count limit (like `100` characters). That ignores how real channels and niches actually behave.

TitleAnalysis Studio lets you answer practical questions with real math:
- **Where does my draft title sit?** Compare your draft against the exact **mean**, **median**, **interquartile range (IQR)**, and **percentile rank** (P10–P95) of any YouTube CSV dataset.
- **What is typical vs. extreme in my niche?** Spot right-skewed patterns, long-tail outliers, and sweet-spot character bands using **Histograms**, **Gaussian Kernel Density Estimation (KDE)**, **Box Plots**, and **ECDF** curves.
- **Which title variation is tighter or clearer?** Test multiple headline drafts side by side, check word count, non-space length, longest word, and copy the strongest option in one click.
- **How clean is my dataset?** Load large YouTube trending or channel export CSVs (`UTF-8` or `ISO-8859-1 / latin1`) and inspect missing rows, duplicates, and encoding issues before analyzing.

> **Honest Analytics Note:** Title length placement measures character structure relative to your chosen dataset only. Character count alone never guarantees higher click-through rate (CTR), views, or YouTube search ranking.

---

## Screenshots

### Dark & Light Themes
Designed for long research sessions with full Light and Dark modes, crisp contrast, and responsive layouts across desktop, tablet, and mobile.

| Dark Mode — Overview Dashboard | Light Mode — Overview Dashboard |
| :---: | :---: |
| ![Overview Dark](docs/screenshots/overview-dark.png) | ![Overview Light](docs/screenshots/overview-light.png) |

### Title Studio — Live Benchmarking & Variation Testing
Type any YouTube title draft to see character count, character count without spaces, word count, average word length, longest word, z-score, exact dataset percentile, and a live quartile gauge.

![Title Studio Workbench](docs/screenshots/title-studio.png)

### Advanced Analytics — Outliers, Percentiles & Dataset Comparison
Inspect customizable histogram bins, toggle KDE density curves, filter character ranges, detect Tukey `1.5 × IQR` outliers, and compare any two datasets overlayed on one chart.

![Advanced Analytics Workspace](docs/screenshots/analytics.png)

### Dataset Explorer — Large CSV Import & Validation
Drag and drop CSV files up to 250,000 rows, auto-detect delimiters (`,`, `;`, `\t`) and encodings (`UTF-8` / `latin1`), map any text column, or paste a batch of draft titles directly.

![Dataset Explorer and CSV Importer](docs/screenshots/dataset-explorer.png)

---

## What Each Page Does

| Section | Purpose & Key Capabilities |
| :--- | :--- |
| **Overview** | High-level KPI cards (Total Titles, Mean, Median, Std Dev, Min, Max), interactive Histogram + KDE chart, P10–P95 percentile breakdown, `describe()`-style summary table, and automated distribution observations. |
| **Analytics** | Deep-dive statistical workspace with character-range filtering, adjustable histogram bin slider (`8–60` bins), Box Plot summary, ECDF cumulative curve, Tukey outlier detector, and multi-dataset comparison overlay. |
| **Title Studio** | Real-time title editor with Unicode-safe character counting, percentile placement badge, quartile position gauge, side-by-side multi-variation table with sorting & clipboard copy, and persistent local title history. |
| **Dataset Explorer** | RFC-4180 CSV parser supporting `UTF-8` and `ISO-8859-1`, column selector, duplicate/empty row diagnostics, quick line-by-line title paste creator, searchable record inspector, and dataset switcher. |
| **Reports** | One-click export of statistical summaries, percentile tables, distribution bins, and title comparisons to **CSV**, **JSON**, or formatted **Print / PDF** reports. |
| **Settings** | Persistent Light / Dark / System theme selection, default histogram bins, default KDE toggle, active dataset preference, and local storage reset controls. |

---

## Statistical Methodology & Data Transparency

TitleAnalysis Studio implements transparent, reproducible statistical formulas verified against Python / pandas / NumPy conventions:

- **Unicode-Accurate Length Counting:** Uses JavaScript code-point iteration (`[...title].length`) to match Python's `len()` behavior for emojis, accented characters, Cyrillic, and CJK scripts.
- **Percentiles & Quartiles:** Computed via linear interpolation (`pandas` / `numpy` default `method="linear"`).
- **Variance & Standard Deviation:** Sample variance and sample standard deviation (`ddof = 1`).
- **Skewness:** Adjusted Fisher-Pearson standardized moment coefficient ($G_1$).
- **Kernel Density Estimation (KDE):** Gaussian kernel with Silverman's rule-of-thumb bandwidth, clearly separated from observed bar counts.
- **Outlier Detection:** Tukey fences at $Q_1 - 1.5 \times \text{IQR}$ and $Q_3 + 1.5 \times \text{IQR}$.
- **Explicit Data Provenance:** Because the original raw `russia.csv` file is not bundled in this repository, the built-in default dataset (`40,739` rows) is explicitly labeled as a **Synthetic Notebook Baseline** reconstructed from the original notebook's summary percentiles (`min=3`, `median=85`, `max=197`, `std≈38.5`). Any CSV you import or paste is clearly marked as **Real User Data**.

---

## Quick Start (Run Locally)

### Prerequisites
- **Node.js** `18+` (or `20+` recommended)
- **npm** (or `bun` / `pnpm`)

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/IsmayilOfficial/TitleAnalysis.git
cd TitleAnalysis

# 2. Install dependencies
npm install

# 3. Start the development server (runs on http://localhost:3000)
npm run dev
```

### Build & Lint

```bash
# Type-check and create production bundle in dist/
npm run build

# Run ESLint across the codebase
npm run lint
```

---

## Preparing Your Own CSV Dataset

TitleAnalysis Studio works out of the box with Kaggle YouTube Trending datasets (`USvideos.csv`, `GBvideos.csv`, `RUvideos.csv`, etc.), YouTube Studio channel exports, or your own spreadsheet:

```csv
video_id,title,channel_title,views
abc123,"How I Built a Zero-Latency Analytics Engine in 48 Hours",CreatorLab,142000
def456,"Building a Fast Analytics Dashboard",CreatorLab,98400
```

1. Open **Dataset Explorer** (or click **Import CSV** in the top bar).
2. Drop any `.csv` file up to **250,000 rows**.
3. Pick your delimiter (`Auto`, `,`, `;`, `\t`), encoding (`UTF-8` or `ISO-8859-1`), and target **Title column** (auto-detected when a column is named `title`, `video_title`, `headline`, or `name`).
4. Review the row validation summary (valid rows, empty rows, duplicates) and click **Import Dataset**.

---

## Privacy & Local-First Architecture

- **No Backend Required:** All CSV parsing, statistical calculations, KDE rendering, and chart interactions execute locally in browser memory.
- **No Data Leaves Your Device:** Uploaded CSVs, pasted titles, and title studio history stay in your browser (`localStorage` + client memory).
- **AI & Search Metadata:** Built-in Schema.org JSON-LD (`WebApplication`), OpenGraph/Twitter preview cards in `index.html`, and an AI-readable summary at `public/llms.txt`.

---

## Frequently Asked Questions (FAQ)

### What is the best YouTube title length according to datasets?
There is no single universal "best" character length—it varies by language, niche, and audience. In the 40,739-title baseline studied in this project, the **median length is 85 characters** and the middle 50% (IQR) spans **60 to 117 characters**, while shorter English tech titles often cluster lower. Importing your own niche CSV gives you an accurate benchmark for your category.

### Can I analyze non-English YouTube titles (Cyrillic, Arabic, Japanese, emojis)?
Yes. The CSV importer supports both **UTF-8** and **ISO-8859-1 (latin1)** encodings, and character counting splits by full Unicode code points so emojis and multi-byte scripts are counted accurately without splitting surrogate pairs.

### Does this app upload my YouTube CSV files anywhere?
No. Everything runs 100% client-side in React and TypeScript. Your datasets never touch an external server or database.

### Why does the default dataset say "Synthetic Notebook Baseline"?
The original GitHub repository contained `Title Analysis.ipynb` with summary statistics for `40,739` titles (`russia.csv`), without the raw CSV file itself. To preserve transparency, TitleAnalysis Studio reconstructs a matching synthetic distribution for immediate exploration and clearly labels it so it is never confused with raw observations.

---

## Tech Stack

- **Frontend:** React 19, TypeScript 5.7, Vite 6
- **Styling:** Tailwind CSS v4 (custom Light & Dark design tokens)
- **Icons:** Lucide React
- **Charts:** Custom responsive SVG visualizations (Histogram, KDE curve, Box Plot, ECDF, Multi-Dataset Overlay)

---

## Discoverability & Repository Topics

If you are maintaining a fork or searching for this project across GitHub, Google, or AI assistants, the following topics accurately describe it:

`youtube-title-analysis` · `youtube-analytics` · `title-length-checker` · `csv-explorer` · `statistical-dashboard` · `kernel-density-estimation` · `percentile-analysis` · `data-visualization` · `react` · `typescript` · `tailwindcss` · `vite`

---

## License & Attribution

Originally created by [IsmayilOfficial](https://github.com/IsmayilOfficial/TitleAnalysis) and expanded into **TitleAnalysis Studio**.
