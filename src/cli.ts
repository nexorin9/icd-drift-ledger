/**
 * CLI 入口
 * 命令行交互界面，支持加载数据文件、运行检测、输出报告的完整流程
 */

import { Command } from 'commander';
import * as path from 'path';
import { driftLedgerBuilder, DriftLedger } from './drift-ledger';
import { reportGenerator } from './report-generator';
import { csvExporter } from './csv-exporter';

/**
 * 输出格式类型
 */
type OutputFormat = 'html' | 'csv' | 'both';

/**
 * CLI 配置选项
 */
interface CliOptions {
  emrData?: string;
  insuranceData?: string;
  versionTable?: string;
  mapping?: string;
  output?: string;
  format?: OutputFormat;
  config?: string;
  interactive?: boolean;
}

/**
 * 解析命令行参数
 */
function parseArgs(): CliOptions {
  const program = new Command();

  program
    .name('icd-drift-ledger')
    .description('ICD编码漂移三联对照台账系统 - 对病案首页、医保结算清单进行跨库逐条比对')
    .version('1.0.0')
    .requiredOption('--emr-data <path>', '病案首页数据文件路径 (CSV/Excel)')
    .requiredOption('--insurance-data <path>', '医保结算清单数据文件路径 (CSV/Excel)')
    .requiredOption('--version-table <path>', 'ICD版本对照表文件路径 (JSON)')
    .option('--mapping <path>', '院内编码映射表文件路径 (JSON，可选)')
    .option('-o, --output <path>', '报告输出目录', './output')
    .option('-f, --format <type>', '输出格式: html, csv, both', 'both')
    .option('-c, --config <path>', '配置文件路径 (JSON)')
    .option('-i, --interactive', '交互模式');

  program.parse(process.argv);

  const opts = program.opts();

  return {
    emrData: opts.emrData,
    insuranceData: opts.insuranceData,
    versionTable: opts.versionTable,
    mapping: opts.mapping,
    output: opts.output || './output',
    format: (opts.format as OutputFormat) || 'both',
    config: opts.config,
    interactive: opts.interactive || false
  };
}

/**
 * 加载配置文件
 */
function loadConfig(configPath: string): CliOptions | null {
  try {
    const fs = require('fs');
    const content = fs.readFileSync(configPath, 'utf-8');
    return JSON.parse(content);
  } catch (err) {
    console.error(`配置文件加载失败: ${configPath}`);
    return null;
  }
}

/**
 * 合并配置（命令行参数优先于配置文件）
 */
function mergeOptions(config: CliOptions | null, cli: CliOptions): CliOptions {
  if (!config) return cli;

  return {
    emrData: cli.emrData || config.emrData,
    insuranceData: cli.insuranceData || config.insuranceData,
    versionTable: cli.versionTable || config.versionTable,
    mapping: cli.mapping || config.mapping,
    output: cli.output || config.output || './output',
    format: cli.format || config.format || 'both',
    config: cli.config || config.config,
    interactive: cli.interactive || false
  };
}

/**
 * 验证必填参数
 */
function validateOptions(options: CliOptions): boolean {
  if (!options.emrData) {
    console.error('错误: 请提供 --emr-data 参数（病案首页数据文件路径）');
    return false;
  }
  if (!options.insuranceData) {
    console.error('错误: 请提供 --insurance-data 参数（医保结算清单数据文件路径）');
    return false;
  }
  if (!options.versionTable) {
    console.error('错误: 请提供 --version-table 参数（ICD版本对照表文件路径）');
    return false;
  }
  return true;
}

/**
 * 确保输出目录存在
 */
function ensureOutputDir(outputPath: string): void {
  const fs = require('fs');
  if (!fs.existsSync(outputPath)) {
    fs.mkdirSync(outputPath, { recursive: true });
  }
}

/**
 * 生成 HTML 报告
 */
