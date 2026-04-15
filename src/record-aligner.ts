/**
 * 漂移记录对齐引擎
 * 按患者ID和诊断名称将病案首页、医保结算清单的记录进行匹配
 */

import { EmrRecord, InsuranceRecord } from './data-loader';

/**
 * 对齐后的记录接口
 */
export interface AlignedRecord {
  patientId: string;           // 患者ID
  diagnosisName: string;      // 诊断名称
  emrCode: string | null;      // 病案首页ICD编码（国标版）
  insuranceCode: string | null; // 医保结算清单编码（医保版）
  hospitalCode?: string | null; // 院内编码（可选）
  emrRecord?: EmrRecord;       // 原始病案记录（可选）
  insuranceRecord?: InsuranceRecord; // 原始医保记录（可选）
  matchStatus: MatchStatus;   // 匹配状态
}

/**
 * 匹配状态枚举
 */
export enum MatchStatus {
  FullMatch = 'FullMatch',           // 完全匹配：两系统都有记录
  EmrOnly = 'EmrOnly',               // 仅病案首页有记录
  InsuranceOnly = 'InsuranceOnly',   // 仅医保结算清单有记录
  PartialMatch = 'PartialMatch'      // 部分匹配：按诊断名称兜底匹配
}

/**
 * 对齐选项
 */
export interface AlignerOptions {
  /** 是否允许按诊断名称兜底匹配（当患者ID匹配失败时） */
  allowDiagnosisNameFallback: boolean;
  /** 是否严格匹配诊断名称（完全相同才匹配） */
  strictDiagnosisMatch: boolean;
  /** 是否匹配多条记录（同一患者多条诊断） */
  allowMultipleRecords: boolean;
}

/**
 * 记录对齐器
 * 将病案首页和医保结算清单的记录按患者ID和诊断名称对齐
 */
export class RecordAligner {
  private options: AlignerOptions;

  constructor(options: Partial<AlignerOptions> = {}) {
    this.options = {
      allowDiagnosisNameFallback: options.allowDiagnosisNameFallback ?? true,
      strictDiagnosisMatch: options.strictDiagnosisMatch ?? false,
      allowMultipleRecords: options.allowMultipleRecords ?? true
    };
  }

  /**
   * 按患者ID对齐记录（主要方法）
   * @param emrRecords 病案首页记录
   * @param insuranceRecords 医保结算清单记录
   * @returns 对齐后的记录数组
   */
  alignByPatient(emrRecords: EmrRecord[], insuranceRecords: InsuranceRecord[]): AlignedRecord[] {
    const results: AlignedRecord[] = [];

    // 按患者ID分组
    const emrByPatient = this.groupByPatientId(emrRecords);
    const insuranceByPatient = this.groupByPatientId(insuranceRecords);

    // 获取所有患者ID
    const allPatientIds = new Set([
      ...Array.from(emrByPatient.keys()),
      ...Array.from(insuranceByPatient.keys())
    ]);

    // 对每个患者进行对齐
    for (const patientId of allPatientIds) {
      const emrPatientRecords = emrByPatient.get(patientId) || [];
      const insurancePatientRecords = insuranceByPatient.get(patientId) || [];

      const aligned = this.alignPatientRecords(
        patientId,
        emrPatientRecords,
        insurancePatientRecords
      );
      results.push(...aligned);
    }

    return results;
  }

  /**
   * 按诊断名称对齐记录（兜底方法）
   * 当患者ID无法匹配时使用
   * @param emrRecords 病案首页记录
   * @param insuranceRecords 医保结算清单记录
   * @returns 对齐后的记录数组
   */
  alignByDiagnosisName(emrRecords: EmrRecord[], insuranceRecords: InsuranceRecord[]): AlignedRecord[] {
    const results: AlignedRecord[] = [];

    // 按诊断名称分组
    const emrByDiagnosis = this.groupByDiagnosisName(emrRecords);
    const insuranceByDiagnosis = this.groupByDiagnosisName(insuranceRecords);

    // 获取所有诊断名称
    const allDiagnoses = new Set([
      ...Array.from(emrByDiagnosis.keys()),
      ...Array.from(insuranceByDiagnosis.keys())
    ]);

    // 对每个诊断进行对齐
    for (const diagnosisName of allDiagnoses) {
      const emrDiagnosisRecords = emrByDiagnosis.get(diagnosisName) || [];
      const insuranceDiagnosisRecords = insuranceByDiagnosis.get(diagnosisName) || [];

      const aligned = this.alignDiagnosisRecords(
        diagnosisName,
        emrDiagnosisRecords,
        insuranceDiagnosisRecords
      );
      results.push(...aligned);
    }

    return results;
  }

