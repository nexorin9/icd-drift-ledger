/**
 * 漂移台账数据模型
 * 整合数据加载、记录对齐、漂移检测、标注四个模块的输出，生成最终的漂移台账数据结构
 */

import { dataLoader, EmrRecord, InsuranceRecord } from './data-loader';
import { CodeSystem, CodeMapper, DriftType } from './code-mapper';
import { DriftDetector, DriftRecord, AlignedDiagnosisRecord } from './drift-detector';
import { RecordAligner, AlignedRecord } from './record-aligner';
import { MockAnnotator, Annotation, ClinicalSignificance } from './annotator';

/**
 * 漂移汇总信息
 */
export interface DriftSummary {
  totalRecords: number;           // 总记录数
  recordsWithDrift: number;       // 有漂移的记录数
  driftRate: number;              // 漂移率
  avgDriftScore: number;          // 平均漂移评分
  driftTypeBreakdown: Record<DriftType, number>;  // 漂移类型分布
  clinicalSignificanceBreakdown: Record<ClinicalSignificance, number>;  // 临床意义分布
}

/**
 * 漂移台账完整结构
 */
export interface DriftLedger {
  summary: DriftSummary;          // 汇总信息
  totalRecords: number;           // 总记录数
  driftRecords: DriftRecord[];    // 漂移记录明细
  annotations: Annotation[];      // 标注结果
  driftRate: number;              // 漂移率
  driftDistribution: Record<DriftType, number>;  // 漂移类型分布
  outputTime: string;             // 输出时间
}

/**
 * 漂移台账构建器
 * 负责协调各模块，构建完整的漂移台账
 */
export class DriftLedgerBuilder {
  private dataLoaderFacade = dataLoader;
  private recordAligner: RecordAligner;
  private driftDetector: DriftDetector;
  private annotator: MockAnnotator;
  private codeMapper: CodeMapper;

  constructor() {
    this.recordAligner = new RecordAligner();
    this.driftDetector = new DriftDetector();
    this.annotator = new MockAnnotator();
    this.codeMapper = require('./code-mapper').codeMapper;
  }

  /**
   * 构建漂移台账
   * @param emrDataPath 病案首页数据文件路径
   * @param insuranceDataPath 医保结算清单数据文件路径
   * @param versionTablePath ICD版本对照表文件路径
   * @param hospitalMappingPath 院内编码映射表文件路径（可选）
   * @returns 漂移台账
   */
  async buildLedger(
    emrDataPath: string,
    insuranceDataPath: string,
    versionTablePath: string,
    hospitalMappingPath?: string
  ): Promise<DriftLedger> {
    // 1. 加载数据
    const emrData = await this.dataLoaderFacade.loadEmrData(emrDataPath);
    const insuranceData = await this.dataLoaderFacade.loadInsuranceData(insuranceDataPath);

    // 2. 加载编码映射表
    const versionTable = this.dataLoaderFacade.loadVersionTable(versionTablePath);
    this.codeMapper.loadVersionTable(versionTable);

    if (hospitalMappingPath) {
      const hospitalMapping = this.dataLoaderFacade.loadHospitalMapping(hospitalMappingPath);
      this.codeMapper.loadHospitalMapping(hospitalMapping);
    }

    // 3. 对齐记录
    const alignedRecords = this.recordAligner.alignByPatient(emrData, insuranceData);

    // 4. 转换为检测输入格式
    const diagnosisRecords = this.convertToDiagnosisRecords(alignedRecords);

    // 5. 检测漂移
    const driftRecords = this.driftDetector.detectAllDrifts(diagnosisRecords, this.codeMapper);

    // 6. 标注临床意义
    const annotations = this.annotator.annotateAll(driftRecords);

    // 7. 构建汇总信息
    const summary = this.buildSummary(driftRecords, annotations);

    // 8. 构建完整台账
    return {
      summary,
      totalRecords: driftRecords.length,
      driftRecords,
      annotations,
      driftRate: summary.driftRate,
      driftDistribution: summary.driftTypeBreakdown,
      outputTime: new Date().toISOString()
    };
  }

