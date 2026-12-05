(function () {
  let demoCases = [];
  let selectedInput = null; // { kind: 'demo', demo } | { kind: 'upload', file, previewUrl }
  let lastValidatedResult = null;
  let savedReportFlag = false;

  async function initKyc() {
    try {
      const resp = await fetch('/api/kyc/demos');
      const data = await resp.json();
      demoCases = data.demos || [];
    } catch (err) {
      console.error('Failed to load KYC demos:', err);
      demoCases = [];
    }

    renderDemoButtons();
    bindUploadControls();
  }

  function renderDemoButtons() {
    const V = window.VERIDEX;
    const grid = document.getElementById('kycDemoGrid');
    const labelEl = document.getElementById('kycSelectedFileLabel');
    if (labelEl) {
      labelEl.textContent = selectedInput
        ? selectedInput.kind === 'demo'
          ? selectedInput.demo.fileName
          : selectedInput.file.name
        : 'None selected';
    }

    grid.innerHTML = demoCases
      .map((demo) => {
        const active = selectedInput && selectedInput.kind === 'demo' && selectedInput.demo.id === demo.id;
        return `
          <button type="button" class="kyc-demo-tile ${active ? 'active' : ''}" data-demo-id="${V.escapeHtml(demo.id)}">
            <img src="${V.escapeHtml(String(demo.imageUrl || '').replace(/^\//, ''))}" alt="${V.escapeHtml(demo.title)}" class="kyc-demo-thumb" />
            <div style="min-width:0;flex:1;">
              <p class="demo-case-name" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${V.escapeHtml(demo.title)}</p>
              <p class="demo-case-meta mono" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${V.escapeHtml(demo.fileName)}</p>
            </div>
            ${V.riskBadgeHtml(demo.riskLevel, demo.riskLevel)}
          </button>
        `;
      })
      .join('');

    grid.querySelectorAll('.kyc-demo-tile').forEach((btn) => {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-demo-id');
        const found = demoCases.find((d) => d.id === id);
        if (found) {
          if (selectedInput && selectedInput.kind === 'upload' && selectedInput.previewUrl) {
            URL.revokeObjectURL(selectedInput.previewUrl);
          }
          const fileInput = document.getElementById('kycFileInput');
          if (fileInput) fileInput.value = '';
          selectedInput = { kind: 'demo', demo: found };
          lastValidatedResult = null;
          savedReportFlag = false;
          updateUploadBoxPreview();
          renderDemoButtons();
        }
      });
    });
  }

  function bindUploadControls() {
    const fileInput = document.getElementById('kycFileInput');
    const dropzone = document.getElementById('kycDropzone');
    const clearBtn = document.getElementById('kycClearBtn');
    const validateBtn = document.getElementById('kycValidateBtn');
    const forensicBtn = document.getElementById('kycForensicBtn');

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

    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragging'));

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

    clearBtn.addEventListener('click', resetFlow);
    validateBtn.addEventListener('click', runValidation);
    forensicBtn.addEventListener('click', goToForensicAnalysis);
  }

  function handlePickedFile(file) {
    if (selectedInput && selectedInput.kind === 'upload' && selectedInput.previewUrl) {
      URL.revokeObjectURL(selectedInput.previewUrl);
    }
    const isImage =
      (file.type && file.type.startsWith('image/')) ||
      /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name || '');
    const previewUrl = isImage ? URL.createObjectURL(file) : null;
    selectedInput = { kind: 'upload', file, previewUrl };
    lastValidatedResult = null;
    savedReportFlag = false;
    renderDemoButtons();
    updateUploadBoxPreview();
  }

  function updateUploadBoxPreview() {
    const V = window.VERIDEX;
    const emptyEl = document.getElementById('kycEmptyPrompt');
    const loadedEl = document.getElementById('kycLoadedPreview');
    const thumbEl = document.getElementById('kycPreviewThumb');
    const tagEl = document.getElementById('kycPreviewTag');
    const nameEl = document.getElementById('kycPreviewName');
    const metaEl = document.getElementById('kycPreviewMeta');
    const clearBtn = document.getElementById('kycClearBtn');
    const validateBtn = document.getElementById('kycValidateBtn');
    const forensicBtn = document.getElementById('kycForensicBtn');

    if (!selectedInput) {
      emptyEl.classList.remove('hidden');
      loadedEl.classList.add('hidden');
      clearBtn.classList.add('hidden');
      validateBtn.disabled = true;
      forensicBtn.disabled = true;
      return;
    }

    emptyEl.classList.add('hidden');
    loadedEl.classList.remove('hidden');
    clearBtn.classList.remove('hidden');
    validateBtn.disabled = false;
    forensicBtn.disabled = false;

    if (selectedInput.kind === 'demo') {
      const d = selectedInput.demo;
      tagEl.textContent = 'Demo Specimen Ready';
      nameEl.textContent = d.fileName;
      metaEl.textContent = `${d.documentType} · ${d.fileSizeLabel} · ${d.dimensions}`;
      thumbEl.innerHTML = V.renderSpecimenHtml(d, 'original');
    } else {
      const f = selectedInput.file;
      tagEl.textContent = 'Uploaded Document Ready';
      nameEl.textContent = f.name;
      metaEl.textContent = `${(f.size / 1024).toFixed(1)} KB · ${f.type || 'Document'}`;
      thumbEl.innerHTML = selectedInput.previewUrl
        ? `<img src="${V.escapeHtml(selectedInput.previewUrl)}" alt="${V.escapeHtml(f.name)}" />`
        : '<div style="display:flex;align-items:center;justify-content:center;height:100%;font-size:11px;color:#94a3b8;">PDF / File</div>';
    }
  }

  async function runValidation() {
    if (!selectedInput) return;
    const currentInput = selectedInput;
    const validateBtn = document.getElementById('kycValidateBtn');
    const panel = document.getElementById('kycResultPanel');
    validateBtn.disabled = true;
    validateBtn.textContent = 'Validating…';
    panel.innerHTML = `
      <div class="loading-banner">
        <div class="spinner"></div>
        <span>Running OCR extraction and KYC field validation…</span>
      </div>
    `;

    try {
      let resultData = null;
      if (currentInput.kind === 'demo') {
        const resp = await fetch('/api/kyc/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ demo_file: currentInput.demo.fileName }),
        });
        const apiRes = await resp.json();
        if (!resp.ok) {
          throw new Error(apiRes.error || 'Demo KYC validation failed');
        }
        if (apiRes.fileName !== currentInput.demo.fileName) {
          throw new Error(`Unexpected response file (${apiRes.fileName}) for ${currentInput.demo.fileName}`);
        }
        resultData = {
          ...apiRes,
          imageUrl: apiRes.imageUrl || currentInput.demo.imageUrl,
          customImageUrl: apiRes.imageUrl || currentInput.demo.imageUrl,
        };
      } else {
        const formData = new FormData();
        formData.append('document', currentInput.file);
        const resp = await fetch('/api/kyc/validate', { method: 'POST', body: formData });
        const apiRes = await resp.json();
        if (!resp.ok) {
          throw new Error(apiRes.error || 'Uploaded document validation failed');
        }
        const resolvedImg = currentInput.previewUrl || apiRes.imageUrl;
        resultData = {
          reportId: apiRes.reportId,
          fileName: apiRes.fileName || currentInput.file.name,
          imageUrl: resolvedImg,
          subjectName: apiRes.subjectName || currentInput.file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '),
          dob: apiRes.dob || 'Not detected',
          gender: apiRes.gender || 'Not detected',
          address: apiRes.address || 'Uploaded Document',
          documentType: apiRes.documentType || 'Identity Document',
          documentNumber: apiRes.documentNumber || 'Not detected',
          issuingAuthority: 'Uploaded Document',
          riskLevel: apiRes.riskLevel || 'Low',
          riskScore: apiRes.riskScore ?? 12,
          status: apiRes.status || 'Verified',
          clarityPct: apiRes.clarityPct || '88.0%',
          sha256: apiRes.sha256 || 'computed',
          rawText: apiRes.rawText || '',
          fieldChecks: apiRes.fieldChecks || [],
          customImageUrl: resolvedImg,
          templateKind: 'upload',
          tampered: Boolean(apiRes.tampered),
          glareWarning: Boolean(apiRes.glareWarning),
          appDevice: apiRes.appDevice || '',
          summary: `Uploaded file validated with ${apiRes.riskLevel} Risk (${apiRes.riskScore}/100).`,
        };
      }

      lastValidatedResult = resultData;
      renderValidationResult(resultData);
    } catch (err) {
      panel.innerHTML = `<div class="notice-box" style="border-color:#ef4444;color:#fecaca;">Validation failed: ${window.VERIDEX.escapeHtml(err.message)}</div>`;
    } finally {
      validateBtn.disabled = false;
      validateBtn.textContent = '✓ Validate';
    }
  }

  function renderValidationResult(res) {
    const V = window.VERIDEX;
    const panel = document.getElementById('kycResultPanel');
    const checks = res.fieldChecks || [
      { field: 'Name', status: res.subjectName && res.subjectName !== 'Not detected' ? 'Valid' : 'Missing' },
      { field: 'Dob', status: res.dob && res.dob !== 'Not detected' ? 'Valid' : 'Missing' },
      { field: 'Gender', status: res.gender && res.gender !== 'Not detected' ? 'Valid' : 'Missing' },
      { field: 'IdNumber', status: res.documentNumber && res.documentNumber !== 'Not detected' ? 'Valid' : 'Missing' },
      { field: 'Address', status: res.address && res.address !== 'Not detected' ? 'Present' : 'Missing' },
    ];

    panel.innerHTML = `
      <div class="card-header-row" style="margin-bottom:14px;">
        <span class="card-title">KYC Extraction &amp; Validation Results</span>
        ${V.riskBadgeHtml(res.riskLevel, res.status || `${res.riskLevel} Risk`)}
      </div>

      <div class="ocr-split" style="margin-top:0;align-items:start;">
        <div style="aspect-ratio:16/10;border-radius:8px;border:1px solid #1d3a63;background:#ffffff;padding:6px;overflow:hidden;">
          ${V.renderSpecimenHtml(res, 'original')}
        </div>
        <div class="kv-list" style="margin-top:0;">
          <div class="kv-row"><span class="kv-key">File Checked</span><span class="kv-val mono">${V.escapeHtml(res.fileName)}</span></div>
          <div class="kv-row"><span class="kv-key">Report ID</span><span class="kv-val mono">${V.escapeHtml(res.reportId || 'VRX-KYC')}</span></div>
          <div class="kv-row"><span class="kv-key">Document Type</span><span class="kv-val">${V.escapeHtml(res.documentType)}</span></div>
          <div class="kv-row"><span class="kv-key">OCR Clarity</span><span class="kv-val mono" style="color:#34d399;">${V.escapeHtml(res.clarityPct)}</span></div>
          <div class="kv-row"><span class="kv-key">Name</span><span class="kv-val">${V.escapeHtml(res.subjectName)}</span></div>
          <div class="kv-row"><span class="kv-key">Date of Birth</span><span class="kv-val mono">${V.escapeHtml(res.dob)}</span></div>
          <div class="kv-row"><span class="kv-key">Gender</span><span class="kv-val">${V.escapeHtml(res.gender || 'Not detected')}</span></div>
          <div class="kv-row"><span class="kv-key">ID Number</span><span class="kv-val mono">${V.escapeHtml(res.documentNumber)}</span></div>
          <div class="kv-row"><span class="kv-key">Address</span><span class="kv-val">${V.escapeHtml(res.address || 'Not detected')}</span></div>
        </div>
      </div>

      <div style="margin-top:16px;">
        <p style="font-size:12px;font-weight:600;color:#19d3ff;">Field Validation Checks</p>
        <div class="field-checks-grid">
          ${checks
            .map((chk) => {
              const ok = chk.status === 'Valid' || chk.status === 'Present';
              return `
                <div class="field-chip">
                  <span style="color:#cbd5e1;">${V.escapeHtml(chk.field)}</span>
                  <span class="risk-badge ${ok ? 'risk-low' : 'risk-high'}">${ok ? '✓' : '⚠'} ${V.escapeHtml(chk.status)}</span>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>

      <div style="margin-top:14px;">
        <p style="font-size:12px;font-weight:600;color:#19d3ff;margin-bottom:4px;">
          Why This Is ${V.escapeHtml(res.riskLevel)} Risk (3–4 Key Points)
        </p>
        <ul class="reason-list">
          ${V.buildRiskReasons(res)
            .map(
              (pt) => `
            <li class="reason-item">
              <span class="reason-dot ${res.riskLevel === 'High' ? 'high' : res.riskLevel === 'Medium' ? 'medium' : 'low'}"></span>
              <span>${V.escapeHtml(pt)}</span>
            </li>
          `,
            )
            .join('')}
        </ul>
      </div>

      <div style="margin-top:14px;">
        <p style="font-size:12px;font-weight:600;color:#19d3ff;margin-bottom:6px;">Extracted Raw Text</p>
        <pre class="mono veridex-scroll" style="margin:0;max-height:130px;overflow:auto;background:#040d1d;border:1px solid #162d4e;border-radius:8px;padding:12px;font-size:11px;color:#cbd5e1;white-space:pre-wrap;">${V.escapeHtml(res.rawText || `${res.documentType}\nName: ${res.subjectName}\nID: ${res.documentNumber}`)}</pre>
      </div>

      <div style="margin-top:16px;padding-top:14px;border-top:1px solid #162d4e;display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;">
        <button type="button" id="kycSaveReportBtn" class="btn-primary">Save Result to Reports</button>
      </div>
    `;

    document.getElementById('kycSaveReportBtn').addEventListener('click', async function () {
      if (savedReportFlag) return;
      const btn = this;
      const now = new Date();
      const seq = Math.floor(11 + Math.random() * 88);
      const id = res.reportId || V.formatReportId(seq, 0);
      const payload = {
        id,
        sequence: seq,
        documentName: res.fileName,
        subjectName: res.subjectName,
        dob: res.dob,
        gender: res.gender || 'N/A',
        documentType: res.documentType,
        documentNumber: res.documentNumber,
        address: res.address || res.issuingAuthority,
        issuingAuthority: res.issuingAuthority || 'VERIDEX KYC',
        channel: 'KYC',
        riskLevel: res.riskLevel,
        riskScore: res.riskScore,
        status: res.status,
        daysAgo: 0,
        timeOfDay: now.toTimeString().slice(0, 8),
        durationSec: '1.85 sec',
        clarityPct: res.clarityPct,
        fileFormat: String(res.fileName).endsWith('.png') ? 'PNG' : 'JPEG',
        fileSizeLabel: '120.0 KB',
        dimensions: '920 x 580 px',
        exifModified: 'KYC Validation Scan',
        appDevice: 'VERIDEX KYC Engine',
        sharpness: '2750.00',
        noiseLevel: '3.2',
        flaggedAreas: res.riskLevel === 'High' ? 2 : 0,
        templateKind: res.templateKind || 'aadhaar',
        tampered: Boolean(res.tampered),
        glareWarning: Boolean(res.glareWarning),
        rawText: res.rawText || `${res.documentType}\n${res.subjectName}\n${res.documentNumber}`,
        sha256: res.sha256,
        summary: res.summary,
        nextStep: 'Review saved KYC validation entry in Reports.',
        warnings: [],
        recommendations: [res.summary],
        checks: checks.map((c) => ({
          label: `Field: ${c.field}`,
          passed: c.status === 'Valid' || c.status === 'Present',
          statusLabel: c.status === 'Valid' || c.status === 'Present' ? 'Completed' : 'Flagged',
          detail: c.status,
        })),
        customImageUrl: res.imageUrl || res.customImageUrl || '',
      };

      await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      savedReportFlag = true;
      btn.textContent = 'Saved to Reports';
      btn.disabled = true;
    });
  }

  async function goToForensicAnalysis() {
    if (!selectedInput) return;
    const forensicBtn = document.getElementById('kycForensicBtn');
    forensicBtn.disabled = true;
    forensicBtn.textContent = 'Opening Analysis…';

    try {
      const formData = new FormData();
      if (selectedInput.kind === 'demo') {
        formData.append('demo_file', selectedInput.demo.fileName);
      } else {
        formData.append('document', selectedInput.file);
      }
      const resp = await fetch('/api/forensic/analyze', { method: 'POST', body: formData });
      const analyzed = await resp.json();
      if (selectedInput.kind === 'upload' && !analyzed.customImageUrl && selectedInput.previewUrl) {
        analyzed.customImageUrl = selectedInput.previewUrl;
      }
      sessionStorage.setItem(
        'veridex_pending_forensic',
        JSON.stringify({ kind: 'report', report: analyzed }),
      );
    } catch (err) {
      console.error('Failed to forward to forensic analysis:', err);
    }
    window.location.href = 'forensic_analysis.html?run=1';
  }

  function resetFlow() {
    if (selectedInput && selectedInput.kind === 'upload' && selectedInput.previewUrl) {
      URL.revokeObjectURL(selectedInput.previewUrl);
    }
    selectedInput = null;
    lastValidatedResult = null;
    savedReportFlag = false;
    const fileInput = document.getElementById('kycFileInput');
    if (fileInput) fileInput.value = '';
    document.getElementById('kycResultPanel').innerHTML = `
      <div style="text-align:center;padding:64px 20px;">
        <p style="font-size:14px;font-weight:600;color:#ffffff;">Select a Demo Card or Upload a Document</p>
        <p style="margin-top:6px;font-size:12px;color:#94a3b8;">
          Click one of the 3 demo documents (High, Medium, Low risk) on the left or upload your own file, then press Validate.
        </p>
      </div>
    `;
    renderDemoButtons();
    updateUploadBoxPreview();
  }

  document.addEventListener('DOMContentLoaded', initKyc);
})();
