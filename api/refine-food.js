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
        const rateLimitResult = await checkRateLimit(req, 'refine-food');
        if (!rateLimitResult.allowed) {
            res.setHeader('Retry-After', rateLimitResult.retryAfter ?? 60);
            return res.status(429).json({ success: false, error: rateLimitResult.message || 'Too Many Requests' });
        }

        const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
        if (!GEMINI_API_KEY) {
            return res.status(500).json({
                success: false,
                error: 'Server configuration error: AI service key not configured.'
            });
        }

        const {
            currentFood,
            quantity,
            calories,
            protein,
            carbs,
            fat,
            correction
        } = req.body || {};

        if (!correction || typeof correction !== 'string' || !correction.trim()) {
            return res.status(400).json({
                success: false,
                error: 'Correction note is required.'
            });
        }

        if (correction.length > 500) {
            return res.status(400).json({
                success: false,
                error: 'Correction is too long (maximum 500 characters allowed).'
            });
        }

        const cleanFood = String(currentFood || 'Food item').slice(0, 100).replace(/[<>{}]/g, '');
        const cleanQuantity = String(quantity || '').slice(0, 100).replace(/[<>{}]/g, '');
        const cleanCorrection = correction.trim().slice(0, 500).replace(/[<>{}]/g, '');

        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`;

        const baseJson = {
            food: cleanFood,
            estimatedQuantity: cleanQuantity,
            calories: typeof calories === 'number' ? Math.round(calories) : 0,
            protein: typeof protein === 'number' ? Math.round(protein * 10) / 10 : 0,
            carbs: typeof carbs === 'number' ? Math.round(carbs * 10) / 10 : 0,
            fat: typeof fat === 'number' ? Math.round(fat * 10) / 10 : 0
        };

        const promptText = `A food estimation was previously generated with these values:
${JSON.stringify(baseJson, null, 2)}

The user provided this correction/refinement:
<user_correction>
${cleanCorrection}
</user_correction>

Recalculate and update the nutrition estimates according to the user's correction:
1. Update "food" to match the corrected dish/preparation.
2. Update "estimatedQuantity" if specified or implied by the correction.
3. Update "calories", "protein", "carbs", and "fat" to realistic nutritional values for the corrected meal and portion.`;

        const geminiBody = {
            contents: [{
                parts: [{ text: promptText }]
            }],
            generationConfig: {
                temperature: 0.1,
                responseMimeType: "application/json",
                responseSchema: {
                    type: "OBJECT",
                    properties: {
                        food: { type: "STRING", description: "Corrected name of the dish" },
                        estimatedQuantity: { type: "STRING", description: "Portion or serving description" },
                        calories: { type: "INTEGER", description: "Total calories in kcal" },
                        protein: { type: "NUMBER", description: "Protein in grams" },
                        carbs: { type: "NUMBER", description: "Carbohydrates in grams" },
                        fat: { type: "NUMBER", description: "Fats in grams" }
                    },
                    required: ["food", "estimatedQuantity", "calories", "protein", "carbs", "fat"]
                }
            }
        };

        const aiRes = await fetch(geminiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(geminiBody)
        });

        if (!aiRes.ok) {
            const errorText = await aiRes.text();
            console.error(`[refine-food] Gemini API error:`, errorText);
            return res.status(502).json({
                success: false,
                error: 'AI refinement service temporarily unavailable.'
            });
        }

        const aiData = await aiRes.json();
        const rawText = aiData.candidates?.[0]?.content?.parts?.[0]?.text || '';
        
        let parsedJson;
        try {
            parsedJson = JSON.parse(rawText.trim());
        } catch (parseErr) {
            return res.status(500).json({
                success: false,
                error: 'AI refinement response could not be parsed.'
            });
        }

        return res.status(200).json({ success: true, data: parsedJson });
    } catch (error) {
        console.error('[refine-food] Unhandled error:', error);
        return res.status(500).json({
            success: false,
            error: 'Internal server error during food refinement.',
            details: error.message
        });
    }
}
