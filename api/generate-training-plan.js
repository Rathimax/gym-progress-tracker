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
        const rateLimitResult = await checkRateLimit(req, 'generate-training-plan');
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
            experienceLevel,
            goal,
            daysPerWeek,
            split,
            equipment,
            injury
        } = req.body || {};

        const cleanLevel = ['beginner', 'intermediate', 'advanced'].includes(String(experienceLevel).toLowerCase())
            ? String(experienceLevel).toLowerCase()
            : 'intermediate';

        const cleanGoal = String(goal || 'hypertrophy').slice(0, 30).replace(/[<>{}]/g, '');
        const numDays = Math.min(6, Math.max(2, parseInt(daysPerWeek) || 4));
        const cleanSplit = String(split || 'recommended').slice(0, 30).replace(/[<>{}]/g, '');
        const cleanEquipment = String(equipment || 'gym').slice(0, 30).replace(/[<>{}]/g, '');

        let injuryInstruction = '';
        if (injury && injury.area && injury.area !== 'none') {
            const cleanArea = String(injury.area).slice(0, 40).replace(/[<>{}]/g, '');
            const cleanSeverity = String(injury.severity || 'moderate').slice(0, 30).replace(/[<>{}]/g, '');
            const cleanNotes = String(injury.notes || '').slice(0, 200).replace(/[<>{}]/g, '');
            injuryInstruction = `
<injury_context>
The athlete has an active ${cleanSeverity} injury/pain in their: ${cleanArea}.
Specific notes: ${cleanNotes || 'None provided'}.
CRITICAL SAFETY RULE:
- Strictly AVOID all contraindicated exercises that stress the ${cleanArea}.
- For each substituted exercise, explain in the exercise notes how it protects the ${cleanArea} while still training the target muscles.
- Provide a targeted injury rehabilitation/warmup protocol in the daily warmup notes.
</injury_context>`;
        }

        const promptText = `Generate a comprehensive, scientifically-backed, periodized weekly gym training plan for an athlete with the following profile:
- Experience Level: ${cleanLevel.toUpperCase()} (Beginner = foundational form, compound mastery; Intermediate/Mediocre = progressive overload, volume balance; Advanced = high stimulus-to-fatigue, periodized intensity)
- Primary Goal: ${cleanGoal}
- Training Frequency: ${numDays} days per week
- Workout Split: ${cleanSplit}
- Equipment Access: ${cleanEquipment}
${injuryInstruction}

Requirements:
1. Provide a motivating plan title and 2-sentence overview tailored to their experience level.
2. Provide exactly ${numDays} distinct training days.
3. For each day, provide:
   - dayName (e.g. "Day 1: Upper Body (Chest & Back Focus)")
   - targetMuscles (array of strings, e.g. ["Chest", "Upper Back", "Front Delts", "Triceps"])
   - estimatedMinutes (e.g. 50-60)
   - warmup (array of 3-4 specific dynamic mobility & prep drills)
   - exercises (list of 4-6 exercises). Each exercise must include:
     * name: Standard gym exercise name (e.g. "Bench Press (Barbell)", "Barbell Row", "Incline Bench Press (Dumbbell)", "Lat Pulldown (Wide Grip)", "Leg Press", "Romanian Deadlift (Dumbbell)", "Lateral Raise (Dumbbell)", "Bicep Curl (Dumbbell)", "Tricep Pushdown (Rope)")
     * sets: Number (e.g. 3 or 4)
     * reps: String (e.g. "8-10" or "6-8" or "10-12")
     * restSeconds: Number (e.g. 90 or 120)
     * rpe: String target RPE (e.g. "7-8" for beginner, "8-9" for intermediate/advanced)
     * notes: Form tip or technique cue. If substituted for an injury, explicitly state the substitution reason.
     * isInjuryModified: Boolean (true if this was modified due to an injury)
     * originalExercise: String (name of original exercise if substituted, or empty)`;

        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`;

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
                        planName: { type: "STRING" },
                        overview: { type: "STRING" },
                        experienceLevel: { type: "STRING" },
                        goal: { type: "STRING" },
                        daysPerWeek: { type: "INTEGER" },
                        split: { type: "STRING" },
                        equipment: { type: "STRING" },
                        injuryGuideline: { type: "STRING" },
                        days: {
                            type: "ARRAY",
                            items: {
                                type: "OBJECT",
                                properties: {
                                    dayName: { type: "STRING" },
                                    targetMuscles: {
                                        type: "ARRAY",
                                        items: { type: "STRING" }
                                    },
                                    estimatedMinutes: { type: "INTEGER" },
                                    warmup: {
                                        type: "ARRAY",
                                        items: { type: "STRING" }
                                    },
                                    exercises: {
                                        type: "ARRAY",
                                        items: {
                                            type: "OBJECT",
                                            properties: {
                                                name: { type: "STRING" },
                                                sets: { type: "INTEGER" },
                                                reps: { type: "STRING" },
                                                restSeconds: { type: "INTEGER" },
                                                rpe: { type: "STRING" },
                                                notes: { type: "STRING" },
                                                isInjuryModified: { type: "BOOLEAN" },
                                                originalExercise: { type: "STRING" }
                                            },
                                            required: ["name", "sets", "reps", "restSeconds", "rpe", "notes"]
                                        }
                                    }
                                },
                                required: ["dayName", "targetMuscles", "estimatedMinutes", "warmup", "exercises"]
                            }
                        }
                    },
                    required: ["planName", "overview", "experienceLevel", "goal", "daysPerWeek", "days"]
                }
            }
        };

        const response = await fetch(geminiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(geminiBody)
        });

        if (!response.ok) {
            const errText = await response.text();
            console.error('[generate-training-plan] Gemini API error:', response.status, errText);
            return res.status(502).json({
                success: false,
                error: `AI Service Error (${response.status}). Please try again.`
            });
        }

        const data = await response.json();
        const candidateText = data?.candidates?.[0]?.content?.parts?.[0]?.text;

        if (!candidateText) {
            return res.status(502).json({
                success: false,
                error: 'AI did not return a valid training plan.'
            });
        }

        const parsedPlan = JSON.parse(candidateText);

        return res.status(200).json({
            success: true,
            plan: parsedPlan
        });

    } catch (err) {
        console.error('[generate-training-plan] Internal error:', err);
        return res.status(500).json({
            success: false,
            error: 'Failed to generate training plan. Please try again.'
        });
    }
}

