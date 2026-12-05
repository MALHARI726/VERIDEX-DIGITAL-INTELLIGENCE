(function () {
  let allReports = [];
  let cmpHistory = [];
  let selectedId = null;
  let activeTab = 'summary';
  let activeCategory = 'all';

  async function initReports() {
    const V = window.VERIDEX;
    try {
      const resp = await fetch('/api/reports');
      const data = await resp.json();
      allReports = data.reports || [];
      cmpHistory = data.comparisonHistory || [];
    } catch (err) {
      console.error('Failed to load reports:', err);
      allReports = [];
    }

    const params = new URLSearchParams(window.location.search);
    const paramId = params.get('id');
    if (paramId && allReports.some((r) => r.id === paramId)) {
      selectedId = paramId;
    } else if (allReports.length) {
      selectedId = allReports[0].id;
    }

    document.getElementById('reportsSearchInput').addEventListener('input', renderReports);
    document.getElementById('reportsRiskSelect').addEventListener('change', renderReports);
    document.getElementById('reportsCategorySelect').addEventListener('change', function () {
      activeCategory = this.value || 'all';
      selectedId = null;
      renderReports();
    });
    document.getElementById('reportsResetBtn').addEventListener('click', function () {
      document.getElementById('reportsSearchInput').value = '';
      document.getElementById('reportsRiskSelect').value = 'All';
      document.getElementById('reportsCategorySelect').value = 'all';
      activeCategory = 'all';
      renderReports();
    });

    renderReports();
  }

  function renderReports() {
    if (activeCategory === 'cmp') {
      renderCmpList();
      return;
    }

    const V = window.VERIDEX;
    const query = (document.getElementById('reportsSearchInput').value || '').trim().toLowerCase();
    const risk = document.getElementById('reportsRiskSelect').value || 'All';

    const filtered = allReports.filter((rec) => {
      const matchesRisk = risk === 'All' || rec.riskLevel === risk;
      const matchesQ =
        !query ||
        rec.documentName.toLowerCase().includes(query) ||
        rec.id.toLowerCase().includes(query) ||
        rec.subjectName.toLowerCase().includes(query);
      return matchesRisk && matchesQ;
    });

    const listPane = document.getElementById('reportsListPane');
    if (!filtered.length) {
      listPane.innerHTML = '<div class="vx-card" style="text-align:center;font-size:12px;color:#94a3b8;">No matching reports found.</div>';
    } else {
      if (!selectedId || !filtered.some((r) => r.id === selectedId)) {
        selectedId = filtered[0].id;
      }
      listPane.innerHTML = filtered
        .map((item) => {
          const isSelected = item.id === selectedId;
          return `
            <button type="button" class="report-item-btn ${isSelected ? 'active' : ''}" data-report-id="${V.escapeHtml(item.id)}">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span style="font-size:13px;font-weight:600;color:#ffffff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${V.escapeHtml(item.documentName)}</span>
                ${V.riskBadgeHtml(item.riskLevel)}
              </div>
              <p style="margin-top:4px;font-size:12px;color:#94a3b8;">${V.escapeHtml(item.documentType)} · ${V.escapeHtml(item.id)}</p>
              <p class="mono tabular-nums" style="margin-top:2px;font-size:11px;color:#64748b;">· ${V.escapeHtml(V.formatTimestamp(item.daysAgo, item.timeOfDay))}</p>
            </button>
          `;
        })
        .join('');

      listPane.querySelectorAll('.report-item-btn').forEach((btn) => {
        btn.addEventListener('click', function () {
          selectedId = btn.getAttribute('data-report-id');
          activeTab = 'summary';
          renderReports();
        });
      });
    }

    const activeRecord =
      filtered.find((r) => r.id === selectedId) ||
      allReports.find((r) => r.id === selectedId) ||
      filtered[0] ||
      null;

    renderDetailPane(activeRecord);
  }

  function renderCmpList() {
    const V = window.VERIDEX;
    const listPane = document.getElementById('reportsListPane');
    const detailPane = document.getElementById('reportsDetailPane');
    if (!cmpHistory.length) {
      listPane.innerHTML = '<div class="vx-card" style="text-align:center;font-size:12px;color:#94a3b8;">No document comparisons saved yet. Run one on Document Comparison.</div>';
      detailPane.innerHTML = '<p style="font-size:13px;color:#94a3b8;">Run a Document Comparison to inspect and download its PDF here.</p>';
      return;
    }
    if (!selectedId || !cmpHistory.some((c) => c.id === selectedId)) selectedId = cmpHistory[0].id;
    listPane.innerHTML = cmpHistory
      .map((c) => `
        <button type="button" class="report-item-btn ${c.id === selectedId ? 'active' : ''}" data-cmp-id="${V.escapeHtml(c.id)}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span style="font-size:12px;font-weight:600;color:#ffffff;">${V.escapeHtml(c.doc1.name)} vs ${V.escapeHtml(c.doc2.name)}</span>
            ${V.riskBadgeHtml(c.overall_score >= 85 ? 'Low' : c.overall_score >= 55 ? 'Medium' : 'High', `${c.overall_score}%`)}
          </div>
          <p style="margin-top:4px;font-size:12px;color:#94a3b8;">${V.escapeHtml(c.status_label)} · ${V.escapeHtml(c.id)}</p>
        </button>
      `)
      .join('');
    listPane.querySelectorAll('[data-cmp-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedId = btn.getAttribute('data-cmp-id');
        renderCmpList();
      });
    });

    const cur = cmpHistory.find((c) => c.id === selectedId) || cmpHistory[0];
    const p = cur.portrait || {};
    detailPane.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
        <div>
          <h2 style="font-size:17px;font-weight:700;color:#ffffff;">${V.escapeHtml(cur.doc1.name)} vs ${V.escapeHtml(cur.doc2.name)}</h2>
          <p class="mono" style="margin-top:4px;font-size:12px;color:#94a3b8;">Comparison ID: ${V.escapeHtml(cur.id)} · ${V.escapeHtml(cur.created_at || '')}</p>
        </div>
        <a href="/api/comparison/${encodeURIComponent(cur.id)}/download" class="btn-primary">↓ Download Comparison PDF</a>
      </div>
      <div class="kv-list">
        <div class="kv-row"><span class="kv-key">Overall Similarity</span><span class="kv-val mono">${cur.overall_score}%</span></div>
        <div class="kv-row"><span class="kv-key">Text Match</span><span class="kv-val mono">${cur.text_match_pct}%</span></div>
        <div class="kv-row"><span class="kv-key">Visual Match</span><span class="kv-val mono">${cur.visual_match_pct}%</span></div>
        <div class="kv-row"><span class="kv-key">Portrait Match</span><span class="kv-val mono">${p.similarity_pct != null ? `${p.similarity_pct}%` : 'N/A'}</span></div>
      </div>
      <ul class="reason-list" style="margin-top:14px;">
        ${(cur.findings || []).map((f) => `<li class="reason-item"><span class="reason-dot medium"></span><span>${V.escapeHtml(f)}</span></li>`).join('')}
      </ul>
    `;
  }

  function renderDetailPane(rec) {
    const V = window.VERIDEX;
    const detailPane = document.getElementById('reportsDetailPane');
    if (!rec) {
      detailPane.innerHTML = '<p style="font-size:13px;color:#94a3b8;">Select a report from the list to view details.</p>';
      return;
    }

    let tabBody = '';
    if (activeTab === 'summary') {
      tabBody = `
        <div class="ocr-split" style="margin-top:0;">
          <div style="aspect-ratio:16/10;border-radius:8px;border:1px solid #1d3a63;background:#040d1d;padding:4px;">
            ${V.renderSpecimenHtml(rec, 'original')}
          </div>
          <div class="kv-list" style="margin-top:0;">
            <div class="kv-row"><span class="kv-key">Risk Level</span><span class="kv-val">${V.riskBadgeHtml(rec.riskLevel, `${rec.riskLevel} (${rec.riskScore}/100)`)}</span></div>
            <div class="kv-row"><span class="kv-key">Document Type</span><span class="kv-val">${V.escapeHtml(rec.documentType)}</span></div>
            <div class="kv-row"><span class="kv-key">OCR Confidence</span><span class="kv-val mono">${V.escapeHtml(rec.clarityPct)}</span></div>
            <div class="kv-row"><span class="kv-key">Format &amp; Size</span><span class="kv-val mono">${V.escapeHtml(rec.fileFormat)} · ${V.escapeHtml(rec.fileSizeLabel)} (${V.escapeHtml(rec.dimensions)})</span></div>
            <div class="kv-row"><span class="kv-key">Evidence Fusion</span><span class="kv-val">${V.escapeHtml(rec.summary)}</span></div>
          </div>
        </div>
        <div style="margin-top:16px;">
          <p style="font-size:12px;font-weight:600;color:#19d3ff;">Why This Is ${V.escapeHtml(rec.riskLevel)} Risk (Key Findings)</p>
          <ul class="reason-list">
            ${V.buildRiskReasons(rec)
              .map(
                (pt) => `
              <li class="reason-item">
                <span class="reason-dot ${rec.riskLevel === 'High' ? 'high' : rec.riskLevel === 'Medium' ? 'medium' : 'low'}"></span>
                <span>${V.escapeHtml(pt)}</span>
              </li>
            `,
              )
              .join('')}
          </ul>
        </div>
        <div style="margin-top:16px;">
          <p style="font-size:12px;font-weight:600;color:#19d3ff;">Recommendations</p>
          <ul style="margin:8px 0 0 18px;padding:0;font-size:12px;color:#cbd5e1;line-height:1.6;">
            ${(rec.recommendations || []).map((line) => `<li>${V.escapeHtml(line)}</li>`).join('')}
          </ul>
        </div>
      `;
    } else if (activeTab === 'extracted') {
      tabBody = `
        <div class="kv-list" style="margin-top:0;">
          <div class="kv-row"><span class="kv-key">Document Type</span><span class="kv-val">${V.escapeHtml(rec.documentType)}</span></div>
          <div class="kv-row"><span class="kv-key">Subject Name</span><span class="kv-val">${V.escapeHtml(rec.subjectName)}</span></div>
          <div class="kv-row"><span class="kv-key">Date of Birth</span><span class="kv-val mono">${V.escapeHtml(rec.dob)}</span></div>
          <div class="kv-row"><span class="kv-key">Gender</span><span class="kv-val">${V.escapeHtml(rec.gender || 'N/A')}</span></div>
          <div class="kv-row"><span class="kv-key">ID Number</span><span class="kv-val mono">${V.escapeHtml(rec.documentNumber)}</span></div>
          <div class="kv-row"><span class="kv-key">Address</span><span class="kv-val">${V.escapeHtml(rec.address)}</span></div>
        </div>
        <pre class="mono" style="margin-top:16px;background:#040d1d;border:1px solid #162d4e;border-radius:8px;padding:12px;font-size:12px;color:#cbd5e1;white-space:pre-wrap;">${V.escapeHtml(rec.rawText)}</pre>
      `;
    } else if (activeTab === 'forensic') {
      tabBody = `
        <p style="font-size:12px;font-weight:600;color:#19d3ff;">Easy Visual Signal Chart</p>
        ${V.buildMetadataChartsHtml(rec)}
        <div class="kv-list">
          <div class="kv-row"><span class="kv-key">Picture Size &amp; Weight</span><span class="kv-val mono">${V.escapeHtml(rec.dimensions)} · ${V.escapeHtml(rec.fileSizeLabel)}</span></div>
          <div class="kv-row"><span class="kv-key">Saved Dates in File</span><span class="kv-val mono">${V.escapeHtml(rec.exifModified)}</span></div>
          <div class="kv-row"><span class="kv-key">Camera or App Used</span><span class="kv-val">${V.escapeHtml(rec.appDevice)}</span></div>
        </div>
        <div class="pipeline-grid">
          ${(rec.checks || [])
            .map(
              (chk) => `
              <div class="pipeline-item">
                <span style="color:#e2e8f0;">${V.escapeHtml(chk.label)}</span>
                <span class="risk-badge ${chk.statusLabel === 'Completed' ? 'risk-low' : chk.statusLabel === 'Partial' ? 'risk-medium' : 'risk-high'}">${V.escapeHtml(chk.statusLabel)}</span>
              </div>
            `,
            )
            .join('')}
        </div>
      `;
    } else {
      tabBody = `
        <div class="visual-thumbs">
          ${[
            { mode: 'original', label: 'Original' },
            { mode: 'areas', label: 'Areas Checked' },
            { mode: 'heatmap', label: 'Edit Heatmap' },
            { mode: 'contrast', label: 'Contrast View' },
          ]
            .map(
              (v) => `
              <div class="visual-thumb-btn">
                <div class="visual-thumb-frame">${V.renderSpecimenHtml(rec, v.mode)}</div>
                <div class="visual-thumb-label">${v.label}</div>
              </div>
            `,
            )
            .join('')}
        </div>
        <div style="margin-top:14px;">
          <p style="font-size:12px;font-weight:600;color:#19d3ff;">Visual &amp; Photo Check Summary (2 Key Points)</p>
          <ul class="reason-list">
            ${V.buildVisualPoints(rec)
              .map(
                (pt) => `
              <li class="reason-item">
                <span class="reason-dot ${rec.riskLevel === 'High' ? 'high' : rec.riskLevel === 'Medium' ? 'medium' : 'low'}"></span>
                <span>${V.escapeHtml(pt)}</span>
              </li>
            `,
              )
              .join('')}
          </ul>
        </div>
        <p style="margin-top:12px;font-size:12px;color:#94a3b8;">
          Image sharpness: <span class="mono" style="color:#e2e8f0;">${V.escapeHtml(rec.sharpness)}</span> · Noise level: <span class="mono" style="color:#e2e8f0;">${V.escapeHtml(rec.noiseLevel)}</span> · Flagged areas: <span class="mono" style="color:#e2e8f0;">${rec.flaggedAreas}</span>.
        </p>
      `;
    }

    detailPane.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;">
        <div>
          <h2 style="font-size:18px;font-weight:700;color:#ffffff;">${V.escapeHtml(rec.documentName)}</h2>
          <p class="mono tabular-nums" style="margin-top:4px;font-size:12px;color:#94a3b8;">
            Report ID: ${V.escapeHtml(rec.id)} · ${V.escapeHtml(V.formatTimestamp(rec.daysAgo, rec.timeOfDay))} · ${V.escapeHtml(rec.durationSec)}
          </p>
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          ${V.riskBadgeHtml(rec.riskLevel, `${rec.riskLevel} Risk`)}
          <button type="button" id="downloadReportBtn" class="btn-primary">↓ Download PDF Report</button>
        </div>
      </div>

      <div class="report-tabs">
        ${[
          { id: 'summary', label: 'Summary' },
          { id: 'extracted', label: 'Extracted Data' },
          { id: 'forensic', label: 'Forensic Details' },
          { id: 'visual', label: 'Visual Analysis' },
        ]
          .map(
            (t) => `<button type="button" class="report-tab-btn ${activeTab === t.id ? 'active' : ''}" data-tab="${t.id}">${t.label}</button>`,
          )
          .join('')}
      </div>

      ${tabBody}
    `;

    document.getElementById('downloadReportBtn').addEventListener('click', () => V.downloadReportFile(rec));
    detailPane.querySelectorAll('.report-tab-btn').forEach((btn) => {
      btn.addEventListener('click', function () {
        activeTab = btn.getAttribute('data-tab');
        renderDetailPane(rec);
      });
    });
  }

  document.addEventListener('DOMContentLoaded', initReports);
})();
