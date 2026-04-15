import { parse } from 'csv-parse';
import * as fs from 'fs';
import * as path from 'path';
import * as xlsx from 'xlsx';

/**
 * 数据记录基础接口
 */
export interface EmrRecord {
  patient_id: string;
  patient_name: string;
  admission_date: string;
  discharge_date: string;
  department: string;
  diagnosis_name: string;
  icd10_code: string;
  diagnosis_type: string;
}

export interface InsuranceRecord {
  patient_id: string;
  patient_name: string;
  admission_date: string;
  discharge_date: string;
  department: string;
  diagnosis_name: string;
  icd10_code: string;
  diagnosis_type: string;
}

export interface HospitalCodeMapping {
  [hospital_code: string]: {
    national_code: string;
    description: string;
  };
}

export interface IcdVersionTable {
  version_mappings: Array<{
    national_code: string;
    insurance_code: string;
    drift_type: string;
    description: string;
    clinical_impact: string;
  }>;
  drift_type_definitions: {
    [key: string]: string;
  };
}

/**
 * CSV 加载器
 */
export class CSVLoader {
  /**
   * 加载 CSV 文件并返回记录数组
   */
  load<T>(filePath: string): Promise<T[]> {
    return new Promise((resolve, reject) => {
      const records: T[] = [];

      fs.createReadStream(filePath)
        .pipe(parse({
          columns: true,
          skip_empty_lines: true,
          trim: true
        }))
        .on('data', (row: T) => {
          records.push(row);
        })
        .on('end', () => {
          resolve(records);
        })
        .on('error', (err: Error) => {
          reject(new Error(`CSV 加载失败 [${filePath}]: ${err.message}`));
        });
    });
  }

  /**
   * 加载病案首页 CSV
   */
  loadEmrData(filePath: string): Promise<EmrRecord[]> {
    return this.load<EmrRecord>(filePath);
  }

  /**
   * 加载医保结算清单 CSV
   */
  loadInsuranceData(filePath: string): Promise<InsuranceRecord[]> {
    return this.load<InsuranceRecord>(filePath);
  }
}

/**
 * Excel 加载器
 */
export class ExcelLoader {
  /**
   * 加载 Excel 文件并返回记录数组
   */
  load<T>(filePath: string, sheetName?: string): Promise<T[]> {
    return new Promise((resolve, reject) => {
      try {
        const workbook = xlsx.readFile(filePath);
        const sheet = sheetName || workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheet];
        const data = xlsx.utils.sheet_to_json<T>(worksheet);
        resolve(data);
      } catch (err) {
        reject(new Error(`Excel 加载失败 [${filePath}]: ${(err as Error).message}`));
      }
    });
  }

  /**
   * 获取 Excel 文件所有工作表名称
   */
  getSheetNames(filePath: string): string[] {
    const workbook = xlsx.readFile(filePath);
    return workbook.SheetNames;
  }
}

/**
 * JSON 加载器
 */
export class JSONLoader {
  /**
   * 加载 JSON 文件
   */
  load<T>(filePath: string): T {
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(content) as T;
    } catch (err) {
      throw new Error(`JSON 加载失败 [${filePath}]: ${(err as Error).message}`);
    }
  }

  /**
   * 加载院内编码映射表
   */
  loadHospitalMapping(filePath: string): HospitalCodeMapping {
    return this.load<HospitalCodeMapping>(filePath);
  }

  /**
   * 加载 ICD 版本对照表
   */
  loadVersionTable(filePath: string): IcdVersionTable {
    return this.load<IcdVersionTable>(filePath);
  }
}

/**
 * 数据加载器统一入口（Facade 模式）
 * 根据文件扩展名自动选择合适的加载器
 */
export class DataLoaderFacade {
  private csvLoader: CSVLoader;
  private excelLoader: ExcelLoader;
  private jsonLoader: JSONLoader;

  constructor() {
    this.csvLoader = new CSVLoader();
    this.excelLoader = new ExcelLoader();
    this.jsonLoader = new JSONLoader();
  }

  /**
   * 获取文件扩展名
   */
  private getExtension(filePath: string): string {
    return path.extname(filePath).toLowerCase();
  }

  /**
   * 加载病案首页数据（支持 CSV/Excel）
   */
  loadEmrData(filePath: string): Promise<EmrRecord[]> {
    const ext = this.getExtension(filePath);
    if (ext === '.csv') {
      return this.csvLoader.loadEmrData(filePath);
    } else if (ext === '.xlsx' || ext === '.xls') {
      return this.excelLoader.load<EmrRecord>(filePath);
    } else {
      return Promise.reject(new Error(`不支持的病案首页文件格式: ${ext}，仅支持 CSV/Excel`));
    }
  }

  /**
   * 加载医保结算清单数据（支持 CSV/Excel）
   */
  loadInsuranceData(filePath: string): Promise<InsuranceRecord[]> {
    const ext = this.getExtension(filePath);
    if (ext === '.csv') {
      return this.csvLoader.loadInsuranceData(filePath);
    } else if (ext === '.xlsx' || ext === '.xls') {
      return this.excelLoader.load<InsuranceRecord>(filePath);
    } else {
      return Promise.reject(new Error(`不支持的医保结算清单文件格式: ${ext}，仅支持 CSV/Excel`));
    }
  }

  /**
   * 加载院内编码映射表（JSON）
   */
  loadHospitalMapping(filePath: string): HospitalCodeMapping {
    return this.jsonLoader.loadHospitalMapping(filePath);
  }

  /**
   * 加载 ICD 版本对照表（JSON）
   */
  loadVersionTable(filePath: string): IcdVersionTable {
    return this.jsonLoader.loadVersionTable(filePath);
  }

  /**
   * 检查文件是否存在
   */
  fileExists(filePath: string): boolean {
    return fs.existsSync(filePath);
  }
}

// 导出单例实例
export const dataLoader = new DataLoaderFacade();
