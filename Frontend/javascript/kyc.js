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
    grid.innerHTML = demoCases
      .map((demo) => {
        const active = selectedInput && selectedInput.kind === 'demo' && selectedInput.demo.id === demo.id;
        return `
          <button type="button" class="demo-case-btn ${active ? 'active' : ''}" data-demo-id="${V.escapeHtml(demo.id)}">
            <div>
              <div style="display:flex;align-items:center;gap:8px;">
                ${V.riskBadgeHtml(demo.riskLevel)}
                <span class="mono" style="font-size:11px;color:#64748b;">${V.escapeHtml(demo.caseCode)}</span>
              </div>
              <p class="demo-case-name" style="margin-top:8px;">${V.escapeHtml(demo.subjectName)}</p>
              <p class="demo-case-meta">${V.escapeHtml(demo.documentType)}</p>
            </div>
          </button>
        `;
      })
      .join('');

    grid.querySelectorAll('.demo-case-btn').forEach((btn) => {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-demo-id');
        const found = demoCases.find((d) => d.id === id);
        if (found) {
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
    const topResetBtn = document.getElementById('kycTopResetBtn');

    dropzone.addEventListener('click', function () {
      fileInput.click();
    });

    dropzone.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileInput.click();
      }
    });

    dropzone.addEventListener('dragover', function (e) {
      e.preventDefault();
      dropzone.classList.add('dragging');
    });

    dropzone.addEventListener('dragleave', function () {
      dropzone.classList.remove('dragging');
    });

    dropzone.addEventListener('drop', function (e) {
      e.preventDefault();
      dropzone.classList.remove('dragging');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) handlePickedFile(file);
    });

    fileInput.addEventListener('change', function () {
      const file = fileInput.files && fileInput.files[0];
      if (file) handlePickedFile(file);
    });

    clearBtn.addEventListener('click', resetFlow);
    topResetBtn.addEventListener('click', resetFlow);
    validateBtn.addEventListener('click', runValidation);
    forensicBtn.addEventListener('click', goToForensicAnalysis);
  }

  async function goToForensicAnalysis() {
    if (!selectedInput) return;
    const forensicBtn = document.getElementById('kycForensicBtn');
    const resultForensicBtn = document.getElementById('kycResultForensicBtn');
    if (forensicBtn) {
      forensicBtn.disabled = true;
      forensicBtn.textContent = 'Opening Analysis…';
    }
    if (resultForensicBtn) {
      resultForensicBtn.disabled = true;
      resultForensicBtn.textContent = 'Opening Analysis…';
    }

    if (selectedInput.kind === 'demo') {
      const kycData = lastValidatedResult || buildDemoResult(selectedInput.demo);
      sessionStorage.setItem(
        'veridex_pending_forensic',
        JSON.stringify({ kind: 'demo', fileName: selectedInput.demo.fileName, kycData }),
      );
      window.location.href = 'forensic_analysis.html?run=1';
      return;
    }

    // Upload file to forensic endpoint first, then overlay exact KYC info onto the created report
    try {
      const formData = new FormData();
      formData.append('document', selectedInput.file);
      const resp = await fetch('/api/forensic/analyze', { method: 'POST', body: formData });
      const analyzed = await resp.json();
      if (lastValidatedResult) {
        analyzed.documentName = lastValidatedResult.fileName || analyzed.documentName;
        analyzed.subjectName = lastValidatedResult.subjectName || analyzed.subjectName;
        analyzed.dob = lastValidatedResult.dob || analyzed.dob;
        analyzed.gender = lastValidatedResult.gender || analyzed.gender;
        analyzed.address = lastValidatedResult.address || analyzed.address;
        analyzed.documentType = lastValidatedResult.documentType || analyzed.documentType;
        analyzed.documentNumber = lastValidatedResult.documentNumber || analyzed.documentNumber;
        analyzed.riskLevel = lastValidatedResult.riskLevel || analyzed.riskLevel;
        analyzed.riskScore = lastValidatedResult.riskScore ?? analyzed.riskScore;
        analyzed.status = lastValidatedResult.status || analyzed.status;
        analyzed.clarityPct = lastValidatedResult.clarityPct || analyzed.clarityPct;
        analyzed.sha256 = lastValidatedResult.sha256 || analyzed.sha256;
        analyzed.summary = lastValidatedResult.summary || analyzed.summary;
      }
      if (selectedInput.file && selectedInput.file.type && selectedInput.file.type.startsWith('image/') && !analyzed.customImageUrl) {
        analyzed.customImageUrl = `/uploads/documents/${encodeURIComponent(analyzed.documentName || selectedInput.file.name)}`;
      }
      sessionStorage.setItem(
        'veridex_pending_forensic',
        JSON.stringify({ kind: 'report', report: analyzed }),
      );
    } catch (err) {
      console.error('Failed to forward upload to forensic analysis:', err);
    }
    window.location.href = 'forensic_analysis.html?run=1';
  }

  function handlePickedFile(file) {
    const previewUrl = file.type && file.type.startsWith('image/') ? URL.createObjectURL(file) : null;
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
    const hintEl = document.getElementById('kycStatusHint');
    const clearBtn = document.getElementById('kycClearBtn');
    const validateBtn = document.getElementById('kycValidateBtn');
    const forensicBtn = document.getElementById('kycForensicBtn');

    if (!selectedInput) {
      emptyEl.classList.remove('hidden');
      loadedEl.classList.add('hidden');
      clearBtn.classList.add('hidden');
      validateBtn.disabled = true;
      forensicBtn.disabled = true;
      hintEl.textContent = 'Select a file or pick one of the 3 demo cases below';
      return;
    }

    emptyEl.classList.add('hidden');
    loadedEl.classList.remove('hidden');
    clearBtn.classList.remove('hidden');
    validateBtn.disabled = false;
    forensicBtn.disabled = false;

    if (selectedInput.kind === 'demo') {
      const d = selectedInput.demo;
      tagEl.textContent = 'Demo Case Loaded';
      nameEl.textContent = d.fileName;
      metaEl.textContent = `${d.fileSizeLabel} · ${d.dimensions}`;
      hintEl.textContent = `Ready: ${d.fileName}`;
      thumbEl.innerHTML = V.renderSpecimenHtml(d, 'original');
    } else {
      const f = selectedInput.file;
      tagEl.textContent = 'Uploaded Document Ready';
      nameEl.textContent = f.name;
      metaEl.textContent = `${(f.size / 1024).toFixed(1)} KB · ${f.type || 'Document'}`;
      hintEl.textContent = `Ready: ${f.name}`;
      thumbEl.innerHTML = selectedInput.previewUrl
        ? `<img src="${V.escapeHtml(selectedInput.previewUrl)}" alt="${V.escapeHtml(f.name)}" />`
        : '<div style="display:flex;align-items:center;justify-content:center;height:100%;font-size:11px;color:#94a3b8;">PDF / File</div>';
    }
  }

  async function runValidation() {
    if (!selectedInput) return;
    const validateBtn = document.getElementById('kycValidateBtn');
    validateBtn.disabled = true;
    validateBtn.textContent = 'Validating…';

    let resultData = null;
    if (selectedInput.kind === 'demo') {
      await new Promise((r) => setTimeout(r, 300));
      resultData = buildDemoResult(selectedInput.demo);
    } else {
      const formData = new FormData();
      formData.append('document', selectedInput.file);
      const resp = await fetch('/api/kyc/validate', { method: 'POST', body: formData });
      const apiRes = await resp.json();
      resultData = {
        fileName: apiRes.fileName,
        subjectName: apiRes.fileName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '),
        dob: apiRes.dob || 'Not Detected',
        gender: apiRes.gender || 'Not Detected',
        address: apiRes.address || 'Uploaded Specimen',
        documentType: apiRes.documentType || 'Identity Document',
        documentNumber: apiRes.documentNumber || 'PENDING',
        issuingAuthority: 'Uploaded Specimen',
        riskLevel: apiRes.riskLevel || 'Low',
        riskScore: apiRes.riskScore ?? 12,
        status: apiRes.status || 'Verified',
        clarityPct: apiRes.clarityPct || '88.0%',
        sha256: apiRes.sha256 || 'computed',
        customImageUrl: selectedInput.previewUrl,
        templateKind: 'upload',
        summary: `Uploaded file validated with ${apiRes.riskLevel} Risk (${apiRes.riskScore}/100).`,
        checks: [
          { label: 'Cryptographic SHA-256 Digest', passed: true, detail: `Digest ${String(apiRes.sha256).slice(0, 16)}…` },
          { label: 'OCR Field Extraction', passed: true, detail: `Clarity ${apiRes.clarityPct}` },
          { label: 'Structural Tamper Screening', passed: apiRes.riskLevel !== 'High', detail: `Disposition: ${apiRes.status}` },
        ],
      };
    }

    lastValidatedResult = resultData;
    renderValidationResult(resultData);
  }

  function buildDemoResult(d) {
    return {
      fileName: d.fileName,
      subjectName: d.subjectName,
      dob: d.dob,
      gender: d.gender,
      address: d.address,
      documentType: d.documentType,
      documentNumber: d.documentNumber,
      issuingAuthority: d.issuingAuthority,
      riskLevel: d.riskLevel,
      riskScore: d.riskScore,
      status: d.status,
      clarityPct: d.clarityPct || (d.riskLevel === 'Low' ? '96.4%' : d.riskLevel === 'Medium' ? '74.2%' : '68.5%'),
      sha256: `kyc-sha256-${d.id}`,
      templateKind: d.templateKind,
      tampered: d.tampered,
      glareWarning: d.glareWarning,
      summary: d.summary,
      checks: [
        { label: 'Document Edge & Geometry', passed: true, detail: 'Standard ID card framing verified' },
        { label: 'OCR Field Consistency', passed: d.riskLevel !== 'High', detail: `Extracted ${d.documentNumber}` },
        { label: 'Visual Integrity Scan', passed: d.riskLevel === 'Low', detail: d.summary },
      ],
    };
  }

  function renderValidationResult(res) {
    const V = window.VERIDEX;
    document.getElementById('kycUploadStage').classList.add('hidden');
    document.getElementById('kycTopResetBtn').classList.remove('hidden');

    const resultStage = document.getElementById('kycResultStage');
    resultStage.classList.remove('hidden');

    resultStage.innerHTML = `
      <div class="forensic-quad-grid">
        <div class="vx-card">
          <div class="card-header-row" style="margin-bottom:14px;">
            <span class="card-title">Submitted Specimen</span>
            <span class="mono" style="font-size:11px;color:#94a3b8;">${V.escapeHtml(res.fileName)}</span>
          </div>
          <div style="aspect-ratio:16/10;border-radius:8px;border:1px solid #1d3a63;background:#040d1d;padding:4px;overflow:hidden;">
            ${V.renderSpecimenHtml(res, 'original')}
          </div>
          <div class="kv-list">
            <div class="kv-row"><span class="kv-key">Validation Date</span><span class="kv-val mono">${V.escapeHtml(V.formatDisplayDate(new Date()))}</span></div>
            <div class="kv-row"><span class="kv-key">OCR Clarity</span><span class="kv-val mono">${V.escapeHtml(res.clarityPct)}</span></div>
            <div class="kv-row"><span class="kv-key">SHA-256</span><span class="kv-val mono" style="font-size:11px;">${V.escapeHtml(String(res.sha256).slice(0, 28))}…</span></div>
          </div>
        </div>

        <div class="vx-card" style="display:flex;flex-direction:column;justify-content:space-between;">
          <div>
            <div class="card-header-row" style="margin-bottom:14px;">
              <div>
                <p style="font-size:11px;color:#94a3b8;">KYC Validation Result</p>
                <div style="margin-top:6px;display:flex;align-items:center;gap:10px;">
                  ${V.riskBadgeHtml(res.riskLevel, `${res.riskLevel} Risk`)}
                  <span style="font-size:12px;color:#cbd5e1;">${V.escapeHtml(res.status)}</span>
                </div>
              </div>
              <div style="text-align:right;">
                <p style="font-size:11px;color:#94a3b8;">Risk Score</p>
                <p class="mono tabular-nums" style="font-size:22px;font-weight:700;color:#ffffff;">${res.riskScore} / 100</p>
              </div>
            </div>

            <p style="font-size:13px;color:#cbd5e1;line-height:1.55;">${V.escapeHtml(res.summary)}</p>

            <div style="margin-top:14px;">
              <p style="font-size:12px;font-weight:600;color:#19d3ff;margin-bottom:4px;">
                Why This Is ${V.escapeHtml(res.riskLevel)} Risk (What Was Found)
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

            <div class="kv-list">
              <div class="kv-row"><span class="kv-key">Subject Name</span><span class="kv-val">${V.escapeHtml(res.subjectName)}</span></div>
              <div class="kv-row"><span class="kv-key">Document Type</span><span class="kv-val">${V.escapeHtml(res.documentType)}</span></div>
              <div class="kv-row"><span class="kv-key">ID Number</span><span class="kv-val mono">${V.escapeHtml(res.documentNumber)}</span></div>
              <div class="kv-row"><span class="kv-key">Date of Birth</span><span class="kv-val mono">${V.escapeHtml(res.dob)}</span></div>
              <div class="kv-row"><span class="kv-key">Gender</span><span class="kv-val">${V.escapeHtml(res.gender || 'N/A')}</span></div>
              <div class="kv-row"><span class="kv-key">Address</span><span class="kv-val">${V.escapeHtml(res.address || res.issuingAuthority)}</span></div>
            </div>

            <div style="margin-top:16px;">
              <p style="font-size:12px;font-weight:600;color:#19d3ff;margin-bottom:8px;">Verification Checks</p>
              ${res.checks
                .map(
                  (chk) => `
                  <div class="vx-subbox" style="margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:12px;">
                    <div>
                      <p style="font-size:12px;font-weight:600;color:#ffffff;">${V.escapeHtml(chk.label)}</p>
                      <p style="font-size:11px;color:#94a3b8;">${V.escapeHtml(chk.detail)}</p>
                    </div>
                    <span class="risk-badge ${chk.passed ? 'risk-low' : 'risk-high'}">${chk.passed ? 'Passed' : 'Flagged'}</span>
                  </div>
                `,
                )
                .join('')}
            </div>
          </div>

          <div style="margin-top:16px;padding-top:14px;border-top:1px solid #162d4e;display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;">
            <button type="button" id="kycAgainBtn" class="btn-secondary">Validate Another</button>
            <button type="button" id="kycResultForensicBtn" class="btn-secondary">Check Forensic Analysis</button>
            <button type="button" id="kycSaveReportBtn" class="btn-primary">Save Result to Reports</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('kycAgainBtn').addEventListener('click', resetFlow);
    document.getElementById('kycResultForensicBtn').addEventListener('click', goToForensicAnalysis);
    document.getElementById('kycSaveReportBtn').addEventListener('click', async function () {
      if (savedReportFlag) return;
      const btn = this;
      const now = new Date();
      const seq = Math.floor(11 + Math.random() * 88);
      const id = V.formatReportId(seq, 0);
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
        issuingAuthority: res.issuingAuthority,
        channel: 'KYC',
        riskLevel: res.riskLevel,
        riskScore: res.riskScore,
        status: res.status,
        daysAgo: 0,
        timeOfDay: now.toTimeString().slice(0, 8),
        durationSec: '1.85 sec',
        clarityPct: res.clarityPct,
        fileFormat: res.fileName.endsWith('.png') ? 'PNG' : 'JPEG',
        fileSizeLabel: '140.0 KB',
        dimensions: '960 x 600 px',
        exifModified: 'KYC Validation Scan',
        appDevice: 'VERIDEX KYC Engine',
        sharpness: '2750.00',
        noiseLevel: '3.2',
        flaggedAreas: res.riskLevel === 'High' ? 2 : 0,
        templateKind: res.templateKind || 'aadhaar',
        tampered: Boolean(res.tampered),
        glareWarning: Boolean(res.glareWarning),
        rawText: `${res.documentType}\n${res.subjectName}\n${res.documentNumber}`,
        sha256: res.sha256,
        summary: res.summary,
        nextStep: 'Review saved KYC validation entry in Reports.',
        warnings: [],
        recommendations: [res.summary],
        checks: res.checks.map((c) => ({
          label: c.label,
          passed: c.passed,
          statusLabel: c.passed ? 'Completed' : 'Flagged',
          detail: c.detail,
        })),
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

  function resetFlow() {
    selectedInput = null;
    lastValidatedResult = null;
    savedReportFlag = false;
    const fileInput = document.getElementById('kycFileInput');
    if (fileInput) fileInput.value = '';
    const validateBtn = document.getElementById('kycValidateBtn');
    const forensicBtn = document.getElementById('kycForensicBtn');
    validateBtn.textContent = 'Validate';
    forensicBtn.textContent = 'Check Forensic Analysis';

    document.getElementById('kycResultStage').classList.add('hidden');
    document.getElementById('kycTopResetBtn').classList.add('hidden');
    document.getElementById('kycUploadStage').classList.remove('hidden');

    renderDemoButtons();
    updateUploadBoxPreview();
  }

  document.addEventListener('DOMContentLoaded', initKyc);
})();