  /**
   * 对齐单个患者的记录
   */
  private alignPatientRecords(
    patientId: string,
    emrRecords: EmrRecord[],
    insuranceRecords: InsuranceRecord[]
  ): AlignedRecord[] {
    const results: AlignedRecord[] = [];

    // 如果两个系统都有记录
    if (emrRecords.length > 0 && insuranceRecords.length > 0) {
      if (this.options.allowMultipleRecords) {
        // 多条记录：按诊断名称两两匹配
        const matchedInsuranceIndices = new Set<number>();

        for (const emr of emrRecords) {
          const matchIdx = this.findBestDiagnosisMatch(
            emr.diagnosis_name,
            insuranceRecords,
            matchedInsuranceIndices
          );

          if (matchIdx !== -1) {
            matchedInsuranceIndices.add(matchIdx);
            results.push(this.createAlignedRecord(
              patientId,
              emr.diagnosis_name,
              emr.icd10_code,
              insuranceRecords[matchIdx].icd10_code,
              MatchStatus.FullMatch,
              emr,
              insuranceRecords[matchIdx]
            ));
          } else {
            // EMR有但没找到匹配的保险记录
            results.push(this.createAlignedRecord(
              patientId,
              emr.diagnosis_name,
              emr.icd10_code,
              null,
              MatchStatus.EmrOnly,
              emr,
              undefined
            ));
          }
        }

        // 处理没有匹配到的保险记录
        for (let i = 0; i < insuranceRecords.length; i++) {
          if (!matchedInsuranceIndices.has(i)) {
            results.push(this.createAlignedRecord(
              patientId,
              insuranceRecords[i].diagnosis_name,
              null,
              insuranceRecords[i].icd10_code,
              MatchStatus.InsuranceOnly,
              undefined,
              insuranceRecords[i]
            ));
          }
        }
      } else {
        // 单条记录：取第一条
        const emr = emrRecords[0];
        const insurance = insuranceRecords[0];
        const matchStatus = emr.diagnosis_name === insurance.diagnosis_name
          ? MatchStatus.FullMatch
          : MatchStatus.PartialMatch;

        results.push(this.createAlignedRecord(
          patientId,
          emr.diagnosis_name,
          emr.icd10_code,
          insurance.icd10_code,
          matchStatus,
          emr,
          insurance
        ));
      }
    } else if (emrRecords.length > 0) {
      // 仅病案首页有记录
      for (const emr of emrRecords) {
        results.push(this.createAlignedRecord(
          patientId,
          emr.diagnosis_name,
          emr.icd10_code,
          null,
          MatchStatus.EmrOnly,
          emr,
          undefined
        ));
      }
    } else if (insuranceRecords.length > 0) {
      // 仅医保结算清单有记录
      for (const insurance of insuranceRecords) {
        results.push(this.createAlignedRecord(
          patientId,
          insurance.diagnosis_name,
          null,
          insurance.icd10_code,
          MatchStatus.InsuranceOnly,
          undefined,
          insurance
        ));
      }
    }

    return results;
  }

  /**
   * 按诊断名称对齐记录（兜底）
   */
  private alignDiagnosisRecords(
    diagnosisName: string,
    emrRecords: EmrRecord[],
    insuranceRecords: InsuranceRecord[]
  ): AlignedRecord[] {
    const results: AlignedRecord[] = [];

    // 如果两个系统都有该诊断的记录
    if (emrRecords.length > 0 && insuranceRecords.length > 0) {
      for (const emr of emrRecords) {
        for (const insurance of insuranceRecords) {
          results.push(this.createAlignedRecord(
            emr.patient_id, // 使用EMR记录的patient_id
            diagnosisName,
            emr.icd10_code,
            insurance.icd10_code,
            MatchStatus.PartialMatch,
            emr,
            insurance
          ));
        }
      }
    } else if (emrRecords.length > 0) {
      for (const emr of emrRecords) {
        results.push(this.createAlignedRecord(
          emr.patient_id,
          diagnosisName,
          emr.icd10_code,
          null,
          MatchStatus.EmrOnly,
          emr,
          undefined
        ));
      }
    } else if (insuranceRecords.length > 0) {
      for (const insurance of insuranceRecords) {
        results.push(this.createAlignedRecord(
          insurance.patient_id,
          diagnosisName,
          null,
          insurance.icd10_code,
          MatchStatus.InsuranceOnly,
          undefined,
          insurance
        ));
      }
    }

    return results;
  }

