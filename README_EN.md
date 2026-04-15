# ICD Coding Drift Triple-Reference Ledger System

Cross-references diagnosis codes across three coding systems — medical record front page (ICD-10 National Standard), principal diagnosis codes, and medical insurance settlement lists (insurance version codes) — generating a coding drift ledger with drift distance and clinical significance annotations to assist DRG/DIP payment alignment.

## Core Features

- **Multi-format Data Loading**: Supports CSV, Excel, and JSON formats for reading medical record front pages, medical insurance settlement lists, and code mapping tables
- **Coding System Mapping Management**: Supports loading and parsing ICD version reference tables and institutional code mapping tables
- **Drift Detection Engine**: Calculates drift type (exact drift/inclusion relationship drift/extension code drift) and drift distance score for each diagnosis record
- **Clinical Significance Annotation**: Classifies and annotates drift points (drift may affect DRG grouping/drift is reasonable version difference/requires manual review)
- **HTML Visual Report**: Outputs summary statistics, drift distribution charts (ECharts pie/bar charts), and drift detail tables
- **CSV Ledger Export**: Exports drift ledger to CSV for Excel analysis
- **CLI Interactive Tool**: Command-line interface supporting data file loading, detection execution, and report output

## Tech Stack

- TypeScript + Node.js
- CSV parsing: csv-parse
- Excel parsing: xlsx
- CLI: commander.js
- Visualization: ECharts
- Testing: Jest + ts-jest

## Installation

```bash
npm install
```

## Build

```bash
npm run build
```

## Usage

### Prepare Data Files

1. Medical record front page data (CSV/Excel/JSON)
2. Medical insurance settlement list data (CSV/Excel/JSON)
3. ICD version reference table (JSON)

### Run Detection

```bash
# HTML report
node dist/cli.js --emr-data data/emr_diagnosis.csv --insurance-data data/insurance_diagnosis.csv --version-table data/icd_version_table.json --output output/ --format html

# CSV report
node dist/cli.js --emr-data data/emr_diagnosis.csv --insurance-data data/insurance_diagnosis.csv --version-table data/icd_version_table.json --output output/ --format csv

# Generate both formats
node dist/cli.js --emr-data data/emr_diagnosis.csv --insurance-data data/insurance_diagnosis.csv --version-table data/icd_version_table.json --output output/ --format both
```

### Using Configuration File

```bash
node dist/cli.js --config icd-drift-ledger.config.json
```

## Project Structure

```
icd-drift-ledger/
├── src/
│   ├── data-loader.ts      # Data loader
│   ├── code-mapper.ts      # Code mapping management
│   ├── drift-detector.ts   # Drift detection engine
│   ├── record-aligner.ts    # Record alignment engine
│   ├── annotator.ts        # Clinical significance annotator
│   ├── drift-ledger.ts     # Drift ledger data model
│   ├── report-generator.ts # HTML report generator
│   ├── csv-exporter.ts     # CSV export
│   └── cli.ts              # CLI entry point
├── data/                   # Sample data
├── output/                 # Report output directory
├── README.md
└── package.json
```

## Drift Type Reference

| Drift Type | Description | Clinical Significance |
|------------|-------------|-----------------------|
| Exact Drift | Codes are completely different | May affect DRG grouping, requires close attention |
| Inclusion Relationship Drift | One code contains the other | Requires manual review to determine if reasonable |
| Extension Code Drift | Only extension codes differ | Usually a reasonable version difference |
| No Drift | Codes are consistent | Normal |

## License

MIT

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
