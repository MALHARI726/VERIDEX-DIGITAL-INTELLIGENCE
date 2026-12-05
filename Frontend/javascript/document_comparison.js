(function () {
  let demoPairs = [];
  let demoDocs = [];
  let slot1 = null; // { kind: 'demo', fileName, imageUrl } | { kind: 'upload', file, previewUrl }
  let slot2 = null;
  let activeComparison = null;

  async function initComparisonPage() {
    try {
      const resp = await fetch('/api/comparison/demos');
      const data = await resp.json();
      demoPairs = data.pairs || [];
      demoDocs = data.documents || [];
    } catch (err) {
      console.error('Failed to load comparison demos:', err);
    }

    populateSelects();
    renderDemoPairs();
    bindSlotControls(1);
    bindSlotControls(2);

    document.getElementById('cmpRunBtn').addEventListener('click', runComparison);
    document.getElementById('cmpResetBtn').addEventListener('click', resetComparison);
    document.getElementById('cmpDownloadBtn').addEventListener('click', () => {
      if (activeComparison && activeComparison.id) {
        window.location.href = `/api/comparison/${encodeURIComponent(activeComparison.id)}/download`;
      }
    });
  }

  function populateSelects() {
    const V = window.VERIDEX;
    [1, 2].forEach((idx) => {
      const sel = document.getElementById(`cmpDoc${idx}DemoSelect`);
      sel.innerHTML =
        '<option value="">Choose demo card…</option>' +
        demoDocs
          .map((d) => `<option value="${V.escapeHtml(d.fileName)}">${V.escapeHtml(d.fileName)}</option>`)
          .join('');

      sel.addEventListener('change', () => {
        const val = sel.value;
        if (!val) return;
        const found = demoDocs.find((d) => d.fileName === val);
        if (found) {
          setSlot(idx, { kind: 'demo', fileName: found.fileName, imageUrl: found.imageUrl });
        }
      });
    });
  }

  function renderDemoPairs() {
    const V = window.VERIDEX;
    const grid = document.getElementById('cmpDemoPairsGrid');
    grid.innerHTML = demoPairs
      .map(
        (pair) => `
        <button type="button" class="demo-case-btn" data-pair-id="${V.escapeHtml(pair.id)}">
          <div style="min-width:0;">
            ${V.riskBadgeHtml(pair.riskLevel || 'Medium', pair.badge)}
            <p class="demo-case-name" style="margin-top:8px;">${V.escapeHtml(pair.title)}</p>
            <p class="demo-case-meta">${V.escapeHtml(pair.subtitle)}</p>
          </div>
        </button>
      `,
      )
      .join('');

    grid.querySelectorAll('.demo-case-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pair = demoPairs.find((p) => p.id === btn.getAttribute('data-pair-id'));
        if (!pair) return;
        setSlot(1, { kind: 'demo', fileName: pair.doc1File, imageUrl: pair.doc1Url });
        setSlot(2, { kind: 'demo', fileName: pair.doc2File, imageUrl: pair.doc2Url });
        document.getElementById('cmpDoc1DemoSelect').value = pair.doc1File;
        document.getElementById('cmpDoc2DemoSelect').value = pair.doc2File;
        runComparison();
      });
    });
  }

  function bindSlotControls(idx) {
    const drop = document.getElementById(`cmpDrop${idx}`);
    const input = document.getElementById(`cmpFile${idx}`);

    drop.addEventListener('click', () => input.click());
    drop.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        input.click();
      }
    });
    drop.addEventListener('dragover', (e) => {
      e.preventDefault();
      drop.classList.add('dragging');
    });
    drop.addEventListener('dragleave', () => drop.classList.remove('dragging'));
    drop.addEventListener('drop', (e) => {
      e.preventDefault();
      drop.classList.remove('dragging');
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) handleFile(idx, f);
    });
    input.addEventListener('change', () => {
      const f = input.files && input.files[0];
      if (f) handleFile(idx, f);
    });
  }

  function handleFile(idx, file) {
    const previewUrl = file.type && file.type.startsWith('image/') ? URL.createObjectURL(file) : null;
    document.getElementById(`cmpDoc${idx}DemoSelect`).value = '';
    setSlot(idx, { kind: 'upload', file, previewUrl });
  }

  function setSlot(idx, val) {
    const V = window.VERIDEX;
    if (idx === 1) slot1 = val;
    else slot2 = val;

    const prompt = document.getElementById(`cmpPrompt${idx}`);
    const row = document.getElementById(`cmpPreviewRow${idx}`);
    const thumb = document.getElementById(`cmpThumb${idx}`);
    const nameEl = document.getElementById(`cmpName${idx}`);

    if (!val) {
      prompt.classList.remove('hidden');
      row.classList.add('hidden');
    } else {
      prompt.classList.add('hidden');
      row.classList.remove('hidden');
      const displayName = val.kind === 'demo' ? val.fileName : val.file.name;
      const src = (val.kind === 'demo' ? val.imageUrl : val.previewUrl) || '';
      nameEl.textContent = displayName;
      thumb.innerHTML = src
        ? `<img src="${V.escapeHtml(String(src).replace(/^\//, ''))}" alt="${V.escapeHtml(displayName)}" />`
        : '<div style="font-size:11px;color:#94a3b8;">Image</div>';
    }

    document.getElementById('cmpRunBtn').disabled = !(slot1 && slot2);
  }

  async function runComparison() {
    if (!slot1 || !slot2) return;
    const loading = document.getElementById('cmpLoadingBar');
    const runBtn = document.getElementById('cmpRunBtn');
    loading.classList.remove('hidden');
    runBtn.disabled = true;

    try {
      const formData = new FormData();
      if (slot1.kind === 'demo') formData.append('doc1_demo', slot1.fileName);
      else formData.append('doc1', slot1.file);

      if (slot2.kind === 'demo') formData.append('doc2_demo', slot2.fileName);
      else formData.append('doc2', slot2.file);

      const resp = await fetch('/api/comparison/compare', { method: 'POST', body: formData });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Comparison failed');

      if (slot1.kind === 'upload' && slot1.previewUrl) data.doc1.imageUrl = slot1.previewUrl;
      if (slot2.kind === 'upload' && slot2.previewUrl) data.doc2.imageUrl = slot2.previewUrl;

      activeComparison = data;
      document.getElementById('cmpSetupStage').classList.add('hidden');
      document.getElementById('cmpTopActions').classList.remove('hidden');
      document.getElementById('cmpResultStage').classList.remove('hidden');
      renderComparisonResults();
    } catch (err) {
      document.getElementById('cmpResultStage').classList.remove('hidden');
      document.getElementById('cmpResultStage').innerHTML = `
        <div class="vx-card">
          <div class="notice-box" style="border-color:#ef4444;color:#fecaca;">
            <strong>Comparison Error:</strong> ${window.VERIDEX.escapeHtml(err.message)}
          </div>
        </div>
      `;
    } finally {
      loading.classList.add('hidden');
      runBtn.disabled = false;
    }
  }

  function renderComparisonResults() {
    if (!activeComparison) return;
    const V = window.VERIDEX;
    const r = activeComparison;
    const stage = document.getElementById('cmpResultStage');

    const portrait = r.portrait || {};
    const pPct = portrait.similarity_pct != null ? `${portrait.similarity_pct}%` : 'N/A';
    const overall = Number(r.overall_score || 0);
    const radius = 32;
    const c = 2 * Math.PI * radius;
    const arc = (Math.min(100, Math.max(0, overall)) / 100) * c;
    const statusCls =
      r.status_label === 'Consistent Pair'
        ? 'risk-low'
        : r.status_label === 'Moderate Differences'
          ? 'risk-medium'
          : 'risk-high';
    const faceCls = portrait.flag_replacement ? 'risk-high' : portrait.supported ? 'risk-low' : 'risk-medium';

    const d1Img = String(r.doc1.imageUrl || '').replace(/^\//, '');
    const d2Img = String(r.doc2.imageUrl || '').replace(/^\//, '');
    const f1Img = String(portrait.face1_url || '').replace(/^\//, '');
    const f2Img = String(portrait.face2_url || '').replace(/^\//, '');

    stage.innerHTML = `
      <!-- Side-by-Side Document Previews -->
      <div class="compare-pair-grid">
        <div class="vx-card">
          <div class="card-header-row" style="margin-bottom:12px;">
            <span class="card-title">Document 1 — ${V.escapeHtml(r.doc1.name)}</span>
            <span class="mono" style="font-size:11px;color:#94a3b8;">${V.escapeHtml(r.doc1.format)} · ${V.escapeHtml(r.doc1.dimensions)}</span>
          </div>
          <div class="doc-preview-frame">
            <img src="${V.escapeHtml(d1Img)}" alt="${V.escapeHtml(r.doc1.name)}" />
          </div>
        </div>

        <div class="vx-card">
          <div class="card-header-row" style="margin-bottom:12px;">
            <span class="card-title">Document 2 — ${V.escapeHtml(r.doc2.name)}</span>
            <span class="mono" style="font-size:11px;color:#94a3b8;">${V.escapeHtml(r.doc2.format)} · ${V.escapeHtml(r.doc2.dimensions)}</span>
          </div>
          <div class="doc-preview-frame">
            <img src="${V.escapeHtml(d2Img)}" alt="${V.escapeHtml(r.doc2.name)}" />
          </div>
        </div>
      </div>

      <!-- Summary & Key Differences -->
      <div class="compare-pair-grid">
        <div class="vx-card">
          <div class="card-header-row" style="margin-bottom:16px;">
            <span class="card-title">Comparison Summary &amp; Similarity Score</span>
            <span class="risk-badge ${statusCls}">${V.escapeHtml(r.status_label)}</span>
          </div>

          <div style="display:flex;align-items:center;gap:24px;">
            <div class="ring-wrap" style="width:94px;height:94px;">
              <svg viewBox="0 0 80 80" style="width:100%;height:100%;transform:rotate(-90deg);">
                <circle cx="40" cy="40" r="32" fill="none" stroke="rgba(30,41,59,0.8)" stroke-width="6"></circle>
                <circle cx="40" cy="40" r="32" fill="none" stroke="#19d3ff" stroke-width="6" stroke-linecap="round" stroke-dasharray="${arc} ${c}"></circle>
              </svg>
              <div class="ring-center">
                <span class="tabular-nums" style="font-size:20px;font-weight:700;color:#ffffff;">${overall}%</span>
                <span style="font-size:10px;color:#94a3b8;">Overall</span>
              </div>
            </div>

            <div style="flex:1;display:flex;flex-direction:column;gap:12px;">
              <div style="display:flex;justify-content:space-between;font-size:12px;">
                <span style="color:#94a3b8;">Text Match</span>
                <span class="mono" style="font-weight:700;color:#ffffff;">${V.escapeHtml(r.text_match_pct)}%</span>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:12px;">
                <span style="color:#94a3b8;">Visual Match</span>
                <span class="mono" style="font-weight:700;color:#ffffff;">${V.escapeHtml(r.visual_match_pct)}%</span>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:12px;">
                <span style="color:#94a3b8;">Portrait Match</span>
                <span class="mono" style="font-weight:700;color:${portrait.flag_replacement ? '#f87171' : '#ffffff'};">${V.escapeHtml(pPct)}</span>
              </div>
            </div>
          </div>
        </div>

        <div class="vx-card">
          <div class="card-header-row" style="margin-bottom:14px;">
            <span class="card-title">Key Differences &amp; Findings</span>
            <span class="risk-badge ${faceCls}">${V.escapeHtml(portrait.status || 'Portrait Screened')}</span>
          </div>
          <ul class="reason-list" style="margin-top:0;">
            ${(r.findings || [])
              .map(
                (f) => `
              <li class="reason-item">
                <span class="reason-dot ${portrait.flag_replacement ? 'high' : 'medium'}"></span>
                <span>${V.escapeHtml(f)}</span>
              </li>
            `,
              )
              .join('')}
          </ul>
        </div>
      </div>

      <!-- Extracted Field Comparison + Portrait Face Crops -->
      <div class="compare-pair-grid">
        <div class="vx-card">
          <div class="card-header-row" style="margin-bottom:10px;">
            <span class="card-title">Extracted Field Comparison</span>
          </div>
          <div class="vx-table-wrap">
            <table class="vx-table">
              <thead>
                <tr>
                  <th>Field</th>
                  <th>Document 1</th>
                  <th>Document 2</th>
                  <th style="text-align:right;">Status</th>
                </tr>
              </thead>
              <tbody>
                ${(r.field_rows || [])
                  .map((row) => {
                    const cls =
                      row.status === 'Match'
                        ? 'risk-low'
                        : row.status === 'Mismatch'
                          ? 'risk-high'
                          : 'risk-medium';
                    return `
                      <tr>
                        <td style="font-weight:600;">${V.escapeHtml(row.field)}</td>
                        <td style="white-space:normal;">${V.escapeHtml(row.doc1)}</td>
                        <td style="white-space:normal;">${V.escapeHtml(row.doc2)}</td>
                        <td style="text-align:right;"><span class="risk-badge ${cls}">${V.escapeHtml(row.status)}</span></td>
                      </tr>
                    `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="vx-card">
          <div class="card-header-row" style="margin-bottom:14px;">
            <span class="card-title">Portrait Crops</span>
          </div>
          <div class="portrait-pair-grid">
            <div class="portrait-box">
              ${
                f1Img
                  ? `<img src="${V.escapeHtml(f1Img)}" alt="Doc 1 Face" />`
                  : '<div style="width:118px;height:144px;display:flex;align-items:center;justify-content:center;font-size:11px;color:#94a3b8;border:1px dashed #1d3a63;border-radius:8px;">No portrait</div>'
              }
              <span style="font-size:11px;color:#94a3b8;">Doc 1 Face</span>
            </div>
            <div class="portrait-box">
              ${
                f2Img
                  ? `<img src="${V.escapeHtml(f2Img)}" alt="Doc 2 Face" />`
                  : '<div style="width:118px;height:144px;display:flex;align-items:center;justify-content:center;font-size:11px;color:#94a3b8;border:1px dashed #1d3a63;border-radius:8px;">No portrait</div>'
              }
              <span style="font-size:11px;color:#94a3b8;">Doc 2 Face</span>
            </div>
          </div>

          <div class="notice-box" style="margin-top:14px;">
            <strong>Portrait Similarity Limitation:</strong> ${V.escapeHtml(portrait.disclaimer || 'Portrait similarity is a visual resemblance indicator only. It is NOT biometric proof of identity and must never be used alone to reject a person.')}
          </div>
        </div>
      </div>
    `;
  }

  function resetComparison() {
    activeComparison = null;
    document.getElementById('cmpResultStage').classList.add('hidden');
    document.getElementById('cmpTopActions').classList.add('hidden');
    document.getElementById('cmpSetupStage').classList.remove('hidden');
  }

  document.addEventListener('DOMContentLoaded', initComparisonPage);
})();
