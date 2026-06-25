/**
 * Vercel Serverless Function: CV Analysis History CRUD
 * Replaces: api/history.php
 */

const { getPool, initDb } = require('./db');

module.exports = async (req, res) => {
    // CORS preflight
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    // Initialize DB table if not exists
    try {
        await initDb();
    } catch (err) {
        return res.status(500).json({ error: 'Inisialisasi database gagal: ' + err.message });
    }

    const pool = getPool();

    // ─── GET: Fetch all history ───────────────────────────────────────────────
    if (req.method === 'GET') {
        try {
            const result = await pool.query(
                'SELECT id, filename, candidate_name, ats_score, mode, fit_status, experience_years, result_json, created_at FROM cv_analyses ORDER BY created_at DESC'
            );
            const rows = result.rows.map(row => ({
                ...row,
                details: JSON.parse(row.result_json || '{}'),
                result_json: undefined
            }));
            return res.status(200).json(rows);
        } catch (err) {
            return res.status(500).json({ error: 'Gagal mengambil data riwayat: ' + err.message });
        }
    }

    // ─── DELETE: Remove one or all history records ────────────────────────────
    if (req.method === 'DELETE') {
        const id = req.query.id || '';
        try {
            if (id) {
                await pool.query('DELETE FROM cv_analyses WHERE id = $1', [id]);
                return res.status(200).json({ success: true, message: 'Data riwayat berhasil dihapus.' });
            } else {
                await pool.query('DELETE FROM cv_analyses');
                return res.status(200).json({ success: true, message: 'Semua riwayat berhasil dihapus.' });
            }
        } catch (err) {
            return res.status(500).json({ error: 'Gagal menghapus riwayat: ' + err.message });
        }
    }

    return res.status(405).json({ error: 'Metode tidak diizinkan.' });
};
