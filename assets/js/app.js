// CV Analysis App Logic

// Configure pdf.js worker URL (using a CDN version)
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const tabBtns = document.querySelectorAll('.tab-btn');
    const settingsBtn = document.getElementById('settingsBtn');
    const settingsPanel = document.getElementById('settingsPanel');
    const apiKeyInput = document.getElementById('apiKeyInput');
    const modelSelect = document.getElementById('modelSelect');
    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('fileInput');
    const fileList = document.getElementById('fileList');
    const jdText = document.getElementById('jdText');
    const btnAnalyze = document.getElementById('btnAnalyze');
    
    // Output Containers
    const loaderContainer = document.getElementById('loaderContainer');
    const loaderTitle = document.getElementById('loaderTitle');
    const loaderProgress = document.getElementById('loaderProgress');
    const emptyState = document.getElementById('emptyState');
    const singleResult = document.getElementById('singleResult');
    const bulkResult = document.getElementById('bulkResult');
    const bulkTableBody = document.getElementById('bulkTableBody');
    const bulkQueueList = document.getElementById('bulkQueueList');
    const btnExport = document.getElementById('btnExport');
    
    // History Containers
    const historyResult = document.getElementById('historyResult');
    const historyTableBody = document.getElementById('historyTableBody');
    const btnClearHistory = document.getElementById('btnClearHistory');
    
    // Google Drive Input Elements
    const gdriveInput = document.getElementById('gdriveInput');
    const btnGDriveFetch = document.getElementById('btnGDriveFetch');
    
    // State Variables
    let currentMode = 'single'; // 'single' or 'bulk'
    let selectedFiles = [];
    let analyzedData = []; // Store bulk analysis results
    
    // Load Saved Settings from LocalStorage
    if (localStorage.getItem('groq_api_key')) {
        apiKeyInput.value = localStorage.getItem('groq_api_key');
    }
    
    // Event Listeners: Settings Panel
    settingsBtn.addEventListener('click', () => {
        const isVisible = settingsPanel.style.display === 'block';
        settingsPanel.style.display = isVisible ? 'none' : 'block';
    });
    
    apiKeyInput.addEventListener('input', () => {
        localStorage.setItem('groq_api_key', apiKeyInput.value.trim());
    });
    
    // Event Listeners: Tab Switcher
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            tabBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentMode = btn.dataset.mode;
            
            // Reset dropzone mode
            resetDropzone();
            hideAllResults();
            emptyState.style.display = 'flex';
            
            if (currentMode === 'bulk') {
                fileInput.multiple = true;
                dropzone.querySelector('.dropzone-text').innerHTML = 'Drag & drop <strong>beberapa file CV</strong> atau klik untuk memilih';
            } else if (currentMode === 'single') {
                fileInput.multiple = false;
                dropzone.querySelector('.dropzone-text').innerHTML = 'Drag & drop <strong>file CV Anda</strong> atau klik untuk memilih';
            } else if (currentMode === 'history') {
                loadHistory();
            }
        });
    });
    
    // Event Listeners: Drag and Drop
    dropzone.addEventListener('click', () => fileInput.click());
    
    dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('dragover');
    });
    
    dropzone.addEventListener('dragleave', () => {
        dropzone.classList.remove('dragover');
    });
    
    dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) {
            handleFiles(e.dataTransfer.files);
        }
    });
    
    fileInput.addEventListener('change', () => {
        if (fileInput.files.length > 0) {
            handleFiles(fileInput.files);
        }
    });

    // Google Drive Fetch Events
    btnGDriveFetch.addEventListener('click', fetchGoogleDrivePDF);
    gdriveInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            fetchGoogleDrivePDF();
        }
    });

    async function fetchGoogleDrivePDF() {
        const driveUrl = gdriveInput.value.trim();
        if (!driveUrl) return;

        btnGDriveFetch.disabled = true;
        btnGDriveFetch.textContent = 'Mendownload...';

        try {
            const fetchUrl = `api/fetch-drive?url=${encodeURIComponent(driveUrl)}`;
            const response = await fetch(fetchUrl);
            
            if (!response.ok) {
                const errData = await response.json().catch(() => ({}));
                throw new Error(errData.error || 'Gagal mengunduh file dari Google Drive.');
            }

            const pdfBlob = await response.blob();
            
            // Extract a file name from URL or use a default one
            let fileName = 'Google_Drive_CV.pdf';
            if (driveUrl.includes('/file/d/')) {
                const parts = driveUrl.split('/file/d/');
                if (parts[1]) {
                    const id = parts[1].split('/')[0];
                    fileName = `GDrive_${id.substring(0, 8)}.pdf`;
                }
            } else if (driveUrl.includes('id=')) {
                const parts = driveUrl.split('id=');
                if (parts[1]) {
                    const id = parts[1].split('&')[0];
                    fileName = `GDrive_${id.substring(0, 8)}.pdf`;
                }
            }

            // Create a File object from blob
            const file = new File([pdfBlob], fileName, { type: 'application/pdf' });

            if (currentMode === 'single') {
                selectedFiles = [file];
            } else {
                if (!selectedFiles.some(f => f.name === file.name)) {
                    selectedFiles.push(file);
                }
            }

            gdriveInput.value = '';
            renderFileList();

        } catch (err) {
            alert(err.message);
        } finally {
            btnGDriveFetch.disabled = false;
            btnGDriveFetch.textContent = 'Tambah';
        }
    }
    
    // File Handler
    function handleFiles(files) {
        if (currentMode === 'single') {
            // Keep only the first PDF file
            const pdfFiles = Array.from(files).filter(f => f.type === 'application/pdf');
            if (pdfFiles.length === 0) {
                alert('Silakan pilih file PDF yang valid.');
                return;
            }
            selectedFiles = [pdfFiles[0]];
        } else {
            // Support multiple files
            const pdfFiles = Array.from(files).filter(f => f.type === 'application/pdf');
            if (pdfFiles.length === 0) {
                alert('Silakan unggah file PDF yang valid.');
                return;
            }
            // Merge files, avoiding duplicates by name
            pdfFiles.forEach(file => {
                if (!selectedFiles.some(f => f.name === file.name)) {
                    selectedFiles.push(file);
                }
            });
        }
        renderFileList();
    }
    
    function renderFileList() {
        fileList.innerHTML = '';
        selectedFiles.forEach((file, index) => {
            const item = document.createElement('div');
            item.className = 'file-item';
            
            const sizeKB = (file.size / 1024).toFixed(1);
            
            item.innerHTML = `
                <div class="file-info">
                    <span class="file-icon">📄</span>
                    <div>
                        <div class="file-name" title="${file.name}">${file.name}</div>
                        <div class="file-size">${sizeKB} KB</div>
                    </div>
                </div>
                <button type="button" class="remove-file" data-index="${index}">&times;</button>
            `;
            fileList.appendChild(item);
        });
        
        // Bind remove actions
        document.querySelectorAll('.remove-file').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const index = parseInt(btn.dataset.index);
                selectedFiles.splice(index, 1);
                renderFileList();
            });
        });
        
        btnAnalyze.disabled = selectedFiles.length === 0;
    }
    
    function resetDropzone() {
        selectedFiles = [];
        fileList.innerHTML = '';
        btnAnalyze.disabled = true;
    }
    
    function hideAllResults() {
        singleResult.style.display = 'none';
        bulkResult.style.display = 'none';
        historyResult.style.display = 'none';
        loaderContainer.style.display = 'none';
        emptyState.style.display = 'none';
    }
    
    // PDF Text Extraction Helper
    async function extractTextFromPDF(file) {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        let fullText = '';
        
        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            const pageText = textContent.items.map(item => item.str).join(' ');
            fullText += pageText + '\n';
        }
        
        return fullText.trim();
    }
    
    // Primary Button Click: Run Analysis
    btnAnalyze.addEventListener('click', async () => {
        if (selectedFiles.length === 0) return;
        
        hideAllResults();
        
        if (currentMode === 'single') {
            await runSingleAnalysis();
        } else {
            await runBulkAnalysis();
        }
    });
    
    // SINGLE ANALYSIS FLOW
    async function runSingleAnalysis() {
        const file = selectedFiles[0];
        loaderContainer.style.display = 'flex';
        loaderTitle.textContent = 'Mengekstrak teks CV...';
        loaderProgress.textContent = file.name;
        
        let cvText = '';
        try {
            cvText = await extractTextFromPDF(file);
            if (!cvText) {
                throw new Error('PDF tidak memiliki konten teks yang dapat diekstrak.');
            }
        } catch (err) {
            alert(`Gagal mengekstrak PDF: ${err.message}`);
            hideAllResults();
            emptyState.style.display = 'flex';
            return;
        }
        
        loaderTitle.textContent = 'Menganalisis dengan Groq AI...';
        loaderProgress.textContent = 'Harap tunggu beberapa detik';
        
        try {
            const response = await fetch('api/analyze', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    cv_text: cvText,
                    job_description: jdText.value.trim(),
                    mode: 'single',
                    api_key: apiKeyInput.value.trim(),
                    filename: file.name
                })
            });
            
            const result = await response.json();
            
            if (!response.ok) {
                throw new Error(result.error || 'Server error.');
            }
            
            renderSingleResult(result);
            
        } catch (err) {
            alert(`Gagal melakukan analisis: ${err.message}`);
            hideAllResults();
            emptyState.style.display = 'flex';
        }
    }
    
    function renderSingleResult(data) {
        hideAllResults();
        singleResult.style.display = 'block';
        
        // 1. Fill Header details
        document.getElementById('resCandidateName').textContent = data.candidate_name || 'Kandidat';
        
        // Contact details
        const contactDiv = document.getElementById('resContact');
        let contactHtml = '';
        if (data.candidate_contact) {
            const c = data.candidate_contact;
            if (c.email) contactHtml += `<span class="meta-item">📧 <a href="mailto:${c.email}">${c.email}</a></span>`;
            if (c.phone) contactHtml += `<span class="meta-item">📞 ${c.phone}</span>`;
            if (c.links && c.links.length > 0) {
                c.links.forEach(link => {
                    let clean = link.replace(/https?:\/\/(www\.)?/, '');
                    contactHtml += `<span class="meta-item">🔗 <a href="${link}" target="_blank">${clean}</a></span>`;
                });
            }
        }
        contactDiv.innerHTML = contactHtml;
        
        // 2. Score dial animation
        const scoreVal = data.ats_score || 0;
        const offset = 314 - (314 * scoreVal) / 100;
        const progressCircle = document.querySelector('.score-progress');
        progressCircle.style.strokeDashoffset = offset;
        document.getElementById('resScoreVal').textContent = scoreVal;
        
        // Color based on score
        const scoreTextEl = document.getElementById('resScoreVal');
        if (scoreVal >= 80) scoreTextEl.style.color = 'var(--secondary)';
        else if (scoreVal >= 50) scoreTextEl.style.color = 'var(--warning)';
        else scoreTextEl.style.color = 'var(--danger)';
        
        // 3. Summary
        document.getElementById('resSummary').textContent = data.overall_summary || 'Tidak ada ringkasan.';
        
        // 4. Strengths
        const strengthsList = document.getElementById('resStrengths');
        strengthsList.innerHTML = '';
        if (data.strengths && data.strengths.length > 0) {
            data.strengths.forEach(str => {
                const li = document.createElement('li');
                li.textContent = str;
                strengthsList.appendChild(li);
            });
        } else {
            strengthsList.innerHTML = '<li>Tidak ada kelebihan spesifik yang diidentifikasi.</li>';
        }
        
        // 5. Gaps
        const gapsList = document.getElementById('resGaps');
        gapsList.innerHTML = '';
        if (data.gaps && data.gaps.length > 0) {
            data.gaps.forEach(gap => {
                const li = document.createElement('li');
                li.textContent = gap;
                gapsList.appendChild(li);
            });
        } else {
            gapsList.innerHTML = '<li>Tidak ada celah kompetensi utama yang terdeteksi.</li>';
        }
        
        // 6. Suggestions
        const suggestionsList = document.getElementById('resSuggestions');
        suggestionsList.innerHTML = '';
        if (data.suggestions && data.suggestions.length > 0) {
            data.suggestions.forEach(sug => {
                const li = document.createElement('li');
                li.textContent = sug;
                suggestionsList.appendChild(li);
            });
        } else {
            suggestionsList.innerHTML = '<li>Tidak ada saran tambahan.</li>';
        }
        
        // 7. Skills Matching Badges
        const matchedWrap = document.getElementById('resSkillsMatched');
        const additionalWrap = document.getElementById('resSkillsAdditional');
        const missingWrap = document.getElementById('resSkillsMissing');
        
        matchedWrap.innerHTML = '';
        additionalWrap.innerHTML = '';
        missingWrap.innerHTML = '';
        
        if (data.extracted_skills) {
            const sk = data.extracted_skills;
            if (sk.matched && sk.matched.length > 0) {
                sk.matched.forEach(s => matchedWrap.innerHTML += `<span class="badge matched">${s}</span>`);
            } else { matchedWrap.innerHTML = '<span class="text-dark">Tidak ada</span>'; }
            
            if (sk.additional && sk.additional.length > 0) {
                sk.additional.forEach(s => additionalWrap.innerHTML += `<span class="badge additional">${s}</span>`);
            } else { additionalWrap.innerHTML = '<span class="text-dark">Tidak ada</span>'; }
            
            if (sk.missing && sk.missing.length > 0) {
                sk.missing.forEach(s => missingWrap.innerHTML += `<span class="badge missing">${s}</span>`);
            } else { missingWrap.innerHTML = '<span class="text-dark">Tidak ada</span>'; }
        }
    }
    
    // BULK ANALYSIS FLOW (Queue management)
    async function runBulkAnalysis() {
        bulkResult.style.display = 'block';
        bulkQueueList.innerHTML = '';
        analyzedData = [];
        btnExport.disabled = true;
        
        // Populate queue rendering UI
        selectedFiles.forEach((file, index) => {
            const queueItem = document.createElement('div');
            queueItem.className = 'bulk-queue-item';
            queueItem.id = `queue-item-${index}`;
            queueItem.innerHTML = `
                <div class="bulk-queue-header">
                    <span class="file-name" style="max-width: 300px;">📄 ${file.name}</span>
                    <span class="bulk-queue-status" id="queue-status-${index}">Mengantri...</span>
                </div>
                <div class="progress-bar-wrap">
                    <div class="progress-bar-fill" id="queue-progress-${index}"></div>
                </div>
            `;
            bulkQueueList.appendChild(queueItem);
        });
        
        // Sequential API runner (prevent rate limits)
        for (let i = 0; i < selectedFiles.length; i++) {
            const file = selectedFiles[i];
            const statusEl = document.getElementById(`queue-status-${i}`);
            const progressEl = document.getElementById(`queue-progress-${i}`);
            
            statusEl.className = 'bulk-queue-status loading';
            statusEl.textContent = 'Mengekstrak PDF...';
            progressEl.style.width = '30%';
            
            let cvText = '';
            try {
                cvText = await extractTextFromPDF(file);
                if (!cvText) throw new Error('Kosong');
            } catch (err) {
                statusEl.className = 'bulk-queue-status error';
                statusEl.textContent = 'Gagal ekstraksi PDF';
                progressEl.style.width = '100%';
                progressEl.style.backgroundColor = 'var(--danger)';
                continue;
            }
            
            statusEl.textContent = 'Menganalisis...';
            progressEl.style.width = '60%';
            
            try {
                const response = await fetch('api/analyze', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        cv_text: cvText,
                        job_description: jdText.value.trim(),
                        mode: 'bulk',
                        api_key: apiKeyInput.value.trim(),
                        filename: file.name
                    })
                });
                
                const result = await response.json();
                
                if (!response.ok) throw new Error(result.error || 'Server error');
                
                // Add filename to results
                result.filename = file.name;
                analyzedData.push(result);
                
                statusEl.className = 'bulk-queue-status done';
                statusEl.textContent = `Selesai (${result.ats_score}%)`;
                progressEl.style.width = '100%';
                progressEl.style.backgroundColor = 'var(--secondary)';
                
            } catch (err) {
                statusEl.className = 'bulk-queue-status error';
                statusEl.textContent = `Gagal API: ${err.message}`;
                progressEl.style.width = '100%';
                progressEl.style.backgroundColor = 'var(--danger)';
            }
            
            // Small break between API calls to be polite to the rate limit
            await new Promise(r => setTimeout(r, 800));
        }
        
        // Render comparison table if we have results
        renderBulkComparisonTable();
    }
    
    function renderBulkComparisonTable() {
        // Sort results by score (descending)
        analyzedData.sort((a, b) => b.ats_score - a.ats_score);
        
        bulkTableBody.innerHTML = '';
        
        if (analyzedData.length === 0) {
            bulkTableBody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-dark);">Tidak ada data yang berhasil dianalisis.</td></tr>`;
            return;
        }
        
        analyzedData.forEach((data, index) => {
            const tr = document.createElement('tr');
            
            // Score class
            let scoreClass = 'low';
            if (data.ats_score >= 80) scoreClass = 'high';
            else if (data.ats_score >= 50) scoreClass = 'med';
            
            // Fit status class
            const fitClass = (data.fit_status || 'neutral').toLowerCase().replace(' ', '-');
            
            // Translate fit status to Indonesian
            let fitStatusText = data.fit_status || 'Neutral';
            if (fitStatusText === 'Highly Qualified') fitStatusText = 'Sangat Layak';
            else if (fitStatusText === 'Qualified') fitStatusText = 'Layak';
            else if (fitStatusText === 'Neutral') fitStatusText = 'Netral';
            else if (fitStatusText === 'Underqualified') fitStatusText = 'Kurang Layak';
            
            const skillsHtml = (data.key_skills || []).map(s => `<span class="badge additional" style="font-size:0.75rem; padding: 0.2rem 0.5rem;">${s}</span>`).join(' ');
            
            tr.innerHTML = `
                <td><div class="rank-badge">${index + 1}</div></td>
                <td><strong>${data.candidate_name || 'N/A'}</strong><div style="font-size:0.75rem; color:var(--text-muted);">${data.filename}</div></td>
                <td><span class="score-pill ${scoreClass}">${data.ats_score}%</span></td>
                <td><span class="fit-badge ${fitClass}">${fitStatusText}</span></td>
                <td>${data.experience_years || 'N/A'}</td>
                <td style="max-width: 250px;">${skillsHtml}</td>
                <td style="font-size: 0.8rem; line-height: 1.4; color: var(--text-muted); max-width: 250px;">${data.quick_summary || 'N/A'}</td>
            `;
            bulkTableBody.appendChild(tr);
        });
        
        btnExport.disabled = false;
    }
    
    // EXPORT TO EXCEL
    btnExport.addEventListener('click', () => {
        if (analyzedData.length === 0) return;
        
        // Prepare data rows for SheetJS
        const dataRows = analyzedData.map((row, index) => {
            let fitStatusText = row.fit_status || 'Neutral';
            if (fitStatusText === 'Highly Qualified') fitStatusText = 'Sangat Layak';
            else if (fitStatusText === 'Qualified') fitStatusText = 'Layak';
            else if (fitStatusText === 'Neutral') fitStatusText = 'Netral';
            else if (fitStatusText === 'Underqualified') fitStatusText = 'Kurang Layak';

            return {
                "Rank": index + 1,
                "Nama Kandidat": row.candidate_name || 'N/A',
                "Nama File": row.filename || 'N/A',
                "ATS Score (%)": row.ats_score,
                "Status Kelayakan": fitStatusText,
                "Pengalaman": row.experience_years || 'N/A',
                "Keahlian Utama": (row.key_skills || []).join(', '),
                "Ringkasan": row.quick_summary || 'N/A'
            };
        });
        
        // Create a worksheet
        const worksheet = XLSX.utils.json_to_sheet(dataRows);
        
        // Create a new workbook and append the worksheet
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Analisis CV");
        
        // Auto-fit column widths
        const maxLens = {};
        dataRows.forEach(row => {
            Object.keys(row).forEach(key => {
                const valStr = String(row[key] || '');
                maxLens[key] = Math.max(maxLens[key] || key.length, valStr.length);
            });
        });
        worksheet["!cols"] = Object.keys(maxLens).map(key => ({
            wch: Math.min(Math.max(maxLens[key] + 3, 10), 50)
        }));
        
        // Write the workbook and trigger download
        XLSX.writeFile(workbook, `Perbandingan_CV_Analisis_${new Date().toISOString().slice(0,10)}.xlsx`);
    });

    // ============================================================
    // HISTORY FUNCTIONS
    // ============================================================

    async function loadHistory() {
        hideAllResults();
        historyResult.style.display = 'block';
        historyTableBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted);">⏳ Memuat riwayat...</td></tr>`;

        try {
            const response = await fetch('api/history');
            if (!response.ok) throw new Error('Gagal memuat riwayat.');
            const data = await response.json();
            renderHistory(data);
        } catch (err) {
            historyTableBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--danger);">⚠️ ${err.message}</td></tr>`;
        }
    }

    function renderHistory(data) {
        historyTableBody.innerHTML = '';

        if (!data || data.length === 0) {
            historyTableBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-dark);">📭 Belum ada riwayat analisis. Analisis CV terlebih dahulu.</td></tr>`;
            return;
        }

        data.forEach(row => {
            const tr = document.createElement('tr');

            let scoreClass = 'low';
            if (row.ats_score >= 80) scoreClass = 'high';
            else if (row.ats_score >= 50) scoreClass = 'med';

            const modeLabel = row.mode === 'bulk' ? '👥 Bulk' : '👤 Tunggal';

            // Format date
            const dateObj = new Date(row.created_at);
            const dateStr = dateObj.toLocaleString('id-ID', {
                day: '2-digit', month: 'short', year: 'numeric',
                hour: '2-digit', minute: '2-digit'
            });

            tr.innerHTML = `
                <td style="font-size:0.8rem; color:var(--text-muted); white-space:nowrap;">${dateStr}</td>
                <td>
                    <strong>${row.candidate_name || 'N/A'}</strong>
                    <div style="font-size:0.75rem; color:var(--text-muted);">📄 ${row.filename}</div>
                </td>
                <td><span style="font-size:0.8rem; padding:0.2rem 0.6rem; background:rgba(99,102,241,0.15); color:#818cf8; border-radius:6px;">${modeLabel}</span></td>
                <td><span class="score-pill ${scoreClass}">${row.ats_score}%</span></td>
                <td>
                    <button class="btn-secondary btn-detail" data-id="${row.id}" style="padding:0.4rem 0.8rem; font-size:0.8rem;">
                        🔍 Lihat Detail
                    </button>
                </td>
                <td>
                    <button class="btn-secondary btn-delete-history" data-id="${row.id}" style="padding:0.4rem 0.8rem; font-size:0.8rem; border-color:var(--danger); color:var(--danger);">
                        🗑️ Hapus
                    </button>
                </td>
            `;
            historyTableBody.appendChild(tr);
        });

        // Bind detail buttons
        document.querySelectorAll('.btn-detail').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.dataset.id;
                const row = data.find(r => String(r.id) === String(id));
                if (row) showHistoryDetail(row);
            });
        });

        // Bind delete buttons
        document.querySelectorAll('.btn-delete-history').forEach(btn => {
            btn.addEventListener('click', async () => {
                if (!confirm('Hapus riwayat ini?')) return;
                const id = btn.dataset.id;
                try {
                    const res = await fetch(`api/history?id=${id}`, { method: 'DELETE' });
                    const result = await res.json();
                    if (result.success) loadHistory();
                    else alert(result.error || 'Gagal menghapus riwayat.');
                } catch (err) {
                    alert('Gagal menghapus riwayat: ' + err.message);
                }
            });
        });
    }

    // Show analysis detail in a modal overlay
    function showHistoryDetail(row) {
        const details = row.details || {};
        const mode = row.mode;

        let contentHtml = '';

        if (mode === 'single') {
            const strengths = (details.strengths || []).map(s => `<li>${s}</li>`).join('') || '<li>Tidak ada data</li>';
            const gaps = (details.gaps || []).map(g => `<li>${g}</li>`).join('') || '<li>Tidak ada data</li>';
            const suggestions = (details.suggestions || []).map(s => `<li>${s}</li>`).join('') || '<li>Tidak ada data</li>';
            const sk = details.extracted_skills || {};
            const matchedBadges = (sk.matched || []).map(s => `<span class="badge matched">${s}</span>`).join('') || '<span style="color:var(--text-dark)">Tidak ada</span>';
            const addBadges = (sk.additional || []).map(s => `<span class="badge additional">${s}</span>`).join('') || '<span style="color:var(--text-dark)">Tidak ada</span>';
            const missBadges = (sk.missing || []).map(s => `<span class="badge missing">${s}</span>`).join('') || '<span style="color:var(--text-dark)">Tidak ada</span>';

            contentHtml = `
                <div class="detail-card summary-card" style="margin-bottom:1rem;">
                    <h3 style="color:var(--primary); margin-bottom:0.5rem;">📝 Ringkasan Kecocokan</h3>
                    <p style="font-size:0.9rem; line-height:1.6;">${details.overall_summary || 'Tidak ada ringkasan.'}</p>
                </div>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:1rem; margin-bottom:1rem;">
                    <div class="detail-card strengths">
                        <h3 style="margin-bottom:0.5rem;">✅ Kelebihan CV</h3>
                        <ul class="bullet-list">${strengths}</ul>
                    </div>
                    <div class="detail-card gaps">
                        <h3 style="margin-bottom:0.5rem;">⚠️ Celah &amp; Kekurangan</h3>
                        <ul class="bullet-list">${gaps}</ul>
                    </div>
                </div>
                <div class="detail-card suggestions-card" style="margin-bottom:1rem;">
                    <h3 style="color:var(--primary); margin-bottom:0.5rem;">💡 Saran Perbaikan</h3>
                    <ul class="bullet-list">${suggestions}</ul>
                </div>
                <div class="detail-card">
                    <h3 style="margin-bottom:0.75rem;">🔍 Kata Kunci</h3>
                    <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:0.75rem;">
                        <div><h4 style="font-size:0.8rem; color:var(--secondary); margin-bottom:0.3rem;">Matched</h4><div class="badges-wrap">${matchedBadges}</div></div>
                        <div><h4 style="font-size:0.8rem; color:#818cf8; margin-bottom:0.3rem;">Additional</h4><div class="badges-wrap">${addBadges}</div></div>
                        <div><h4 style="font-size:0.8rem; color:var(--danger); margin-bottom:0.3rem;">Missing</h4><div class="badges-wrap">${missBadges}</div></div>
                    </div>
                </div>
            `;
        } else {
            // bulk mode
            const skills = (details.key_skills || []).map(s => `<span class="badge additional">${s}</span>`).join(' ') || '-';
            contentHtml = `
                <div class="detail-card summary-card">
                    <h3 style="color:var(--primary); margin-bottom:0.75rem;">📊 Ringkasan Singkat</h3>
                    <p style="font-size:0.9rem; line-height:1.6;">${details.quick_summary || 'Tidak ada ringkasan.'}</p>
                    <div style="margin-top:0.75rem;">
                        <p style="font-size:0.85rem; color:var(--text-muted);">⏱️ Pengalaman: <strong>${details.experience_years || 'N/A'}</strong></p>
                    </div>
                    <div style="margin-top:0.5rem;">
                        <p style="font-size:0.85rem; color:var(--text-muted); margin-bottom:0.4rem;">🛠️ Keahlian Utama:</p>
                        <div class="badges-wrap">${skills}</div>
                    </div>
                </div>
            `;
        }

        const existingModal = document.getElementById('historyModal');
        if (existingModal) existingModal.remove();

        const modal = document.createElement('div');
        modal.id = 'historyModal';
        modal.style.cssText = `
            position: fixed; inset: 0; z-index: 9999;
            background: rgba(0,0,0,0.7); backdrop-filter: blur(6px);
            display: flex; align-items: center; justify-content: center;
            padding: 1.5rem; animation: fadeIn 0.2s ease;
        `;
        modal.innerHTML = `
            <div style="
                background: var(--card-bg); border: 1px solid var(--card-border-glow);
                border-radius: 20px; padding: 2rem; max-width: 760px; width: 100%;
                max-height: 85vh; overflow-y: auto; position: relative;
                backdrop-filter: blur(20px);
            ">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:1.5rem;">
                    <div>
                        <h2 style="font-family:var(--font-heading); font-size:1.3rem; color:var(--text-main);">
                            ${row.candidate_name || 'Kandidat'}
                        </h2>
                        <p style="font-size:0.8rem; color:var(--text-muted); margin-top:0.25rem;">📄 ${row.filename}</p>
                    </div>
                    <div style="display:flex; align-items:center; gap:1rem;">
                        <span class="score-pill ${row.ats_score >= 80 ? 'high' : row.ats_score >= 50 ? 'med' : 'low'}" style="font-size:1rem; padding:0.4rem 1rem;">
                            ${row.ats_score}%
                        </span>
                        <button id="closeHistoryModal" style="
                            background: rgba(255,255,255,0.1); border: 1px solid var(--card-border);
                            color: var(--text-main); width: 36px; height: 36px; border-radius: 50%;
                            cursor: pointer; font-size: 1.2rem; display: flex; align-items: center; justify-content: center;
                        ">✕</button>
                    </div>
                </div>
                ${contentHtml}
            </div>
        `;

        document.body.appendChild(modal);
        document.getElementById('closeHistoryModal').addEventListener('click', () => modal.remove());
        modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
    }

    // Clear all history
    btnClearHistory.addEventListener('click', async () => {
        if (!confirm('Hapus SEMUA riwayat analisis? Tindakan ini tidak dapat dibatalkan.')) return;
        try {
            const res = await fetch('api/history', { method: 'DELETE' });
            const result = await res.json();
            if (result.success) loadHistory();
            else alert(result.error || 'Gagal menghapus semua riwayat.');
        } catch (err) {
            alert('Terjadi kesalahan: ' + err.message);
        }
    });
});
