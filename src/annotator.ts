/**
 * 临床意义标注器（Mock LLM）
 * 对漂移点进行分类标注：漂移可能影响DRG分组/漂移为合理版本差异/需人工复核
 * 使用规则+模板生成标注，不调用真实LLM
 */

import { DriftType, CodeSystem } from './code-mapper';
import { DriftRecord } from './drift-detector';

/**
 * 临床意义枚举
 */
export enum ClinicalSignificance {
  MayAffectDRG = 'MayAffectDRG',       // 漂移可能影响DRG分组
  ReasonableVersionDiff = 'ReasonableVersionDiff', // 漂移为合理版本差异
  NeedManualReview = 'NeedManualReview' // 需人工复核
}

/**
 * 标注接口
 */
export interface Annotation {
  record: DriftRecord;                        // 漂移记录
  significance: ClinicalSignificance;         // 临床意义分类
  suggestedAction: string;                   // 建议操作
  note: string;                              // 备注说明
}

/**
 * 标注结果统计
 */
export interface AnnotationStatistics {
  totalRecords: number;
  mayAffectDRG: number;
  reasonableVersionDiff: number;
  needManualReview: number;
  avgDriftScore: number;
}

/**
 * Mock 标注器类
 * 使用规则+模板生成标注，不调用真实LLM
 *
 * 标注规则：
 * - 若漂移类型为精确漂移且编码前缀差异显著 → MayAffectDRG
 * - 若仅扩展码不同 → ReasonableVersionDiff
 * - 若无法判断 → NeedManualReview
 */
export class MockAnnotator {
  /**
   * 标注单条漂移记录
   */
  annotate(record: DriftRecord): Annotation {
    const significance = this.determineSignificance(record);
    const suggestedAction = this.generateSuggestedAction(significance, record);
    const note = this.generateNote(record, significance);

    return {
      record,
      significance,
      suggestedAction,
      note
    };
  }

  /**
   * 批量标注漂移记录
   */
  annotateAll(driftRecords: DriftRecord[]): Annotation[] {
    return driftRecords.map(record => this.annotate(record));
  }

  /**
   * 计算标注统计
   */
  calculateStatistics(annotations: Annotation[]): AnnotationStatistics {
    const stats: AnnotationStatistics = {
      totalRecords: annotations.length,
      mayAffectDRG: 0,
      reasonableVersionDiff: 0,
      needManualReview: 0,
      avgDriftScore: 0
    };

    if (annotations.length === 0) {
      return stats;
    }

    let totalScore = 0;
    for (const annotation of annotations) {
      totalScore += annotation.record.driftScore;

      switch (annotation.significance) {
        case ClinicalSignificance.MayAffectDRG:
          stats.mayAffectDRG++;
          break;
        case ClinicalSignificance.ReasonableVersionDiff:
          stats.reasonableVersionDiff++;
          break;
        case ClinicalSignificance.NeedManualReview:
          stats.needManualReview++;
          break;
      }
    }

    stats.avgDriftScore = totalScore / annotations.length;
    return stats;
  }

  /**
   * 判断临床意义分类
   */
  private determineSignificance(record: DriftRecord): ClinicalSignificance {
    const { driftType, driftScore, codes } = record;

    // 精确漂移（编码完全不同）：可能影响DRG分组
    if (driftType === DriftType.ExactDrift) {
      return ClinicalSignificance.MayAffectDRG;
    }

    // 包含关系漂移：根据漂移评分判断
    if (driftType === DriftType.InclusionDrift) {
      // 高评分（>0.4）的包含关系漂移可能影响DRG
      if (driftScore >= 0.4) {
        return ClinicalSignificance.MayAffectDRG;
      }
      // 低评分的包含关系漂移需要人工复核
      return ClinicalSignificance.NeedManualReview;
    }

    // 仅扩展码不同：通常为合理版本差异
    if (driftType === DriftType.ExtensionDrift) {
      // 扩展码差异通常不影响DRG主分组
      return ClinicalSignificance.ReasonableVersionDiff;
    }

    // 无漂移不需要标注
    if (driftType === DriftType.NoDrift) {
      return ClinicalSignificance.NeedManualReview;
    }

    // 默认需要人工复核
    return ClinicalSignificance.NeedManualReview;
  }

  /**
   * 生成建议操作
   */
  private generateSuggestedAction(significance: ClinicalSignificance, record: DriftRecord): string {
    switch (significance) {
      case ClinicalSignificance.MayAffectDRG:
        return '建议编码员核实确认，选择正确编码填入结算清单';

      case ClinicalSignificance.ReasonableVersionDiff:
        return '可保留当前编码，记录版本差异供年终对账参考';

      case ClinicalSignificance.NeedManualReview:
        return '建议病案编码员与医保办共同复核，确定最终编码';
    }
  }

  /**
   * 生成备注说明
   */
  private generateNote(record: DriftRecord, significance: ClinicalSignificance): string {
    const { codes, driftType, driftScore } = record;
    const nationalCode = codes[CodeSystem.National] || '';
    const insuranceCode = codes[CodeSystem.Insurance] || '';

    const driftTypeDesc = this.getDriftTypeDescription(driftType);

    switch (significance) {
      case ClinicalSignificance.MayAffectDRG:
        return `【高风险】国标编码 ${nationalCode} 与医保编码 ${insuranceCode} 存在${driftTypeDesc}，` +
          `漂移评分 ${(driftScore * 100).toFixed(0)}%，可能导致 DRG 分组结果与预期不符。`;

      case ClinicalSignificance.ReasonableVersionDiff:
        return `【低风险】国标编码 ${nationalCode} 与医保编码 ${insuranceCode} 仅在扩展码位存在差异，` +
          `属于医保版与国标版之间的正常版本差异，通常不影响 DRG 主分组。`;

      case ClinicalSignificance.NeedManualReview:
        return `【需复核】国标编码 ${nationalCode} 与医保编码 ${insuranceCode} 存在${driftTypeDesc}，` +
          `漂移评分 ${(driftScore * 100).toFixed(0)}%，请病案编码员与医保办共同确认最终编码。`;
    }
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
    return descriptions[driftType] || '未知漂移类型';
  }
}

// 导出 MockAnnotator 类和实例
export const mockAnnotator = new MockAnnotator();