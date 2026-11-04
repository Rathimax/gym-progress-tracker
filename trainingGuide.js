// ============================================================================
// FitTrack Training Guide & AI Workout Plan Generator with Reversible Injury Protocol
// ============================================================================
import { doc, setDoc, getDoc } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-firestore.js";

// --- INJURY SUBSTITUTION RULES MATRIX ---
// Maps injured joint/area to high-risk exercises and their medically sound, joint-safe alternatives
export const INJURY_RULES = {
    lower_back: {
        label: "Lower Back",
        defaultGuideline: "Axial spinal compression and unsupported spinal shear eliminated. Supported variations and posterior chain isolation applied.",
        warmupAdditions: [
            "Cat-Cow Spine Mobilization 2x10",
            "Bird-Dog Core Stability 2x10 per side",
            "Glute Bridges (Bodyweight) 2x15"
        ],
        substitutions: {
            "Squat (Barbell Back)": {
                name: "Leg Press",
                notes: "Back supported firmly against pad; zero axial spinal compression.",
                sets: 4, reps: "10-12", restSeconds: 90, rpe: "7-8"
            },
            "Squat (Barbell Front)": {
                name: "Split Squat (Bulgarian)",
                notes: "Unilateral exercise minimizes spine loading while heavily loading quads.",
                sets: 3, reps: "10-12", restSeconds: 75, rpe: "7-8"
            },
            "Squat (Smith Machine)": {
                name: "Leg Press",
                notes: "Seat pad eliminates lumbar spine axial compression.",
                sets: 4, reps: "10-12", restSeconds: 90, rpe: "7-8"
            },
            "Deadlift (Conventional)": {
                name: "Chest Supported Row",
                notes: "Replaces heavy lumbar shear with torso-supported upper back work.",
                sets: 4, reps: "8-10", restSeconds: 90, rpe: "8"
            },
            "Deadlift (Sumo)": {
                name: "Glute Ham Raise",
                notes: "Direct posterior chain load with completely neutral lumbar spine.",
                sets: 3, reps: "10-12", restSeconds: 75, rpe: "7-8"
            },
            "Deadlift (Romania)": {
                name: "Leg Curl (Seated)",
                notes: "Hamstring hypertrophy with zero hip hinge flexion stress on discs.",
                sets: 3, reps: "12-15", restSeconds: 60, rpe: "8"
            },
            "Romanian Deadlift (Barbell)": {
                name: "Leg Curl (Lying)",
                notes: "Prone knee flexion isolates hamstrings without lower back shear.",
                sets: 3, reps: "12-15", restSeconds: 60, rpe: "8"
            },
            "Romanian Deadlift (Dumbbell)": {
                name: "Glute Bridge",
                notes: "Glute and ham recruitment without bent-over torso shear.",
                sets: 3, reps: "15-20", restSeconds: 60, rpe: "8"
            },
            "Barbell Row": {
                name: "Chest Supported Row",
                notes: "Incline chest pad supports torso, entirely removing lower back tension.",
                sets: 4, reps: "8-10", restSeconds: 90, rpe: "8"
            },
            "Pendlay Row": {
                name: "Seated Cable Row",
                notes: "Chest tall, neutral spine supported by knees and upright torso.",
                sets: 3, reps: "10-12", restSeconds: 75, rpe: "7-8"
            },
            "T-Bar Row": {
                name: "Lat Pulldown (Close Grip)",
                notes: "Vertical pull provides high lats stimulus with zero lumbar arch stress.",
                sets: 3, reps: "10-12", restSeconds: 75, rpe: "8"
            },
            "Good Morning": {
                name: "Leg Curl (Seated)",
                notes: "Eliminates dangerous long-moment lumbar loading.",
                sets: 3, reps: "12-15", restSeconds: 60, rpe: "8"
            },
            "Overhead Press (Barbell)": {
                name: "Seated Shoulder Press (Dumbbell)",
                notes: "Back pad set at 80° stabilizes lumbar spine and stops hyperextension.",
                sets: 3, reps: "8-10", restSeconds: 90, rpe: "8"
            },
            "Rack Pull": {
                name: "Lat Pulldown (Wide Grip)",
                notes: "Safely develops back width without heavy lumbar isometric strain.",
                sets: 3, reps: "10-12", restSeconds: 75, rpe: "8"
            }
        }
    },
    shoulder: {
        label: "Shoulder / Rotator Cuff",
        defaultGuideline: "Extreme internal rotation and wide flaring in extension avoided. Neutral grips and scapular-plane paths applied.",
        warmupAdditions: [
            "Band Pull-Aparts (Palms Up) 2x20",
            "Side-Lying Rotator Cuff External Rotation 2x15",
            "Scapular Wall Slides 2x12"
        ],
        substitutions: {
            "Bench Press (Barbell)": {
                name: "Bench Press (Dumbbell)",
                notes: "45-degree angled grip frees up subacromial space, protecting rotator cuff.",
                sets: 4, reps: "8-10", restSeconds: 90, rpe: "7-8"
            },
            "Incline Bench Press (Barbell)": {
                name: "Incline Bench Press (Dumbbell)",
                notes: "Low 30-degree incline with neutral/semi-tucked elbows prevents impingement.",
                sets: 3, reps: "8-10", restSeconds: 90, rpe: "7-8"
            },
            "Decline Bench Press": {
                name: "Floor Press",
                notes: "Floor stops elbows at 90°, preventing shoulder extension past torso.",
                sets: 3, reps: "10-12", restSeconds: 75, rpe: "7-8"
            },
            "Dips (Chest Focus)": {
                name: "Push Up",
                notes: "Hands elevated or pushup handles keep anterior shoulder capsule safe.",
                sets: 3, reps: "12-15", restSeconds: 60, rpe: "7"
            },
            "Dips (Tricep Focus)": {
                name: "Tricep Pushdown (Rope)",
                notes: "Isolates triceps with zero anterior shoulder glide.",
                sets: 3, reps: "12-15", restSeconds: 60, rpe: "8"
            },
            "Overhead Press (Barbell)": {
                name: "Landmine Press",
                notes: "45-degree natural arc trajectory avoids overhead impingement.",
                sets: 3, reps: "10-12", restSeconds: 75, rpe: "7-8"
            },
            "Seated Shoulder Press (Machine)": {
                name: "Seated Shoulder Press (Dumbbell)",
                notes: "Neutral palms-facing grip protects the AC joint and rotator cuff.",
                sets: 3, reps: "10-12", restSeconds: 75, rpe: "7-8"
            },
            "Upright Row": {
                name: "Face Pull",
                notes: "Eliminates dangerous internal rotation while building rear delts and traps.",
                sets: 3, reps: "15-20", restSeconds: 60, rpe: "8"
            },
            "Lateral Raise (Dumbbell)": {
                name: "Lateral Raise (Cable)",
                notes: "Perform in the scapular plane (30° forward) for smooth joint glide.",
                sets: 3, reps: "12-15", restSeconds: 60, rpe: "8"
            },
            "Chest Fly (Dumbbell)": {
                name: "Chest Fly (Cable)",
                notes: "Constant horizontal tension without extreme end-range shoulder stretch.",
                sets: 3, reps: "12-15", restSeconds: 60, rpe: "7-8"
            }
        }
    },
    knee: {
        label: "Knee / Patella",
        defaultGuideline: "Excessive anterior knee shear reduced. Posterior-chain dominant movements and vertical shin angles prioritized.",
        warmupAdditions: [
            "Spanish Squat Isometric Hold 2x30s",
            "Glute Bridges with mini-band 2x15",
            "Calf & Hamstring dynamic swings 2x15 per leg"
        ],
        substitutions: {
            "Squat (Barbell Back)": {
                name: "Leg Press",
                notes: "Place feet high on platform to emphasize glutes/hams and lower knee shear.",
                sets: 4, reps: "10-12", restSeconds: 90, rpe: "7-8"
            },
            "Squat (Barbell Front)": {
                name: "Leg Press",
                notes: "High foot placement avoids anterior patellofemoral pressure.",
                sets: 3, reps: "12-15", restSeconds: 75, rpe: "7-8"
            },
            "Leg Extension": {
                name: "Leg Curl (Seated)",
                notes: "Replaces high open-chain knee shear with joint-stabilizing hamstring work.",
                sets: 3, reps: "12-15", restSeconds: 60, rpe: "8"
            },
            "Hack Squat": {
                name: "Hip Thrust (Barbell)",
                notes: "Massive glute/quad power with zero knee anterior shearing.",
                sets: 3, reps: "10-12", restSeconds: 90, rpe: "8"
            },
            "Lunge (Walking)": {
                name: "Step Up",
                notes: "Control step onto knee-height box keeping shin vertical.",
                sets: 3, reps: "10-12", restSeconds: 60, rpe: "7-8"
            },
            "Sissy Squat": {
                name: "Squat (Goblet)",
                notes: "Sit back into hips at parallel without extreme patellar tendon stress.",
                sets: 3, reps: "12-15", restSeconds: 60, rpe: "7"
            }
        }
    },
    elbow_wrist: {
        label: "Elbow / Wrist",
        defaultGuideline: "Fixed straight-bar pronation/supination torque eliminated. Neutral grips and cable ropes utilized.",
        warmupAdditions: [
            "Wrist Extension & Flexion stretch 2x30s",
            "Forearm Pronator/Supinator twists with light dumbbell 2x15",
            "Band tricep pushaways with neutral grip 2x20"
        ],
        substitutions: {
            "Bicep Curl (Barbell)": {
                name: "Hammer Curl",
                notes: "Neutral thumbs-up grip relieves distal bicep tendon and wrist torque.",
                sets: 3, reps: "10-12", restSeconds: 60, rpe: "8"
            },
            "Preacher Curl (Barbell)": {
                name: "Hammer Curl",
                notes: "Protects medial epicondyle from hyperextension shear.",
                sets: 3, reps: "10-12", restSeconds: 60, rpe: "8"
            },
            "Skull Crushers (Barbell)": {
                name: "Tricep Pushdown (Rope)",
                notes: "Rope flare allows natural wrist tracking without tricep tendon flare.",
                sets: 3, reps: "12-15", restSeconds: 60, rpe: "8"
            },
            "Push Up": {
                name: "Floor Press",
                notes: "Neutral dumbbell grip on floor eliminates hyperextended wrist strain.",
                sets: 3, reps: "10-12", restSeconds: 75, rpe: "7-8"
            },
            "Close Grip Bench Press": {
                name: "Tricep Pushdown (Rope)",
                notes: "Eliminates heavy wrist compression under a straight bar.",
                sets: 3, reps: "12-15", restSeconds: 60, rpe: "8"
            }
        }
    },
    hip: {
        label: "Hip / Hip Flexor",
        defaultGuideline: "Extreme hip flexion impingement and wide stances avoided. Controlled parallel ranges prioritized.",
        warmupAdditions: [
            "World's Greatest Stretch 2x6 per side",
            "90-90 Hip Rotations 2x10",
            "Glute Bridges 2x15"
        ],
        substitutions: {
            "Squat (Barbell Back)": {
                name: "Leg Press",
                notes: "Moderate shoulder-width stance avoids anterior femoral impingement.",
                sets: 4, reps: "10-12", restSeconds: 90, rpe: "7-8"
            },
            "Deadlift (Sumo)": {
                name: "Deadlift (Conventional)",
                notes: "Narrow stance avoids groin and hip adductor impingement.",
                sets: 3, reps: "6-8", restSeconds: 120, rpe: "7-8"
            },
            "Lunge (Walking)": {
                name: "Glute Bridge",
                notes: "Direct glute activation without terminal hip extension stretch on flexor.",
                sets: 3, reps: "15-20", restSeconds: 60, rpe: "8"
            }
        }
    },
    neck: {
        label: "Neck / Upper Trap",
        defaultGuideline: "Cervical spine compression and heavy shrugs removed. Supported thoracic posture emphasized.",
        warmupAdditions: [
            "Chin Tucks & Cervical Retraction 2x10",
            "Thoracic Foam Rolling 2x60s",
            "Face Pulls (Light) 2x15"
        ],
        substitutions: {
            "Squat (Barbell Back)": {
                name: "Squat (Goblet)",
                notes: "No barbell resting across cervical spine/C7 vertebrae.",
                sets: 3, reps: "10-12", restSeconds: 75, rpe: "7-8"
            },
            "Shrugs (Barbell)": {
                name: "Face Pull",
                notes: "Focuses on mid/lower trap and rotator cuff without cervical shear.",
                sets: 3, reps: "15-20", restSeconds: 60, rpe: "8"
            },
            "Shrugs (Dumbbell)": {
                name: "Chest Supported Row",
                notes: "Mid-back recruitment with neck fully relaxed in neutral alignment.",
                sets: 3, reps: "10-12", restSeconds: 75, rpe: "8"
            },
            "Overhead Press (Barbell)": {
                name: "Chest Press (Machine)",
                notes: "Head and neck supported against back pad.",
                sets: 3, reps: "10-12", restSeconds: 75, rpe: "7-8"
            }
        }
    },
    ankle: {
        label: "Ankle / Achilles",
        defaultGuideline: "Extreme ankle dorsiflexion angles minimized. Flat foot and heel-supported exercises utilized.",
        warmupAdditions: [
            "Ankle Circles & Alphabet Mobility 2x20",
            "Wall Ankle Mobilization 2x10 per foot",
            "Standing Soleus stretch 2x30s"
        ],
        substitutions: {
            "Squat (Barbell Back)": {
                name: "Leg Press",
                notes: "Feet placed high on sled eliminates deep ankle dorsiflexion requirement.",
                sets: 4, reps: "10-12", restSeconds: 90, rpe: "7-8"
            },
            "Calf Raise (Standing)": {
                name: "Calf Raise (Seated)",
                notes: "Loads soleus with knee bent at 90°, reducing Achilles tendon tension.",
                sets: 3, reps: "12-15", restSeconds: 60, rpe: "8"
            },
            "Lunge (Walking)": {
                name: "Leg Extension",
                notes: "Trains quads without dynamic ankle balance demands.",
                sets: 3, reps: "12-15", restSeconds: 60, rpe: "8"
            }
        }
    }
};

