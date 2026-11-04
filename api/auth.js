import { createRemoteJWKSet, jwtVerify } from 'jose';

const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'fittrack-app-f45d8';
const GOOGLE_JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

// Cache remote JWKS
const JWKS = createRemoteJWKSet(new URL(GOOGLE_JWKS_URL));

/**
 * Verifies a Firebase Authentication ID token (RS256 JWT) against Google's public JWKS.
 * @param {string} token
 * @returns {Promise<object>} payload
 */
export async function verifyFirebaseToken(token) {
    if (!token || typeof token !== 'string') {
        throw new Error('Token is missing or not a string');
    }

    const { payload } = await jwtVerify(token, JWKS, {
        issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
        audience: FIREBASE_PROJECT_ID,
    });

    return payload;
}

/**
 * Extracts and verifies the Bearer token from the incoming request.
 * If authentication fails, it writes a 401 response and returns null.
 * If authentication succeeds, it attaches req.user and returns the payload.
 *
 * @param {object} req - Express request
 * @param {object} res - Express response
 * @returns {Promise<object|null>} user payload or null if unauthorized
 */
export async function authenticateRequest(req, res) {
    const authHeader = req.headers.authorization || req.headers.Authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        // Optional local development bypass ONLY if explicitly enabled
        if (process.env.NODE_ENV === 'development' && process.env.ALLOW_ANON_DEV === 'true') {
            console.warn('[auth] WARNING: Dev anonymous bypass active (ALLOW_ANON_DEV=true).');
            req.user = { uid: 'dev-user-local', email: 'dev@local.gym' };
            return req.user;
        }

        res.status(401).json({
            error: 'Unauthorized: Authentication token is required.',
            code: 'AUTH_TOKEN_MISSING'
        });
        return null;
    }

    const token = authHeader.split(' ')[1]?.trim();

    try {
        const payload = await verifyFirebaseToken(token);
        req.user = {
            uid: payload.sub,
            email: payload.email,
            name: payload.name || payload.displayName,
            picture: payload.picture,
            ...payload
        };
        return req.user;
    } catch (err) {
        console.warn('[auth] Token verification failed:', err.message);
        res.status(401).json({
            error: 'Unauthorized: Invalid or expired authentication token.',
            code: 'AUTH_TOKEN_INVALID'
        });
        return null;
    }
}

