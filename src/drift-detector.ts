/**
 * 漂移检测引擎
 * 对每条诊断记录计算三套编码之间的漂移类型和漂移距离评分
 */

import { CodeSystem, DriftType, CodeMapper, CodeMapping } from './code-mapper';
import { EmrRecord, InsuranceRecord } from './data-loader';

/**
 * 漂移记录接口
 */
export interface DriftRecord {
  patientId: string;
  diagnosisName: string;
  codes: Record<CodeSystem, string | null>;  // 三套编码体系
  driftType: DriftType;                      // 漂移类型
  driftScore: number;                        // 漂移距离评分 (0-1)
  hasDrift: boolean;                        // 是否有漂移
  mapping?: CodeMapping;                    // 编码映射信息
}

/**
 * 单条记录输入接口（对齐后的记录）
 */
export interface AlignedDiagnosisRecord {
  patientId: string;
  diagnosisName: string;
  nationalCode: string;    // 国标版（病案首页）
  insuranceCode: string;  // 医保版（结算清单）
  hospitalCode?: string;   // 院内版（可选）
}

/**
 * 漂移检测结果统计
 */
export interface DriftStatistics {
  totalRecords: number;
  recordsWithDrift: number;
  driftRate: number;
  driftTypeBreakdown: Record<DriftType, number>;
  avgDriftScore: number;
}

/**
 * 漂移检测引擎
 * 基于映射表计算漂移类型和距离
 */
export class DriftDetector {
  // 漂移类型到评分的映射
  private static readonly DRIFT_SCORE_MAP: Record<DriftType, number> = {
    [DriftType.NoDrift]: 0,
    [DriftType.ExtensionDrift]: 0.2,   // 扩展码漂移：评分低
    [DriftType.InclusionDrift]: 0.5,   // 包含关系漂移：评分中
    [DriftType.ExactDrift]: 1.0        // 精确漂移：评分高（完全不同）
  };

  /**
   * 检测单条记录的漂移
   * @param record 对齐后的诊断记录
   * @param codeMapper 编码映射器
   * @returns 漂移记录
   */
  detectDrift(record: AlignedDiagnosisRecord, codeMapper: CodeMapper): DriftRecord {
    // 查询国标到医保的映射
    const mapping = codeMapper.lookupMapping(
      record.nationalCode,
      CodeSystem.National,
      CodeSystem.Insurance
    );

    // 确定漂移类型
    let driftType: DriftType;
    let driftScore: number;

    if (mapping) {
      driftType = mapping.driftType;
      driftScore = DriftDetector.DRIFT_SCORE_MAP[mapping.driftType];
    } else {
      // 无法查到映射时，基于编码比较判断
      const result = this.compareCodes(record.nationalCode, record.insuranceCode);
      driftType = result.driftType;
      driftScore = result.driftScore;
    }

    return {
      patientId: record.patientId,
      diagnosisName: record.diagnosisName,
      codes: {
        [CodeSystem.National]: record.nationalCode,
        [CodeSystem.Insurance]: record.insuranceCode,
        [CodeSystem.Hospital]: record.hospitalCode || null
      },
      driftType,
      driftScore,
      hasDrift: driftType !== DriftType.NoDrift,
      mapping: mapping || undefined
    };
  }

  /**
   * 批量检测漂移
   * @param records 对齐后的诊断记录数组
   * @param codeMapper 编码映射器
   * @returns 漂移记录数组
   */
  detectAllDrifts(records: AlignedDiagnosisRecord[], codeMapper: CodeMapper): DriftRecord[] {
    return records.map(record => this.detectDrift(record, codeMapper));
  }

  /**
   * 计算漂移统计信息
   * @param driftRecords 漂移记录数组
   * @returns 统计信息
   */
  calculateStatistics(driftRecords: DriftRecord[]): DriftStatistics {
    const totalRecords = driftRecords.length;
    const recordsWithDrift = driftRecords.filter(r => r.hasDrift).length;
    const driftRate = totalRecords > 0 ? recordsWithDrift / totalRecords : 0;
    const totalScore = driftRecords.reduce((sum, r) => sum + r.driftScore, 0);
    const avgDriftScore = totalRecords > 0 ? totalScore / totalRecords : 0;

    // 统计各类型漂移数量
    const driftTypeBreakdown: Record<DriftType, number> = {
      [DriftType.NoDrift]: 0,
      [DriftType.ExtensionDrift]: 0,
      [DriftType.InclusionDrift]: 0,
      [DriftType.ExactDrift]: 0
    };

    for (const record of driftRecords) {
      driftTypeBreakdown[record.driftType]++;
    }

    return {
      totalRecords,
      recordsWithDrift,
      driftRate,
      driftTypeBreakdown,
      avgDriftScore
    };
  }

  /**
   * 比较两个编码，判断漂移类型
   * 当无法从映射表查到时使用此方法
   */
  private compareCodes(code1: string, code2: string): { driftType: DriftType; driftScore: number } {
    // 相同编码：无漂移
    if (code1 === code2) {
      return { driftType: DriftType.NoDrift, driftScore: 0 };
    }

    // 比较编码结构
    // ICD-10 编码格式：字母 + 数字(.数字)*，如 I21.001, I63.902

    // 提取主分类（字母+前两位数字）
    const getMainCategory = (code: string): string => {
      const match = code.match(/^[A-Z]\d{2}/);
      return match ? match[0] : code;
    };

    // 提取亚目（字母+数字+小数点+第一位小数）
    const getSubCategory = (code: string): string => {
      const match = code.match(/^[A-Z]\d{2}\.\d/);
      return match ? match[0] : getMainCategory(code);
    };

    const main1 = getMainCategory(code1);
    const main2 = getMainCategory(code2);
    const sub1 = getSubCategory(code1);
    const sub2 = getSubCategory(code2);

    // 主分类不同：精确漂移
    if (main1 !== main2) {
      return { driftType: DriftType.ExactDrift, driftScore: 1.0 };
    }

    // 主分类相同，亚目不同：包含关系漂移
    if (sub1 !== sub2) {
      return { driftType: DriftType.InclusionDrift, driftScore: 0.5 };
    }

    // 主分类和亚目都相同，只有扩展码不同：扩展码漂移
    return { driftType: DriftType.ExtensionDrift, driftScore: 0.2 };
  }

  /**
   * 获取漂移类型的中文描述
   */
  getDriftTypeDescription(driftType: DriftType): string {
    const descriptions: Record<DriftType, string> = {
      [DriftType.NoDrift]: '无漂移',
      [DriftType.ExtensionDrift]: '扩展码漂移（仅亚目或扩展码不同）',
      [DriftType.InclusionDrift]: '包含关系漂移（一方为另一方上位分类）',
      [DriftType.ExactDrift]: '精确漂移（编码完全不同）'
    };
    return descriptions[driftType];
  }

  /**
   * 获取漂移评分的中文描述
   */
  getDriftScoreDescription(score: number): string {
    if (score === 0) return '无影响';
    if (score <= 0.3) return '低影响';
    if (score <= 0.6) return '中影响';
    return '高影响';
  }
}

// 导出 DriftDetector 类
export const driftDetector = new DriftDetector();