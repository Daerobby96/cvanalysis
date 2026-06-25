/**
 * Vercel Serverless Function: CV Analysis Proxy for Groq
 * Replaces: api/analyze.php
 */

const { getPool, initDb } = require('./db');

// Helper: parse raw body from request stream (handles large payloads)
function parseBody(req) {
    return new Promise((resolve, reject) => {
        if (req.body) return resolve(req.body); // Already parsed by Vercel
        let data = '';
        req.on('data', chunk => (data += chunk.toString()));
        req.on('end', () => {
            try { resolve(JSON.parse(data)); }
            catch (e) { reject(new Error('Format JSON tidak valid.')); }
        });
        req.on('error', reject);
    });
}

module.exports = async (req, res) => {
    // CORS preflight
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Metode Tidak Diizinkan. Hanya POST yang didukung.' });
    }

    // Parse input
    let input;
    try {
        input = await parseBody(req);
    } catch (e) {
        return res.status(400).json({ error: 'Format JSON tidak valid.' });
    }

    const cvText       = input.cv_text       || '';
    const jobDesc      = input.job_description || '';
    const mode         = input.mode           || 'single';
    const userApiKey   = input.api_key        || '';
    const filename     = input.filename       || 'Dokumen_CV.pdf';

    // Determine API Key (env var takes priority over user-provided)
    const apiKey = process.env.GROQ_API_KEY || userApiKey;

    if (!apiKey) {
        return res.status(400).json({
            error: 'API Key tidak ditemukan. Silakan atur di Environment Variables Vercel atau masukkan melalui panel pengaturan.'
        });
    }
    if (!cvText) {
        return res.status(400).json({ error: 'Teks konten CV wajib diisi.' });
    }

    // Build system prompt based on mode
    let systemPrompt;
    if (mode === 'bulk') {
        systemPrompt = `Anda adalah pakar ATS (Applicant Tracking System) dan spesialis rekrutmen SDM. \
Analisis teks CV terhadap Deskripsi Pekerjaan (jika tersedia) dan ekstrak informasi yang diperlukan. \
Anda HARUS merespons dengan satu objek JSON yang valid dan berisi kunci yang tepat. Tanpa teks percakapan, tanpa pembungkus markdown di sekitar JSON. \
Anda HARUS menulis semua bidang teks (quick_summary, key_skills, experience_years) dalam Bahasa Indonesia. \
Untuk 'fit_status', gunakan salah satu dari nilai bahasa Inggris berikut agar styling CSS berfungsi dengan benar: 'Highly Qualified', 'Qualified', 'Neutral', 'Underqualified'. \
Skema respons:
{
  "candidate_name": "string (Ekstrak nama kandidat atau gunakan 'Unknown')",
  "ats_score": number (0-100),
  "key_skills": ["string (4 keahlian teratas yang ditemukan)"],
  "experience_years": "string (misal: '3 tahun', 'Tingkat Pemula', dll.)",
  "fit_status": "string (Highly Qualified, Qualified, Neutral, Underqualified)",
  "quick_summary": "string (Maks 2 kalimat evaluasi keseluruhan dalam Bahasa Indonesia)"
}`;
    } else {
        systemPrompt = `Anda adalah pakar ATS (Applicant Tracking System) dan penulis CV profesional. \
Analisis teks CV terhadap Deskripsi Pekerjaan (jika tersedia) atau berikan audit komprehensif kualitas CV. \
Anda HARUS merespons dengan satu objek JSON yang valid. Tanpa teks percakapan, tanpa pembungkus markdown di sekitar JSON. \
Anda HARUS menulis semua bidang teks (overall_summary, strengths, gaps, suggestions, extracted_skills) dalam Bahasa Indonesia. \
Skema respons:
{
  "candidate_name": "string (Ekstrak nama)",
  "candidate_contact": {
     "email": "string atau null",
     "phone": "string atau null",
     "links": ["string (LinkedIn, GitHub, Portfolio)"]
  },
  "ats_score": number (0-100),
  "overall_summary": "string (Ringkasan profesional 3-4 kalimat dalam Bahasa Indonesia)",
  "strengths": ["string (Kelebihan utama kandidat dalam Bahasa Indonesia)"],
  "gaps": ["string (Kata kunci, keahlian, atau pengalaman yang kurang berdasarkan JD dalam Bahasa Indonesia)"],
  "suggestions": ["string (Saran actionable untuk meningkatkan CV dalam Bahasa Indonesia)"],
  "extracted_skills": {
     "matched": ["string (Keahlian dari CV yang cocok dengan JD)"],
     "additional": ["string (Keahlian dalam CV tetapi tidak ada di JD)"],
     "missing": ["string (Keahlian penting di JD yang tidak ada di CV)"]
  }
}`;
    }

    const userContent = `JOB DESCRIPTION:\n${jobDesc || 'Tidak tersedia (evaluasi CV secara umum).'}\n\nCV TEXT CONTENT:\n${cvText}`;

    const payload = {
        model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
        messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user',   content: userContent  }
        ],
        temperature: 0.2,
        response_format: { type: 'json_object' }
    };

    // Call Groq API
    let groqResponse;
    try {
        groqResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type':  'application/json',
                'Authorization': `Bearer ${apiKey}`
            },
            body: JSON.stringify(payload)
        });
    } catch (err) {
        return res.status(500).json({ error: `Eror jaringan saat menghubungi Groq: ${err.message}` });
    }

    if (!groqResponse.ok) {
        const errBody = await groqResponse.json().catch(() => ({}));
        const errMsg  = errBody?.error?.message || 'Eror tidak diketahui dari Groq API.';
        return res.status(groqResponse.status).json({ error: `Eror Groq API: ${errMsg}`, raw: errBody });
    }

    const groqData      = await groqResponse.json();
    const completionText = groqData?.choices?.[0]?.message?.content || '{}';

    // Validate JSON
    let parsedResult;
    try {
        parsedResult = JSON.parse(completionText);
    } catch (e) {
        return res.status(500).json({
            error: 'API mengembalikan format JSON yang tidak valid.',
            raw_text: completionText
        });
    }

    // Save to PostgreSQL (Neon) – non-blocking on error
    try {
        await initDb();
        const pool = getPool();
        await pool.query(
            `INSERT INTO cv_analyses (filename, candidate_name, ats_score, mode, fit_status, experience_years, result_json)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
                filename,
                parsedResult.candidate_name  || 'Unknown',
                parsedResult.ats_score       || 0,
                mode,
                parsedResult.fit_status      || null,
                parsedResult.experience_years || null,
                completionText
            ]
        );
    } catch (dbErr) {
        // Log but don't fail the request — analysis result is still returned
        console.error('DB save error:', dbErr.message);
    }

    return res.status(200).json(parsedResult);
};
