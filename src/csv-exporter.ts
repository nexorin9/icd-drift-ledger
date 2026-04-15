/**
 * CSV 导出器
 * 将漂移台账导出为 CSV 文件供 Excel 分析使用
 */

import * as fs from 'fs';
import * as path from 'path';
import { Annotation, ClinicalSignificance } from './annotator';
import { DriftLedger } from './drift-ledger';
import { CodeSystem, DriftType } from './code-mapper';

/**
 * CSV 导出器类
 */
export class CsvExporter {
  /**
   * 导出标注结果为 CSV 字符串
   */
  exportAnnotations(annotations: Annotation[]): string {
    const headers = [
      '患者ID',
      '诊断名称',
      '国标编码(病案首页)',
      '医保编码(结算清单)',
      '院内编码',
      '漂移类型',
      '漂移类型说明',
      '漂移评分',
      '临床意义',
      '临床意义说明',
      '建议操作',
      '备注'
    ];

    const rows = annotations.map(a => [
      this.escapeCsvField(a.record.patientId),
      this.escapeCsvField(a.record.diagnosisName),
      this.escapeCsvField(a.record.codes[CodeSystem.National] || ''),
      this.escapeCsvField(a.record.codes[CodeSystem.Insurance] || ''),
      this.escapeCsvField(a.record.codes[CodeSystem.Hospital] || ''),
      a.record.driftType,
      this.getDriftTypeDescription(a.record.driftType),
      (a.record.driftScore * 100).toFixed(1) + '%',
      a.significance,
      this.getSignificanceDescription(a.significance),
      this.escapeCsvField(a.suggestedAction),
      this.escapeCsvField(a.note)
    ]);

    return this.generateCsvContent(headers, rows);
  }

  /**
   * 导出完整台账为 CSV 字符串
   */
  exportLedger(ledger: DriftLedger): string {
    return this.exportAnnotations(ledger.annotations);
  }

  /**
   * 保存 CSV 到文件
   */
  saveCsv(content: string, outputPath: string): void {
    const dir = path.dirname(outputPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(outputPath, '\ufeff' + content, 'utf-8'); // BOM for Excel compatibility
  }

  /**
   * 生成 CSV 内容
   */
  private generateCsvContent(headers: string[], rows: string[][]): string {
    const lines: string[] = [];

    // 添加表头
    lines.push(headers.join(','));

    // 添加数据行
    for (const row of rows) {
      lines.push(row.join(','));
    }

    return lines.join('\r\n');
  }

  /**
   * 转义 CSV 字段
   */
  private escapeCsvField(field: string): string {
    if (field === null || field === undefined) {
      return '';
    }
    const str = String(field);
    // 如果包含逗号、引号或换行符，需要用引号包裹
    if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
      // 双引号转义
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  /**
   * 获取漂移类型中文描述
   */
  private getDriftTypeDescription(driftType: DriftType): string {
    const descriptions: Record<DriftType, string> = {
      [DriftType.NoDrift]: '无漂移',
      [DriftType.ExtensionDrift]: '扩展码漂移',
      [DriftType.InclusionDrift]: '包含关系漂移',
      [DriftType.ExactDrift]: '精确漂移'
    };
    return descriptions[driftType] || '未知';
  }

  /**
   * 获取临床意义中文描述
   */
  private getSignificanceDescription(significance: ClinicalSignificance): string {
    const descriptions: Record<ClinicalSignificance, string> = {
      [ClinicalSignificance.MayAffectDRG]: '可能影响DRG分组',
      [ClinicalSignificance.ReasonableVersionDiff]: '合理版本差异',
      [ClinicalSignificance.NeedManualReview]: '需人工复核'
    };
    return descriptions[significance] || '未知';
  }

  /**
   * 导出汇总统计为 CSV
   */
  exportSummary(ledger: DriftLedger): string {
    const headers = ['指标', '数值'];
    const rows = [
      ['总记录数', ledger.summary.totalRecords.toString()],
      ['漂移记录数', ledger.summary.recordsWithDrift.toString()],
      ['漂移率', (ledger.summary.driftRate * 100).toFixed(2) + '%'],
      ['平均漂移评分', (ledger.summary.avgDriftScore * 100).toFixed(2) + '%'],
      ['精确漂移', ledger.summary.driftTypeBreakdown[DriftType.ExactDrift]?.toString() || '0'],
      ['包含关系漂移', ledger.summary.driftTypeBreakdown[DriftType.InclusionDrift]?.toString() || '0'],
      ['扩展码漂移', ledger.summary.driftTypeBreakdown[DriftType.ExtensionDrift]?.toString() || '0'],
      ['无漂移', ledger.summary.driftTypeBreakdown[DriftType.NoDrift]?.toString() || '0'],
      ['可能影响DRG分组', ledger.summary.clinicalSignificanceBreakdown[ClinicalSignificance.MayAffectDRG]?.toString() || '0'],
      ['合理版本差异', ledger.summary.clinicalSignificanceBreakdown[ClinicalSignificance.ReasonableVersionDiff]?.toString() || '0'],
      ['需人工复核', ledger.summary.clinicalSignificanceBreakdown[ClinicalSignificance.NeedManualReview]?.toString() || '0']
    ];

    return this.generateCsvContent(headers, rows);
  }

  /**
   * 导出高风险记录（可能影响DRG分组的）
   */
  exportHighRiskRecords(annotations: Annotation[]): string {
    const highRisk = annotations.filter(
      a => a.significance === ClinicalSignificance.MayAffectDRG
    );
    return this.exportAnnotations(highRisk);
  }

  /**
   * 导出需要人工复核的记录
   */
  exportManualReviewRecords(annotations: Annotation[]): string {
    const manualReview = annotations.filter(
      a => a.significance === ClinicalSignificance.NeedManualReview
    );
    return this.exportAnnotations(manualReview);
  }
}

// 导出 CsvExporter 类和实例
export const csvExporter = new CsvExporter();