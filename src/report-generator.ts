/**
 * HTML 可视化报告生成器
 * 生成包含摘要统计、漂移分布图（ECharts）、漂移明细表格的完整 HTML 页面
 */

import * as fs from 'fs';
import * as path from 'path';
import { DriftLedger, DriftSummary } from './drift-ledger';
import { Annotation, ClinicalSignificance } from './annotator';
import { DriftType, CodeSystem } from './code-mapper';

/**
 * 报告生成器类
 */
export class ReportGenerator {
  /**
   * 生成完整 HTML 报告
   */
  generateFullReport(ledger: DriftLedger): string {
    const summaryHtml = this.generateSummaryHTML(ledger.summary);
    const distributionChart = this.generateDistributionChart(ledger);
    const significanceChart = this.generateSignificanceChart(ledger);
    const detailTable = this.generateDetailTable(ledger.annotations);

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ICD编码漂移台账报告</title>
  <script src="https://cdn.jsdelivr.net/npm/echarts@5.4.3/dist/echarts.min.js"></script>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      background: #f5f7fa;
      padding: 20px;
      color: #333;
    }
    .container {
      max-width: 1400px;
      margin: 0 auto;
    }
    .header {
      background: linear-gradient(135deg, #1a73e8 0%, #0d47a1 100%);
      color: white;
      padding: 30px;
      border-radius: 12px;
      margin-bottom: 24px;
      box-shadow: 0 4px 12px rgba(26, 115, 232, 0.3);
    }
    .header h1 {
      font-size: 28px;
      margin-bottom: 8px;
    }
    .header .subtitle {
      opacity: 0.9;
      font-size: 14px;
    }
    .summary-cards {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 16px;
      margin-bottom: 24px;
    }
    .summary-card {
      background: white;
      padding: 20px;
      border-radius: 10px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
    }
    .summary-card .label {
      font-size: 13px;
      color: #666;
      margin-bottom: 6px;
    }
    .summary-card .value {
      font-size: 32px;
      font-weight: 600;
      color: #1a73e8;
    }
    .summary-card .value.danger {
      color: #d93025;
    }
    .summary-card .value.warning {
      color: #f9ab00;
    }
    .summary-card .value.success {
      color: #1e8e3e;
    }
    .summary-card .sub {
      font-size: 12px;
      color: #888;
      margin-top: 4px;
    }
    .charts-row {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(400px, 1fr));
      gap: 20px;
      margin-bottom: 24px;
    }
    .chart-card {
      background: white;
      padding: 20px;
      border-radius: 10px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
    }
    .chart-card h3 {
      font-size: 16px;
      color: #333;
      margin-bottom: 16px;
      padding-bottom: 10px;
      border-bottom: 1px solid #eee;
    }
    .chart {
      height: 300px;
    }
    .filter-section {
      background: white;
      padding: 20px;
      border-radius: 10px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
      margin-bottom: 20px;
    }
    .filter-section h3 {
      font-size: 16px;
      color: #333;
      margin-bottom: 16px;
    }
    .filters {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
    }
    .filter-group {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .filter-group label {
      font-size: 13px;
      color: #666;
    }
    .filter-group select, .filter-group input {
      padding: 6px 12px;
      border: 1px solid #ddd;
      border-radius: 6px;
      font-size: 13px;
    }
    .filter-group input[type="text"] {
      width: 160px;
    }
    .table-card {
      background: white;
      border-radius: 10px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
      overflow: hidden;
    }
    .table-card h3 {
      font-size: 16px;
      color: #333;
      padding: 16px 20px;
      border-bottom: 1px solid #eee;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th {
      background: #f8f9fa;
      padding: 12px 16px;
      text-align: left;
      font-size: 13px;
      font-weight: 600;
      color: #555;
      border-bottom: 2px solid #e0e0e0;
    }
    td {
      padding: 12px 16px;
      font-size: 13px;
      border-bottom: 1px solid #eee;
    }
    tr:hover {
      background: #f8f9fa;
    }
    .badge {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 12px;
      font-size: 12px;
      font-weight: 500;
    }
    .badge-danger {
      background: #fce8e6;
      color: #c5221f;
    }
    .badge-warning {
      background: #fef7e0;
      color: #b06000;
    }
    .badge-success {
      background: #e6f4ea;
      color: #1e7e34;
    }
    .badge-info {
      background: #e8f0fe;
      color: #1a73e8;
    }
    .drift-score {
      font-weight: 600;
    }
    .pagination {
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 8px;
      padding: 16px;
    }
    .pagination button {
      padding: 6px 14px;
      border: 1px solid #ddd;
      background: white;
      border-radius: 6px;
      cursor: pointer;
      font-size: 13px;
    }
    .pagination button:hover:not(:disabled) {
      background: #f0f0f0;
    }
    .pagination button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .pagination .info {
      font-size: 13px;
      color: #666;
    }
    .no-data {
      text-align: center;
      padding: 60px 20px;
      color: #888;
    }
    .no-data .icon {
      font-size: 48px;
      margin-bottom: 16px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>ICD编码漂移三联对照台账报告</h1>
      <div class="subtitle">生成时间：${new Date(ledger.outputTime).toLocaleString('zh-CN')}</div>
    </div>

    <div class="summary-cards">
      ${summaryHtml}
    </div>

    <div class="charts-row">
      <div class="chart-card">
        <h3>漂移类型分布</h3>
        <div id="driftTypeChart" class="chart"></div>
      </div>
      <div class="chart-card">
        <h3>临床意义分布</h3>
        <div id="significanceChart" class="chart"></div>
      </div>
    </div>

    <div class="filter-section">
      <h3>筛选与搜索</h3>
      <div class="filters">
        <div class="filter-group">
          <label>漂移类型：</label>
          <select id="filterDriftType">
            <option value="">全部</option>
            <option value="ExactDrift">精确漂移</option>
            <option value="InclusionDrift">包含关系漂移</option>
            <option value="ExtensionDrift">扩展码漂移</option>
            <option value="NoDrift">无漂移</option>
          </select>
        </div>
        <div class="filter-group">
          <label>临床意义：</label>
          <select id="filterSignificance">
            <option value="">全部</option>
            <option value="MayAffectDRG">可能影响DRG分组</option>
            <option value="ReasonableVersionDiff">合理版本差异</option>
            <option value="NeedManualReview">需人工复核</option>
          </select>
        </div>
        <div class="filter-group">
          <label>搜索：</label>
          <input type="text" id="searchInput" placeholder="患者ID/诊断名称...">
        </div>
        <div class="filter-group">
          <button onclick="resetFilters()">重置筛选</button>
        </div>
      </div>
    </div>

    <div class="table-card">
      <h3>漂移明细记录（共 <span id="totalCount">${ledger.annotations.length}</span> 条）</h3>
      <div id="tableContainer">
        ${detailTable}
      </div>
    </div>
  </div>

  <script>
    const annotations = ${JSON.stringify(this.serializeAnnotations(ledger.annotations))};

    // 初始化图表
    document.addEventListener('DOMContentLoaded', function() {
      initDriftTypeChart();
      initSignificanceChart();
    });

    function initDriftTypeChart() {
      const chart = echarts.init(document.getElementById('driftTypeChart'));
      const data = [
        { value: ${ledger.summary.driftTypeBreakdown[DriftType.ExactDrift] || 0}, name: '精确漂移' },
        { value: ${ledger.summary.driftTypeBreakdown[DriftType.InclusionDrift] || 0}, name: '包含关系漂移' },
        { value: ${ledger.summary.driftTypeBreakdown[DriftType.ExtensionDrift] || 0}, name: '扩展码漂移' },
        { value: ${ledger.summary.driftTypeBreakdown[DriftType.NoDrift] || 0}, name: '无漂移' }
      ];
      chart.setOption({
        tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
        legend: { bottom: 0, left: 'center' },
        color: ['#d93025', '#f9ab00', '#1e8e3e', '#ccc'],
        series: [{
          type: 'pie',
          radius: ['40%', '70%'],
          avoidLabelOverlap: false,
          itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
          label: { show: true, formatter: '{b}: {c}' },
          data: data
        }]
      });
    }

    function initSignificanceChart() {
      const chart = echarts.init(document.getElementById('significanceChart'));
      const data = [
        { value: ${ledger.summary.clinicalSignificanceBreakdown[ClinicalSignificance.MayAffectDRG] || 0}, name: '可能影响DRG分组' },
        { value: ${ledger.summary.clinicalSignificanceBreakdown[ClinicalSignificance.ReasonableVersionDiff] || 0}, name: '合理版本差异' },
        { value: ${ledger.summary.clinicalSignificanceBreakdown[ClinicalSignificance.NeedManualReview] || 0}, name: '需人工复核' }
      ];
      chart.setOption({
        tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
        legend: { bottom: 0, left: 'center' },
        color: ['#d93025', '#1e8e3e', '#f9ab00'],
        series: [{
          type: 'pie',
          radius: ['40%', '70%'],
          avoidLabelOverlap: false,
          itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
          label: { show: true, formatter: '{b}: {c}' },
          data: data
        }]
      });
    }

    // 筛选功能
    let currentPage = 1;
    const pageSize = 20;

    function filterAnnotations() {
      const driftType = document.getElementById('filterDriftType').value;
      const significance = document.getElementById('filterSignificance').value;
      const searchText = document.getElementById('searchInput').value.toLowerCase();

      return annotations.filter(a => {
        if (driftType && a.record.driftType !== driftType) return false;
        if (significance && a.significance !== significance) return false;
        if (searchText) {
          const searchStr = (a.record.patientId + a.record.diagnosisName).toLowerCase();
          if (!searchStr.includes(searchText)) return false;
        }
        return true;
      });
    }

    function renderTable() {
      const filtered = filterAnnotations();
      const totalCount = filtered.length;
      document.getElementById('totalCount').textContent = totalCount;

      const start = (currentPage - 1) * pageSize;
      const end = start + pageSize;
      const pageData = filtered.slice(start, end);

      const tbody = document.getElementById('tableBody');
      if (!tbody) return;

      if (pageData.length === 0) {
        tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;padding:40px;color:#888;">暂无数据</td></tr>';
      } else {
        tbody.innerHTML = pageData.map(a => {
          const driftBadge = getDriftBadge(a.record.driftType);
          const sigBadge = getSignificanceBadge(a.significance);
          const nationalCode = a.record.codes['National'] || '-';
          const insuranceCode = a.record.codes['Insurance'] || '-';
          const hospitalCode = a.record.codes['Hospital'] || '-';
          return '<tr>' +
            '<td>' + escapeHtml(a.record.patientId) + '</td>' +
            '<td>' + escapeHtml(a.record.diagnosisName) + '</td>' +
            '<td>' + escapeHtml(nationalCode) + '</td>' +
            '<td>' + escapeHtml(insuranceCode) + '</td>' +
            '<td>' + escapeHtml(hospitalCode) + '</td>' +
            '<td>' + driftBadge + '</td>' +
            '<td><span class="drift-score">' + (a.record.driftScore * 100).toFixed(0) + '%</span></td>' +
            '<td>' + sigBadge + '</td>' +
            '<td>' + escapeHtml(a.suggestedAction) + '</td>' +
            '</tr>';
        }).join('');
      }

      renderPagination(totalCount);
    }

    function getDriftBadge(type) {
      const map = {
        'ExactDrift': '<span class="badge badge-danger">精确漂移</span>',
        'InclusionDrift': '<span class="badge badge-warning">包含关系漂移</span>',
        'ExtensionDrift': '<span class="badge badge-success">扩展码漂移</span>',
        'NoDrift': '<span class="badge badge-info">无漂移</span>'
      };
      return map[type] || type;
    }

    function getSignificanceBadge(sig) {
      const map = {
        'MayAffectDRG': '<span class="badge badge-danger">可能影响DRG</span>',
        'ReasonableVersionDiff': '<span class="badge badge-success">合理差异</span>',
        'NeedManualReview': '<span class="badge badge-warning">需人工复核</span>'
      };
      return map[sig] || sig;
    }

    function escapeHtml(str) {
      if (!str) return '';
      return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    function renderPagination(total) {
      const totalPages = Math.ceil(total / pageSize);
      const pagination = document.getElementById('pagination');
      if (!pagination) return;

      let html = '<button onclick="prevPage()" ' + (currentPage <= 1 ? 'disabled' : '') + '>上一页</button>';
      html += '<span class="info">第 ' + currentPage + ' / ' + totalPages + ' 页</span>';
      html += '<button onclick="nextPage()" ' + (currentPage >= totalPages ? 'disabled' : '') + '>下一页</button>';
      pagination.innerHTML = html;
    }

    function prevPage() {
      if (currentPage > 1) {
        currentPage--;
        renderTable();
      }
    }

    function nextPage() {
      const filtered = filterAnnotations();
      const totalPages = Math.ceil(filtered.length / pageSize);
      if (currentPage < totalPages) {
        currentPage++;
        renderTable();
      }
    }

    function resetFilters() {
      document.getElementById('filterDriftType').value = '';
      document.getElementById('filterSignificance').value = '';
      document.getElementById('searchInput').value = '';
      currentPage = 1;
      renderTable();
    }

    // 绑定事件
    document.getElementById('filterDriftType').addEventListener('change', () => { currentPage = 1; renderTable(); });
    document.getElementById('filterSignificance').addEventListener('change', () => { currentPage = 1; renderTable(); });
    document.getElementById('searchInput').addEventListener('input', () => { currentPage = 1; renderTable(); });

    // 初始渲染
    renderTable();
  </script>
</body>
</html>`;
  }

  /**
   * 生成摘要卡片 HTML
   */
  generateSummaryHTML(summary: DriftSummary): string {
    const driftRatePercent = (summary.driftRate * 100).toFixed(1);
    const avgScorePercent = (summary.avgDriftScore * 100).toFixed(1);

    return `
      <div class="summary-card">
        <div class="label">总记录数</div>
        <div class="value">${summary.totalRecords}</div>
        <div class="sub">条</div>
      </div>
      <div class="summary-card">
        <div class="label">漂移记录数</div>
        <div class="value danger">${summary.recordsWithDrift}</div>
        <div class="sub">条</div>
      </div>
      <div class="summary-card">
        <div class="label">漂移率</div>
        <div class="value ${parseFloat(driftRatePercent) > 20 ? 'danger' : parseFloat(driftRatePercent) > 10 ? 'warning' : 'success'}">${driftRatePercent}%</div>
        <div class="sub">&nbsp;</div>
      </div>
      <div class="summary-card">
        <div class="label">平均漂移评分</div>
        <div class="value">${avgScorePercent}%</div>
        <div class="sub">&nbsp;</div>
      </div>
      <div class="summary-card">
        <div class="label">可能影响DRG</div>
        <div class="value danger">${summary.clinicalSignificanceBreakdown['MayAffectDRG'] || 0}</div>
        <div class="sub">需重点关注</div>
      </div>
      <div class="summary-card">
        <div class="label">需人工复核</div>
        <div class="value warning">${summary.clinicalSignificanceBreakdown['NeedManualReview'] || 0}</div>
        <div class="sub">&nbsp;</div>
      </div>
    `;
  }

  /**
   * 生成漂移类型分布图配置
   */
  generateDistributionChart(ledger: DriftLedger): string {
    return '';
  }

  /**
   * 生成临床意义分布图配置
   */
  generateSignificanceChart(ledger: DriftLedger): string {
    return '';
  }

  /**
   * 生成漂移明细表格 HTML
   */
  generateDetailTable(annotations: Annotation[]): string {
    return `
      <table>
        <thead>
          <tr>
            <th>患者ID</th>
            <th>诊断名称</th>
            <th>国标编码</th>
            <th>医保编码</th>
            <th>院内编码</th>
            <th>漂移类型</th>
            <th>漂移评分</th>
            <th>临床意义</th>
            <th>建议操作</th>
          </tr>
        </thead>
        <tbody id="tableBody">
        </tbody>
      </table>
      <div class="pagination" id="pagination"></div>
    `;
  }

  /**
   * 序列化标注数据（处理 undefined 和特殊值）
   */
  private serializeAnnotations(annotations: Annotation[]): any[] {
    return annotations.map(a => ({
      record: {
        patientId: a.record.patientId,
        diagnosisName: a.record.diagnosisName,
        driftType: a.record.driftType,
        driftScore: a.record.driftScore,
        hasDrift: a.record.hasDrift,
        codes: a.record.codes
      },
      significance: a.significance,
      suggestedAction: a.suggestedAction,
      note: a.note
    }));
  }

  /**
   * 保存报告到文件
   */
  saveReport(html: string, outputPath: string): void {
    const dir = path.dirname(outputPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(outputPath, html, 'utf-8');
  }
}

// 导出 ReportGenerator 类和实例
export const reportGenerator = new ReportGenerator();