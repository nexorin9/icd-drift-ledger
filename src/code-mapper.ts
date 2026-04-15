/**
 * 编码映射配置管理器
 * 管理国标版、医保版、院内版三套编码体系的映射关系
 */

import { IcdVersionTable, HospitalCodeMapping } from './data-loader';

/**
 * 编码体系枚举
 */
export enum CodeSystem {
  National = 'National',   // 国标版（病案首页）
  Insurance = 'Insurance', // 医保版（结算清单）
  Hospital = 'Hospital'    // 院内版（自定义）
}

/**
 * 漂移类型枚举
 */
export enum DriftType {
  ExactDrift = 'ExactDrift',       // 精确漂移：编码完全不同
  InclusionDrift = 'InclusionDrift', // 包含关系漂移：一方为另一方上位分类
  ExtensionDrift = 'ExtensionDrift', // 扩展码漂移：仅亚目/扩展码不同
  NoDrift = 'NoDrift'             // 无漂移：编码一致
}

/**
 * 编码映射接口
 */
export interface CodeMapping {
  sourceCode: string;      // 源编码
  targetCode: string;      // 目标编码
  systemFrom: CodeSystem;  // 源编码体系
  systemTo: CodeSystem;    // 目标编码体系
  driftType: DriftType;   // 漂移类型
  description?: string;    // 描述
  clinicalImpact?: string; // 临床影响程度
}

/**
 * 版本对照表映射项（原始结构）
 */
interface VersionMappingItem {
  national_code: string;
  insurance_code: string;
  drift_type: string;
  description: string;
  clinical_impact: string;
}

/**
 * 院内映射项（原始结构）
 */
interface HospitalCodeItem {
  hospital_code: string;
  hospital_name: string;
  national_code: string;
  description: string;
}

/**
 * 编码映射配置管理器
 * 负责加载和解析编码映射关系，提供跨体系查询能力
 */
export class CodeMapper {
  private versionTable: IcdVersionTable | null = null;
  private hospitalMapping: HospitalCodeMapping | null = null;

  // 缓存：从国标到医保的直接映射
  private nationalToInsuranceMap: Map<string, VersionMappingItem> = new Map();
  // 缓存：从医保到国标的反向映射
  private insuranceToNationalMap: Map<string, VersionMappingItem> = new Map();
  // 缓存：从院内到国标的映射
  private hospitalToNationalMap: Map<string, HospitalCodeItem> = new Map();
  // 缓存：从国标到院内的映射
  private nationalToHospitalMap: Map<string, HospitalCodeItem> = new Map();

  /**
   * 加载 ICD 版本对照表
   */
  loadVersionTable(table: IcdVersionTable): void {
    this.versionTable = table;
    this.buildVersionMaps();
  }

  /**
   * 加载院内编码映射表
   */
  loadHospitalMapping(mapping: HospitalCodeMapping): void {
    this.hospitalMapping = mapping;
    this.buildHospitalMaps();
  }

  /**
   * 从文件路径加载 ICD 版本对照表（JSON）
   */
  loadVersionTableFromFile(filePath: string): void {
    const data = require(filePath);
    this.loadVersionTable(data as IcdVersionTable);
  }

  /**
   * 从文件路径加载院内编码映射表（JSON）
   */
  loadHospitalMappingFromFile(filePath: string): void {
    const data = require(filePath);
    this.loadHospitalMapping(data as HospitalCodeMapping);
  }

  /**
   * 构建版本映射缓存
   */
  private buildVersionMaps(): void {
    if (!this.versionTable) return;

    this.nationalToInsuranceMap.clear();
    this.insuranceToNationalMap.clear();

    for (const mapping of this.versionTable.version_mappings) {
      this.nationalToInsuranceMap.set(mapping.national_code, mapping);
      this.insuranceToNationalMap.set(mapping.insurance_code, mapping);
    }
  }

  /**
   * 构建院内映射缓存
   */
  private buildHospitalMaps(): void {
    if (!this.hospitalMapping) return;

    this.hospitalToNationalMap.clear();
    this.nationalToHospitalMap.clear();

    const codes = (this.hospitalMapping as any).hospital_codes || [];
    for (const item of codes) {
      this.hospitalToNationalMap.set(item.hospital_code, item);
      this.nationalToHospitalMap.set(item.national_code, item);
    }
  }

