(function () {
  async function initDashboard() {
    const V = window.VERIDEX;
    let data = {};
    let records = [];
    try {
      const resp = await fetch('/api/dashboard');
      data = await resp.json();
      records = data.records || [];
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
      return;
    }

    const total = records.length;
    const low = records.filter((r) => r.riskLevel === 'Low').length;
    const medium = records.filter((r) => r.riskLevel === 'Medium').length;
    const high = records.filter((r) => r.riskLevel === 'High').length;

    const denom = Math.max(total, 1);
    const lowPct = Math.round((low / denom) * 100);
    const medPct = Math.round((medium / denom) * 100);
    const highPct = Math.max(0, 100 - lowPct - medPct);

    document.getElementById('kpiTotal').textContent = String(total);
    document.getElementById('kpiLow').textContent = String(low);
    document.getElementById('kpiMedium').textContent = String(medium);
    document.getElementById('kpiHigh').textContent = String(high);
    document.getElementById('donutTotal').textContent = String(total);
    document.getElementById('pctLow').textContent = `${lowPct}%`;
    document.getElementById('pctMedium').textContent = `${medPct}%`;
    document.getElementById('pctHigh').textContent = `${highPct}%`;

    const qrCmpEl = document.getElementById('qrCompareCount');
    if (qrCmpEl) {
      qrCmpEl.textContent = `${Number(data.qrChecks || 0)} / ${Number(data.comparisons || 0)}`;
    }

    const c = 2 * Math.PI * 46;
    const lowArc = (low / denom) * c;
    const medArc = (medium / denom) * c;
    const highArc = (high / denom) * c;

    const elLow = document.getElementById('arcLow');
    const elMed = document.getElementById('arcMedium');
    const elHigh = document.getElementById('arcHigh');

    elLow.setAttribute('stroke-dasharray', `${lowArc} ${c}`);
    elLow.setAttribute('stroke-dashoffset', '0');

    elMed.setAttribute('stroke-dasharray', `${medArc} ${c}`);
    elMed.setAttribute('stroke-dashoffset', String(-lowArc));

    elHigh.setAttribute('stroke-dasharray', `${highArc} ${c}`);
    elHigh.setAttribute('stroke-dashoffset', String(-(lowArc + medArc)));

    const tbody = document.getElementById('recentReportsBody');
    const recent = records.slice(0, 6);
    tbody.innerHTML = recent
      .map(
        (row) => `
        <tr>
          <td class="mono">${V.escapeHtml(row.id)}</td>
          <td>${V.escapeHtml(row.documentName)}</td>
          <td class="mono tabular-nums">${V.escapeHtml(V.formatTimestamp(row.daysAgo, row.timeOfDay))}</td>
          <td>${V.riskBadgeHtml(row.riskLevel)}</td>
          <td style="text-align:right;">
            <a href="reports.html?id=${encodeURIComponent(row.id)}" class="btn-secondary" style="padding:4px 10px;">View</a>
          </td>
        </tr>
      `,
      )
      .join('');
  }

  document.addEventListener('DOMContentLoaded', initDashboard);
})();