  /**
   * 直接从已加载的数据构建台账（供内部使用和测试）
   */
  buildLedgerFromData(
    emrData: EmrRecord[],
    insuranceData: InsuranceRecord[],
    codeMapper: CodeMapper
  ): DriftLedger {
    // 1. 对齐记录
    const alignedRecords = this.recordAligner.alignByPatient(emrData, insuranceData);

    // 2. 转换为检测输入格式
    const diagnosisRecords = this.convertToDiagnosisRecords(alignedRecords);

    // 3. 检测漂移
    const driftRecords = this.driftDetector.detectAllDrifts(diagnosisRecords, codeMapper);

    // 4. 标注临床意义
    const annotations = this.annotator.annotateAll(driftRecords);

    // 5. 构建汇总信息
    const summary = this.buildSummary(driftRecords, annotations);

    // 6. 构建完整台账
    return {
      summary,
      totalRecords: driftRecords.length,
      driftRecords,
      annotations,
      driftRate: summary.driftRate,
      driftDistribution: summary.driftTypeBreakdown,
      outputTime: new Date().toISOString()
    };
  }

  /**
   * 将对齐记录转换为诊断记录格式
   */
  private convertToDiagnosisRecords(alignedRecords: AlignedRecord[]): AlignedDiagnosisRecord[] {
    const records: AlignedDiagnosisRecord[] = [];

    for (const aligned of alignedRecords) {
      if (aligned.emrCode && aligned.insuranceCode) {
        records.push({
          patientId: aligned.patientId,
          diagnosisName: aligned.diagnosisName,
          nationalCode: aligned.emrCode,
          insuranceCode: aligned.insuranceCode,
          hospitalCode: aligned.hospitalCode || undefined
        });
      }
    }

    return records;
  }

  /**
   * 构建汇总信息
   */
  buildSummary(driftRecords: DriftRecord[], annotations: Annotation[]): DriftSummary {
    const totalRecords = driftRecords.length;
    const recordsWithDrift = driftRecords.filter(r => r.hasDrift).length;
    const driftRate = totalRecords > 0 ? recordsWithDrift / totalRecords : 0;

    // 计算平均漂移评分
    const totalScore = driftRecords.reduce((sum, r) => sum + r.driftScore, 0);
    const avgDriftScore = totalRecords > 0 ? totalScore / totalRecords : 0;

    // 漂移类型分布
    const driftTypeBreakdown: Record<DriftType, number> = {
      [DriftType.NoDrift]: 0,
      [DriftType.ExtensionDrift]: 0,
      [DriftType.InclusionDrift]: 0,
      [DriftType.ExactDrift]: 0
    };

    for (const record of driftRecords) {
      driftTypeBreakdown[record.driftType]++;
    }

    // 临床意义分布
    const clinicalSignificanceBreakdown: Record<ClinicalSignificance, number> = {
      [ClinicalSignificance.MayAffectDRG]: 0,
      [ClinicalSignificance.ReasonableVersionDiff]: 0,
      [ClinicalSignificance.NeedManualReview]: 0
    };

    for (const annotation of annotations) {
      clinicalSignificanceBreakdown[annotation.significance]++;
    }

    return {
      totalRecords,
      recordsWithDrift,
      driftRate,
      avgDriftScore,
      driftTypeBreakdown,
      clinicalSignificanceBreakdown
    };
  }

  /**
   * 获取高风险漂移记录（可能影响DRG分组的）
   */
  getHighRiskRecords(ledger: DriftLedger): Annotation[] {
    return ledger.annotations.filter(
      a => a.significance === ClinicalSignificance.MayAffectDRG
    );
  }

  /**
   * 获取需要人工复核的记录
   */
  getManualReviewRecords(ledger: DriftLedger): Annotation[] {
    return ledger.annotations.filter(
      a => a.significance === ClinicalSignificance.NeedManualReview
    );
  }

  /**
   * 获取合理版本差异的记录
   */
  getReasonableVersionDiffRecords(ledger: DriftLedger): Annotation[] {
    return ledger.annotations.filter(
      a => a.significance === ClinicalSignificance.ReasonableVersionDiff
    );
  }
}

// 导出 DriftLedgerBuilder 类和相关类型
export const driftLedgerBuilder = new DriftLedgerBuilder();