  /**
   * 查找最佳诊断匹配
   */
  private findBestDiagnosisMatch(
    diagnosisName: string,
    insuranceRecords: InsuranceRecord[],
    excludeIndices: Set<number>
  ): number {
    const normalizedTarget = this.normalizeDiagnosis(diagnosisName);
    let bestMatch = -1;
    let bestScore = -1;

    for (let i = 0; i < insuranceRecords.length; i++) {
      if (excludeIndices.has(i)) continue;

      const score = this.calculateDiagnosisSimilarity(
        normalizedTarget,
        this.normalizeDiagnosis(insuranceRecords[i].diagnosis_name)
      );

      if (score > bestScore) {
        bestScore = score;
        bestMatch = i;
      }
    }

    // 如果严格匹配，要求相似度为1
    if (this.options.strictDiagnosisMatch && bestScore < 1) {
      return -1;
    }

    // 设置相似度阈值
    return bestScore >= 0.5 ? bestMatch : -1;
  }

  /**
   * 标准化诊断名称（去除空格、括号内容等）
   */
  private normalizeDiagnosis(diagnosis: string): string {
    return diagnosis
      .replace(/\s+/g, '')                          // 去除所有空格
      .replace(/【.*?】/g, '')                      // 去除【】中的内容
      .replace(/\[.*?\]/g, '')                      // 去除[]中的内容
      .replace(/（.*?）/g, '')                      // 去除（）中的内容
      .replace(/的主要诊断/g, '')                    // 去除"的主要诊断"后缀
      .replace(/的次要诊断/g, '')                    // 去除"的次要诊断"后缀
      .toLowerCase();
  }

  /**
   * 计算诊断名称相似度
   */
  private calculateDiagnosisSimilarity(diag1: string, diag2: string): number {
    if (diag1 === diag2) return 1;
    if (diag1.includes(diag2) || diag2.includes(diag1)) return 0.8;

    // 使用简单的编辑距离启发式算法
    const longer = diag1.length > diag2.length ? diag1 : diag2;
    const shorter = diag1.length > diag2.length ? diag2 : diag1;

    if (longer.length === 0) return 1;
    if (shorter.length === 0) return 0;

    // 计算共同字符数
    let commonChars = 0;
    const used = new Array(shorter.length).fill(false);

    for (const char of longer) {
      let found = false;
      for (let i = 0; i < shorter.length; i++) {
        if (!used[i] && char === shorter[i]) {
          used[i] = true;
          found = true;
          break;
        }
      }
      if (found) commonChars++;
    }

    return (2 * commonChars) / (diag1.length + diag2.length);
  }

  /**
   * 按患者ID分组
   */
  private groupByPatientId(records: EmrRecord[] | InsuranceRecord[]): Map<string, (EmrRecord | InsuranceRecord)[]> {
    const grouped = new Map<string, (EmrRecord | InsuranceRecord)[]>();

    for (const record of records) {
      const patientId = record.patient_id;
      if (!grouped.has(patientId)) {
        grouped.set(patientId, []);
      }
      grouped.get(patientId)!.push(record);
    }

    return grouped;
  }

  /**
   * 按诊断名称分组
   */
  private groupByDiagnosisName(records: EmrRecord[] | InsuranceRecord[]): Map<string, (EmrRecord | InsuranceRecord)[]> {
    const grouped = new Map<string, (EmrRecord | InsuranceRecord)[]>();

    for (const record of records) {
      const diagnosisName = record.diagnosis_name;
      if (!grouped.has(diagnosisName)) {
        grouped.set(diagnosisName, []);
      }
      grouped.get(diagnosisName)!.push(record);
    }

    return grouped;
  }

  /**
   * 创建对齐记录
   */
  private createAlignedRecord(
    patientId: string,
    diagnosisName: string,
    emrCode: string | null,
    insuranceCode: string | null,
    matchStatus: MatchStatus,
    emrRecord?: EmrRecord,
    insuranceRecord?: InsuranceRecord
  ): AlignedRecord {
    return {
      patientId,
      diagnosisName,
      emrCode,
      insuranceCode,
      matchStatus,
      emrRecord,
      insuranceRecord
    };
  }

  /**
   * 获取匹配统计信息
   */
  getMatchStatistics(alignedRecords: AlignedRecord[]): {
    total: number;
    fullMatch: number;
    emrOnly: number;
    insuranceOnly: number;
    partialMatch: number;
  } {
    const stats = {
      total: alignedRecords.length,
      fullMatch: 0,
      emrOnly: 0,
      insuranceOnly: 0,
      partialMatch: 0
    };

    for (const record of alignedRecords) {
      switch (record.matchStatus) {
        case MatchStatus.FullMatch:
          stats.fullMatch++;
          break;
        case MatchStatus.EmrOnly:
          stats.emrOnly++;
          break;
        case MatchStatus.InsuranceOnly:
          stats.insuranceOnly++;
          break;
        case MatchStatus.PartialMatch:
          stats.partialMatch++;
          break;
      }
    }

    return stats;
  }
}

// 导出 RecordAligner 类
export const recordAligner = new RecordAligner();