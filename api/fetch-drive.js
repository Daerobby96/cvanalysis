/**
 * Vercel Serverless Function: Fetch Google Drive PDF (CORS proxy)
 * Replaces: api/fetch_drive.php
 */

module.exports = async (req, res) => {
    // CORS preflight
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    const rawUrl = req.query.url || '';

    if (!rawUrl) {
        return res.status(400).json({ error: 'Parameter URL wajib diisi.' });
    }

    // Extract Google Drive File ID from various URL formats
    let fileId = '';
    const fileMatch = rawUrl.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    const idMatch   = rawUrl.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    const directId  = rawUrl.match(/^[a-zA-Z0-9_-]{25,50}$/);

    if (fileMatch)      fileId = fileMatch[1];
    else if (idMatch)   fileId = idMatch[1];
    else if (directId)  fileId = rawUrl.trim();

    if (!fileId) {
        return res.status(400).json({
            error: 'Tautan Google Drive atau ID File tidak valid. Pastikan setelan berbagi berkas aktif untuk publik.'
        });
    }

    // Attempt download with retry for large-file confirmation page
    const downloadUrl = `https://docs.google.com/uc?export=download&id=${fileId}&confirm=t`;

    let pdfResponse;
    try {
        pdfResponse = await fetch(downloadUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
            },
            redirect: 'follow'
        });
    } catch (err) {
        return res.status(500).json({ error: `Gagal mengunduh berkas dari Google Drive: ${err.message}` });
    }

    const contentType = pdfResponse.headers.get('content-type') || '';

    // If Google returns an HTML page instead of PDF, warn the user
    if (contentType.includes('text/html')) {
        return res.status(400).json({
            error: 'Tidak dapat mengunduh berkas PDF. Google Drive mengembalikan halaman HTML. Pastikan setelan berbagi diatur ke "Siapa saja yang memiliki link dapat melihat".'
        });
    }

    const pdfBuffer = await pdfResponse.arrayBuffer();
    const pdfBytes  = Buffer.from(pdfBuffer);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', pdfBytes.length);
    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.status(200).send(pdfBytes);
};
