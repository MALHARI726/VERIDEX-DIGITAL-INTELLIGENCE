(function (global) {
  function getRelativeDate(daysAgo, baseDate) {
    const ref = baseDate ? new Date(baseDate) : new Date();
    const d = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
    d.setDate(d.getDate() - (daysAgo || 0));
    return d;
  }

  function formatDisplayDate(date) {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    }).format(date || new Date());
  }

  function formatIsoDate(date) {
    const d = date || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatCompactDate(date) {
    return formatIsoDate(date).replace(/-/g, '');
  }

  function formatTimestamp(daysAgo, timeOfDay) {
    return `${formatIsoDate(getRelativeDate(daysAgo))}  ${timeOfDay || '09:00:00'}`;
  }

  function formatReportId(seq, daysAgo) {
    const d = getRelativeDate(daysAgo);
    return `VRX-${formatCompactDate(d)}-${String(seq).padStart(3, '0')}`;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function riskBadgeHtml(level, customLabel) {
    const cls =
      level === 'High' ? 'risk-high' : level === 'Medium' ? 'risk-medium' : 'risk-low';
    return `<span class="risk-badge ${cls}">${escapeHtml(customLabel || level)}</span>`;
  }

  function pickPortraitUrl(record) {
    const name = String(record.subjectName || '').toLowerCase();
    const gender = String(record.gender || '').toLowerCase();
    const isFemale =
      gender === 'female' ||
      name.includes('neha') ||
      name.includes('priya') ||
      name.includes('ananya') ||
      name.includes('meera');

    if (isFemale) {
      return name.includes('neha') || name.includes('ananya')
        ? 'assets/images/portrait_female_1.jpg'
        : 'assets/images/portrait_female_2.jpg';
    }
    return name.includes('vikram') || name.includes('karan') || name.includes('siddharth')
      ? 'assets/images/portrait_male_2.jpg'
      : 'assets/images/portrait_male_1.jpg';
  }

  function getGuardianName(record) {
    const map = {
      'rohan sharma': 'Rajesh Sharma',
      'aarav mehta': 'Deepak Mehta',
      'neha kulkarni': 'Suresh Kulkarni',
      'vikram patel': 'Harish Patel',
      'siddharth rao': 'Venkat Rao',
      'karan malhotra': 'Sanjay Malhotra',
      'priya nair': 'Krishnan Nair',
      'ananya verma': 'Alok Verma',
      'arjun deshmukh': 'Prakash Deshmukh',
      'meera iyer': 'Subramanian Iyer',
    };
    const key = String(record.subjectName || '').toLowerCase().trim();
    return map[key] || 'R. K. Sharma';
  }

  function wrapLines(text, maxChars) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    const lines = [];
    let current = '';
    for (const w of words) {
      if (!current) {
        current = w;
      } else if ((current + ' ' + w).length <= maxChars) {
        current += ' ' + w;
      } else {
        lines.push(current);
        current = w;
      }
    }
    if (current) lines.push(current);
    return lines.slice(0, 2);
  }

  function buildQrSvg(x, y, size, seedStr) {
    const cells = 17;
    const cell = size / cells;
    let seed = 0;
    const s = String(seedStr || 'VERIDEX');
    for (let i = 0; i < s.length; i += 1) {
      seed = (seed * 31 + s.charCodeAt(i)) >>> 0;
    }
    const isFinder = (r, c) =>
      (r < 5 && c < 5) || (r < 5 && c >= cells - 5) || (r >= cells - 5 && c < 5);

    let rects = `<rect x="${x - 6}" y="${y - 6}" width="${size + 12}" height="${size + 12}" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>`;
    for (let r = 0; r < cells; r += 1) {
      for (let c = 0; c < cells; c += 1) {
        if (isFinder(r, c)) continue;
        seed = (seed * 1664525 + 1013904223) >>> 0;
        if ((seed & 7) < 4) {
          rects += `<rect x="${(x + c * cell).toFixed(1)}" y="${(y + r * cell).toFixed(1)}" width="${(cell - 0.3).toFixed(1)}" height="${(cell - 0.3).toFixed(1)}" fill="#0f172a"/>`;
        }
      }
    }
    const drawFinder = (fx, fy) => {
      const fSize = cell * 5;
      return `
        <rect x="${fx}" y="${fy}" width="${fSize}" height="${fSize}" fill="#0f172a"/>
        <rect x="${fx + cell}" y="${fy + cell}" width="${cell * 3}" height="${cell * 3}" fill="#ffffff"/>
        <rect x="${fx + cell * 1.8}" y="${fy + cell * 1.8}" width="${cell * 1.4}" height="${cell * 1.4}" fill="#0f172a"/>
      `;
    };
    rects += drawFinder(x, y);
    rects += drawFinder(x + size - cell * 5, y);
    rects += drawFinder(x, y + size - cell * 5);
    return rects;
  }

  function renderAshokaEmblem(cx, cy, color) {
    return `
      <g transform="translate(${cx},${cy})" fill="${color}">
        <circle cx="0" cy="-14" r="5"/>
        <circle cx="-7" cy="-11" r="4"/>
        <circle cx="7" cy="-11" r="4"/>
        <rect x="-10" y="-4" width="20" height="8" rx="2"/>
        <rect x="-13" y="6" width="26" height="4" rx="1"/>
        <circle cx="0" cy="8" r="2.2" fill="#ffffff"/>
      </g>
    `;
  }

  const DEMO_URL_LOOKUP = {
    'demo_aadhaar_clean.png': 'demo_data/genuine/demo_aadhaar_clean.png',
    'demo_pan_card.png': 'demo_data/genuine/demo_pan_card.png',
    'demo_driving_licence.png': 'demo_data/genuine/demo_driving_licence.png',
    'demo_voter_clean.png': 'demo_data/genuine/demo_voter_clean.png',
    'sample_pan_tampered.jpg': 'demo_data/tampered/sample_pan_tampered.jpg',
    'sample_voter_details_edited.jpg': 'demo_data/tampered/sample_voter_details_edited.jpg',
    'sample_dl_face_swapped.jpg': 'demo_data/tampered/sample_dl_face_swapped.jpg',
    'demo_aadhaar_edited.jpg': 'demo_data/sample_documents/demo_aadhaar_edited.jpg',
    'sample_pan_recompressed.jpg': 'demo_data/sample_documents/sample_pan_recompressed.jpg',
    'demo_aadhaar_qr.png': 'demo_data/sample_documents/demo_aadhaar_qr.png',
  };

  function renderSpecimenHtml(record, mode) {
    const activeMode = mode || 'original';
    const docName = record.documentName || record.fileName || '';
    const derivedUrl =
      activeMode === 'heatmap' && record.heatmapUrl
        ? record.heatmapUrl
        : activeMode === 'contrast' && record.contrastUrl
          ? record.contrastUrl
          : activeMode === 'areas' && record.areasUrl
            ? record.areasUrl
            : null;
    const resolvedUploadUrl =
      derivedUrl ||
      record.customImageUrl ||
      record.imageUrl ||
      record.previewUrl ||
      DEMO_URL_LOOKUP[docName] ||
      (record.templateKind === 'upload' && /\.(png|jpe?g|webp|gif)$/i.test(docName)
        ? `uploads/documents/${encodeURIComponent(docName)}`
        : null);
    if (resolvedUploadUrl) {
      const rawSrc = String(resolvedUploadUrl);
      const isHttp = typeof window !== 'undefined' && /^https?:/i.test(window.location.protocol);
      const cleanSrc = /^(https?:|blob:|data:)/i.test(rawSrc)
        ? rawSrc
        : isHttp
          ? rawSrc.startsWith('/')
            ? rawSrc
            : `/${rawSrc}`
          : rawSrc.replace(/^\//, '');
      const filterStyle =
        !derivedUrl && activeMode === 'contrast'
          ? 'filter:grayscale(100%) contrast(155%);'
          : !derivedUrl && activeMode === 'heatmap'
            ? 'filter:hue-rotate(180deg) contrast(130%) saturate(155%);'
            : '';
      return `
        <div class="specimen-card" style="background:#040d1d;">
          <img src="${escapeHtml(cleanSrc)}" alt="${escapeHtml(docName)}" style="width:100%;height:100%;object-fit:contain;${filterStyle}" />
          ${
            !derivedUrl && activeMode === 'areas'
              ? '<div class="specimen-overlay-areas"><div style="position:absolute;left:6%;top:22%;width:21%;height:46%;border:2px solid #10b981;"></div><div style="position:absolute;left:28%;top:23%;width:44%;height:56%;border:2px solid ' + (record.tampered ? '#ef4444' : '#22d3ee') + ';"></div><div style="position:absolute;left:73%;top:23%;width:22%;height:42%;border:2px solid #10b981;"></div></div>'
              : ''
          }
        </div>
      `;
    }

    const portraitUrl = pickPortraitUrl(record);
    const kind = record.templateKind || 'aadhaar';
    const guardian = getGuardianName(record);
    const addrLines = wrapLines(record.address || record.issuingAuthority || '', 38);
    const clipId = `clip-${String(record.id || record.documentName || 'doc').replace(/[^a-zA-Z0-9]/g, '')}-${activeMode}`;
    const numColor = record.tampered ? '#b91c1c' : '#0f172a';
    const qrSvg = buildQrSvg(650, 126, 164, `${record.documentNumber}-${record.subjectName}`);

    let bodySvg = '';
    if (kind === 'pan') {
      bodySvg = `
        <defs>
          <linearGradient id="panBg-${clipId}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#cde4fb"/>
            <stop offset="55%" stop-color="#eaf4ff"/>
            <stop offset="100%" stop-color="#d5e9fc"/>
          </linearGradient>
          <clipPath id="${clipId}"><rect x="40" y="132" width="166" height="206" rx="6"/></clipPath>
        </defs>
        <rect width="856" height="540" rx="18" fill="url(#panBg-${clipId})"/>
        <path d="M0 390 Q240 330 460 395 T856 365 L856 540 L0 540 Z" fill="rgba(56,189,248,0.12)"/>
        <rect x="0" y="0" width="856" height="92" fill="rgba(14,116,144,0.10)"/>
        <text x="36" y="42" font-family="Plus Jakarta Sans, sans-serif" font-size="22" font-weight="700" fill="#0f2b5b" letter-spacing="0.8">INCOME TAX DEPARTMENT</text>
        <text x="36" y="68" font-family="DM Sans, sans-serif" font-size="14" font-weight="600" fill="#1e3a8a">Permanent Account Number Card</text>
        ${renderAshokaEmblem(428, 44, '#0f2b5b')}
        <text x="820" y="46" text-anchor="end" font-family="Plus Jakarta Sans, sans-serif" font-size="21" font-weight="700" fill="#0f2b5b">GOVT. OF INDIA</text>
        <line x1="28" y1="92" x2="828" y2="92" stroke="#1d4ed8" stroke-width="2" opacity="0.35"/>

        <rect x="38" y="130" width="170" height="210" rx="8" fill="#ffffff" stroke="#93c5fd" stroke-width="2"/>
        <image href="${escapeHtml(portraitUrl)}" x="40" y="132" width="166" height="206" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/>

        <text x="236" y="148" font-family="DM Sans, sans-serif" font-size="15" font-weight="600" fill="#1e40af">Permanent Account Number</text>
        <text x="236" y="190" font-family="JetBrains Mono, monospace" font-size="34" font-weight="700" fill="${numColor}" letter-spacing="2.2">${escapeHtml(record.documentNumber)}</text>

        <text x="236" y="242" font-family="DM Sans, sans-serif" font-size="14" font-weight="600" fill="#475569">Name</text>
        <text x="236" y="272" font-family="Plus Jakarta Sans, sans-serif" font-size="23" font-weight="700" fill="#0f172a">${escapeHtml(record.subjectName)}</text>

        <text x="236" y="316" font-family="DM Sans, sans-serif" font-size="14" font-weight="600" fill="#475569">Father's Name</text>
        <text x="236" y="344" font-family="Plus Jakarta Sans, sans-serif" font-size="20" font-weight="600" fill="#1e293b">${escapeHtml(guardian)}</text>

        <text x="236" y="392" font-family="DM Sans, sans-serif" font-size="14" font-weight="600" fill="#475569">Date of Birth</text>
        <text x="236" y="422" font-family="JetBrains Mono, monospace" font-size="22" font-weight="700" fill="#0f172a">${escapeHtml(record.dob)}</text>

        <path d="M54 398 C72 372, 92 414, 114 388 C128 372, 146 404, 186 392" fill="none" stroke="#0f172a" stroke-width="2.5" stroke-linecap="round"/>
        <text x="122" y="432" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="13" fill="#475569">Holder Signature</text>

        ${qrSvg}
        <text x="428" y="498" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="13" font-weight="600" fill="#1e3a8a" opacity="0.75">INCOME TAX DEPARTMENT · ELECTRONIC PERMANENT ACCOUNT CARD</text>
      `;
    } else if (kind === 'voter') {
      bodySvg = `
        <defs>
          <linearGradient id="votBg-${clipId}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#e8f4ec"/>
            <stop offset="100%" stop-color="#f8fbf9"/>
          </linearGradient>
          <clipPath id="${clipId}"><rect x="40" y="162" width="166" height="208" rx="6"/></clipPath>
        </defs>
        <rect width="856" height="540" rx="18" fill="url(#votBg-${clipId})"/>
        <rect x="0" y="0" width="856" height="12" fill="#ff9933"/>
        <rect x="0" y="12" width="856" height="68" fill="#ffffff"/>
        <rect x="0" y="80" width="856" height="8" fill="#138808"/>
        ${renderAshokaEmblem(56, 48, '#0f172a')}
        <text x="96" y="44" font-family="Plus Jakarta Sans, sans-serif" font-size="22" font-weight="700" fill="#0f172a" letter-spacing="0.6">ELECTION COMMISSION OF INDIA</text>
        <text x="96" y="68" font-family="DM Sans, sans-serif" font-size="14" font-weight="600" fill="#065f46">ELECTOR PHOTO IDENTITY CARD (EPIC)</text>

        <rect x="40" y="106" width="58" height="36" rx="6" fill="#d1fae5" stroke="#10b981" stroke-width="1.5"/>
        <text x="69" y="129" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="12" font-weight="700" fill="#065f46">ECI</text>
        <text x="116" y="134" font-family="JetBrains Mono, monospace" font-size="26" font-weight="700" fill="${numColor}" letter-spacing="1.6">${escapeHtml(record.documentNumber)}</text>

        <rect x="38" y="160" width="170" height="212" rx="8" fill="#ffffff" stroke="#a7f3d0" stroke-width="2"/>
        <image href="${escapeHtml(portraitUrl)}" x="40" y="162" width="166" height="208" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/>

        <text x="234" y="182" font-family="DM Sans, sans-serif" font-size="14" font-weight="600" fill="#475569">Elector's Name</text>
        <text x="234" y="212" font-family="Plus Jakarta Sans, sans-serif" font-size="24" font-weight="700" fill="#0f172a">${escapeHtml(record.subjectName)}</text>

        <text x="234" y="250" font-family="DM Sans, sans-serif" font-size="14" font-weight="600" fill="#475569">Father's / Guardian's Name</text>
        <text x="234" y="278" font-family="Plus Jakarta Sans, sans-serif" font-size="19" font-weight="600" fill="#1e293b">${escapeHtml(guardian)}</text>

        <text x="234" y="318" font-family="DM Sans, sans-serif" font-size="14" font-weight="600" fill="#475569">Gender: <tspan font-weight="700" fill="#0f172a">${escapeHtml(record.gender || 'N/A')}</tspan>   ·   DOB: <tspan font-family="JetBrains Mono, monospace" font-weight="700" fill="#0f172a">${escapeHtml(record.dob)}</tspan></text>

        <text x="234" y="362" font-family="DM Sans, sans-serif" font-size="14" font-weight="600" fill="#475569">Address</text>
        <text x="234" y="388" font-family="DM Sans, sans-serif" font-size="16" font-weight="500" fill="#1e293b">${escapeHtml(addrLines[0] || '')}</text>
        <text x="234" y="410" font-family="DM Sans, sans-serif" font-size="16" font-weight="500" fill="#1e293b">${escapeHtml(addrLines[1] || '')}</text>

        ${qrSvg}
        <line x1="28" y1="466" x2="828" y2="466" stroke="#10b981" stroke-width="2" opacity="0.4"/>
        <text x="428" y="502" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="15" font-weight="600" fill="#065f46">Electoral Registration Officer · Official Identity Record</text>
      `;
    } else if (kind === 'dl') {
      bodySvg = `
        <defs>
          <linearGradient id="dlBg-${clipId}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#fff8eb"/>
            <stop offset="100%" stop-color="#f1f5f9"/>
          </linearGradient>
          <clipPath id="${clipId}"><rect x="40" y="158" width="164" height="204" rx="6"/></clipPath>
        </defs>
        <rect width="856" height="540" rx="18" fill="url(#dlBg-${clipId})"/>
        <rect x="0" y="0" width="856" height="84" fill="#f59e0b"/>
        <rect x="0" y="76" width="856" height="8" fill="#b45309"/>
        ${renderAshokaEmblem(54, 42, '#0f172a')}
        <text x="94" y="38" font-family="Plus Jakarta Sans, sans-serif" font-size="22" font-weight="700" fill="#0f172a" letter-spacing="0.6">INDIAN UNION DRIVING LICENCE</text>
        <text x="94" y="62" font-family="DM Sans, sans-serif" font-size="14" font-weight="600" fill="#451a03">${escapeHtml(record.issuingAuthority || 'Ministry of Road Transport & Highways')}</text>

        <text x="40" y="128" font-family="DM Sans, sans-serif" font-size="14" font-weight="600" fill="#475569">DL No:</text>
        <text x="102" y="130" font-family="JetBrains Mono, monospace" font-size="26" font-weight="700" fill="${numColor}" letter-spacing="1.2">${escapeHtml(record.documentNumber)}</text>
        <text x="630" y="128" font-family="DM Sans, sans-serif" font-size="14" font-weight="700" fill="#92400e">CLASS: MCWG · LMV</text>

        <rect x="38" y="156" width="168" height="208" rx="8" fill="#ffffff" stroke="#fcd34d" stroke-width="2"/>
        <image href="${escapeHtml(portraitUrl)}" x="40" y="158" width="164" height="204" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/>

        <text x="232" y="182" font-family="DM Sans, sans-serif" font-size="14" font-weight="600" fill="#475569">Name</text>
        <text x="232" y="210" font-family="Plus Jakarta Sans, sans-serif" font-size="23" font-weight="700" fill="#0f172a">${escapeHtml(record.subjectName)}</text>

        <text x="232" y="246" font-family="DM Sans, sans-serif" font-size="14" font-weight="600" fill="#475569">S/D/W of</text>
        <text x="232" y="274" font-family="Plus Jakarta Sans, sans-serif" font-size="19" font-weight="600" fill="#1e293b">${escapeHtml(guardian)}</text>

        <text x="232" y="314" font-family="DM Sans, sans-serif" font-size="14" font-weight="600" fill="#475569">DOB: <tspan font-family="JetBrains Mono, monospace" font-weight="700" fill="#0f172a">${escapeHtml(record.dob)}</tspan>   ·   Valid Till: <tspan font-family="JetBrains Mono, monospace" font-weight="700" fill="#0f172a">16/07/2041</tspan></text>

        <text x="232" y="356" font-family="DM Sans, sans-serif" font-size="14" font-weight="600" fill="#475569">Address</text>
        <text x="232" y="382" font-family="DM Sans, sans-serif" font-size="16" font-weight="500" fill="#1e293b">${escapeHtml(addrLines[0] || '')}</text>
        <text x="232" y="404" font-family="DM Sans, sans-serif" font-size="16" font-weight="500" fill="#1e293b">${escapeHtml(addrLines[1] || '')}</text>

        <path d="M54 410 C76 384, 96 422, 120 398 C134 384, 152 414, 184 402" fill="none" stroke="#0f172a" stroke-width="2.5" stroke-linecap="round"/>
        <text x="120" y="440" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="13" fill="#475569">Licence Holder Signature</text>

        ${qrSvg}
        <line x1="28" y1="468" x2="828" y2="468" stroke="#d97706" stroke-width="2" opacity="0.45"/>
        <text x="428" y="502" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="15" font-weight="600" fill="#78350f">Form 7 Smart Card Driving Licence · Blood Group: O+</text>
      `;
    } else {
      bodySvg = `
        <defs>
          <clipPath id="${clipId}"><rect x="42" y="114" width="170" height="214" rx="6"/></clipPath>
        </defs>
        <rect width="856" height="540" rx="18" fill="#fbfaf7"/>
        <rect x="0" y="0" width="856" height="24" fill="#ff9933"/>
        <rect x="0" y="24" width="856" height="36" fill="#ffffff"/>
        <rect x="0" y="60" width="856" height="22" fill="#138808"/>
        ${renderAshokaEmblem(54, 42, '#0f172a')}
        <text x="94" y="44" font-family="Plus Jakarta Sans, sans-serif" font-size="21" font-weight="700" fill="#0f172a" letter-spacing="0.8">GOVERNMENT OF INDIA</text>
        <text x="818" y="46" text-anchor="end" font-family="Plus Jakarta Sans, sans-serif" font-size="22" font-weight="700" fill="#b91c1c" letter-spacing="1.2">AADHAAR</text>
        <text x="94" y="75" font-family="DM Sans, sans-serif" font-size="13" font-weight="600" fill="#ffffff">UNIQUE IDENTIFICATION AUTHORITY OF INDIA</text>

        <rect x="40" y="112" width="174" height="218" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
        <image href="${escapeHtml(portraitUrl)}" x="42" y="114" width="170" height="214" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/>

        <text x="242" y="142" font-family="DM Sans, sans-serif" font-size="15" font-weight="600" fill="#475569">Name</text>
        <text x="242" y="174" font-family="Plus Jakarta Sans, sans-serif" font-size="26" font-weight="700" fill="#0f172a">${escapeHtml(record.subjectName)}</text>

        <text x="242" y="216" font-family="DM Sans, sans-serif" font-size="17" font-weight="600" fill="#334155">DOB: <tspan font-family="JetBrains Mono, monospace" font-weight="700" fill="#0f172a">${escapeHtml(record.dob)}</tspan></text>
        <text x="242" y="248" font-family="DM Sans, sans-serif" font-size="17" font-weight="600" fill="#334155">Gender: <tspan font-weight="700" fill="#0f172a">${escapeHtml(record.gender || 'N/A')}</tspan></text>

        <text x="242" y="288" font-family="DM Sans, sans-serif" font-size="14" font-weight="600" fill="#475569">Address:</text>
        <text x="242" y="314" font-family="DM Sans, sans-serif" font-size="16" font-weight="500" fill="#1e293b">${escapeHtml(addrLines[0] || '')}</text>
        <text x="242" y="338" font-family="DM Sans, sans-serif" font-size="16" font-weight="500" fill="#1e293b">${escapeHtml(addrLines[1] || '')}</text>

        ${qrSvg}
        <text x="732" y="320" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="12" fill="#475569">VID: 9148 2051 7734</text>

        <text x="428" y="426" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="40" font-weight="700" fill="${numColor}" letter-spacing="3.5">${escapeHtml(record.documentNumber)}</text>
        <line x1="36" y1="458" x2="820" y2="458" stroke="#dc2626" stroke-width="2.5"/>
        <text x="428" y="502" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="22" font-weight="700" fill="#0f172a">Mera Aadhaar, <tspan fill="#dc2626">Meri Pehchaan</tspan></text>
      `;
    }

    const areasOverlaySvg =
      activeMode === 'areas'
        ? `
          <rect x="34" y="106" width="186" height="234" rx="6" fill="none" stroke="#10b981" stroke-width="5"/>
          <rect x="228" y="114" width="398" height="240" rx="6" fill="${record.tampered ? 'rgba(239,68,68,0.14)' : 'rgba(6,182,212,0.08)'}" stroke="${record.tampered ? '#ef4444' : '#06b6d4'}" stroke-width="5"/>
          <rect x="230" y="380" width="396" height="62" rx="6" fill="${record.tampered ? 'rgba(239,68,68,0.18)' : 'none'}" stroke="${record.tampered ? '#ef4444' : '#10b981'}" stroke-width="4"/>
          <rect x="640" y="116" width="184" height="184" rx="6" fill="none" stroke="#10b981" stroke-width="4"/>
        `
        : '';

    const contrastLineSvg =
      activeMode === 'contrast'
        ? '<line x1="126" y1="112" x2="126" y2="338" stroke="#22d3ee" stroke-width="3"/>'
        : '';

    const heatmapOverlay =
      activeMode === 'heatmap'
        ? `<div class="specimen-overlay-heatmap" style="background:${
            record.tampered
              ? 'radial-gradient(circle at 48% 58%, rgba(239,68,68,0.74), rgba(59,130,246,0.58) 45%, rgba(30,27,75,0.78))'
              : record.glareWarning
                ? 'radial-gradient(circle at 58% 48%, rgba(245,158,11,0.52), rgba(59,130,246,0.52) 50%, rgba(30,27,75,0.75))'
                : 'radial-gradient(circle at 50% 50%, rgba(59,130,246,0.45), rgba(30,27,75,0.75))'
          };"></div>`
        : '';

    return `
      <div class="specimen-card ${activeMode === 'contrast' ? 'contrast' : ''}" style="background:#040d1d;">
        <svg viewBox="0 0 856 540" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style="display:block;">
          ${bodySvg}
          ${areasOverlaySvg}
          ${contrastLineSvg}
        </svg>
        ${heatmapOverlay}
      </div>
    `;
  }

  async function fetchReports() {
    const resp = await fetch('/api/reports');
    if (!resp.ok) throw new Error('Failed to load reports');
    const data = await resp.json();
    return data.reports || [];
  }

  function buildRiskReasons(record) {
    const level = record.riskLevel || 'Low';
    const noise = Number.parseFloat(record.noiseLevel || '0') || 0;
    const flagged = Number(record.flaggedAreas || 0);
    const clarity = record.clarityPct || 'N/A';
    const app = String(record.appDevice || '').toLowerCase();
    const fileName = String(record.documentName || record.fileName || '').toLowerCase();

    if (level === 'High') {
      const editorLine =
        app.includes('editing') || app.includes('photoshop') || app.includes('gimp')
          ? `Photo editor found in file info (${record.appDevice.replace('Editing app detected: ', '')}).`
          : 'Pixel blocks behind ID number do not match the card.';
      return [
        editorLine,
        `High noise (${(noise || 14.5).toFixed(1)}) in ${flagged || 2} area(s) — looks altered.`,
        'Original camera capture date is missing or stripped.',
        `Lower text clarity (${clarity}) than a clean original scan.`,
      ];
    }

    if (level === 'Medium') {
      let causeLine = 'Image was re-saved or compressed, softening fine print.';
      if (app.includes('whatsapp') || fileName.includes('recompressed')) {
        causeLine = 'Compressed via messaging export (like WhatsApp).';
      } else if (app.includes('glare') || fileName.includes('glare')) {
        causeLine = 'Camera flash glare covers part of the card.';
      } else if (app.includes('cropped') || fileName.includes('face_swapped')) {
        causeLine = 'Image frame was cropped or adjusted after capture.';
      } else if (app.includes('editing') || app.includes('photoshop')) {
        causeLine = 'File info shows a photo tool was used to re-save it.';
      }
      return [
        causeLine,
        `${flagged || 1} area(s) need a quick visual check (noise ${(noise || 6.5).toFixed(1)}).`,
        `Name and ID details are readable (${clarity} clarity).`,
        'No clear forgery — match with the real physical card.',
      ];
    }

    return [
      'Clean scanner or camera file — no photo editor found.',
      `Low background noise (${(noise || 2.1).toFixed(1)}) with 0 flagged areas.`,
      `Sharp edges and clear text (${clarity} clarity).`,
      'ID format and photo alignment passed all checks.',
    ];
  }

  function buildVisualPoints(record) {
    const level = record.riskLevel || 'Low';
    const noise = Number.parseFloat(record.noiseLevel || '0') || 0;

    if (level === 'High') {
      return [
        '1. Heatmap: Bright patches around ID text show possible editing.',
        `2. Photo & Edges: High pixel noise (${(noise || 14.8).toFixed(1)}) around photo and borders.`,
      ];
    }
    if (level === 'Medium') {
      return [
        '1. Heatmap: Mild glare or compression shows in 1 area.',
        '2. Photo & Edges: 1 face found; edges look slightly soft from re-saving.',
      ];
    }
    return [
      '1. Heatmap: Smooth, even colors across the card — no edit patches.',
      '2. Photo & Edges: 1 face found with sharp, natural borders.',
    ];
  }

  function buildMetadataChartsHtml(record) {
    const level = record.riskLevel || 'Low';
    const sharpNum = Number.parseFloat(record.sharpness || '2600') || 2600;
    const noiseNum = Number.parseFloat(record.noiseLevel || '3.5') || 3.5;
    const flagged = Number(record.flaggedAreas || 0);
    const format = record.fileFormat || 'JPEG';

    const sharpPct = Math.max(15, Math.min(100, Math.round((sharpNum / 3600) * 100)));
    const sharpLabel = sharpNum >= 2900 ? 'Clear' : sharpNum >= 2100 ? 'Moderate' : 'Soft';
    const sharpColor = sharpNum >= 2900 ? '#10b981' : sharpNum >= 2100 ? '#f59e0b' : '#ef4444';

    const noisePct = Math.max(8, Math.min(100, Math.round((noiseNum / 18) * 100)));
    const noiseLabel = noiseNum > 10 ? 'High (Possible Edit)' : noiseNum > 5 ? 'Medium' : 'Low (Clean)';
    const noiseColor = noiseNum > 10 ? '#ef4444' : noiseNum > 5 ? '#f59e0b' : '#10b981';

    const trustPct = level === 'High' ? 22 : level === 'Medium' ? 58 : 95;
    const trustLabel =
      level === 'High' ? 'Low (Editor Found)' : level === 'Medium' ? 'Partial (Re-saved)' : 'High (Original)';
    const trustColor = level === 'High' ? '#ef4444' : level === 'Medium' ? '#f59e0b' : '#10b981';

    const flaggedPct = flagged >= 2 ? 90 : flagged === 1 ? 50 : 8;
    const flaggedLabel = flagged === 0 ? '0 Flagged' : `${flagged} Flagged`;
    const flaggedColor = flagged >= 2 ? '#ef4444' : flagged === 1 ? '#f59e0b' : '#10b981';

    return `
      <div class="meta-chart-list">
        <div class="meta-chart-row">
          <div class="meta-chart-head">
            <span class="meta-chart-label">Image Sharpness</span>
            <span class="meta-chart-status mono" style="color:${sharpColor};">${escapeHtml(sharpLabel)} · ${sharpNum.toFixed(0)}</span>
          </div>
          <div class="meta-bar-track"><div class="meta-bar-fill" style="width:${sharpPct}%;background:${sharpColor};"></div></div>
        </div>

        <div class="meta-chart-row">
          <div class="meta-chart-head">
            <span class="meta-chart-label">Pixel Noise (Edit Risk)</span>
            <span class="meta-chart-status mono" style="color:${noiseColor};">${escapeHtml(noiseLabel)} · ${noiseNum.toFixed(1)}</span>
          </div>
          <div class="meta-bar-track"><div class="meta-bar-fill" style="width:${noisePct}%;background:${noiseColor};"></div></div>
        </div>

        <div class="meta-chart-row">
          <div class="meta-chart-head">
            <span class="meta-chart-label">${escapeHtml(format)} File History</span>
            <span class="meta-chart-status" style="color:${trustColor};">${escapeHtml(trustLabel)}</span>
          </div>
          <div class="meta-bar-track"><div class="meta-bar-fill" style="width:${trustPct}%;background:${trustColor};"></div></div>
        </div>

        <div class="meta-chart-row">
          <div class="meta-chart-head">
            <span class="meta-chart-label">Suspicious Zones</span>
            <span class="meta-chart-status mono" style="color:${flaggedColor};">${escapeHtml(flaggedLabel)}</span>
          </div>
          <div class="meta-bar-track"><div class="meta-bar-fill" style="width:${flaggedPct}%;background:${flaggedColor};"></div></div>
        </div>
      </div>
    `;
  }

  function downloadReportFile(record) {
    const reportId = record.id || formatReportId(record.sequence || 1, record.daysAgo || 0);
    const link = document.createElement('a');
    link.href = `/api/reports/${encodeURIComponent(reportId)}/download`;
    link.download = `${reportId}-report.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  function syncTopbarDate() {
    const labelEl = document.getElementById('liveDateLabel');
    if (labelEl) {
      labelEl.textContent = formatDisplayDate(new Date());
    }
  }

  function initShell() {
    syncTopbarDate();
    setInterval(syncTopbarDate, 30000);
    window.addEventListener('focus', syncTopbarDate);

    const mobileBtn = document.getElementById('mobileMenuBtn');
    const nav = document.getElementById('primaryNav');
    if (mobileBtn && nav) {
      mobileBtn.addEventListener('click', function () {
        nav.classList.toggle('mobile-open');
      });
    }
  }

  document.addEventListener('DOMContentLoaded', initShell);

  global.VERIDEX = {
    getRelativeDate,
    formatDisplayDate,
    formatIsoDate,
    formatTimestamp,
    formatReportId,
    escapeHtml,
    riskBadgeHtml,
    renderSpecimenHtml,
    buildRiskReasons,
    buildVisualPoints,
    buildMetadataChartsHtml,
    fetchReports,
    downloadReportFile,
  };
})(window);