async function generateHtmlReport(ledger: DriftLedger, outputDir: string): Promise<void> {
  const html = reportGenerator.generateFullReport(ledger);
  const outputPath = path.join(outputDir, 'report.html');
  reportGenerator.saveReport(html, outputPath);
  console.log(`✓ HTML 报告已生成: ${outputPath}`);
}

/**
   * 生成 CSV 报告
   */
async function generateCsvReport(ledger: DriftLedger, outputDir: string): Promise<void> {
  const csv = csvExporter.exportLedger(ledger);
  const outputPath = path.join(outputDir, 'drift_records.csv');
  csvExporter.saveCsv(csv, outputPath);
  console.log(`✓ CSV 报告已生成: ${outputPath}`);

  // 同时导出汇总
  const summaryCsv = csvExporter.exportSummary(ledger);
  const summaryPath = path.join(outputDir, 'summary.csv');
  csvExporter.saveCsv(summaryCsv, summaryPath);
  console.log(`✓ 汇总统计已生成: ${summaryPath}`);
}

/**
 * 打印台账摘要
 */
function printLedgerSummary(ledger: DriftLedger): void {
  console.log('\n========== 漂移台账摘要 ==========');
  console.log(`总记录数: ${ledger.summary.totalRecords}`);
  console.log(`漂移记录数: ${ledger.summary.recordsWithDrift}`);
  console.log(`漂移率: ${(ledger.summary.driftRate * 100).toFixed(2)}%`);
  console.log(`平均漂移评分: ${(ledger.summary.avgDriftScore * 100).toFixed(2)}%`);
  console.log('\n漂移类型分布:');
  console.log(`  精确漂移: ${ledger.summary.driftTypeBreakdown['ExactDrift'] || 0}`);
  console.log(`  包含关系漂移: ${ledger.summary.driftTypeBreakdown['InclusionDrift'] || 0}`);
  console.log(`  扩展码漂移: ${ledger.summary.driftTypeBreakdown['ExtensionDrift'] || 0}`);
  console.log(`  无漂移: ${ledger.summary.driftTypeBreakdown['NoDrift'] || 0}`);
  console.log('\n临床意义分布:');
  console.log(`  可能影响DRG分组: ${ledger.summary.clinicalSignificanceBreakdown['MayAffectDRG'] || 0}`);
  console.log(`  合理版本差异: ${ledger.summary.clinicalSignificanceBreakdown['ReasonableVersionDiff'] || 0}`);
  console.log(`  需人工复核: ${ledger.summary.clinicalSignificanceBreakdown['NeedManualReview'] || 0}`);
  console.log('==================================\n');
}

/**
 * 主函数
 */
async function main(): Promise<void> {
  try {
    // 解析参数
    let options = parseArgs();

    // 加载配置文件（如果指定）
    if (options.config) {
      const config = loadConfig(options.config);
      options = mergeOptions(config, options);
    }

    // 验证参数
    if (!validateOptions(options)) {
      process.exit(1);
    }

    console.log('ICD编码漂移三联对照台账系统');
    console.log('============================\n');

    // 确保输出目录存在
    ensureOutputDir(options.output!);

    // 构建台账
    console.log('正在加载数据并检测漂移...');
    const ledger = await driftLedgerBuilder.buildLedger(
      options.emrData!,
      options.insuranceData!,
      options.versionTable!,
      options.mapping
    );

    // 打印摘要
    printLedgerSummary(ledger);

    // 生成报告
    console.log('正在生成报告...\n');
    if (options.format === 'html' || options.format === 'both') {
      await generateHtmlReport(ledger, options.output!);
    }
    if (options.format === 'csv' || options.format === 'both') {
      await generateCsvReport(ledger, options.output!);
    }

    console.log('\n处理完成！');
  } catch (err) {
    console.error('\n错误:', (err as Error).message);
    if ((err as Error).stack) {
      console.error((err as Error).stack);
    }
    process.exit(1);
  }
}

// 运行主函数
main();