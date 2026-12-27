import { checkRateLimit } from './rateLimit.js';
import { authenticateRequest } from './auth.js';

const ALLOWED_CATEGORIES = new Set([
    'UI / Layout',
    'Workout Log',
    'Diet / Water',
    'Login / Sync',
    'Other'
]);

const ALLOWED_IMAGE_TYPES = new Set([
    'image/jpeg',
    'image/png',
    'image/webp'
]);

const MAX_ATTACHMENT_BYTES = 3 * 1024 * 1024; // 3 MB safety cap (FormSubmit limit is 5 MB)

const clip = (val, max = 300) => String(val ?? '').trim().slice(0, max);

const sanitizeFilename = (name, mimeType) => {
    const ext = mimeType === 'image/png' ? 'png' : (mimeType === 'image/webp' ? 'webp' : 'jpg');
    const base = String(name || 'screenshot')
        .replace(/\.[^.]+$/, '')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 48) || 'screenshot';
    return `${base}.${ext}`;
};

export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method Not Allowed' });
    }

    try {
        // 1. Authenticate user token (consistent with all other API endpoints)
        const user = await authenticateRequest(req, res);
        if (!user) return; // 401 response already sent

        // 2. Rate-limit bug report submissions per user (3 per 10 min)
        const rateLimitResult = await checkRateLimit(req, 'report-bug');
        if (!rateLimitResult.allowed) {
            res.setHeader('Retry-After', rateLimitResult.retryAfter ?? 600);
            return res.status(429).json({
                error: 'Too many bug reports sent recently. Please try again in a few minutes.'
            });
        }

        const TO_EMAIL = (process.env.BUG_REPORT_TO_EMAIL || '')
            .replace(/^["']|["']$/g, '')
            .trim();
        if (!TO_EMAIL) {
            console.warn('[report-bug] Missing BUG_REPORT_TO_EMAIL environment variable.');
            return res.status(503).json({
                error: 'Bug report email is not configured yet. Add BUG_REPORT_TO_EMAIL to your .env / Vercel settings.'
            });
        }

        // 3. Validate & sanitize payload
        const body = req.body || {};
        const category = ALLOWED_CATEGORIES.has(body.category) ? body.category : 'Other';
        const description = typeof body.description === 'string' ? body.description.trim() : '';

        if (description.length < 5) {
            return res.status(400).json({ error: 'Please describe the bug (at least 5 characters).' });
        }
        if (description.length > 1500) {
            return res.status(400).json({ error: 'Description is too long (max 1,500 characters).' });
        }

        // Optional screenshot validation (data URL)
        let attachment = null;
        if (body.screenshot && typeof body.screenshot === 'object' && body.screenshot.dataUrl) {
            const rawUrl = String(body.screenshot.dataUrl);
            const match = rawUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
            if (!match || !ALLOWED_IMAGE_TYPES.has(match[1])) {
                return res.status(400).json({ error: 'Invalid screenshot format. Please attach a PNG, JPG, or WebP image.' });
            }
            const mimeType = match[1];
            const buffer = Buffer.from(match[2], 'base64');
            if (buffer.length === 0) {
                return res.status(400).json({ error: 'Attached screenshot appears to be empty.' });
            }
            if (buffer.length > MAX_ATTACHMENT_BYTES) {
                return res.status(400).json({ error: 'Screenshot is too large (max 3 MB).' });
            }
            attachment = {
                buffer,
                mimeType,
                fileName: sanitizeFilename(body.screenshot.fileName, mimeType)
            };
        }

        const rawCtx = body.context && typeof body.context === 'object' ? body.context : {};
        const ctx = {
            mode: clip(rawCtx.mode, 30) || 'unknown',
            activeView: clip(rawCtx.activeView, 60) || 'unknown',
            screenSize: clip(rawCtx.screenSize, 40) || 'unknown',
            theme: clip(rawCtx.theme, 20) || 'unknown',
            inputStyle: clip(rawCtx.inputStyle, 20) || 'unknown',
            userAgent: clip(rawCtx.userAgent, 300) || clip(req.headers['user-agent'], 300) || 'unknown',
            pageUrl: clip(rawCtx.pageUrl, 240) || 'unknown',
            reportedAt: clip(rawCtx.reportedAt, 60) || new Date().toISOString()
        };

        const reporterEmail = clip(user.email || '', 200);
        const reporterUid = clip(user.uid || '', 120);
        const subject = `[FitTrack Bug] ${category} — ${clip(description.replace(/\s+/g, ' '), 60)}`;

        // FormSubmit requires a valid Origin/Referer header when called from a backend
        const siteOrigin = req.headers.origin
            || (req.headers.host ? `https://${req.headers.host}` : 'https://fittrack-app.vercel.app');
        const siteReferer = req.headers.referer || `${siteOrigin}/`;

        const fields = {
            _subject: subject,
            _template: 'table',
            _captcha: 'false',
            ...(reporterEmail ? { _replyto: reporterEmail } : {}),
            Category: category,
            Description: description,
            Reporter: reporterEmail || 'N/A',
            'User ID': reporterUid || 'N/A',
            Mode: ctx.mode,
            'Active View': ctx.activeView,
            'Screen Size': ctx.screenSize,
            Theme: ctx.theme,
            'Input Style': ctx.inputStyle,
            'Page URL': ctx.pageUrl,
            'Reported At': ctx.reportedAt,
            Browser: ctx.userAgent,
            Screenshot: attachment ? `Attached (${attachment.fileName})` : 'None'
        };

        let fsRes;
        if (attachment) {
            // Multipart POST to FormSubmit for real file attachments
            const formData = new FormData();
            Object.entries(fields).forEach(([k, v]) => formData.append(k, String(v)));
            formData.append(
                'attachment',
                new Blob([attachment.buffer], { type: attachment.mimeType }),
                attachment.fileName
            );
            const formSubmitUrl = `https://formsubmit.co/${encodeURIComponent(TO_EMAIL)}`;
            fsRes = await fetch(formSubmitUrl, {
                method: 'POST',
                headers: {
                    'Accept': 'application/json',
                    'Origin': siteOrigin,
                    'Referer': siteReferer,
                    'User-Agent': req.headers['user-agent'] || 'Mozilla/5.0 (compatible; FitTrack/1.0)'
                },
                body: formData
            });
        } else {
            // Fast JSON AJAX POST when no screenshot is attached
            const formSubmitUrl = `https://formsubmit.co/ajax/${encodeURIComponent(TO_EMAIL)}`;
            fsRes = await fetch(formSubmitUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'Origin': siteOrigin,
                    'Referer': siteReferer,
                    'User-Agent': req.headers['user-agent'] || 'Mozilla/5.0 (compatible; FitTrack/1.0)'
                },
                body: JSON.stringify(fields)
            });
        }

        const rawText = await fsRes.text();
        let data = {};
        try {
            data = JSON.parse(rawText);
        } catch {
            // FormSubmit occasionally returns HTML confirmation on multipart POST
            if (fsRes.ok && rawText.toLowerCase().includes('activation')) {
                return res.status(200).json({
                    success: true,
                    needsActivation: true,
                    message: 'One-time activation email sent to the developer inbox. Click it to activate future reports.'
                });
            }
            if (fsRes.ok && attachment) {
                return res.status(200).json({ success: true });
            }
        }

        const msg = String(data?.message || '');
        const ok = data?.success === true || data?.success === 'true';

        if (msg.toLowerCase().includes('activation')) {
            return res.status(200).json({
                success: true,
                needsActivation: true,
                message: 'One-time activation email sent to the developer inbox. Click it to activate future reports.'
            });
        }

        if (!fsRes.ok || (!ok && Object.keys(data).length > 0)) {
            console.error('[report-bug] FormSubmit error:', fsRes.status, data || rawText.slice(0, 300));
            return res.status(502).json({
                error: msg || `Could not send bug report email right now (upstream ${fsRes.status}).`
            });
        }

        return res.status(200).json({ success: true });
    } catch (error) {
        console.error('[report-bug] Unexpected error:', error);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
