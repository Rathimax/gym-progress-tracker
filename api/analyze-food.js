import { checkRateLimit } from './rateLimit.js';
import { authenticateRequest } from './auth.js';

export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ success: false, error: 'Method Not Allowed' });
    }

    try {
        // 1. Authenticate user
        const user = await authenticateRequest(req, res);
        if (!user) return; // 401 response already sent

        // 2. Check user-bound rate limit
        const rateLimitResult = await checkRateLimit(req, 'analyze-food');
        if (!rateLimitResult.allowed) {
            res.setHeader('Retry-After', rateLimitResult.retryAfter ?? 60);
            return res.status(429).json({ success: false, error: rateLimitResult.message || 'Too Many Requests' });
        }

        // 3. Validate API Key
        const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
        if (!GEMINI_API_KEY) {
            console.error('[analyze-food] GEMINI_API_KEY is not set.');
            return res.status(500).json({
                success: false,
                error: 'Server configuration error: AI service key not configured.'
            });
        }

        // 4. Validate request body
        const { imageBase64, mimeType, userNotes, quantityHint, details } = req.body || {};

        if (!imageBase64 || typeof imageBase64 !== 'string') {
            return res.status(400).json({ success: false, error: 'Missing or invalid imageBase64 payload.' });
        }
        
        const validMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
        if (!mimeType || !validMimes.includes(mimeType.toLowerCase())) {
            return res.status(400).json({ success: false, error: 'Invalid or unsupported image mimeType. Please use JPEG, PNG, or WebP.' });
        }

        if (imageBase64.length > 5_000_000) {
            return res.status(413).json({ success: false, error: 'Image is too large. Please use an image under ~3.7MB.' });
        }

        // Build safe context lines with sanitization and length limits
        const contextLines = [];
        const cleanQuantity = String(quantityHint || '').trim().slice(0, 100).replace(/[<>{}]/g, '');
        if (cleanQuantity) {
            contextLines.push(`- User-specified portion/quantity: "${cleanQuantity}"`);
        }
        const cleanNotes = String(userNotes || details || '').trim().slice(0, 300).replace(/[<>{}]/g, '');
        if (cleanNotes) {
            contextLines.push(`- User meal/cooking details & ingredients: "${cleanNotes}"`);
        }

        let contextPrompt = '';
        if (contextLines.length > 0) {
            contextPrompt = `\n\n<meal_details>\n${contextLines.join('\n')}\n</meal_details>\n\nIMPORTANT: Use the user-provided portion size, ingredients, and preparation details above to calibrate your estimation with high accuracy. If the user specified an exact quantity (e.g. "200g", "2 pieces", "1 bowl") or cooking method (e.g. "olive oil", "no sugar"), calculate the calories and macronutrients strictly tailored to that specific portion and recipe. Set "estimatedQuantity" to match or refine the user's quantity.\n`;
        }

        const promptText = `Analyze this food image and provide nutritional estimates.${contextPrompt}
Identify the dish and estimate total calories, protein, carbs, and fat in grams.
If multiple items are present on the plate, provide the combined total sum.
If the image does not contain any food, describe what you see in the 'food' field and set all numeric values to 0.`;

        const geminiBody = {
            contents: [{
                parts: [
                    { text: promptText },
                    {
                        inline_data: {
                            mime_type: mimeType.toLowerCase(),
                            data: imageBase64
                        }
                    }
                ]
            }],
            generationConfig: {
                temperature: 0.1,
                responseMimeType: "application/json",
                responseSchema: {
                    type: "OBJECT",
                    properties: {
                        food: { type: "STRING", description: "Name of the detected dish or item" },
                        estimatedQuantity: { type: "STRING", description: "Portion or serving description (e.g., '1 bowl, 250g')" },
                        calories: { type: "INTEGER", description: "Total estimated calories in kcal" },
                        protein: { type: "NUMBER", description: "Total estimated protein in grams" },
                        carbs: { type: "NUMBER", description: "Total estimated carbohydrates in grams" },
                        fat: { type: "NUMBER", description: "Total estimated fats in grams" }
                    },
                    required: ["food", "estimatedQuantity", "calories", "protein", "carbs", "fat"]
                }
            }
        };

        // Candidate models with fallback on high-demand / transient errors
        const candidateModels = ['gemini-2.5-flash', 'gemini-3.5-flash'];
        let rawText = '';
        let lastStatus = 0;
        let lastErrorText = '';

        for (const model of candidateModels) {
            const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`;
            try {
                const aiRes = await fetch(geminiUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(geminiBody)
                });

                if (aiRes.ok) {
                    const aiData = await aiRes.json();
                    rawText = aiData.candidates?.[0]?.content?.parts?.[0]?.text || '';
                    if (rawText) break;
                } else {
                    lastStatus = aiRes.status;
                    lastErrorText = await aiRes.text();
                    console.warn(`[analyze-food] Model ${model} returned non-OK status ${lastStatus}:`, lastErrorText);

                    if (lastStatus === 503 || lastStatus === 429 || lastStatus === 500 || lastStatus === 502) {
                        continue;
                    } else {
                        break;
                    }
                }
            } catch (networkErr) {
                console.warn(`[analyze-food] Network error with ${model}:`, networkErr.message);
            }
        }

        if (!rawText) {
            return res.status(502).json({
                success: false,
                error: 'AI vision service is temporarily unavailable. Please try again in a few moments.'
            });
        }

        // Clean & parse strictly guaranteed JSON
        let parsedJson;
        try {
            parsedJson = JSON.parse(rawText.trim());
        } catch (parseErr) {
            console.error('[analyze-food] JSON parse error:', parseErr, rawText);
            return res.status(500).json({
                success: false,
                error: 'AI response could not be parsed. Please try with a clearer photo.'
            });
        }

        return res.status(200).json({ success: true, data: parsedJson });

    } catch (error) {
        console.error('[analyze-food] Unhandled error:', error);
        return res.status(500).json({
            success: false,
            error: 'Internal server error during food analysis.',
            details: error.message
        });
    }
}