// --- BUILT-IN SCIENCE-BACKED WORKOUT PLAN TEMPLATES ---
// Instant offline generation or high-performance baseline library
export const PLAN_TEMPLATES = {
    // 1. BEGINNER PLANS
    beginner_3day: {
        planName: "3-Day Beginner Foundation (Full Body)",
        overview: "Designed for new and returning lifters to master fundamental compound movements, establish motor patterns, and build linear strength with 48 hours recovery between workouts.",
        experienceLevel: "beginner",
        goal: "hypertrophy",
        daysPerWeek: 3,
        split: "full_body",
        equipment: "gym",
        days: [
            {
                dayName: "Day 1: Full Body A (Squat & Press Focus)",
                targetMuscles: ["Quads", "Chest", "Upper Back", "Triceps", "Abs"],
                estimatedMinutes: 50,
                warmup: ["Dynamic Arm Swings 2x15", "Bodyweight Squats 2x12", "Band Pull-Aparts 2x15"],
                exercises: [
                    { name: "Squat (Barbell Back)", sets: 3, reps: "8-10", restSeconds: 120, rpe: "7-8", notes: "Focus on hitting parallel depth with chest up." },
                    { name: "Bench Press (Barbell)", sets: 3, reps: "8-10", restSeconds: 120, rpe: "7-8", notes: "Touch mid-chest, drive feet into the floor." },
                    { name: "Lat Pulldown (Wide Grip)", sets: 3, reps: "10-12", restSeconds: 90, rpe: "7-8", notes: "Pull elbows down to your pockets, squeeze lats." },
                    { name: "Overhead Tricep Extension (Dumbbell)", sets: 2, reps: "12-15", restSeconds: 60, rpe: "8", notes: "Keep elbows tucked, full stretch at the bottom." },
                    { name: "Plank", sets: 3, reps: "30-45s", restSeconds: 60, rpe: "7-8", notes: "Maintain neutral spine, squeeze glutes and abs." }
                ]
            },
            {
                dayName: "Day 2: Full Body B (Hinge & Row Focus)",
                targetMuscles: ["Hamstrings", "Glutes", "Upper Back", "Shoulders", "Biceps"],
                estimatedMinutes: 50,
                warmup: ["Hip Openers / Glute Bridges 2x15", "Arm Circles 2x15", "Cat-Cow Stretch 2x10"],
                exercises: [
                    { name: "Romanian Deadlift (Dumbbell)", sets: 3, reps: "8-10", restSeconds: 120, rpe: "7-8", notes: "Hinge at hips, keep back flat, feel deep hamstring stretch." },
                    { name: "Seated Cable Row", sets: 3, reps: "10-12", restSeconds: 90, rpe: "7-8", notes: "Pull with elbows, retract shoulder blades together." },
                    { name: "Seated Shoulder Press (Dumbbell)", sets: 3, reps: "8-10", restSeconds: 90, rpe: "7-8", notes: "Press up and slightly inward in a smooth arc." },
                    { name: "Leg Press", sets: 3, reps: "10-12", restSeconds: 90, rpe: "7-8", notes: "Controlled descent, avoid locking knees at the top." },
                    { name: "Bicep Curl (Dumbbell)", sets: 2, reps: "10-12", restSeconds: 60, rpe: "8", notes: "Supinate wrists as you curl, avoid swinging torso." }
                ]
            },
            {
                dayName: "Day 3: Full Body C (Compound Balance)",
                targetMuscles: ["Quads", "Chest", "Lats", "Shoulders", "Calves"],
                estimatedMinutes: 50,
                warmup: ["Arm Swings & Leg Swings 2x15", "Wall Slides 2x12", "Bird-Dog 2x10"],
                exercises: [
                    { name: "Leg Press", sets: 3, reps: "10-12", restSeconds: 90, rpe: "7-8", notes: "Solid foot plant, smooth eccentric phase." },
                    { name: "Incline Bench Press (Dumbbell)", sets: 3, reps: "8-10", restSeconds: 90, rpe: "7-8", notes: "30-degree incline targets upper chest fibers." },
                    { name: "Chest Supported Row", sets: 3, reps: "10-12", restSeconds: 90, rpe: "7-8", notes: "Rest chest on pad, pull through elbows." },
                    { name: "Lateral Raise (Dumbbell)", sets: 3, reps: "12-15", restSeconds: 60, rpe: "8", notes: "Lead with elbows, slight forward lean." },
                    { name: "Calf Raise (Standing)", sets: 3, reps: "12-15", restSeconds: 60, rpe: "8", notes: "Pause 1 sec at the peak contraction." }
                ]
            }
        ]
    },

    // 2. INTERMEDIATE / MEDIOCRE PLANS
    intermediate_4day: {
        planName: "4-Day Intermediate Upper/Lower Split",
        overview: "The gold standard 4-day split for progressive hypertrophy and strength. Balances upper-body pushing/pulling with dedicated lower-body quad and posterior-chain development.",
        experienceLevel: "intermediate",
        goal: "hypertrophy",
        daysPerWeek: 4,
        split: "upper_lower",
        equipment: "gym",
        days: [
            {
                dayName: "Day 1: Upper A (Chest & Back Power)",
                targetMuscles: ["Chest", "Upper Back", "Front Delts", "Triceps"],
                estimatedMinutes: 55,
                warmup: ["Band Dislocates 2x15", "Band Pull-Aparts 2x20", "Push-ups 2x10"],
                exercises: [
                    { name: "Bench Press (Barbell)", sets: 4, reps: "6-8", restSeconds: 120, rpe: "8", notes: "Arch moderately, drive through heels, explosive press." },
                    { name: "Barbell Row", sets: 4, reps: "8-10", restSeconds: 90, rpe: "8", notes: "Hinge at 45 degrees, pull bar to lower ribcage." },
                    { name: "Incline Bench Press (Dumbbell)", sets: 3, reps: "8-10", restSeconds: 90, rpe: "8", notes: "Control the 3-second descent for maximal stretch." },
                    { name: "Lat Pulldown (Close Grip)", sets: 3, reps: "10-12", restSeconds: 75, rpe: "8-9", notes: "Neutral grip targets lower lat insertion." },
                    { name: "Lateral Raise (Cable)", sets: 3, reps: "12-15", restSeconds: 60, rpe: "8-9", notes: "Smooth continuous cable tension, lead with elbows." },
                    { name: "Tricep Pushdown (Rope)", sets: 3, reps: "10-12", restSeconds: 60, rpe: "9", notes: "Flare rope at bottom, lock out triceps hard." }
                ]
            },
            {
                dayName: "Day 2: Lower A (Quad Dominant)",
                targetMuscles: ["Quads", "Glutes", "Hamstrings", "Calves", "Core"],
                estimatedMinutes: 55,
                warmup: ["Leg Swings 2x15", "Bodyweight Squats 2x15", "Glute Bridges 2x15"],
                exercises: [
                    { name: "Squat (Barbell Back)", sets: 4, reps: "6-8", restSeconds: 150, rpe: "8", notes: "Brace core hard with 360-degree intra-abdominal pressure." },
                    { name: "Romanian Deadlift (Dumbbell)", sets: 3, reps: "8-10", restSeconds: 90, rpe: "8", notes: "Push hips back until hamstrings are fully loaded." },
                    { name: "Leg Press", sets: 3, reps: "10-12", restSeconds: 90, rpe: "8-9", notes: "Deep controlled knee bend, don't let lower back round." },
                    { name: "Leg Extension", sets: 3, reps: "12-15", restSeconds: 60, rpe: "9", notes: "Hold peak contraction for 1 full second." },
                    { name: "Calf Raise (Standing)", sets: 4, reps: "12-15", restSeconds: 60, rpe: "8-9", notes: "Deep stretch at bottom, explosive rise." }
                ]
            },
            {
                dayName: "Day 3: Upper B (Shoulders & Hypertrophy)",
                targetMuscles: ["Shoulders", "Upper Back", "Chest", "Arms"],
                estimatedMinutes: 55,
                warmup: ["Rotator Cuff External Rotations 2x15", "Face Pulls 2x15", "Scapular Pull-ups 2x10"],
                exercises: [
                    { name: "Overhead Press (Barbell)", sets: 4, reps: "6-8", restSeconds: 120, rpe: "8", notes: "Squeeze glutes and abs to prevent lumbar hyperextension." },
                    { name: "Pull Up", sets: 4, reps: "6-10", restSeconds: 90, rpe: "8", notes: "Full dead-hang stretch to chin cleanly over the bar." },
                    { name: "Chest Press (Machine)", sets: 3, reps: "10-12", restSeconds: 75, rpe: "8-9", notes: "Constant tension on chest throughout range." },
                    { name: "Face Pull", sets: 3, reps: "12-15", restSeconds: 60, rpe: "8-9", notes: "Pull to nose height, rotate hands back into high-five position." },
                    { name: "Incline Dumbbell Curl", sets: 3, reps: "10-12", restSeconds: 60, rpe: "8-9", notes: "Deep bicep stretch on incline bench." },
                    { name: "Skull Crushers (Dumbbell)", sets: 3, reps: "10-12", restSeconds: 60, rpe: "8-9", notes: "Lower dumbbells alongside ears, elbows pointed up." }
                ]
            },
            {
                dayName: "Day 4: Lower B (Posterior Chain & Glutes)",
                targetMuscles: ["Hamstrings", "Glutes", "Quads", "Calves", "Core"],
                estimatedMinutes: 55,
                warmup: ["Hip 90-90 Mobility 2x10", "Bird-Dogs 2x10", "Hamstring sweeps 2x12"],
                exercises: [
                    { name: "Deadlift (Conventional)", sets: 3, reps: "5-6", restSeconds: 180, rpe: "8", notes: "Bar starts over mid-foot, wedge hips in, pull slack out." },
                    { name: "Split Squat (Bulgarian)", sets: 3, reps: "8-10", restSeconds: 90, rpe: "8", notes: "Front foot planted, sink hips straight down." },
                    { name: "Leg Curl (Seated)", sets: 3, reps: "10-12", restSeconds: 60, rpe: "8-9", notes: "Keep thighs pinned down, curl down with control." },
                    { name: "Calf Raise (Seated)", sets: 4, reps: "12-15", restSeconds: 60, rpe: "8-9", notes: "Target soleus muscle with smooth cadence." },
                    { name: "Leg Raise (Hanging)", sets: 3, reps: "10-15", restSeconds: 60, rpe: "8", notes: "Curl pelvis upward, avoid swinging momentum." }
                ]
            }
        ]
    },

    // 3. ADVANCED / 5-6 DAY SPLITS
    advanced_5day_ppl: {
        planName: "5-Day Advanced PPL & Upper/Lower Split",
        overview: "A high-stimulus split combining Push/Pull/Legs with a high-intensity Upper/Lower block. Ideal for experienced lifters looking to maximize muscle hypertrophy and weekly frequency.",
        experienceLevel: "advanced",
        goal: "hypertrophy",
        daysPerWeek: 5,
        split: "ppl",
        equipment: "gym",
        days: [
            {
                dayName: "Day 1: Push (Chest, Shoulders & Triceps)",
                targetMuscles: ["Chest", "Front/Side Delts", "Triceps"],
                estimatedMinutes: 60,
                warmup: ["Band Pull-aparts 2x20", "Rotator Cuff warm-up 2x15", "Light DB press 2x12"],
                exercises: [
                    { name: "Incline Bench Press (Barbell)", sets: 4, reps: "6-8", restSeconds: 120, rpe: "8-9", notes: "Barbell targets upper clavicular pectoralis." },
                    { name: "Chest Press (Machine)", sets: 3, reps: "8-10", restSeconds: 90, rpe: "8-9", notes: "Take last set to near-failure with a 2-sec stretch." },
                    { name: "Overhead Press (Dumbbell)", sets: 3, reps: "8-10", restSeconds: 90, rpe: "8", notes: "Full range from shoulders to arms overhead." },
                    { name: "Lateral Raise (Cable)", sets: 4, reps: "12-15", restSeconds: 60, rpe: "9", notes: "Constant lateral tension, lead with elbows." },
                    { name: "Dips (Chest Focus)", sets: 3, reps: "8-12", restSeconds: 75, rpe: "8-9", notes: "Lean forward 30 degrees to bias lower chest." },
                    { name: "Tricep Pushdown (Bar)", sets: 3, reps: "10-12", restSeconds: 60, rpe: "9", notes: "Lock out elbows cleanly at the bottom." }
                ]
            },
            {
                dayName: "Day 2: Pull (Back, Rear Delts & Biceps)",
                targetMuscles: ["Lats", "Upper Back", "Rear Delts", "Biceps"],
                estimatedMinutes: 60,
                warmup: ["Scapular Pulls 2x10", "Band Face Pulls 2x20", "Cat-Cow 2x10"],
                exercises: [
                    { name: "Deadlift (Conventional)", sets: 3, reps: "5-6", restSeconds: 180, rpe: "8-9", notes: "Maximal full-body posterior chain stimulus." },
                    { name: "Weighted Pull Up", sets: 3, reps: "6-8", restSeconds: 120, rpe: "8-9", notes: "Control the eccentric descent." },
                    { name: "Chest Supported Row", sets: 3, reps: "8-10", restSeconds: 90, rpe: "8-9", notes: "Full scapular protraction and retraction." },
                    { name: "Face Pull", sets: 3, reps: "12-15", restSeconds: 60, rpe: "9", notes: "Focus on external rotation and upper trap stability." },
                    { name: "Preacher Curl (Machine)", sets: 3, reps: "10-12", restSeconds: 60, rpe: "9", notes: "Isolate short head of bicep without shoulder swing." },
                    { name: "Hammer Curl", sets: 3, reps: "10-12", restSeconds: 60, rpe: "8-9", notes: "Builds brachialis and forearm thickness." }
                ]
            },
            {
                dayName: "Day 3: Legs (Quads, Hamstrings & Calves)",
                targetMuscles: ["Quads", "Hamstrings", "Glutes", "Calves"],
                estimatedMinutes: 60,
                warmup: ["Leg Swings 2x15", "Bodyweight Squats 2x15", "Spanish Squat 2x30s"],
                exercises: [
                    { name: "Squat (Barbell Back)", sets: 4, reps: "6-8", restSeconds: 150, rpe: "8-9", notes: "Heavy working sets with strict form." },
                    { name: "Romanian Deadlift (Barbell)", sets: 3, reps: "8-10", restSeconds: 120, rpe: "8", notes: "Hinge deep, soft knees, explosive glute drive." },
                    { name: "Leg Press", sets: 3, reps: "10-12", restSeconds: 90, rpe: "8-9", notes: "Target quad sweep with controlled tempo." },
                    { name: "Leg Curl (Seated)", sets: 3, reps: "12-15", restSeconds: 60, rpe: "9", notes: "Peak squeeze on hamstring contraction." },
                    { name: "Calf Raise (Standing)", sets: 4, reps: "12-15", restSeconds: 60, rpe: "9", notes: "Full stretch at bottom, peak squeeze." }
                ]
            },
            {
                dayName: "Day 4: Upper Focus (Hypertrophy Block)",
                targetMuscles: ["Upper Chest", "Lats", "Side Delts", "Arms"],
                estimatedMinutes: 55,
                warmup: ["Band Pull-aparts 2x20", "Arm Circles 2x15", "Wall Slides 2x12"],
                exercises: [
                    { name: "Incline Bench Press (Dumbbell)", sets: 4, reps: "8-10", restSeconds: 90, rpe: "8-9", notes: "Deep stretch at bottom, smooth press." },
                    { name: "Lat Pulldown (Close Grip)", sets: 4, reps: "10-12", restSeconds: 75, rpe: "8-9", notes: "Drive elbows down into ribs." },
                    { name: "Lateral Raise (Dumbbell)", sets: 4, reps: "12-15", restSeconds: 60, rpe: "9", notes: "High volume for lateral head deltoid growth." },
                    { name: "Incline Dumbbell Curl", sets: 3, reps: "10-12", restSeconds: 60, rpe: "8-9", notes: "Maximum stretch on long head of bicep." },
                    { name: "Overhead Tricep Extension (Cable)", sets: 3, reps: "10-12", restSeconds: 60, rpe: "8-9", notes: "Long head tricep development under cable tension." }
                ]
            },
            {
                dayName: "Day 5: Lower Focus & Core",
                targetMuscles: ["Quads", "Hamstrings", "Glutes", "Abs"],
                estimatedMinutes: 55,
                warmup: ["Glute Bridges 2x15", "Hip 90-90 2x10", "Bird-Dog 2x10"],
                exercises: [
                    { name: "Split Squat (Bulgarian)", sets: 3, reps: "8-10", restSeconds: 90, rpe: "8", notes: "Deep unilateral leg strength and hypertrophy." },
                    { name: "Hip Thrust (Barbell)", sets: 4, reps: "8-10", restSeconds: 90, rpe: "8-9", notes: "Lock out glutes hard at the top." },
                    { name: "Leg Extension", sets: 3, reps: "12-15", restSeconds: 60, rpe: "9", notes: "Isolate rectus femoris with controlled cadence." },
                    { name: "Calf Raise (Seated)", sets: 3, reps: "15-20", restSeconds: 60, rpe: "9", notes: "Burn out soleus fibers with high reps." },
                    { name: "Leg Raise (Hanging)", sets: 3, reps: "12-15", restSeconds: 60, rpe: "8-9", notes: "Curl pelvis to target lower abdominals." }
                ]
            }
        ]
    }
};

