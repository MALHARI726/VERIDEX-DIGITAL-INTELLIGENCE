(function () {
  let demoCases = [];
  let selectedInput = null; // { kind: 'demo', record } | { kind: 'upload', file, previewUrl }
  let activeRecord = null;
  let visualMode = 'original';

  async function initForensic() {
    try {
      const resp = await fetch('/api/forensic/demos');
      const data = await resp.json();
      demoCases = data.demos || [];
    } catch (err) {
      console.error('Failed to load forensic demo cases:', err);
      demoCases = [];
    }

    bindActions();
    renderDemoStrip();

    // Check if opened directly from KYC's "Check Forensic Analysis" button
    const params = new URLSearchParams(window.location.search);
    const pendingRaw = sessionStorage.getItem('veridex_pending_forensic');
    if (params.get('run') === '1' && pendingRaw) {
      sessionStorage.removeItem('veridex_pending_forensic');
      try {
        const pending = JSON.parse(pendingRaw);
        if (pending.kind === 'report' && pending.report) {
          activeRecord = pending.report;
          openAnalysisResultView();
          return;
        }
        if (pending.kind === 'demo') {
          let match = demoCases.find((d) => d.documentName === pending.fileName);
          if (!match) {
            try {
              const allReports = await window.VERIDEX.fetchReports();
              match = allReports.find((d) => d.documentName === pending.fileName);
            } catch (fetchErr) {
              console.error('Failed to search all reports for KYC demo:', fetchErr);
            }
          }
          if (!match) {
            match =
              demoCases.find((d) =>
                pending.fileName.includes('tampered')
                  ? d.riskLevel === 'High'
                  : pending.fileName.includes('edited')
                    ? d.riskLevel === 'Medium'
                    : d.riskLevel === 'Low',
              ) || demoCases[0];
          }
          if (match) {
            const kyc = pending.kycData || {};
            const merged = Object.assign({}, match, {
              documentName: kyc.fileName || match.documentName,
              subjectName: kyc.subjectName || match.subjectName,
              dob: kyc.dob || match.dob,
              gender: kyc.gender || match.gender,
              address: kyc.address || match.address,
              documentType: kyc.documentType || match.documentType,
              documentNumber: kyc.documentNumber || match.documentNumber,
              issuingAuthority: kyc.issuingAuthority || match.issuingAuthority,
              riskLevel: kyc.riskLevel || match.riskLevel,
              riskScore: kyc.riskScore != null ? kyc.riskScore : match.riskScore,
              status: kyc.status || match.status,
              clarityPct: kyc.clarityPct || match.clarityPct,
              templateKind: kyc.templateKind || match.templateKind,
              tampered: kyc.tampered != null ? kyc.tampered : match.tampered,
              glareWarning: kyc.glareWarning != null ? kyc.glareWarning : match.glareWarning,
              summary: kyc.summary || match.summary,
            });
            selectedInput = { kind: 'demo', record: merged };
            activeRecord = merged;
            openAnalysisResultView();
            return;
          }
        }
      } catch (e) {
        console.error('Failed to parse pending forensic state:', e);
      }
    }

    // Default initial state: Add Document first page with demo options below
    showAddDocumentStage();
  }

  function bindActions() {
    const V = window.VERIDEX;
    const dropzone = document.getElementById('forensicDropzone');
    const fileInput = document.getElementById('forensicFileInput');
    const clearBtn = document.getElementById('forensicClearBtn');
    const runBtn = document.getElementById('forensicRunBtn');
    const backBtn = document.getElementById('forensicBackToAddBtn');
    const downloadBtn = document.getElementById('forensicDownloadBtn');

    dropzone.addEventListener('click', () => fileInput.click());
    dropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileInput.click();
      }
    });

    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dragging');
    });

    dropzone.addEventListener('dragleave', () => {
      dropzone.classList.remove('dragging');
    });

    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragging');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) handlePickedFile(file);
    });

    fileInput.addEventListener('change', () => {
      const file = fileInput.files && fileInput.files[0];
      if (file) handlePickedFile(file);
    });

    clearBtn.addEventListener('click', () => {
      selectedInput = null;
      if (fileInput) fileInput.value = '';
      renderDemoStrip();
      updateAddBoxPreview();
    });

    runBtn.addEventListener('click', handleRunForensicAnalysis);
    backBtn.addEventListener('click', showAddDocumentStage);
    downloadBtn.addEventListener('click', () => {
      if (activeRecord) V.downloadReportFile(activeRecord);
    });

    document.getElementById('forensicModalBackdrop').addEventListener('click', function (e) {
      if (e.target === this) this.classList.add('hidden');
    });
  }

  function handlePickedFile(file) {
    const previewUrl = file.type && file.type.startsWith('image/') ? URL.createObjectURL(file) : null;
    selectedInput = { kind: 'upload', file, previewUrl };
    renderDemoStrip();
    updateAddBoxPreview();
  }

  function renderDemoStrip() {
    const V = window.VERIDEX;
    const strip = document.getElementById('forensicDemoStrip');
    strip.innerHTML = demoCases
      .map((demo) => {
        const isSelected =
          selectedInput && selectedInput.kind === 'demo' && selectedInput.record.id === demo.id;
        return `
          <button type="button" class="demo-case-btn ${isSelected ? 'active' : ''}" data-id="${V.escapeHtml(demo.id)}">
            <div style="min-width:0;">
              <p class="demo-case-name" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${V.escapeHtml(demo.documentName)}</p>
              <p class="demo-case-meta">${V.escapeHtml(demo.subjectName)} · ${V.escapeHtml(demo.documentType)}</p>
            </div>
            ${V.riskBadgeHtml(demo.riskLevel, `${demo.riskLevel} (${demo.riskScore})`)}
          </button>
        `;
      })
      .join('');

    strip.querySelectorAll('.demo-case-btn').forEach((btn) => {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-id');
        const found = demoCases.find((d) => d.id === id);
        if (found) {
          selectedInput = { kind: 'demo', record: found };
          renderDemoStrip();
          updateAddBoxPreview();
        }
      });
    });
  }

  function updateAddBoxPreview() {
    const V = window.VERIDEX;
    const emptyEl = document.getElementById('forensicEmptyPrompt');
    const loadedEl = document.getElementById('forensicLoadedPreview');
    const thumbEl = document.getElementById('forensicPreviewThumb');
    const tagEl = document.getElementById('forensicPreviewTag');
    const nameEl = document.getElementById('forensicPreviewName');
    const metaEl = document.getElementById('forensicPreviewMeta');
    const hintEl = document.getElementById('forensicStatusHint');
    const clearBtn = document.getElementById('forensicClearBtn');
    const runBtn = document.getElementById('forensicRunBtn');

    if (!selectedInput) {
      emptyEl.classList.remove('hidden');
      loadedEl.classList.add('hidden');
      clearBtn.classList.add('hidden');
      runBtn.disabled = true;
      hintEl.textContent = 'Add a document or select one of the 3 demo options below';
      return;
    }

    emptyEl.classList.add('hidden');
    loadedEl.classList.remove('hidden');
    clearBtn.classList.remove('hidden');
    runBtn.disabled = false;

    if (selectedInput.kind === 'demo') {
      const r = selectedInput.record;
      tagEl.textContent = 'Demo Specimen Selected';
      nameEl.textContent = r.documentName;
      metaEl.textContent = `${r.subjectName} · ${r.documentType} · ${r.dimensions}`;
      hintEl.textContent = `Ready: ${r.documentName}`;
      thumbEl.innerHTML = V.renderSpecimenHtml(r, 'original');
    } else {
      const f = selectedInput.file;
      tagEl.textContent = 'Document Ready for Analysis';
      nameEl.textContent = f.name;
      metaEl.textContent = `${(f.size / 1024).toFixed(1)} KB · ${f.type || 'Image/PDF'}`;
      hintEl.textContent = `Ready: ${f.name}`;
      thumbEl.innerHTML = selectedInput.previewUrl
        ? `<img src="${V.escapeHtml(selectedInput.previewUrl)}" alt="${V.escapeHtml(f.name)}" />`
        : '<div style="display:flex;align-items:center;justify-content:center;height:100%;font-size:11px;color:#94a3b8;">PDF / File</div>';
    }
  }

  async function handleRunForensicAnalysis() {
    if (!selectedInput) return;
    const runBtn = document.getElementById('forensicRunBtn');
    runBtn.disabled = true;
    runBtn.textContent = 'Analyzing…';

    if (selectedInput.kind === 'demo') {
      await new Promise((r) => setTimeout(r, 260));
      activeRecord = selectedInput.record;
    } else {
      const formData = new FormData();
      formData.append('document', selectedInput.file);
      const resp = await fetch('/api/forensic/analyze', { method: 'POST', body: formData });
      const analyzed = await resp.json();
      analyzed.customImageUrl = selectedInput.previewUrl;
      activeRecord = analyzed;
    }

    runBtn.textContent = 'Check Forensic Analysis';
    openAnalysisResultView();
  }

  function showAddDocumentStage() {
    document.getElementById('forensicQuadGrid').classList.add('hidden');
    document.getElementById('forensicResultActions').classList.add('hidden');
    document.getElementById('forensicAddStage').classList.remove('hidden');
    updateAddBoxPreview();
  }

  function openAnalysisResultView() {
    visualMode = 'original';
    document.getElementById('forensicAddStage').classList.add('hidden');
    document.getElementById('forensicResultActions').classList.remove('hidden');
    document.getElementById('forensicQuadGrid').classList.remove('hidden');
    renderForensicQuads();
  }

  function renderForensicQuads() {
    const V = window.VERIDEX;
    const r = activeRecord;
    const grid = document.getElementById('forensicQuadGrid');

    const radius = 32;
    const c = 2 * Math.PI * radius;
    const arc = (Math.min(100, Math.max(0, r.riskScore)) / 100) * c;
    const ringColor =
      r.riskLevel === 'High' ? '#ef4444' : r.riskLevel === 'Medium' ? '#f59e0b' : '#10b981';
    const verdict =
      r.riskLevel === 'High'
        ? 'High Risk Detected'
        : r.riskLevel === 'Medium'
          ? 'Needs Closer Look'
          : 'Looks Authentic';

    const warningsHtml =
      r.warnings && r.warnings.length
        ? r.warnings
            .map(
              (w) =>
                `<li style="margin-bottom:6px;">• <strong style="color:#ffffff;">[${V.escapeHtml(w.level)}] ${V.escapeHtml(w.title)}:</strong> ${V.escapeHtml(w.detail)}</li>`,
            )
            .join('')
        : '<li style="color:#34d399;">No editing software tags or tamper warnings detected.</li>';

    grid.innerHTML = `
      <!-- 1. Risk Assessment -->
      <div class="vx-card">
        <div class="card-header-row">
          <span class="card-title"><span class="icon">🛡</span> Risk Assessment</span>
          ${V.riskBadgeHtml(r.riskLevel, `${r.riskLevel} Risk`)}
        </div>

        <div style="display:flex;align-items:center;gap:18px;">
          <div class="ring-wrap">
            <svg viewBox="0 0 80 80" style="width:100%;height:100%;transform:rotate(-90deg);">
              <circle cx="40" cy="40" r="32" fill="none" stroke="rgba(30,41,59,0.8)" stroke-width="6"></circle>
              <circle cx="40" cy="40" r="32" fill="none" stroke="${ringColor}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${arc} ${c}"></circle>
            </svg>
            <div class="ring-center">
              <span class="tabular-nums" style="font-size:18px;font-weight:700;color:#fff;">${r.riskScore}</span>
              <span style="font-size:10px;color:#94a3b8;">Risk Pts</span>
            </div>
          </div>
          <div>
            <p style="font-size:14px;font-weight:600;color:#ffffff;">${verdict}</p>
            <p style="margin-top:4px;font-size:12px;color:#94a3b8;">${V.escapeHtml(r.summary)}</p>
          </div>
        </div>

        <div class="kv-list">
          <div class="kv-row"><span class="kv-key">File Checked</span><span class="kv-val mono">${V.escapeHtml(r.documentName)}</span></div>
          <div class="kv-row"><span class="kv-key">Report ID</span><span class="kv-val mono">${V.escapeHtml(r.id)} · ${V.escapeHtml(r.durationSec)}</span></div>
        </div>

        <div style="margin-top:14px;">
          <p style="font-size:12px;font-weight:600;color:#19d3ff;margin-bottom:4px;">
            What Is Wrong &amp; Different (Why ${V.escapeHtml(r.riskLevel)} Risk)
          </p>
          <ul class="reason-list">
            ${V.buildRiskReasons(r)
              .map(
                (pt) => `
              <li class="reason-item">
                <span class="reason-dot ${r.riskLevel === 'High' ? 'high' : r.riskLevel === 'Medium' ? 'medium' : 'low'}"></span>
                <span>${V.escapeHtml(pt)}</span>
              </li>
            `,
              )
              .join('')}
          </ul>
        </div>

        <div class="vx-subbox" style="margin-top:14px;font-size:12px;color:#cbd5e1;">
          <strong style="color:#ffffff;">Next Step:</strong> ${V.escapeHtml(r.nextStep)}
        </div>
      </div>

      <!-- 2. Document Details & OCR -->
      <div class="vx-card">
        <div class="card-header-row">
          <span class="card-title"><span class="icon">📄</span> Document Details &amp; OCR</span>
          <span class="risk-badge risk-low mono">Clarity: ${V.escapeHtml(r.clarityPct)}</span>
        </div>

        <div class="ocr-split">
          <div style="aspect-ratio:16/10;border-radius:8px;border:1px solid #1d3a63;background:#040d1d;padding:4px;">
            ${V.renderSpecimenHtml(r, 'original')}
          </div>
          <div class="kv-list" style="margin-top:0;">
            <div class="kv-row"><span class="kv-key">Document Type</span><span class="kv-val">${V.escapeHtml(r.documentType)}</span></div>
            <div class="kv-row"><span class="kv-key">Name</span><span class="kv-val">${V.escapeHtml(r.subjectName)}</span></div>
            <div class="kv-row"><span class="kv-key">Date of Birth</span><span class="kv-val mono">${V.escapeHtml(r.dob)}</span></div>
            <div class="kv-row"><span class="kv-key">Gender</span><span class="kv-val">${V.escapeHtml(r.gender)}</span></div>
            <div class="kv-row"><span class="kv-key">ID Number</span><span class="kv-val mono">${V.escapeHtml(r.documentNumber)}</span></div>
            <div class="kv-row"><span class="kv-key">Address</span><span class="kv-val">${V.escapeHtml(r.address)}</span></div>
          </div>
        </div>

        <div class="vx-subbox" style="margin-top:14px;display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:12px;">
          <span style="color:#94a3b8;">Text read by computer — always confirm with the real ID.</span>
          <button type="button" id="openRawTextBtn" class="btn-secondary" style="padding:5px 10px;">Raw Text →</button>
        </div>
      </div>

      <!-- 3. Photo & Visual Editing Analysis -->
      <div class="vx-card">
        <div class="card-header-row">
          <span class="card-title"><span class="icon">🖼</span> Photo &amp; Visual Editing Analysis</span>
          <button type="button" id="openFullVisualBtn" class="btn-primary">View Full Analysis →</button>
        </div>

        <div class="visual-thumbs">
          ${[
            { mode: 'original', label: 'Original' },
            { mode: 'areas', label: 'Areas Checked' },
            { mode: 'heatmap', label: 'Edit Heatmap' },
            { mode: 'contrast', label: 'Contrast View' },
          ]
            .map(
              (v) => `
              <button type="button" class="visual-thumb-btn ${visualMode === v.mode ? 'active' : ''}" data-mode="${v.mode}">
                <div class="visual-thumb-frame">${V.renderSpecimenHtml(r, v.mode)}</div>
                <div class="visual-thumb-label">${v.label}</div>
              </button>
            `,
            )
            .join('')}
        </div>

        <div style="margin-top:14px;">
          <p style="font-size:12px;font-weight:600;color:#19d3ff;margin-bottom:4px;">
            Visual &amp; Photo Check Summary (2 Key Points)
          </p>
          <ul class="reason-list">
            ${V.buildVisualPoints(r)
              .map(
                (pt) => `
              <li class="reason-item">
                <span class="reason-dot ${r.riskLevel === 'High' ? 'high' : r.riskLevel === 'Medium' ? 'medium' : 'low'}"></span>
                <span>${V.escapeHtml(pt)}</span>
              </li>
            `,
              )
              .join('')}
          </ul>
        </div>

        <div class="vx-subbox" style="margin-top:12px;font-size:12px;color:#cbd5e1;">
          <strong style="color:#ffffff;">Face Check:</strong> 1 face photo found · Sharpness <span class="mono">${V.escapeHtml(r.sharpness)}</span> · Noise <span class="mono">${V.escapeHtml(r.noiseLevel)}</span> · Flagged zones: <span class="mono">${r.flaggedAreas}</span>.
        </div>
      </div>

      <!-- 4. Forensic Findings & Metadata -->
      <div class="vx-card">
        <div class="card-header-row">
          <span class="card-title"><span class="icon">◫</span> Forensic Findings &amp; Metadata</span>
          <span class="risk-badge risk-medium mono">${V.escapeHtml(r.fileFormat)}</span>
        </div>

        <p style="font-size:12px;font-weight:600;color:#19d3ff;margin-bottom:6px;">Easy Visual Signal Chart</p>
        ${V.buildMetadataChartsHtml(r)}

        <div class="kv-list">
          <div class="kv-row"><span class="kv-key">Picture Size &amp; Weight</span><span class="kv-val mono">${V.escapeHtml(r.dimensions)} · ${V.escapeHtml(r.fileSizeLabel)}</span></div>
          <div class="kv-row"><span class="kv-key">Saved Dates in File</span><span class="kv-val mono">${V.escapeHtml(r.exifModified)}</span></div>
          <div class="kv-row"><span class="kv-key">Camera or App Used</span><span class="kv-val">${V.escapeHtml(r.appDevice)}</span></div>
        </div>

        <p style="font-size:12px;font-weight:600;color:#19d3ff;margin:14px 0 6px;">Key Warnings</p>
        <ul style="list-style:none;padding:0;margin:0;font-size:12px;color:#cbd5e1;">
          ${warningsHtml}
        </ul>

        <div class="pipeline-grid">
          ${(r.checks || [])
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
      </div>
    `;

    document.getElementById('openRawTextBtn').addEventListener('click', openRawTextModal);
    document.getElementById('openFullVisualBtn').addEventListener('click', () => openVisualModal(visualMode));
    grid.querySelectorAll('.visual-thumb-btn').forEach((btn) => {
      btn.addEventListener('click', function () {
        visualMode = btn.getAttribute('data-mode') || 'original';
        openVisualModal(visualMode);
      });
    });
  }

  function openRawTextModal() {
    const V = window.VERIDEX;
    const backdrop = document.getElementById('forensicModalBackdrop');
    const content = document.getElementById('forensicModalContent');
    content.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #162d4e;padding-bottom:12px;">
        <h3 style="font-size:14px;font-weight:600;color:#ffffff;">Raw OCR Extraction</h3>
        <button type="button" id="closeModalBtn" class="btn-secondary" style="padding:4px 10px;">Close</button>
      </div>
      <pre class="mono" style="margin-top:14px;background:#040d1d;border:1px solid #162d4e;border-radius:8px;padding:14px;font-size:12px;color:#e2e8f0;white-space:pre-wrap;">${V.escapeHtml(activeRecord.rawText)}</pre>
    `;
    backdrop.classList.remove('hidden');
    document.getElementById('closeModalBtn').addEventListener('click', () => backdrop.classList.add('hidden'));
  }

  function openVisualModal(mode) {
    const V = window.VERIDEX;
    visualMode = mode;
    const backdrop = document.getElementById('forensicModalBackdrop');
    const content = document.getElementById('forensicModalContent');
    content.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;border-bottom:1px solid #162d4e;padding-bottom:12px;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${['original', 'areas', 'heatmap', 'contrast']
            .map(
              (m) => `
              <button type="button" class="${m === visualMode ? 'btn-primary' : 'btn-secondary'}" data-modal-mode="${m}">
                ${m === 'original' ? 'Original' : m === 'areas' ? 'Areas Checked' : m === 'heatmap' ? 'Edit Heatmap' : 'Contrast View'}
              </button>
            `,
            )
            .join('')}
        </div>
        <button type="button" id="closeModalBtn" class="btn-secondary" style="padding:4px 10px;">Close</button>
      </div>
      <div style="margin-top:14px;aspect-ratio:16/10;border-radius:8px;border:1px solid #1d3a63;background:#040d1d;padding:8px;">
        ${V.renderSpecimenHtml(activeRecord, visualMode)}
      </div>
    `;
    backdrop.classList.remove('hidden');
    document.getElementById('closeModalBtn').addEventListener('click', () => backdrop.classList.add('hidden'));
    content.querySelectorAll('[data-modal-mode]').forEach((btn) => {
      btn.addEventListener('click', () => openVisualModal(btn.getAttribute('data-modal-mode')));
    });
  }

  document.addEventListener('DOMContentLoaded', initForensic);
})();
