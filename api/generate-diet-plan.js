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
        const rateLimitResult = await checkRateLimit(req, 'generate-diet-plan');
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
            bmi,
            category,
            weight,
            height,
            age,
            sex,
            goal,
            dietType,
            strictness,
            specialRequirements
        } = req.body || {};

        const numBmi = parseFloat(bmi);
        const numWeight = parseFloat(weight);
        const numHeight = parseFloat(height);

        if (isNaN(numBmi) || isNaN(numWeight) || isNaN(numHeight) || numWeight <= 20 || numHeight <= 50) {
            return res.status(400).json({
                success: false,
                error: 'Missing or invalid biometric data (weight, height, bmi must be valid positive numbers).'
            });
        }

        const cleanGoal = String(goal || 'Maintain').slice(0, 30).replace(/[<>{}]/g, '');
        const cleanCategory = String(category || 'Normal').slice(0, 30).replace(/[<>{}]/g, '');
        const cleanDietType = String(dietType || 'Any').slice(0, 30).replace(/[<>{}]/g, '');
        const cleanStrictness = String(strictness || 'Moderate').slice(0, 30).replace(/[<>{}]/g, '');
        const cleanAge = age ? Math.min(120, Math.max(10, parseInt(age) || 25)) : 'Unknown';
        const cleanSex = (sex === 'male' || sex === 'female') ? sex : 'Not specified';
        
        const cleanRequirements = specialRequirements 
            ? String(specialRequirements).trim().slice(0, 400).replace(/[<>{}]/g, '') 
            : '';

        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`;

        let specialRequirementsSection = '';
        if (cleanRequirements) {
            specialRequirementsSection = `\n<special_requirements>\n${cleanRequirements}\n</special_requirements>\nStrictly respect the special dietary restrictions, allergies, and food preferences inside <special_requirements> above. Never include restricted foods.`;
        }

        const promptText = `Generate a personalized, medically-sound, high-performance daily diet plan based on the following verified biometric data:
- BMI: ${numBmi.toFixed(1)} (${cleanCategory})
- Body Weight: ${numWeight.toFixed(1)} kg
- Height: ${numHeight.toFixed(0)} cm
- Age: ${cleanAge}
- Sex: ${cleanSex}
- Fitness Goal: ${cleanGoal} (Cut/Bulk/Maintain/Recomp)
- Diet Preference: ${cleanDietType} (e.g. Veg, Non-Veg, Vegan, Pescatarian)
- Strictness: ${cleanStrictness}
${specialRequirementsSection}

Create an actionable daily menu with realistic macronutrient and calorie targets.
For each meal in 'meals', provide:
1. 'name': Meal name (e.g. Breakfast, Lunch, Dinner, Snack 1, Snack 2)
2. 'approxCalories': Target calories for this meal
3. 'macros': Exact macronutrient breakdown for this specific meal (protein_g, carbs_g, fats_g)
4. 'items': 2 to 4 specific, appetizing food items with exact portion sizes (e.g. '3 large eggs scrambled with 1 cup spinach', '2 slices 100% whole wheat toast', '1 medium apple')`;

        const geminiBody = {
            contents: [{
                parts: [{ text: promptText }]
            }],
            generationConfig: {
                temperature: 0.2,
                responseMimeType: "application/json",
                responseSchema: {
                    type: "OBJECT",
                    properties: {
                        summary: { type: "STRING", description: "1-2 sentence motivating summary of the diet strategy" },
                        dailyCalorieTarget: { type: "INTEGER", description: "Target daily calories in kcal" },
                        macros: {
                            type: "OBJECT",
                            properties: {
                                protein_g: { type: "INTEGER", description: "Target daily protein in grams" },
                                carbs_g: { type: "INTEGER", description: "Target daily carbohydrates in grams" },
                                fats_g: { type: "INTEGER", description: "Target daily fats in grams" }
                            },
                            required: ["protein_g", "carbs_g", "fats_g"]
                        },
                        meals: {
                            type: "ARRAY",
                            items: {
                                type: "OBJECT",
                                properties: {
                                    name: { type: "STRING", description: "Meal name (e.g., Breakfast, Lunch, Post-workout, Dinner)" },
                                    items: {
                                        type: "ARRAY",
                                        items: { type: "STRING" },
                                        description: "Food items and portion recommendations with exact quantities"
                                    },
                                    approxCalories: { type: "INTEGER", description: "Approximate calories for this meal" },
                                    macros: {
                                        type: "OBJECT",
                                        properties: {
                                            protein_g: { type: "INTEGER", description: "Protein in grams for this meal" },
                                            carbs_g: { type: "INTEGER", description: "Carbohydrates in grams for this meal" },
                                            fats_g: { type: "INTEGER", description: "Fats in grams for this meal" }
                                        },
                                        required: ["protein_g", "carbs_g", "fats_g"]
                                    }
                                },
                                required: ["name", "items", "approxCalories", "macros"]
                            }
                        },
                        notes: {
                            type: "ARRAY",
                            items: { type: "STRING" },
                            description: "Key practical tips, hydration goals, or timing notes"
                        }
                    },
                    required: ["summary", "dailyCalorieTarget", "macros", "meals", "notes"]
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
            console.error(`[generate-diet-plan] Gemini error (${aiRes.status}):`, errorText);
            return res.status(502).json({
                success: false,
                error: 'AI diet planner service is temporarily unavailable.'
            });
        }

        const aiData = await aiRes.json();
        const rawText = aiData.candidates?.[0]?.content?.parts?.[0]?.text || '';
        
        let parsedJson;
        try {
            parsedJson = JSON.parse(rawText.trim());
        } catch (parseErr) {
            console.error('[generate-diet-plan] JSON parse failed:', rawText);
            return res.status(500).json({
                success: false,
                error: 'AI generated plan could not be parsed.'
            });
        }

        return res.status(200).json({ success: true, planData: parsedJson });
    } catch (error) {
        console.error('[generate-diet-plan] Unhandled error:', error);
        return res.status(500).json({
            success: false,
            error: 'Internal server error during plan generation.',
            details: error.message
        });
    }
}
