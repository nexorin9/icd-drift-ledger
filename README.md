# ICD编码漂移三联对照台账系统

对病案首页（ICD-10 国标版）、主要诊断编码、医保结算清单（医保版编码）三套编码体系进行跨库逐条比对，生成编码漂移台账，标注漂移距离和临床意义，辅助 DRG/DIP 付费口径对齐。

## 核心功能

- **多格式数据加载**：支持 CSV、Excel、JSON 格式读取病案首页、医保结算清单和编码映射表
- **编码体系映射管理**：支持加载和解析 ICD 版本对照表和院内编码映射表
- **漂移检测引擎**：对每条诊断记录计算三套编码之间的漂移类型（精确漂移/包含关系漂移/扩展码漂移）和漂移距离评分
- **临床意义标注**：对漂移点进行分类标注（漂移可能影响 DRG 分组/漂移为合理版本差异/需人工复核）
- **HTML 可视化报告**：输出包含摘要统计、漂移分布图（ECharts 饼图/柱状图）、漂移明细表格
- **CSV 清单导出**：将漂移台账导出为 CSV 文件供 Excel 分析使用
- **CLI 交互工具**：命令行交互界面，支持加载数据文件、运行检测、输出报告

## 技术栈

- TypeScript + Node.js
- CSV 解析：csv-parse
- Excel 解析：xlsx
- CLI：commander.js
- 可视化：ECharts
- 测试：Jest + ts-jest

## 安装

```bash
npm install
```

## 构建

```bash
npm run build
```

## 使用方法

### 准备数据文件

1. 病案首页数据（CSV/Excel/JSON）
2. 医保结算清单数据（CSV/Excel/JSON）
3. ICD 版本对照表（JSON）

### 运行检测

```bash
# HTML 报告
node dist/cli.js --emr-data data/emr_diagnosis.csv --insurance-data data/insurance_diagnosis.csv --version-table data/icd_version_table.json --output output/ --format html

# CSV 报告
node dist/cli.js --emr-data data/emr_diagnosis.csv --insurance-data data/insurance_diagnosis.csv --version-table data/icd_version_table.json --output output/ --format csv

# 同时生成两种格式
node dist/cli.js --emr-data data/emr_diagnosis.csv --insurance-data data/insurance_diagnosis.csv --version-table data/icd_version_table.json --output output/ --format both
```

### 使用配置文件

```bash
node dist/cli.js --config icd-drift-ledger.config.json
```

## 项目结构

```
icd-drift-ledger/
├── src/
│   ├── data-loader.ts      # 数据加载器
│   ├── code-mapper.ts      # 编码映射管理
│   ├── drift-detector.ts   # 漂移检测引擎
│   ├── record-aligner.ts    # 记录对齐引擎
│   ├── annotator.ts        # 临床意义标注器
│   ├── drift-ledger.ts     # 漂移台账数据模型
│   ├── report-generator.ts # HTML 报告生成器
│   ├── csv-exporter.ts     # CSV 导出
│   └── cli.ts              # CLI 入口
├── data/                   # 示例数据
├── output/                 # 报告输出目录
├── README.md
└── package.json
```

## 漂移类型说明

| 漂移类型 | 说明 | 临床意义 |
|---------|------|---------|
| 精确漂移 | 编码完全不同 | 可能影响 DRG 分组，需重点关注 |
| 包含关系漂移 | 一个编码包含另一个 | 需人工复核判断是否合理 |
| 扩展码漂移 | 仅扩展码不同 | 通常为合理版本差异 |
| 无漂移 | 编码一致 | 正常 |

## License

MIT

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