  /**
   * 查询编码映射
   * @param code 源编码
   * @param fromSystem 源编码体系
   * @param toSystem 目标编码体系
   * @returns 编码映射信息，若不存在返回 null
   */
  lookupMapping(code: string, fromSystem: CodeSystem, toSystem: CodeSystem): CodeMapping | null {
    if (fromSystem === toSystem) {
      return {
        sourceCode: code,
        targetCode: code,
        systemFrom: fromSystem,
        systemTo: toSystem,
        driftType: DriftType.NoDrift
      };
    }

    // 国标 -> 医保
    if (fromSystem === CodeSystem.National && toSystem === CodeSystem.Insurance) {
      const mapping = this.nationalToInsuranceMap.get(code);
      if (mapping) {
        return {
          sourceCode: mapping.national_code,
          targetCode: mapping.insurance_code,
          systemFrom: CodeSystem.National,
          systemTo: CodeSystem.Insurance,
          driftType: mapping.drift_type as DriftType,
          description: mapping.description,
          clinicalImpact: mapping.clinical_impact
        };
      }
    }

    // 医保 -> 国标
    if (fromSystem === CodeSystem.Insurance && toSystem === CodeSystem.National) {
      const mapping = this.insuranceToNationalMap.get(code);
      if (mapping) {
        return {
          sourceCode: mapping.insurance_code,
          targetCode: mapping.national_code,
          systemFrom: CodeSystem.Insurance,
          systemTo: CodeSystem.National,
          driftType: mapping.drift_type as DriftType,
          description: mapping.description,
          clinicalImpact: mapping.clinical_impact
        };
      }
    }

    // 国标 -> 院内
    if (fromSystem === CodeSystem.National && toSystem === CodeSystem.Hospital) {
      const mapping = this.nationalToHospitalMap.get(code);
      if (mapping) {
        return {
          sourceCode: mapping.national_code,
          targetCode: mapping.hospital_code,
          systemFrom: CodeSystem.National,
          systemTo: CodeSystem.Hospital,
          driftType: DriftType.ExtensionDrift,
          description: mapping.description
        };
      }
    }

    // 院内 -> 国标
    if (fromSystem === CodeSystem.Hospital && toSystem === CodeSystem.National) {
      const mapping = this.hospitalToNationalMap.get(code);
      if (mapping) {
        return {
          sourceCode: mapping.hospital_code,
          targetCode: mapping.national_code,
          systemFrom: CodeSystem.Hospital,
          systemTo: CodeSystem.National,
          driftType: DriftType.ExtensionDrift,
          description: mapping.description
        };
      }
    }

    // 医保 <-> 院内：需要通过国标中转
    if ((fromSystem === CodeSystem.Insurance && toSystem === CodeSystem.Hospital) ||
        (fromSystem === CodeSystem.Hospital && toSystem === CodeSystem.Insurance)) {
      // 先查保险->国标，再查国标->院内
      const insuranceToNational = this.lookupMapping(code, fromSystem, CodeSystem.National);
      if (insuranceToNational) {
        const nationalToHospital = this.lookupMapping(insuranceToNational.targetCode, CodeSystem.National, toSystem);
        if (nationalToHospital) {
          return {
            sourceCode: code,
            targetCode: nationalToHospital.targetCode,
            systemFrom: fromSystem,
            systemTo: toSystem,
            driftType: this.combineDriftTypes(insuranceToNational.driftType, nationalToHospital.driftType),
            description: `${insuranceToNational.description}；${nationalToHospital.description || ''}`
          };
        }
      }
    }

    return null;
  }

  /**
   * 组合两个漂移类型，返回影响更大的那个
   */
  private combineDriftTypes(type1: DriftType, type2: DriftType): DriftType {
    const priority: Record<DriftType, number> = {
      [DriftType.NoDrift]: 0,
      [DriftType.ExtensionDrift]: 1,
      [DriftType.InclusionDrift]: 2,
      [DriftType.ExactDrift]: 3
    };
    return priority[type1] >= priority[type2] ? type1 : type2;
  }

  /**
   * 获取漂移类型的中文描述
   */
  getDriftTypeDescription(driftType: DriftType): string {
    if (!this.versionTable?.drift_type_definitions) {
      return DriftType[driftType] || '未知';
    }
    return this.versionTable.drift_type_definitions[driftType] || '未知';
  }

  /**
   * 检查编码是否已知（在任何映射表中）
   */
  isKnownCode(code: string, system: CodeSystem): boolean {
    if (system === CodeSystem.National) {
      return this.nationalToInsuranceMap.has(code) || this.nationalToHospitalMap.has(code);
    }
    if (system === CodeSystem.Insurance) {
      return this.insuranceToNationalMap.has(code);
    }
    if (system === CodeSystem.Hospital) {
      return this.hospitalToNationalMap.has(code);
    }
    return false;
  }

  /**
   * 获取所有已知的国标编码
   */
  getAllNationalCodes(): string[] {
    return Array.from(this.nationalToInsuranceMap.keys());
  }

  /**
   * 获取所有已知的医保编码
   */
  getAllInsuranceCodes(): string[] {
    return Array.from(this.insuranceToNationalMap.keys());
  }

  /**
   * 获取所有已知的院内编码
   */
  getAllHospitalCodes(): string[] {
    return Array.from(this.hospitalToNationalMap.keys());
  }
}

// 导出单例实例
export const codeMapper = new CodeMapper();