// --- INITIALIZE TRAINING GUIDE MODULE ---
export const initTrainingGuide = ({ app, db, auth, elements, routinesApi }) => {
    console.log("Training Guide Module Initialized");

    // State
    let currentPlan = null;
    let selectedDayIndex = 0;

    // Load initial plan from localStorage
    const savedPlanStr = localStorage.getItem('gymTrainingPlan');
    if (savedPlanStr) {
        try {
            currentPlan = JSON.parse(savedPlanStr);
        } catch (e) {
            console.error("Failed to parse local gymTrainingPlan:", e);
        }
    }

    // DOM Elements
    const tabBtnRoutines = document.getElementById('tab-btn-routines');
    const tabBtnGuide = document.getElementById('tab-btn-training-guide');
    const routinesTabContent = document.getElementById('routines-tab-content');
    const guideTabContent = document.getElementById('training-guide-tab-content');
    const guideActiveDot = document.getElementById('guide-active-dot');

    const setupView = document.getElementById('guide-setup-view');
    const activeView = document.getElementById('guide-active-view');

    const btnGeneratePlan = document.getElementById('btn-generate-training-plan');
    const btnCancelSetup = document.getElementById('btn-cancel-guide-setup');
    const btnGuideNewPlan = document.getElementById('btn-guide-new-plan');

    // Setup Form inputs
    const daysSelector = document.querySelectorAll('.guide-day-opt');
    const splitSelect = document.getElementById('guide-split-select');
    const equipSelect = document.getElementById('guide-equipment-select');
    const injuryCheck = document.getElementById('guide-has-injury-check');
    const injuryFields = document.getElementById('guide-setup-injury-fields');
    const injuryAreaSelect = document.getElementById('guide-setup-injury-area');
    const injurySeveritySelect = document.getElementById('guide-setup-injury-severity');
    const injuryNotesInput = document.getElementById('guide-setup-injury-notes');

    // Active View elements
    const planTitleElem = document.getElementById('guide-view-plan-title');
    const planOverviewElem = document.getElementById('guide-view-plan-overview');
    const btnDescToggle = document.getElementById('btn-guide-desc-toggle');
    const levelBadge = document.getElementById('guide-view-level-badge');
    const goalBadge = document.getElementById('guide-view-goal-badge');
    const daysBadge = document.getElementById('guide-view-days-badge');

    // Expand / Collapse overview description toggle
    if (btnDescToggle && planOverviewElem) {
        btnDescToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            const isCollapsed = planOverviewElem.classList.contains('collapsed');
            if (isCollapsed) {
                planOverviewElem.classList.remove('collapsed');
                planOverviewElem.classList.add('expanded');
                btnDescToggle.classList.add('expanded');
                btnDescToggle.setAttribute('title', 'Show less');
            } else {
                planOverviewElem.classList.remove('expanded');
                planOverviewElem.classList.add('collapsed');
                btnDescToggle.classList.remove('expanded');
                btnDescToggle.setAttribute('title', 'Show more');
            }
        });

        planOverviewElem.addEventListener('click', () => {
            if (btnDescToggle.style.display !== 'none') {
                btnDescToggle.click();
            }
        });
    }

    const injuryBannerHealthy = document.getElementById('injury-banner-healthy');
    const injuryBannerInjured = document.getElementById('injury-banner-injured');
    const btnReportInjury = document.getElementById('btn-report-injury');
    const btnClearInjury = document.getElementById('btn-clear-injury');
    const btnEditInjury = document.getElementById('btn-edit-injury');
    const injuryDisplayArea = document.getElementById('injury-display-area');
    const injuryDisplaySev = document.getElementById('injury-display-sev');
    const injuryDisplayGuideline = document.getElementById('injury-display-guideline');

    // Injury Edit Modal
    const modalInjuryEdit = document.getElementById('modal-injury-edit');
    const modalAreaSelect = document.getElementById('injury-modal-area-select');
    const modalSeveritySelect = document.getElementById('injury-modal-severity-select');
    const modalNotesInput = document.getElementById('injury-modal-notes-input');
    const btnInjuryModalSave = document.getElementById('btn-injury-modal-save');
    const btnInjuryModalCancel = document.getElementById('btn-injury-modal-cancel');

    // Days & Exercises DOM
    const daysNav = document.getElementById('guide-days-nav');
    const dayWarmup = document.getElementById('guide-day-warmup');
    const dayExercisesList = document.getElementById('guide-day-exercises-list');
    const btnStartCurrentDay = document.getElementById('btn-guide-start-day');
    const btnSaveCurrentDay = document.getElementById('btn-guide-save-routine');
    const btnSaveAllDays = document.getElementById('btn-guide-save-all-routines');
    const btnDiscardPlan = document.getElementById('btn-guide-discard-plan');

    // AI Biometric Scanner DOM
    const generatingOverlay = document.getElementById('guide-generating-overlay');
    const setupFormElem = document.getElementById('guide-setup-form');
    const tickerStepElem = document.getElementById('scanner-ticker-step');
    const stepBadgeElem = document.getElementById('scanner-step-badge');

    const SCANNER_STEPS = [
        { badge: 'STEP 1/4', icon: 'ri-user-search-line', text: 'Analyzing recovery capacity & experience level...' },
        { badge: 'STEP 2/4', icon: 'ri-shield-cross-line', text: 'Screening joint angles & injury safeguards...' },
        { badge: 'STEP 3/4', icon: 'ri-line-chart-line', text: 'Balancing weekly volume & fatigue curves...' },
        { badge: 'STEP 4/4', icon: 'ri-timer-line', text: 'Calibrating optimal RPE & rest tempos...' }
    ];

    let scannerInterval = null;

    const startScannerAnimation = () => {
        if (!generatingOverlay) return;

        // Ensure the scrollable tab page is reset to top so overlay and future plan start at top
        const tabContent = document.getElementById('training-guide-tab-content');
        if (tabContent) tabContent.scrollTop = 0;

        if (setupFormElem) setupFormElem.classList.add('is-generating');
        generatingOverlay.classList.remove('hidden');
        generatingOverlay.style.display = 'flex';

        let stepIndex = 0;

        if (stepBadgeElem) stepBadgeElem.textContent = SCANNER_STEPS[0].badge;
        if (tickerStepElem) {
            tickerStepElem.innerHTML = `<i class="${SCANNER_STEPS[0].icon} scanner-step-icon"></i><span id="scanner-ticker-text">${SCANNER_STEPS[0].text}</span>`;
        }

        // Slow, cinematic step transition (every 2.2 seconds)
        clearInterval(scannerInterval);
        scannerInterval = setInterval(() => {
            stepIndex = (stepIndex + 1) % SCANNER_STEPS.length;
            if (stepBadgeElem) stepBadgeElem.textContent = SCANNER_STEPS[stepIndex].badge;
            if (tickerStepElem) {
                tickerStepElem.classList.add('step-fade');
                setTimeout(() => {
                    tickerStepElem.innerHTML = `<i class="${SCANNER_STEPS[stepIndex].icon} scanner-step-icon"></i><span id="scanner-ticker-text">${SCANNER_STEPS[stepIndex].text}</span>`;
                    tickerStepElem.classList.remove('step-fade');
                }, 220);
            }
        }, 2200);
    };

    const stopScannerAnimation = async (isSuccess = true) => {
        clearInterval(scannerInterval);

        if (isSuccess && tickerStepElem) {
            if (stepBadgeElem) stepBadgeElem.textContent = 'COMPLETE';
            tickerStepElem.innerHTML = `<i class="ri-checkbox-circle-fill scanner-step-icon success"></i><span>Workout split synthesized! Loading plan...</span>`;
            await new Promise(r => setTimeout(r, 650));
        }

        if (setupFormElem) setupFormElem.classList.remove('is-generating');
        if (generatingOverlay) {
            generatingOverlay.classList.add('hidden');
            generatingOverlay.style.display = 'none';
        }

        // Reset scroll to top before revealing plan view
        const tabContent = document.getElementById('training-guide-tab-content');
        if (tabContent) tabContent.scrollTop = 0;
    };

    // --- TAB SWITCHING ---
    const switchTab = (tab) => {
        if (tab === 'guide') {
            tabBtnRoutines?.classList.remove('active');
            tabBtnGuide?.classList.add('active');
            routinesTabContent?.classList.add('hidden');
            guideTabContent?.classList.remove('hidden');
            renderGuideView();
        } else {
            tabBtnGuide?.classList.remove('active');
            tabBtnRoutines?.classList.add('active');
            guideTabContent?.classList.add('hidden');
            routinesTabContent?.classList.remove('hidden');
            if (generatingOverlay && !setupFormElem?.classList.contains('is-generating')) {
                generatingOverlay.classList.add('hidden');
            }
        }
    };

    if (tabBtnRoutines) tabBtnRoutines.addEventListener('click', () => switchTab('routines'));
    if (tabBtnGuide) tabBtnGuide.addEventListener('click', () => switchTab('guide'));

    // Setup radio cards interactive styles
    document.querySelectorAll('.guide-radio-card').forEach(card => {
        card.addEventListener('click', () => {
            document.querySelectorAll('.guide-radio-card').forEach(c => c.classList.remove('active'));
            card.classList.add('active');
            const radio = card.querySelector('input[type="radio"]');
            if (radio) radio.checked = true;
        });
    });

    document.querySelectorAll('.guide-pill-card').forEach(card => {
        card.addEventListener('click', () => {
            document.querySelectorAll('.guide-pill-card').forEach(c => c.classList.remove('active'));
            card.classList.add('active');
            const radio = card.querySelector('input[type="radio"]');
            if (radio) radio.checked = true;
        });
    });

    daysSelector.forEach(btn => {
        btn.addEventListener('click', () => {
            daysSelector.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        });
    });

    if (injuryCheck && injuryFields) {
        injuryCheck.addEventListener('change', () => {
            if (injuryCheck.checked) {
                injuryFields.classList.remove('hidden');
            } else {
                injuryFields.classList.add('hidden');
            }
        });
    }

    // --- CORE PLAN REVERSIBLE INJURY ENGINE ---
    // Takes a plan with baselineDays and applies or clears injury substitutions
    const applyInjuryToPlan = (plan, injury) => {
        if (!plan || !plan.baselineDays) return plan;

        if (!injury || !injury.area || injury.area === 'none') {
            // Healthy: restore baseline
            plan.activeInjury = null;
            plan.activeDays = JSON.parse(JSON.stringify(plan.baselineDays));
            return plan;
        }

        const areaKey = injury.area;
        const rule = INJURY_RULES[areaKey];
        if (!rule) {
            plan.activeInjury = injury;
            plan.activeDays = JSON.parse(JSON.stringify(plan.baselineDays));
            return plan;
        }

        plan.activeInjury = {
            area: areaKey,
            label: rule.label || areaKey,
            severity: injury.severity || 'moderate',
            notes: injury.notes || '',
            guideline: rule.defaultGuideline,
            updatedAt: Date.now()
        };

        // Clone baseline
        const modifiedDays = JSON.parse(JSON.stringify(plan.baselineDays));

        modifiedDays.forEach(day => {
            // Add joint-specific warmup drills
            if (rule.warmupAdditions && rule.warmupAdditions.length > 0) {
                const combinedWarmup = [...(day.warmup || [])];
                rule.warmupAdditions.forEach(wa => {
                    if (!combinedWarmup.includes(wa)) combinedWarmup.unshift(wa);
                });
                day.warmup = combinedWarmup;
            }

            // Check each exercise for contraindication
            day.exercises = (day.exercises || []).map(ex => {
                const sub = rule.substitutions[ex.name];
                if (sub) {
                    return {
                        name: sub.name,
                        sets: sub.sets || ex.sets,
                        reps: sub.reps || ex.reps,
                        restSeconds: sub.restSeconds || ex.restSeconds,
                        rpe: sub.rpe || ex.rpe,
                        notes: sub.notes,
                        isInjuryModified: true,
                        originalExercise: ex.name
                    };
                }
                return ex;
            });
        });

        plan.activeDays = modifiedDays;
        return plan;
    };

    // Save plan to localStorage and Firestore
    const saveTrainingPlan = async (plan) => {
        currentPlan = plan;
        localStorage.setItem('gymTrainingPlan', JSON.stringify(plan));
        updateGuideBadge();

        if (auth.currentUser) {
            try {
                await setDoc(doc(db, "users", auth.currentUser.uid), {
                    trainingPlan: plan
                }, { merge: true });
            } catch (e) {
                console.error("Failed to sync trainingPlan to Firestore:", e);
            }
        }
    };

    const updateGuideBadge = () => {
        if (guideActiveDot) {
            guideActiveDot.style.display = 'none';
            guideActiveDot.remove();
        }
    };

    // --- GENERATE PLAN LOGIC ---
    const generatePlan = async () => {
        // Collect form data
        const selectedLevelCard = document.querySelector('.guide-radio-card.active input');
        const level = selectedLevelCard ? selectedLevelCard.value : 'intermediate';

        const selectedGoalCard = document.querySelector('.guide-pill-card.active input');
        const goal = selectedGoalCard ? selectedGoalCard.value : 'hypertrophy';

        const activeDayBtn = document.querySelector('.guide-day-opt.active');
        const days = activeDayBtn ? parseInt(activeDayBtn.dataset.days) : 4;

        const split = splitSelect ? splitSelect.value : 'recommended';
        const equipment = equipSelect ? equipSelect.value : 'gym';

        let initialInjury = null;
        if (injuryCheck && injuryCheck.checked && injuryAreaSelect) {
            initialInjury = {
                area: injuryAreaSelect.value,
                severity: injurySeveritySelect?.value || 'moderate',
                notes: injuryNotesInput?.value.trim() || ''
            };
        }

        const ogBtnText = btnGeneratePlan.innerHTML;
        btnGeneratePlan.disabled = true;
        btnGeneratePlan.innerHTML = `<i class="ri-loader-4-line ri-spin"></i> Generating Science-Backed Plan...`;

        startScannerAnimation();
        const startTime = Date.now();

        try {
            let generatedPlan = null;

            // Attempt AI generation if online and token available
            if (navigator.onLine && auth.currentUser) {
                try {
                    const idToken = await auth.currentUser.getIdToken();
                    const res = await fetch('/api/generate-training-plan', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${idToken}`
                        },
                        body: JSON.stringify({
                            experienceLevel: level,
                            goal,
                            daysPerWeek: days,
                            split,
                            equipment,
                            injury: initialInjury
                        })
                    });

                    if (res.ok) {
                        const data = await res.json();
                        if (data.success && data.plan) {
                            generatedPlan = data.plan;
                        }
                    }
                } catch (apiErr) {
                    console.warn("AI generation failed, using instant science-backed template:", apiErr);
                }
            }

            // Fallback / instant high-performance template engine
            if (!generatedPlan) {
                let templateKey = 'intermediate_4day';
                if (level === 'beginner' || days === 3) templateKey = 'beginner_3day';
                else if (level === 'advanced' || days >= 5) templateKey = 'advanced_5day_ppl';
                else templateKey = 'intermediate_4day';

                const baseTmpl = PLAN_TEMPLATES[templateKey];
                generatedPlan = JSON.parse(JSON.stringify(baseTmpl));
                generatedPlan.experienceLevel = level;
                generatedPlan.goal = goal;
                generatedPlan.daysPerWeek = days;
            }

            // Create Master Plan Object with baselineDays (untouched) and activeDays (injury-adjusted)
            const masterPlan = {
                id: 'plan_' + Date.now(),
                planName: generatedPlan.planName || `${level.charAt(0).toUpperCase() + level.slice(1)} Workout Plan`,
                overview: generatedPlan.overview || "Tailored training split focused on progressive overload and joint longevity.",
                experienceLevel: level,
                goal: goal,
                daysPerWeek: days,
                split: split,
                equipment: equipment,
                createdAt: Date.now(),
                baselineDays: JSON.parse(JSON.stringify(generatedPlan.days || [])),
                activeInjury: null,
                activeDays: JSON.parse(JSON.stringify(generatedPlan.days || []))
            };

            // If user specified an initial injury, apply it immediately
            if (initialInjury) {
                applyInjuryToPlan(masterPlan, initialInjury);
            }

            // Guarantee smooth, cinematic animation duration (at least 4.8s) so the scanner steps engage the user
            const elapsed = Date.now() - startTime;
            if (elapsed < 4800) {
                await new Promise(r => setTimeout(r, 4800 - elapsed));
            }

            await saveTrainingPlan(masterPlan);
            await stopScannerAnimation(true);

            selectedDayIndex = 0;
            renderGuideView();

            if (window.showNotification) {
                window.showNotification("Workout Plan Generated!", "success");
            }
        } catch (err) {
            console.error("Failed to generate plan:", err);
            await stopScannerAnimation(false);
            if (window.showNotification) {
                window.showNotification("Error generating plan. Please try again.", "error");
            }
        } finally {
            btnGeneratePlan.disabled = false;
            btnGeneratePlan.innerHTML = ogBtnText;
        }
    };

    if (btnGeneratePlan) btnGeneratePlan.addEventListener('click', generatePlan);

    if (btnGuideNewPlan) {
        btnGuideNewPlan.addEventListener('click', () => {
            setupView?.classList.remove('hidden');
            activeView?.classList.add('hidden');
            btnCancelSetup?.classList.remove('hidden');
        });
    }

    if (btnCancelSetup) {
        btnCancelSetup.addEventListener('click', () => {
            if (currentPlan) {
                setupView?.classList.add('hidden');
                activeView?.classList.remove('hidden');
            }
        });
    }

    // --- INJURY PROTOCOL EVENT LISTENERS ---
    const openInjuryModal = (isEditing = false) => {
        if (!modalInjuryEdit) return;
        if (isEditing && currentPlan && currentPlan.activeInjury) {
            if (modalAreaSelect) modalAreaSelect.value = currentPlan.activeInjury.area || 'lower_back';
            if (modalSeveritySelect) modalSeveritySelect.value = currentPlan.activeInjury.severity || 'moderate';
            if (modalNotesInput) modalNotesInput.value = currentPlan.activeInjury.notes || '';
        } else {
            if (modalNotesInput) modalNotesInput.value = '';
        }
        modalInjuryEdit.classList.remove('hidden');
    };

    const closeInjuryModal = () => {
        modalInjuryEdit?.classList.add('hidden');
    };

    if (btnReportInjury) btnReportInjury.addEventListener('click', () => openInjuryModal(false));
    if (btnEditInjury) btnEditInjury.addEventListener('click', () => openInjuryModal(true));
    if (btnInjuryModalCancel) btnInjuryModalCancel.addEventListener('click', closeInjuryModal);
    if (modalInjuryEdit) {
        modalInjuryEdit.addEventListener('click', (e) => {
            if (e.target === modalInjuryEdit) closeInjuryModal();
        });
    }

    if (btnInjuryModalSave) {
        btnInjuryModalSave.addEventListener('click', async () => {
            if (!currentPlan) return;
            const area = modalAreaSelect ? modalAreaSelect.value : 'lower_back';
            const severity = modalSeveritySelect ? modalSeveritySelect.value : 'moderate';
            const notes = modalNotesInput ? modalNotesInput.value.trim() : '';

            applyInjuryToPlan(currentPlan, { area, severity, notes });
            await saveTrainingPlan(currentPlan);
            closeInjuryModal();
            renderGuideView();

            if (window.showNotification) {
                window.showNotification(`Injury protocol applied: ${currentPlan.activeInjury.label} adjustments active!`, "info");
            }
        });
    }

    if (btnClearInjury) {
        btnClearInjury.addEventListener('click', async () => {
            if (!currentPlan) return;
            const executeRestore = async () => {
                applyInjuryToPlan(currentPlan, null);
                await saveTrainingPlan(currentPlan);
                renderGuideView();
                if (window.showNotification) {
                    window.showNotification("Injury cleared! Full training plan restored.", "success");
                }
            };

            if (window.showConfirmDialog) {
                window.showConfirmDialog(
                    "Healed & Recovered?",
                    "Are you ready to restore your full, unrestricted workout plan? All original compound lifts will be restored.",
                    executeRestore
                );
            } else if (confirm("Restore full workout plan?")) {
                await executeRestore();
            }
        });
    }

    // --- RENDER GUIDE ACTIVE VIEW ---
    const renderGuideView = () => {
        if (!currentPlan || !currentPlan.activeDays || currentPlan.activeDays.length === 0) {
            setupView?.classList.remove('hidden');
            activeView?.classList.add('hidden');
            btnCancelSetup?.classList.add('hidden');
            return;
        }

        setupView?.classList.add('hidden');
        activeView?.classList.remove('hidden');

        // Header info
        if (planTitleElem) planTitleElem.textContent = currentPlan.planName;
        if (planOverviewElem) {
            planOverviewElem.textContent = currentPlan.overview;
            planOverviewElem.classList.remove('expanded');
            planOverviewElem.classList.add('collapsed');
        }
        if (btnDescToggle) {
            btnDescToggle.classList.remove('expanded');
            if (currentPlan.overview && currentPlan.overview.length > 100) {
                btnDescToggle.style.display = 'inline-flex';
            } else {
                btnDescToggle.style.display = 'none';
            }
        }
        if (levelBadge) levelBadge.textContent = currentPlan.experienceLevel.toUpperCase();
        if (goalBadge) goalBadge.textContent = currentPlan.goal.toUpperCase();
        if (daysBadge) daysBadge.textContent = `${currentPlan.daysPerWeek} Days/Wk`;

        // Injury status card
        if (currentPlan.activeInjury) {
            injuryBannerHealthy?.classList.add('hidden');
            injuryBannerInjured?.classList.remove('hidden');
            if (injuryDisplayArea) injuryDisplayArea.textContent = currentPlan.activeInjury.label;
            if (injuryDisplaySev) injuryDisplaySev.textContent = currentPlan.activeInjury.severity.toUpperCase();
            if (injuryDisplayGuideline) injuryDisplayGuideline.textContent = currentPlan.activeInjury.guideline;
        } else {
            injuryBannerInjured?.classList.add('hidden');
            injuryBannerHealthy?.classList.remove('hidden');
        }

        // Render Day navigation tabs
        if (daysNav) {
            daysNav.innerHTML = '';
            currentPlan.activeDays.forEach((day, index) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = `guide-day-tab-btn ${index === selectedDayIndex ? 'active' : ''}`;
                
                // Extract clean short day label (e.g. Day 1 · Push)
                let shortLabel = day.dayName.split('(')[0].trim();
                const parts = shortLabel.split(':');
                if (parts.length > 1) {
                    const dayNum = parts[0].trim();
                    let focus = parts[1].trim();
                    if (focus.includes('Full Body')) focus = 'Full Body';
                    else if (focus.includes('Push')) focus = 'Push';
                    else if (focus.includes('Pull')) focus = 'Pull';
                    else if (focus.includes('Legs')) focus = 'Legs';
                    else if (focus.includes('Upper')) focus = 'Upper';
                    else if (focus.includes('Lower')) focus = 'Lower';
                    else if (focus.includes('Chest & Back')) focus = 'Chest/Back';
                    else if (focus.includes('Arms')) focus = 'Arms';
                    shortLabel = `${dayNum} · ${focus}`;
                }
                btn.textContent = shortLabel;
                btn.addEventListener('click', () => {
                    selectedDayIndex = index;
                    renderGuideView();
                });
                daysNav.appendChild(btn);
            });
        }

        // Render Day content
        const day = currentPlan.activeDays[selectedDayIndex];
        if (!day) return;

        // Warmup section (All items fully visible as chips, NOT cut off)
        if (dayWarmup) {
            const warmupItems = day.warmup && day.warmup.length > 0
                ? day.warmup
                : ['5 min light cardio', 'Dynamic arm & leg swings', 'Warm-up sets'];
            const warmupChipsHtml = warmupItems
                .map(w => `<span class="guide-warmup-chip">${w}</span>`)
                .join('');
            dayWarmup.innerHTML = `
                <div class="guide-warmup-strip">
                    <span class="guide-warmup-badge"><i class="ri-fire-fill"></i> Warm-up:</span>
                    <div class="guide-warmup-chips">
                        ${warmupChipsHtml}
                    </div>
                </div>
            `;
        }

        // Exercises list (Clean high-density cards, no walls of text)
        if (dayExercisesList) {
            dayExercisesList.innerHTML = (day.exercises || []).map((ex, exIdx) => {
                const isModified = ex.isInjuryModified;
                return `
                <div class="guide-exercise-card ${isModified ? 'is-injury-modified' : ''}">
                    <div class="guide-ex-top-row">
                        <div class="guide-ex-name-wrap">
                            <span class="guide-ex-index">${exIdx + 1}</span>
                            <strong class="guide-ex-name" title="${ex.notes || ex.name}">${ex.name}</strong>
                            ${isModified ? `
                                <span class="guide-ex-injury-badge" title="Modified for injury: ${ex.notes || ''}">
                                    <i class="ri-first-aid-kit-fill"></i> Modified
                                </span>` : ''}
                        </div>
                        <div class="guide-ex-stats">
                            <span class="guide-stat-pill sets-reps">${ex.sets} × ${ex.reps}</span>
                            <span class="guide-stat-pill rest">${ex.restSeconds}s rest</span>
                            <span class="guide-stat-pill rpe">RPE ${ex.rpe}</span>
                        </div>
                    </div>
                    ${isModified && ex.notes ? `
                    <div class="guide-ex-notes">
                        <i class="ri-shield-keyhole-line"></i>
                        <span>${ex.notes}</span>
                        ${ex.originalExercise ? `<span class="guide-orig-note">(Replaces: <s>${ex.originalExercise}</s>)</span>` : ''}
                    </div>` : ''}
                </div>`;
            }).join('');
        }

        // Wire Day Action Buttons
        if (btnStartCurrentDay) {
            btnStartCurrentDay.onclick = () => {
                startCurrentDayAsWorkout();
            };
        }

        if (btnSaveCurrentDay) {
            btnSaveCurrentDay.onclick = () => {
                saveCurrentDayToRoutines();
            };
        }

        if (btnSaveAllDays) {
            btnSaveAllDays.onclick = () => {
                saveAllDaysToRoutines();
            };
        }

        if (btnDiscardPlan) {
            btnDiscardPlan.onclick = () => {
                discardTrainingPlan();
            };
        }
    };

    const discardTrainingPlan = () => {
        const doDiscard = async () => {
            await clearTrainingGuideSection();
            if (window.showNotification) {
                window.showNotification("Workout split discarded. You can create a new plan!", "info");
            }
            const tabContent = document.getElementById('training-guide-tab-content');
            if (tabContent) tabContent.scrollTop = 0;
        };

        if (window.showConfirmDialog) {
            window.showConfirmDialog(
                "Discard Workout Split?",
                "Are you sure you want to discard this AI split? You can create and configure a new one right away.",
                doDiscard
            );
        } else {
            if (confirm("Discard this workout split and create a new one?")) {
                doDiscard();
            }
        }
    };

    // --- ACTIONS: START WORKOUT & SAVE TO ROUTINES ---
    const startCurrentDayAsWorkout = () => {
        if (!currentPlan || !currentPlan.activeDays) return;
        const day = currentPlan.activeDays[selectedDayIndex];
        if (!day || !day.exercises) return;

        const routineObj = {
            id: 'guide_' + Date.now(),
            name: `${day.dayName}`,
            exercises: day.exercises.map(e => e.name)
        };

        if (routinesApi && routinesApi.startRoutine) {
            routinesApi.startRoutine(routineObj);
            if (routinesApi.closeModal) {
                routinesApi.closeModal();
            } else {
                const modal = document.getElementById('modal-routines');
                if (modal) modal.classList.add('hidden');
                document.documentElement.classList.remove('no-scroll');
                document.body.classList.remove('no-scroll');
            }
            if (window.showNotification) {
                window.showNotification(`Workout started: ${day.dayName}`, "success");
            }
        }
    };

    const clearTrainingGuideSection = async () => {
        currentPlan = null;
        localStorage.removeItem('gymTrainingPlan');

        if (auth && auth.currentUser) {
            try {
                await setDoc(doc(db, "users", auth.currentUser.uid), {
                    trainingPlan: null
                }, { merge: true });
            } catch (e) {
                console.error("Failed to clear trainingPlan on server:", e);
            }
        }

        setupView?.classList.remove('hidden');
        activeView?.classList.add('hidden');
        btnCancelSetup?.classList.add('hidden');
        updateGuideBadge();
    };

    const saveCurrentDayToRoutines = () => {
        if (!currentPlan || !currentPlan.activeDays) return;
        const day = currentPlan.activeDays[selectedDayIndex];
        if (!day || !day.exercises) return;

        const routineObj = {
            id: Date.now(),
            name: `${day.dayName}`,
            exercises: day.exercises.map(e => e.name)
        };

        if (routinesApi && routinesApi.addRoutine) {
            routinesApi.addRoutine(routineObj);
            if (btnSaveCurrentDay) {
                const originalHtml = btnSaveCurrentDay.innerHTML;
                btnSaveCurrentDay.innerHTML = `<i class="ri-checkbox-circle-fill"></i> Added!`;
                btnSaveCurrentDay.classList.add('added-success');
                setTimeout(() => {
                    btnSaveCurrentDay.innerHTML = originalHtml;
                    btnSaveCurrentDay.classList.remove('added-success');
                }, 2000);
            }
            if (window.showNotification) {
                window.showNotification(`"${day.dayName}" added to My Routines!`, "success");
            }
        }
    };

    const saveAllDaysToRoutines = () => {
        if (!currentPlan || !currentPlan.activeDays || currentPlan.activeDays.length === 0) return;

        const programObj = {
            id: 'program_' + Date.now(),
            isProgram: true,
            name: currentPlan.planName || 'AI Training Split',
            level: currentPlan.experienceLevel || '',
            goal: currentPlan.goal || '',
            overview: currentPlan.overview || '',
            days: currentPlan.activeDays.map((day, idx) => ({
                id: 'pday_' + Date.now() + '_' + idx,
                name: day.dayName,
                exercises: (day.exercises || []).map(e => typeof e === 'string' ? e : e.name)
            }))
        };

        if (routinesApi && routinesApi.addRoutine) {
            routinesApi.addRoutine(programObj);
        }

        // 1. Immediate visual feedback on the button itself
        if (btnSaveAllDays) {
            const originalHtml = btnSaveAllDays.innerHTML;
            btnSaveAllDays.innerHTML = `<i class="ri-checkbox-circle-fill"></i> Added to My Routines!`;
            btnSaveAllDays.classList.add('added-success');
            setTimeout(() => {
                btnSaveAllDays.innerHTML = originalHtml;
                btnSaveAllDays.classList.remove('added-success');
            }, 2500);
        }

        // 2. Notification feedback
        if (window.showNotification) {
            window.showNotification(`"${programObj.name}" saved to My Routines!`, "success");
        }

        // 3. Clear the training guide section
        clearTrainingGuideSection();

        // 4. Switch to My Routines tab so the user sees the newly saved program card
        setTimeout(() => {
            const tabRoutinesBtn = document.getElementById('tab-btn-routines');
            if (tabRoutinesBtn) tabRoutinesBtn.click();
        }, 400);
    };

    // Initialize badge and view
    updateGuideBadge();

    return {
        loadTrainingPlanFromServer: async (uid) => {
            if (!uid) return;
            try {
                const userSnap = await getDoc(doc(db, "users", uid));
                if (userSnap.exists() && userSnap.data().trainingPlan) {
                    currentPlan = userSnap.data().trainingPlan;
                    localStorage.setItem('gymTrainingPlan', JSON.stringify(currentPlan));
                    updateGuideBadge();
                    renderGuideView();
                }
            } catch (e) {
                console.error("Failed to load training plan from server:", e);
            }
        },
        getCurrentPlan: () => currentPlan,
        renderGuideView
    };
};

