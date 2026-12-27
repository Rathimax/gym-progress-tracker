// ==========================================
// 1. IMPORTS & FIREBASE CONFIGURATION
// ==========================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-app.js";
import { getAuth, signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-auth.js";
import { getFirestore, collection, addDoc, getDocs, deleteDoc, doc, query, orderBy, where, setDoc, getDoc, onSnapshot, enableIndexedDbPersistence, writeBatch, deleteField, arrayUnion, arrayRemove } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-storage.js";
import { initRoutines } from "./routines.js?v=103";
import { initGamification } from "./gamification.js";
import * as dietService from "./dietService.js"; // New Diet Service
import { getLiftTier } from './js/services/strengthLeague.js';
import { initFoodDatabase } from './js/diet/foodDatabaseUI.js?v=2';
import { createQrSvgString } from './js/qrcode-svg.js';

const FITTRACK_SHARE_URL = 'https://fittrack-rathiabhay-app.vercel.app';
let deferredInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
});
window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    sessionStorage.setItem('fittrack_install_prompt_done', '1');
});

const firebaseConfig = {
    apiKey: "AIzaSyD0hdb9-NZ3Et3owriYW5d6iEl6JIdqvV4",
    authDomain: "fittrack-app-f45d8.firebaseapp.com",
    projectId: "fittrack-app-f45d8",
    storageBucket: "fittrack-app-f45d8.firebasestorage.app",
    messagingSenderId: "152146874329",
    appId: "1:152146874329:web:1a036664f4f63d064a93c8",
    measurementId: "G-2NT6KDBYBL"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// Enable Offline Persistence
let persistenceError = null;
enableIndexedDbPersistence(db).catch((err) => {
    persistenceError = err.code;
    console.warn("Firestore Persistence Error:", err.code);
});

const auth = getAuth(app);
const storage = getStorage(app);
// auth.useDeviceLanguage(); // Optional: Localize language

// Expose Diet Service for console testing during development
window.dietService = dietService;
window.db = db;
window.auth = auth;
window.storage = storage;
window.ref = ref;
window.uploadBytes = uploadBytes;
window.getDownloadURL = getDownloadURL;

const getLocalDateString = (d = new Date()) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};
window.getLocalDateString = getLocalDateString;

const getAuthHeaders = async (customHeaders = {}) => {
    const headers = { 'Content-Type': 'application/json', ...customHeaders };
    try {
        if (auth && auth.currentUser) {
            const token = await auth.currentUser.getIdToken();
            headers['Authorization'] = `Bearer ${token}`;
        }
    } catch (err) {
        console.warn('[auth] Could not attach ID token to request headers:', err);
    }
    return headers;
};
window.getAuthHeaders = getAuthHeaders;

const escapeHtml = (str) => {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};
window.escapeHtml = escapeHtml;

document.addEventListener('DOMContentLoaded', () => {
    // Handle back button / back swipe to prevent instant exit using hash routing
    const initHistoryTrap = () => {
        if (window.location.hash !== '#app') {
            window.history.replaceState({ backTrap: 'base' }, '', window.location.pathname + window.location.search);
            window.history.pushState({ backTrap: 'active' }, '', '#app');
        }
    };
    // Initialize trap on load and basic interactions for maximal compatibility
    initHistoryTrap();
    document.addEventListener('click', initHistoryTrap, { once: true, capture: true });
    document.addEventListener('touchstart', initHistoryTrap, { once: true, capture: true });

    window.addEventListener('popstate', function (event) {
        if (window.location.hash !== '#app') {
            // Use custom confirm overlay instead of native confirm
            const overlay = document.getElementById('custom-confirm-overlay');
            const title = document.getElementById('confirm-title');
            const message = document.getElementById('confirm-message');
            const btnCancel = document.getElementById('btn-confirm-cancel');
            const btnOk = document.getElementById('btn-confirm-ok');

            if (overlay) {
                title.textContent = "Exit FitTrack?";
                message.textContent = "Are you sure to exit?";
                btnCancel.textContent = "No";
                btnOk.textContent = "Yes";
                overlay.classList.remove('hidden');

                const handleCancel = () => {
                    overlay.classList.add('hidden');
                    btnCancel.textContent = "Cancel";
                    btnOk.textContent = "Confirm";
                    initHistoryTrap();
                    cleanup();
                };

                const handleOk = () => {
                    overlay.classList.add('hidden');
                    btnCancel.textContent = "Cancel";
                    btnOk.textContent = "Confirm";
                    window.history.back();
                    cleanup();
                };

                const cleanup = () => {
                    btnCancel.removeEventListener('click', handleCancel);
                    btnOk.removeEventListener('click', handleOk);
                };

                btnCancel.addEventListener('click', handleCancel);
                btnOk.addEventListener('click', handleOk);
            } else {
                // Fallback if overlay not found
                if (confirm("Are you sure to exit?")) {
                    window.history.back();
                } else {
                    initHistoryTrap();
                }
            }
        }
    });

    // ==========================================
    // 2. DOM ELEMENTS
    // ==========================================
    const elements = {
        navOverlay: document.getElementById('nav-overlay'),
        sidebar: document.getElementById('sidebar'), // Container
        sidebarExercise: document.getElementById('sidebar-exercise'),
        sidebarDiet: document.getElementById('sidebar-diet'),
        navExercise: document.getElementById('nav-exercise'),
        navDiet: document.getElementById('nav-diet'),
        hamburgerBtn: document.getElementById('hamburger-btn'),
        closeNavBtn: document.getElementById('close-nav-btn'),
        navItems: document.querySelectorAll('.nav-item'),
        views: document.querySelectorAll('.view-section'),

        // Forms & Inputs
        form: document.getElementById('workout-form'),
        exerciseSelect: document.getElementById('exercise-select'),
        exerciseText: document.getElementById('exercise-text'),
        toggleInputBtn: document.getElementById('toggle-input-btn'),
        rmDisplay: document.getElementById('rm-display'),
        exercisePreview: document.getElementById('exercise-preview'),
        previewLabel: document.getElementById('preview-label'),

        // Diet Forms
        dietForm: document.getElementById('diet-log-form'),
        dietMealType: document.getElementById('diet-meal-type'),
        dietFoodName: document.getElementById('diet-food-name'),
        dietQuantityType: document.getElementById('diet-quantity-type'),
        dietQuantity: document.getElementById('diet-quantity'),
        dietQtyUnit: document.getElementById('diet-qty-unit'),
        btnQtyUp: document.getElementById('btn-qty-up'),
        btnQtyDown: document.getElementById('btn-qty-down'),
        dietCalories: document.getElementById('diet-calories'),
        dietProtein: document.getElementById('diet-protein'),
        dietCarbs: document.getElementById('diet-carbs'),
        dietFat: document.getElementById('diet-fat'),
        btnSubmitMeal: document.getElementById('btn-submit-meal'),

        // Diet Dashboard
        dietCaloriesConsumed: document.getElementById('diet-calories-consumed'),
        dietCaloriesGoal: document.getElementById('diet-calories-goal'),
        dietCaloriesRemaining: document.getElementById('diet-calories-remaining'),
        calorieProgressRing: document.getElementById('calorie-progress-ring'),
        dietProteinVal: document.getElementById('diet-protein-val'),
        dietProteinBar: document.getElementById('diet-protein-bar'),
        dietCarbsVal: document.getElementById('diet-carbs-val'),
        dietCarbsBar: document.getElementById('diet-carbs-bar'),
        dietFatVal: document.getElementById('diet-fat-val'),
        dietFatBar: document.getElementById('diet-fat-bar'),
        dietWaterVal: document.getElementById('diet-water-val'),
        dietWaterBar: document.getElementById('diet-water-bar'),
        btnSubWater: document.getElementById('btn-sub-water'),
        btnAddWater: document.getElementById('btn-add-water'),

        // AI Food Scan
        scanUploadZone: document.getElementById('ai-scan-upload-zone'),
        scanFileInput: document.getElementById('ai-scan-file-input'),
        scanPreviewWrapper: document.getElementById('ai-scan-preview-wrapper'),
        scanPreviewImg: document.getElementById('ai-scan-preview-img'),
        btnScanRetake: document.getElementById('btn-scan-retake'),
        scanPreDetailsCard: document.getElementById('ai-scan-pre-details-card'),
        scanPreQty: document.getElementById('ai-scan-pre-qty'),
        scanPreDetails: document.getElementById('ai-scan-pre-details'),
        btnPreScanCancel: document.getElementById('btn-pre-scan-cancel'),
        btnAnalyzeFood: document.getElementById('btn-analyze-food'),
        scanLoader: document.getElementById('ai-scan-loader'),
        scanResults: document.getElementById('ai-scan-results'),

        // AI Scan Modals 
        scanFoodName: document.getElementById('scan-food-name'),
        scanFoodQty: document.getElementById('scan-food-qty'),
        scanCalories: document.getElementById('scan-calories'),
        scanProtein: document.getElementById('scan-protein'),
        scanCarbs: document.getElementById('scan-carbs'),
        scanFat: document.getElementById('scan-fat'),
        scanCorrectionText: document.getElementById('scan-correction-text'),
        btnRefineScan: document.getElementById('btn-refine-scan'),
        btnCancelScan: document.getElementById('btn-cancel-scan'),
        btnConfirmScan: document.getElementById('btn-confirm-scan'),
        scanResultsPhoto: document.getElementById('scan-results-photo'),
        btnResultsRetake: document.getElementById('btn-results-retake'),
        resultsPhotoCalBadge: document.getElementById('results-photo-cal-badge'),
        fsBarProt: document.getElementById('fs-bar-prot'),
        fsBarCarb: document.getElementById('fs-bar-carb'),
        fsBarFat: document.getElementById('fs-bar-fat'),
        fsPctProt: document.getElementById('fs-pct-prot'),
        fsPctCarb: document.getElementById('fs-pct-carb'),
        fsPctFat: document.getElementById('fs-pct-fat'),

        // 1RM Calculator
        calcWeight: document.getElementById('calc-weight'),
        calcReps: document.getElementById('calc-reps'),
        btnCalculate: document.getElementById('btn-calculate-1rm'),
        calcResultsArea: document.getElementById('calc-results-area'),
        calcMaxDisplay: document.getElementById('calc-max-display'),
        percentageList: document.getElementById('percentage-list'),

        // Body Weight
        bwForm: document.getElementById('bw-form'),
        bwInput: document.getElementById('bw-input'),
        bwDate: document.getElementById('bw-date'),
        bwCurrent: document.getElementById('bw-current'),
        bwStart: document.getElementById('bw-start'),
        bwChange: document.getElementById('bw-change'),

        // History & Data
        historyControls: document.getElementById('history-controls'),
        historyList: document.getElementById('history-list'),
        prList: document.getElementById('pr-list'),
        dataStatusWorkouts: document.getElementById('data-status-workouts'),
        dataStatusUser: document.getElementById('data-status-user'),
        exportBtn: document.getElementById('export-btn'),
        importBtn: document.getElementById('import-btn'),
        importInput: document.getElementById('import-input'),
        clearBtn: document.getElementById('clear-btn'),
        logoutBtn: document.getElementById('logout-btn'), // Exercise Logout Button
        // Diet Settings – Data Management
        dietExportBtn: document.getElementById('diet-export-btn'),
        dietLogoutBtn: document.getElementById('diet-logout-btn'),
        themeToggle: document.getElementById('theme-toggle'),
        loader: document.getElementById('loader'),
        notification: document.getElementById('notification'),

        // Analytics
        ctx: document.getElementById('analyticsChart').getContext('2d'),
        chartTabs: document.querySelectorAll('.chart-tab'),
        analyticsExerciseSelect: document.getElementById('analytics-exercise-select'),
        totalWorkouts: document.getElementById('total-workouts'),
        totalVolume: document.getElementById('total-volume'),
        totalTime: document.getElementById('total-time'),
        avgSession: document.getElementById('avg-session'),
        caloriesBurned: document.getElementById('calories-burned'),

        // Timer
        timerWidget: document.getElementById('timer-widget'),
        timerDisplay: document.getElementById('timer-display'),
        timerToggleIcon: document.getElementById('timer-toggle-icon'),
        timerBtns: document.querySelectorAll('.timer-btn[data-time]'),
        timerCancel: document.getElementById('timer-cancel'),

        // Achievements
        achievementsGrid: document.getElementById('achievements-grid-container'),
        achievementsProgress: document.getElementById('achievements-progress'),
        achievementsProgressBar: document.getElementById('achievements-progress-bar'),

        // BMI & Body Fat
        bmiHeight: document.getElementById('bmi-height'),
        bmiHeightFt: document.getElementById('bmi-height-ft'),
        bmiHeightIn: document.getElementById('bmi-height-in'),
        bmiHeightCmWrapper: document.getElementById('bmi-height-cm-wrapper'),
        bmiHeightFtWrapper: document.getElementById('bmi-height-ft-wrapper'),
        bmiUnitRadios: document.querySelectorAll('input[name="bmi-height-unit"]'),
        bmiRefreshBtn: document.getElementById('btn-bmi-refresh'),

        bmiWeight: document.getElementById('bmi-weight'),
        btnCalculateBMI: document.getElementById('btn-calculate-bmi'),
        bmiResultsArea: document.getElementById('bmi-results-area'),
        bmiValue: document.getElementById('bmi-value'),
        bmiCategory: document.getElementById('bmi-category'),

        // AI Diet Plan Elements
        btnGenerateDietPlan: document.getElementById('btn-generate-diet-plan'),
        btnGenerateDietPlanBf: document.getElementById('btn-generate-diet-plan-bf'),
        btnGenerateDietPlanMain: document.getElementById('btn-generate-diet-plan-main'),
        btnEditPlannerPrefs: document.getElementById('btn-edit-planner-prefs'),
        btnToolsGotoDietPlanner: document.getElementById('btn-tools-goto-diet-planner'),
        btnDeleteActiveDietPlan: document.getElementById('btn-delete-active-diet-plan'),
        btnRenameActiveDietPlan: document.getElementById('btn-rename-active-diet-plan'),
        plannerActivePlanTitle: document.getElementById('planner-active-plan-title'),
        renameDietPlanOverlay: document.getElementById('rename-diet-plan-overlay'),
        renameDietPlanInput: document.getElementById('rename-diet-plan-input'),
        btnRenamePlanCancel: document.getElementById('btn-rename-plan-cancel'),
        btnRenamePlanSave: document.getElementById('btn-rename-plan-save'),
        dietPrefsOverlay: document.getElementById('diet-prefs-overlay'),
        dietPrefGoal: document.getElementById('diet-pref-goal'),
        dietPrefType: document.getElementById('diet-pref-type'),
        dietPrefStrictness: document.getElementById('diet-pref-strictness'),
        dietPrefSpecial: document.getElementById('diet-pref-special'),
        btnCancelDietPlan: document.getElementById('btn-cancel-diet-plan'),
        btnConfirmDietPlan: document.getElementById('btn-confirm-diet-plan'),


        aiDietPlanCard: document.getElementById('ai-diet-plan-card'),
        btnCloseDietPlan: document.getElementById('btn-close-diet-plan'),
        aiPlanSummary: document.getElementById('ai-plan-summary'),
        aiPlanCalories: document.getElementById('ai-plan-calories'),
        aiPlanMacros: document.getElementById('ai-plan-macros'),
        aiPlanMeals: document.getElementById('ai-plan-meals'),
        aiPlanNotes: document.getElementById('ai-plan-notes'),

        pastPlansHeader: document.getElementById('past-plans-header'),
        pastPlansToggleIcon: document.getElementById('past-plans-toggle-icon'),
        pastPlansContent: document.getElementById('past-plans-content'),
        pastPlansList: document.getElementById('past-plans-list'),

        bfGender: document.getElementById('bf-gender'),
        bfHeight: document.getElementById('bf-height'),
        bfHeightFt: document.getElementById('bf-height-ft'),
        bfHeightIn: document.getElementById('bf-height-in'),
        bfHeightCmWrapper: document.getElementById('bf-height-cm-wrapper'),
        bfHeightFtWrapper: document.getElementById('bf-height-ft-wrapper'),
        bfUnitRadios: document.querySelectorAll('input[name="bf-height-unit"]'),

        bfWaist: document.getElementById('bf-waist'),
        bfNeck: document.getElementById('bf-neck'),
        bfHip: document.getElementById('bf-hip'),
        bfFemaleInputs: document.getElementById('bf-female-inputs'),
        btnCalculateBF: document.getElementById('btn-calculate-bf'),
        bfResultsArea: document.getElementById('bf-results-area'),
        bfValue: document.getElementById('bf-value'),
        bfCategory: document.getElementById('bf-category'),

        // Body Fat Info Modal
        btnBfInfo: document.getElementById('btn-bf-info'),
        modalBfInfo: document.getElementById('modal-bf-info'),
        closeBfInfo: document.getElementById('close-bf-info'),
        btnCloseBfInfoModal: document.getElementById('btn-close-bf-info-modal'),

        // Strength League Info Modal
        btnLeagueInfo: document.getElementById('btn-league-info'),
        modalLeagueInfo: document.getElementById('modal-league-info'),
        closeLeagueInfo: document.getElementById('close-league-info'),
        btnCloseLeagueInfoModal: document.getElementById('btn-close-league-info-modal'),
    };

    // State
    // Social / Leaderboard State
    let currentUserProfile = null;
    let friendsProfiles = [];

    // Local state
    let data = [];
    let bwData = [];
    let prMap = {};
    let prDates = {};
    let showAllPRs = false;
    let prListCollapsedHeight = 0;
    let currentChartType = 'weight';
    let analyticsChart = null;
    let isCustomInput = false;
    let timerInterval = null;
    let audioContext = null;

    // Global App Mode
    let appMode = 'exercise'; // 'exercise' or 'diet'

    // Preferences State
    let userPreferences = {
        font: 'modern',
        compactMode: false,
        darkMode: false,
        units: 'kg',
        avatar: null,
        avatarType: 'image',
        // Nutrition Goals
        calorieTarget: 2000,
        proteinTarget: 120,
        waterTarget: 2500,
        goalType: 'Maintain',
        // AI Personalization
        coachingStyle: 'Balanced',
        proactiveInsights: true,
        // Display
        macroDisplayMode: 'absolute',
        // Strength League
        strengthStandard: 'average',
        // Workout Input Style
        workoutInputStyle: 'standard'
    };

    // Helper: Convert Weight
    const formatWeight = (kg) => {
        if (!kg) return 0;
        if (userPreferences.units === 'lbs') {
            return (kg * 2.20462).toFixed(1);
        }
        return parseFloat(kg).toFixed(1); // Ensure consistent decimal
    };

    const getUnitLabel = () => userPreferences.units.toUpperCase();

    const EXERCISE_INTENSITY_FACTORS = {
        // CHEST
        'Bench Press (Barbell)': 4.5, 'Bench Press (Dumbbell)': 4.5, 'Bench Press (Smith Machine)': 4.0,
        'Incline Bench Press (Barbell)': 4.5, 'Incline Bench Press (Dumbbell)': 4.5, 'Incline Bench Press (Smith Machine)': 4.0,
        'Decline Bench Press': 4.0, 'Chest Press (Machine)': 3.5,
        'Push Up': 4.5, 'Weighted Push Up': 5.5,
        'Chest Fly (Dumbbell)': 3.0, 'Chest Fly (Cable)': 3.0, 'Pec Deck / Machine Fly': 3.0,
        'Dips (Chest Focus)': 5.0, 'Pullover (Dumbbell)': 3.5, 'Svend Press': 3.0,
        'Landmine Press': 4.0, 'Floor Press': 4.5,

        // BACK
        'Deadlift (Conventional)': 8.0, 'Deadlift (Sumo)': 8.0, 'Deadlift (Romania)': 6.0,
        'Rack Pull': 7.0,
        'Pull Up': 6.0, 'Weighted Pull Up': 7.5, 'Chin Up': 6.0, 'Weighted Chin Up': 7.5,
        'Lat Pulldown (Wide Grip)': 3.5, 'Lat Pulldown (Close Grip)': 3.5, 'Lat Pulldown (Reverse Grip)': 3.5,
        'Barbell Row': 5.0, 'Pendlay Row': 5.5, 'Dumbbell Row (Single Arm)': 4.0,
        'Seated Cable Row': 3.5, 'T-Bar Row': 5.0, 'Chest Supported Row': 4.0,
        'Face Pull': 3.0, 'Shrugs (Barbell)': 4.0, 'Shrugs (Dumbbell)': 3.5,
        'Back Extension / Hyperextension': 3.0, 'Good Morning': 4.5,

        // SHOULDERS
        'Overhead Press (Barbell)': 5.5, 'Overhead Press (Dumbbell)': 5.0,
        'Seated Shoulder Press (Dumbbell)': 4.5, 'Seated Shoulder Press (Machine)': 4.0,
        'Arnold Press': 5.0, 'Push Press': 6.0,
        'Lateral Raise (Dumbbell)': 2.5, 'Lateral Raise (Cable)': 2.5, 'Lateral Raise (Machine)': 2.5,
        'Front Raise (Dumbbell)': 2.5, 'Front Raise (Cable)': 2.5, 'Front Raise (Plate)': 2.5,
        'Rear Delt Fly (Dumbbell)': 2.5, 'Rear Delt Fly (Machine)': 2.5, 'Rear Delt Fly (Cable)': 2.5,
        'Upright Row': 4.0, 'Egyptian Lateral Raise': 2.5,

        // LEGS (QUADS)
        'Squat (Barbell Back)': 7.5, 'Squat (Barbell Front)': 7.0, 'Squat (Goblet)': 5.5,
        'Leg Press': 5.5, 'Hack Squat': 6.0, 'Leg Extension': 3.5,
        'Lunge (Walking)': 5.0, 'Lunge (Reverse)': 5.0,
        'Split Squat (Bulgarian)': 6.0, 'Split Squat (Static)': 5.0,
        'Step Up': 4.5, 'Sissy Squat': 4.5, 'Pistol Squat': 7.0,

        // LEGS (HAMS & GLUTES)
        'Romanian Deadlift (Barbell)': 6.0, 'Romanian Deadlift (Dumbbell)': 5.5,
        'Leg Curl (Seated)': 3.0, 'Leg Curl (Lying)': 3.0, 'Nordic Hamstring Curl': 5.5,
        'Hip Thrust (Barbell)': 6.0, 'Hip Thrust (Machine)': 5.0, 'Glute Bridge': 4.0,
        'Cable Kickback': 3.0, 'Glute Ham Raise': 5.0,
        'Hip Abduction (Machine)': 3.0, 'Hip Adduction (Machine)': 3.0,

        // CALVES
        'Calf Raise (Standing)': 3.0, 'Calf Raise (Seated)': 2.5,
        'Calf Raise (Leg Press)': 3.0, 'Donkey Calf Raise': 3.0,

        // BICEPS
        'Bicep Curl (Barbell)': 3.0, 'Bicep Curl (Dumbbell)': 3.0, 'Hammer Curl': 3.0,
        'Preacher Curl (Barbell)': 3.0, 'Preacher Curl (Machine)': 3.0,
        'Concentration Curl': 2.5, 'Cable Curl': 3.0, 'Bayesian Curl': 3.0,
        'Spider Curl': 3.0, 'Reverse Curl': 3.0,
        'Zottman Curl': 3.0, 'Incline Dumbbell Curl': 3.0, 'Strict Curl': 3.0,

        // TRICEPS
        'Tricep Pushdown (Rope)': 3.0, 'Tricep Pushdown (Bar)': 3.0,
        'Skull Crushers (Barbell)': 3.5, 'Skull Crushers (Dumbbell)': 3.5,
        'Overhead Tricep Extension (Dumbbell)': 3.5, 'Overhead Tricep Extension (Cable)': 3.5,
        'Close Grip Bench Press': 4.5, 'Dips (Tricep Focus)': 5.0,
        'Kickback (Dumbbell)': 2.5, 'Kickback (Cable)': 2.5, 'JM Press': 4.0,

        // ABS / CORE
        'Plank': 4.0, 'Side Plank': 4.0, 'Crunch': 2.5, 'Sit Up': 3.0,
        'Leg Raise (Hanging)': 4.5, 'Leg Raise (Lying)': 3.5,
        'Captain\'s Chair Leg Raise': 4.0, 'Russian Twist': 3.5,
        'Cable Crunch': 3.5, 'Ab Wheel Rollout': 5.0,
        'Woodchopper': 4.0, 'Vacuum': 2.0, 'L-Sit': 6.0,

        // CARDIO & PLYO
        'Running (Treadmill)': 7.0, 'Running (Outdoor)': 7.5, 'Cycling': 6.0,
        'Rowing Machine': 7.5, 'Jump Rope': 8.0,
        'Box Jump': 7.0, 'Burpees': 9.0, 'Mountain Climbers': 7.0,
        'Jumping Jacks': 6.0, 'Battle Ropes': 8.0,

        // OLYMPIC & FULL BODY
        'Clean and Jerk': 9.0, 'Snatch': 9.5, 'Power Clean': 8.5, 'Hang Clean': 8.0,
        'Thruster': 8.0, 'Kettlebell Swing': 6.0, 'Turkish Get Up': 7.0, 'Farmers Walk': 6.5,

        // OTHER
        'Neck Curl': 2.0, 'Neck Extension': 2.0, 'Wrist Curl': 1.5, 'Wrist Extension': 1.5,
        'default': 3.5
    };

    const MUSCLE_IMAGES = {
        'Chest': 'https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?auto=format&fit=crop&w=800&q=80',
        'Back': 'https://images.unsplash.com/photo-1603287681836-e566914d0957?auto=format&fit=crop&w=800&q=80',
        'Legs': 'https://images.unsplash.com/photo-1574680096145-d05b474e2155?auto=format&fit=crop&w=800&q=80',
        'Legs - Quads': 'https://images.unsplash.com/photo-1574680096145-d05b474e2155?auto=format&fit=crop&w=800&q=80',
        'Legs - Hams & Glutes': 'https://images.unsplash.com/photo-1574680096145-d05b474e2155?auto=format&fit=crop&w=800&q=80',
        'Calves': 'https://images.unsplash.com/photo-1574680096145-d05b474e2155?auto=format&fit=crop&w=800&q=80',
        'Shoulder': 'https://images.unsplash.com/photo-1541534741688-6078c6bfb5c5?auto=format&fit=crop&w=800&q=80',
        'Bicep': 'https://images.unsplash.com/photo-1581009146145-b5ef050c2e1e?auto=format&fit=crop&w=800&q=80',
        'Tricep': 'https://images.unsplash.com/photo-1530822847156-5df684ec5ee1?auto=format&fit=crop&w=800&q=80',
        'Fullbody': 'https://images.unsplash.com/photo-1517963879466-e925ac69aa18?auto=format&fit=crop&w=800&q=80',
        'Olympic & Full Body': 'https://images.unsplash.com/photo-1517963879466-e925ac69aa18?auto=format&fit=crop&w=800&q=80',
        'Cardio & Plyo': 'https://images.unsplash.com/photo-1517963879466-e925ac69aa18?auto=format&fit=crop&w=800&q=80',
        'Abs & Core': 'https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?auto=format&fit=crop&w=800&q=80',
        'Other': 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=800&q=80',
    };

    const EXERCISE_MUSCLE_MAP = {
        // CHEST
        'Bench Press (Barbell)': ['Chest', 'Tricep', 'Shoulder'],
        'Bench Press (Dumbbell)': ['Chest', 'Tricep', 'Shoulder'],
        'Bench Press (Smith Machine)': ['Chest', 'Tricep', 'Shoulder'],
        'Incline Bench Press (Barbell)': ['Chest', 'Tricep', 'Shoulder'],
        'Incline Bench Press (Dumbbell)': ['Chest', 'Tricep', 'Shoulder'],
        'Incline Bench Press (Smith Machine)': ['Chest', 'Tricep', 'Shoulder'],
        'Decline Bench Press': ['Chest', 'Tricep'],
        'Chest Press (Machine)': ['Chest', 'Tricep'],
        'Push Up': ['Chest', 'Tricep', 'Shoulder'],
        'Weighted Push Up': ['Chest', 'Tricep', 'Shoulder'],
        'Chest Fly (Dumbbell)': ['Chest'],
        'Chest Fly (Cable)': ['Chest'],
        'Pec Deck / Machine Fly': ['Chest'],
        'Dips (Chest Focus)': ['Chest', 'Tricep'],
        'Pullover (Dumbbell)': ['Chest', 'Lats'],
        'Svend Press': ['Chest'],
        'Landmine Press': ['Chest', 'Shoulder'],
        'Floor Press': ['Tricep', 'Chest'],

        // BACK
        'Deadlift (Conventional)': ['LowerBack', 'Hamstrings', 'Glutes', 'Traps', 'Forearms'],
        'Deadlift (Sumo)': ['Glutes', 'Quads', 'LowerBack', 'Forearms'],
        'Deadlift (Romania)': ['Hamstrings', 'Glutes', 'LowerBack'],
        'Rack Pull': ['Traps', 'LowerBack', 'Forearms'],
        'Pull Up': ['Lats', 'Bicep', 'Forearms', 'Traps'],
        'Weighted Pull Up': ['Lats', 'Bicep', 'Forearms'],
        'Chin Up': ['Lats', 'Bicep'],
        'Weighted Chin Up': ['Lats', 'Bicep'],
        'Lat Pulldown (Wide Grip)': ['Lats', 'Bicep'],
        'Lat Pulldown (Close Grip)': ['Lats', 'Bicep'],
        'Lat Pulldown (Reverse Grip)': ['Lats', 'Bicep'],
        'Barbell Row': ['Lats', 'Back', 'Bicep'],
        'Pendlay Row': ['Lats', 'Back', 'Bicep'],
        'Dumbbell Row (Single Arm)': ['Lats', 'Bicep', 'Back'],
        'Seated Cable Row': ['Back', 'Lats', 'Bicep'],
        'T-Bar Row': ['Back', 'Bicep'],
        'Chest Supported Row': ['Back', 'Bicep'],
        'Face Pull': ['Shoulder', 'Traps'],
        'Shrugs (Barbell)': ['Traps', 'Forearms'],
        'Shrugs (Dumbbell)': ['Traps'],
        'Back Extension / Hyperextension': ['LowerBack', 'Glutes'],
        'Good Morning': ['Hamstrings', 'LowerBack'],

        // SHOULDERS
        'Overhead Press (Barbell)': ['Shoulder', 'Tricep', 'Traps'],
        'Overhead Press (Dumbbell)': ['Shoulder', 'Tricep'],
        'Seated Shoulder Press (Dumbbell)': ['Shoulder', 'Tricep'],
        'Seated Shoulder Press (Machine)': ['Shoulder', 'Tricep'],
        'Arnold Press': ['Shoulder', 'Tricep'],
        'Push Press': ['Shoulder', 'Tricep', 'Quads'],
        'Lateral Raise (Dumbbell)': ['Shoulder', 'Traps'],
        'Lateral Raise (Cable)': ['Shoulder'],
        'Lateral Raise (Machine)': ['Shoulder'],
        'Front Raise (Dumbbell)': ['Shoulder'],
        'Front Raise (Cable)': ['Shoulder'],
        'Front Raise (Plate)': ['Shoulder'],
        'Rear Delt Fly (Dumbbell)': ['Shoulder', 'Traps'],
        'Rear Delt Fly (Machine)': ['Shoulder'],
        'Rear Delt Fly (Cable)': ['Shoulder'],
        'Upright Row': ['Shoulder', 'Traps', 'Bicep'],
        'Egyptian Lateral Raise': ['Shoulder'],

        // LEGS (QUADS)
        'Squat (Barbell Back)': ['Quads', 'Glutes', 'LowerBack'],
        'Squat (Barbell Front)': ['Quads', 'Glutes', 'Abs'],
        'Squat (Goblet)': ['Quads', 'Glutes'],
        'Leg Press': ['Quads', 'Glutes'],
        'Hack Squat': ['Quads', 'Glutes'],
        'Leg Extension': ['Quads'],
        'Lunge (Walking)': ['Quads', 'Glutes', 'Hamstrings'],
        'Lunge (Reverse)': ['Quads', 'Glutes'],
        'Split Squat (Bulgarian)': ['Quads', 'Glutes'],
        'Split Squat (Static)': ['Quads', 'Glutes'],
        'Step Up': ['Quads', 'Glutes'],
        'Sissy Squat': ['Quads'],
        'Pistol Squat': ['Quads', 'Glutes'],

        // LEGS (HAMS & GLUTES)
        'Romanian Deadlift (Barbell)': ['Hamstrings', 'Glutes', 'LowerBack'],
        'Romanian Deadlift (Dumbbell)': ['Hamstrings', 'Glutes'],
        'Leg Curl (Seated)': ['Hamstrings'],
        'Leg Curl (Lying)': ['Hamstrings'],
        'Nordic Hamstring Curl': ['Hamstrings'],
        'Hip Thrust (Barbell)': ['Glutes', 'Hamstrings'],
        'Hip Thrust (Machine)': ['Glutes'],
        'Glute Bridge': ['Glutes'],
        'Cable Kickback': ['Glutes'],
        'Glute Ham Raise': ['Hamstrings', 'Glutes'],
        'Hip Abduction (Machine)': ['Glutes'],
        'Hip Adduction (Machine)': ['Groin'], // Groin not in heatmap, probably fine, will ignore

        // CALVES
        'Calf Raise (Standing)': ['Calves'],
        'Calf Raise (Seated)': ['Calves'],
        'Calf Raise (Leg Press)': ['Calves'],
        'Donkey Calf Raise': ['Calves'],

        // BICEPS
        'Bicep Curl (Barbell)': ['Bicep', 'Forearms'],
        'Bicep Curl (Dumbbell)': ['Bicep', 'Forearms'],
        'Hammer Curl': ['Bicep', 'Forearms'],
        'Preacher Curl (Barbell)': ['Bicep'],
        'Preacher Curl (Machine)': ['Bicep'],
        'Concentration Curl': ['Bicep'],
        'Cable Curl': ['Bicep'],
        'Bayesian Curl': ['Bicep'],
        'Spider Curl': ['Bicep'],
        'Reverse Curl': ['Bicep', 'Forearms'],
        'Zottman Curl': ['Bicep', 'Forearms'],
        'Incline Dumbbell Curl': ['Bicep'],
        'Strict Curl': ['Bicep'],

        // TRICEPS
        'Tricep Pushdown (Rope)': ['Tricep'],
        'Tricep Pushdown (Bar)': ['Tricep'],
        'Skull Crushers (Barbell)': ['Tricep'],
        'Skull Crushers (Dumbbell)': ['Tricep'],
        'Overhead Tricep Extension (Dumbbell)': ['Tricep'],
        'Overhead Tricep Extension (Cable)': ['Tricep'],
        'Close Grip Bench Press': ['Tricep', 'Chest'],
        'Dips (Tricep Focus)': ['Tricep', 'Chest'],
        'Kickback (Dumbbell)': ['Tricep'],
        'Kickback (Cable)': ['Tricep'],
        'JM Press': ['Tricep', 'Chest'],

        // ABS / CORE
        'Plank': ['Abs', 'Obliques'],
        'Side Plank': ['Obliques', 'Abs'],
        'Crunch': ['Abs'],
        'Sit Up': ['Abs'],
        'Leg Raise (Hanging)': ['Abs', 'Obliques'],
        'Leg Raise (Lying)': ['Abs'],
        'Captain\'s Chair Leg Raise': ['Abs'],
        'Russian Twist': ['Obliques'],
        'Cable Crunch': ['Abs'],
        'Ab Wheel Rollout': ['Abs', 'Lats'],
        'Woodchopper': ['Obliques', 'Abs'],
        'Vacuum': ['Abs'],
        'L-Sit': ['Abs', 'Quads'],

        // CARDIO & PLYO
        'Running (Treadmill)': ['Quads', 'Calves', 'Glutes'],
        'Running (Outdoor)': ['Quads', 'Calves', 'Glutes'],
        'Cycling': ['Quads', 'Calves'],
        'Rowing Machine': ['Back', 'Quads', 'Bicep', 'Hamstrings'],
        'Jump Rope': ['Calves', 'Shoulder'],
        'Box Jump': ['Quads', 'Glutes', 'Calves'],
        'Burpees': ['Chest', 'Quads', 'Glutes', 'Shoulder'],
        'Mountain Climbers': ['Abs', 'Shoulder'],
        'Jumping Jacks': ['Calves', 'Shoulder'],
        'Battle Ropes': ['Shoulder', 'Bicep', 'Tricep'],

        // OLYMPIC & FULL BODY
        'Clean and Jerk': ['Quads', 'Glutes', 'Shoulder', 'Traps', 'Tricep'],
        'Snatch': ['Quads', 'Glutes', 'Shoulder', 'Traps', 'LowerBack'],
        'Power Clean': ['Quads', 'Glutes', 'Traps', 'LowerBack'],
        'Hang Clean': ['Quads', 'Glutes', 'Traps'],
        'Thruster': ['Quads', 'Glutes', 'Shoulder', 'Tricep'],
        'Kettlebell Swing': ['Hamstrings', 'Glutes', 'LowerBack'],
        'Turkish Get Up': ['Shoulder', 'Abs', 'Glutes', 'Quads'],
        'Farmers Walk': ['Traps', 'Forearms', 'Obliques'],

        // OTHER
        'Neck Curl': ['Traps'],
        'Neck Extension': ['Traps'],
        'Wrist Curl': ['Forearms'],
        'Wrist Extension': ['Forearms']
    };

    // Fallback for unknown exercises: return array
    const getMuscleGroup = (exerciseName) => {
        if (EXERCISE_MUSCLE_MAP[exerciseName]) return EXERCISE_MUSCLE_MAP[exerciseName];
        // Heuristics
        const lower = exerciseName.toLowerCase();
        if (lower.includes('press')) return ['Chest', 'Tricep'];
        if (lower.includes('squat')) return ['Quads', 'Glutes'];
        if (lower.includes('leg')) return ['Quads', 'Hamstrings'];
        if (lower.includes('curl')) return ['Bicep'];
        if (lower.includes('row') || lower.includes('pull')) return ['Lats', 'Back'];
        return [];
    };

    // ==========================================
    // 3. HELPER FUNCTIONS
    // ==========================================
    window.showConfirmDialog = (title, message, onOk) => {
        const overlay = document.getElementById('custom-confirm-overlay');
        if (!overlay) return;
        document.getElementById('confirm-title').textContent = title;
        document.getElementById('confirm-message').textContent = message;
        const btnOk = document.getElementById('btn-confirm-ok');
        const btnCancel = document.getElementById('btn-confirm-cancel');

        btnCancel.textContent = "Cancel";
        btnOk.textContent = "Confirm";

        const closeModal = () => overlay.classList.add('hidden');
        btnCancel.onclick = closeModal;
        btnOk.onclick = () => { closeModal(); if (onOk) onOk(); };
        overlay.classList.remove('hidden');
    };

    window.showRateLimitModal = () => {
        const overlay = document.getElementById('ai-rate-limit-overlay');
        if (!overlay) return;
        const btnOk = document.getElementById('btn-rate-limit-ok');
        const closeModal = () => overlay.classList.add('hidden');
        if (btnOk) btnOk.onclick = closeModal;
        overlay.onclick = (e) => {
            if (e.target === overlay) closeModal();
        };
        overlay.classList.remove('hidden');
    };

    window.hideRateLimitModal = () => {
        const overlay = document.getElementById('ai-rate-limit-overlay');
        if (overlay) overlay.classList.add('hidden');
    };
    let notificationTimer = null;
    const showNotification = (msg, type = 'success', persistent = false) => {
        const notif = document.getElementById('notification');
        if (!notif) return;

        // Keep messages compact so they don't cover the UI
        const MAX_LEN = 130;
        const text = msg.length > MAX_LEN ? msg.slice(0, MAX_LEN - 1) + '…' : msg;

        notif.textContent = text;
        notif.className = `notification show ${type}`;

        if (notificationTimer) clearTimeout(notificationTimer);

        if (!persistent) {
            // Slightly shorter visibility so it feels lighter
            notificationTimer = setTimeout(() => notif.classList.remove('show'), 2200);
        }
    };
    window.showNotification = showNotification;

    const hideNotification = () => {
        const notif = document.getElementById('notification');
        if (notif) notif.classList.remove('show');
    };

    if (persistenceError === 'failed-precondition') {
        setTimeout(() => showNotification("Offline mode disabled (app open in multiple tabs).", "error"), 1000);
    } else if (persistenceError === 'unimplemented') {
        setTimeout(() => showNotification("Browser doesn't support offline mode.", "error"), 1000);
    }

    // Cinematic Laser-Trace Loader timing (lets the trace & FitTrack spell animation finish cleanly)
    const loaderStartTime = performance.now();
    const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const LOADER_MIN_DURATION_MS = prefersReducedMotion ? 350 : 2500;
    let loaderHideTimer = null;

    const hideLoader = () => {
        if (!elements.loader) return;
        const elapsed = performance.now() - loaderStartTime;
        const remaining = Math.max(0, LOADER_MIN_DURATION_MS - elapsed);
        if (loaderHideTimer) clearTimeout(loaderHideTimer);
        loaderHideTimer = setTimeout(() => {
            elements.loader.classList.add('is-leaving');
            setTimeout(() => {
                document.body.classList.remove('app-loading');
            }, 420);
            setTimeout(() => {
                elements.loader.style.visibility = 'hidden';
            }, 720);
        }, remaining);
    };

    const playBeep = () => {
        try {
            if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
            const oscillator = audioContext.createOscillator(); const gainNode = audioContext.createGain();
            oscillator.connect(gainNode); gainNode.connect(audioContext.destination);
            oscillator.type = 'sine'; oscillator.frequency.value = 800; gainNode.gain.value = 0.1;
            oscillator.start(); setTimeout(() => oscillator.stop(), 200);
            setTimeout(() => { const osc2 = audioContext.createOscillator(); const gain2 = audioContext.createGain(); osc2.connect(gain2); gain2.connect(audioContext.destination); osc2.type = 'sine'; osc2.frequency.value = 800; gain2.gain.value = 0.1; osc2.start(); setTimeout(() => osc2.stop(), 200); }, 300);
        } catch (e) { console.warn("Audio blocked"); }
    };

    const triggerConfetti = () => {
        if (typeof confetti !== 'function') return;
        const count = 200; const defaults = { origin: { y: 0.7 } };
        function fire(particleRatio, opts) { confetti({ ...defaults, ...opts, particleCount: Math.floor(count * particleRatio) }); }
        fire(0.25, { spread: 26, startVelocity: 55 }); fire(0.2, { spread: 60 }); fire(0.35, { spread: 100, decay: 0.91, scalar: 0.8 }); fire(0.1, { spread: 120, startVelocity: 25, decay: 0.92, scalar: 1.2 }); fire(0.1, { spread: 120, startVelocity: 45 });
    };

    // Helpers moved to end of file to fix scope

    // ==========================================
    let currentWeightMode = 'weighted'; // 'weighted' | 'bodyweight'
    const isBodyweightWorkout = (w) => {
        if (!w) return false;
        if (w.isBodyweight === true) return true;
        if (w.isBodyweight === false) return false;
        return Number(w.weight) === 0;
    };

    const setWorkoutWeightMode = (mode) => {
        currentWeightMode = mode === 'bodyweight' ? 'bodyweight' : 'weighted';
        const isBW = currentWeightMode === 'bodyweight';

        document.querySelectorAll('.weight-mode-btn[data-weight-mode]').forEach((btn) => {
            const active = btn.dataset.weightMode === currentWeightMode;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-pressed', String(active));
        });

        const weightInputEl = document.getElementById('weight');
        const standardBwBanner = document.getElementById('standard-bw-banner');
        const wheelRowWeight = document.getElementById('wheel-row-weight');
        const wheelWeightDisplay = document.getElementById('wheel-weight-display');
        const wheelWeightRulerWrap = document.getElementById('wheel-weight-ruler-wrap');
        const wheelWeightBwBanner = document.getElementById('wheel-weight-bw-banner');

        if (weightInputEl) {
            weightInputEl.classList.toggle('hidden', isBW);
            if (isBW || userPreferences.workoutInputStyle === 'wheel') {
                weightInputEl.removeAttribute('required');
            } else {
                weightInputEl.setAttribute('required', '');
            }
        }
        if (standardBwBanner) standardBwBanner.classList.toggle('hidden', !isBW);

        if (wheelRowWeight) wheelRowWeight.classList.toggle('is-bodyweight', isBW);
        if (wheelWeightDisplay) {
            wheelWeightDisplay.classList.remove('hidden');
            wheelWeightDisplay.classList.toggle('is-disabled', isBW);
            wheelWeightDisplay.setAttribute('aria-disabled', String(isBW));
        }
        if (wheelWeightRulerWrap) wheelWeightRulerWrap.classList.toggle('hidden', isBW);
        if (wheelWeightBwBanner) wheelWeightBwBanner.classList.toggle('hidden', !isBW);

        if (!isBW && userPreferences.workoutInputStyle === 'wheel' && window.wheelControllers?.weight) {
            requestAnimationFrame(() => window.wheelControllers.weight.realign());
        }
    };
    window.setWorkoutWeightMode = setWorkoutWeightMode;

    // 4. DATABASE FUNCTIONS
    // ==========================================
    const addWorkoutToServer = async (workout) => {
        const user = auth.currentUser;
        if (!user) throw new Error("No user");
        const docRef = await addDoc(collection(db, "workouts"), { ...workout, userId: user.uid });

        // Update Social PR (weighted exercises only)
        if (window.updateSocialPR && !isBodyweightWorkout(workout) && parseFloat(workout.weight) > 0) {
            await window.updateSocialPR(workout.exercise, parseFloat(workout.weight));
        }

        return docRef.id;
    };
    const addBodyWeightToServer = async (entry) => { const user = auth.currentUser; if (!user) throw new Error("No user"); const docRef = await addDoc(collection(db, "bodyweight"), { ...entry, userId: user.uid }); return docRef.id; };
    const loadDataFromServer = async () => {
        const user = auth.currentUser; if (!user) return;
        try { const q = query(collection(db, "workouts"), where("userId", "==", user.uid), orderBy("date")); const s = await getDocs(q); data = []; s.forEach(doc => data.push({ id: doc.id, ...doc.data() })); } catch (e) { if (e.message.includes("indexes")) console.warn("Index Required for Workouts"); }
        try { const q2 = query(collection(db, "bodyweight"), where("userId", "==", user.uid), orderBy("date")); const s2 = await getDocs(q2); bwData = []; s2.forEach(doc => bwData.push({ id: doc.id, ...doc.data() })); } catch (e) { if (e.message.includes("indexes")) console.warn("Index Required for BodyWeight"); }
    };
    const deleteWorkoutFromServer = async (id) => { try { await deleteDoc(doc(db, "workouts", id)); return true; } catch (e) { return false; } };
    const clearAllDataOnServer = async () => {
        showNotification("Deleting...", "info");
        try {
            const allDocRefs = [
                ...data.map(w => doc(db, "workouts", w.id)),
                ...bwData.map(bw => doc(db, "bodyweight", bw.id))
            ];
            for (let i = 0; i < allDocRefs.length; i += 400) {
                const batch = writeBatch(db);
                allDocRefs.slice(i, i + 400).forEach(dRef => batch.delete(dRef));
                await batch.commit();
            }
        } catch (err) {
            console.error("Batch delete failed:", err);
            showNotification("Some items could not be deleted.", "error");
        }
    };

    // ==========================================
    // 5. UI & CALCULATIONS
    // ==========================================
    const calculateCalories = (workout) => { const intensity = EXERCISE_INTENSITY_FACTORS[workout.exercise] || EXERCISE_INTENSITY_FACTORS['default']; let duration = (workout.durationMinutes || 0) + ((workout.durationSeconds || 0) / 60); if (duration === 0) duration = (workout.sets || 1) * 1.5; return duration * intensity; };
    const calculatePRs = () => {
        prMap = {}; prDates = {};
        data.forEach(w => {
            if (!isBodyweightWorkout(w) && w.weight > 0 && (!prMap[w.exercise] || w.weight > prMap[w.exercise])) {
                prMap[w.exercise] = w.weight;
                prDates[w.exercise] = w.date;
            }
        });

        // Ensure social PRs are strictly synchronized with actual history PRs
        if (currentUserProfile) {
            let changed = false;
            if (!currentUserProfile.prs) { currentUserProfile.prs = {}; changed = true; }
            Object.keys(prMap).forEach(ex => {
                if (currentUserProfile.prs[ex] !== prMap[ex]) {
                    currentUserProfile.prs[ex] = prMap[ex];
                    changed = true;
                }
            });
            if (changed) {
                try {
                    const targetUid = currentUserProfile.uid || (auth.currentUser ? auth.currentUser.uid : null);
                    if (targetUid) {
                        setDoc(doc(db, "users", targetUid), { prs: currentUserProfile.prs }, { merge: true }).then(() => {
                            if (typeof populateLeaderboardExercises === 'function') populateLeaderboardExercises();
                            if (typeof renderLeaderboard === 'function') renderLeaderboard();
                        }).catch(e => console.error("Could not sync PRs", e));
                    }
                } catch (e) {
                    console.error("Error syncing PRs", e);
                }
            }
        }
    };

    const updateAllUI = () => { calculatePRs(); updateDataStatus(); updateStats(); updateBodyWeightStats(); updateHistory(); updatePRSection(); updateAnalyticsDropdown(); updateChart(); updateMuscleHeatmap(); updateWeeklySummary(); populatePRHistoryDropdown(); };


    // ─── Weekly Summary ──────────────────────────────────────────────────────
    const updateWeeklySummary = () => {
        const now = new Date();
        const dayOfWeek = now.getDay();
        const startOfWeek = new Date(now);
        startOfWeek.setDate(now.getDate() - ((dayOfWeek + 6) % 7));
        startOfWeek.setHours(0, 0, 0, 0);
        const weekData = data.filter(w => new Date(w.date) >= startOfWeek);
        const workoutCount = new Set(weekData.map(w => w.date?.substring(0, 10))).size;
        const totalVolume = weekData.reduce((sum, w) => sum + ((w.weight || 0) * (w.sets || 1) * (w.reps || 1)), 0);
        const totalTimeMins = weekData.reduce((sum, w) => sum + (w.durationMinutes || 0) + ((w.durationSeconds || 0) / 60), 0);
        const muscleCounts = {};
        weekData.forEach(w => {
            const ex = w.exercise || '';
            const entry = Object.entries(EXERCISE_MUSCLE_MAP || {}).find(([k]) => ex.toLowerCase().includes(k.toLowerCase()));
            const rawMuscle = entry ? entry[1] : null;
            // entry[1] may be a comma-joined string — take only the first muscle
            const muscle = rawMuscle ? String(rawMuscle).split(',')[0].trim() : null;
            if (muscle) muscleCounts[muscle] = (muscleCounts[muscle] || 0) + 1;
        });
        const topMuscle = (Object.entries(muscleCounts).sort(([, a], [, b]) => b - a)[0]?.[0] || '--').split(',')[0].trim();
        const el = (id, val) => { const e = document.getElementById(id); if (e) e.textContent = val; };
        el('week-workouts', workoutCount);
        el('week-volume', totalVolume >= 1000 ? `${(totalVolume / 1000).toFixed(1)}t` : `${Math.round(totalVolume)} kg`);
        el('week-time', `${Math.round(totalTimeMins)} min`);
        el('week-muscle', topMuscle);
    };

    // ─── PR History Chart ─────────────────────────────────────────────────────
    let prHistoryChart = null;
    const populatePRHistoryDropdown = () => {
        const sel = document.getElementById('pr-history-exercise');
        if (!sel) return;
        const exercises = [...new Set(data.filter(w => !isBodyweightWorkout(w) && w.weight > 0).map(w => w.exercise))].sort();
        const current = sel.value;
        sel.innerHTML = '<option value="">Select an exercise to see PR history…</option>';
        exercises.forEach(ex => { const opt = document.createElement('option'); opt.value = ex; opt.textContent = ex; sel.appendChild(opt); });

        // Re-apply custom dropdown styling
        if (typeof applyCustomDropdown === 'function') {
            applyCustomDropdown(sel);
        }

        if (current && exercises.includes(current)) { sel.value = current; renderPRHistoryChart(current); }
    };
    const renderPRHistoryChart = (exerciseName) => {
        const canvas = document.getElementById('prHistoryChart');
        const empty = document.getElementById('pr-chart-empty');
        if (!canvas || !exerciseName) return;
        const byDate = {};
        data.filter(w => w.exercise === exerciseName && !isBodyweightWorkout(w) && w.weight > 0)
            .forEach(w => { const d = (w.date || '').substring(0, 10); if (!byDate[d] || w.weight > byDate[d]) byDate[d] = w.weight; });
        const points = Object.entries(byDate).sort(([a], [b]) => a.localeCompare(b));
        if (points.length === 0) {
            canvas.style.display = 'none';
            if (empty) { empty.style.display = ''; empty.textContent = 'No data logged for this exercise yet.'; }
            return;
        }
        canvas.style.display = 'block';
        if (empty) empty.style.display = 'none';
        if (prHistoryChart) prHistoryChart.destroy();
        prHistoryChart = new Chart(canvas.getContext('2d'), {
            type: 'line',
            data: {
                labels: points.map(([d]) => d),
                datasets: [{ label: exerciseName, data: points.map(([, v]) => v), borderColor: '#f7797d', backgroundColor: 'rgba(247,121,125,0.1)', tension: 0.4, pointRadius: 5, pointHoverRadius: 7, fill: true, borderWidth: 2 }]
            },
            options: {
                responsive: true,
                plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => `${ctx.parsed.y} kg` } } },
                scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 6 } }, y: { beginAtZero: false, ticks: { callback: v => `${v} kg` } } }
            }
        });
    };
    document.getElementById('pr-history-exercise')?.addEventListener('change', e => renderPRHistoryChart(e.target.value));

    const HEATMAP_THRESHOLDS = {
        7: { lowMax: 4, medMax: 9 },
        15: { lowMax: 8, medMax: 19 },
        30: { lowMax: 15, medMax: 39 }
    };

    const getHeatmapTier = (vol, days = 7) => {
        if (vol <= 0) return { label: 'Idle', cls: 'tier-idle', heatClass: null };
        const { lowMax, medMax } = HEATMAP_THRESHOLDS[days] || HEATMAP_THRESHOLDS[7];
        if (vol <= lowMax) return { label: 'Light', cls: 'tier-low', heatClass: 'heat-low' };
        if (vol <= medMax) return { label: 'Active', cls: 'tier-med', heatClass: 'heat-med' };
        return { label: 'Intense', cls: 'tier-high', heatClass: 'heat-high' };
    };

    const updateMuscleHeatmap = () => {
        const days = Number(window._heatmapRangeDays) || 7;
        const now = new Date();
        const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

        const muscleVolume = {};

        data.forEach(workout => {
            const wDate = new Date(workout.date);
            if (wDate >= cutoff) {
                const targets = getMuscleGroup(workout.exercise);
                const list = Array.isArray(targets) ? targets : [targets];

                list.forEach(m => {
                    if (m) muscleVolume[m] = (muscleVolume[m] || 0) + (workout.sets || 1);
                });
            }
        });

        // Update dynamic legend caption
        const scaleCaption = document.getElementById('heatmap-scale-caption');
        if (scaleCaption) scaleCaption.textContent = `Deeper red = more sets in the last ${days} days`;

        // Store latest volume & range for interactive tooltip
        window._heatmapMuscleVolume = muscleVolume;
        const trainedMuscles = new Set();

        document.querySelectorAll('.body-part[data-muscle]').forEach(part => {
            const muscle = part.dataset.muscle;
            const vol = muscleVolume[muscle] || 0;
            const tier = getHeatmapTier(vol, days);

            part.classList.remove('heat-low', 'heat-med', 'heat-high');
            part.style.backgroundColor = '';
            part.style.opacity = '';
            part.style.boxShadow = '';

            if (tier.heatClass) {
                trainedMuscles.add(muscle);
                part.classList.add(tier.heatClass);
            }
            part.setAttribute('aria-label', `${muscle === 'LowerBack' ? 'Lower Back' : muscle}: ${vol} sets in last ${days} days`);
        });

        const summaryPill = document.getElementById('heatmap-summary-pill');
        if (summaryPill) {
            summaryPill.textContent = `${trainedMuscles.size} / 14 Trained`;
        }

        if (!window._heatmapInteractionsReady) {
            window._heatmapInteractionsReady = true;

            // Range toggle pills (7D / 15D / 30D)
            document.querySelectorAll('.heatmap-range-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const nextDays = Number(btn.dataset.days) || 7;
                    window._heatmapRangeDays = nextDays;
                    document.querySelectorAll('.heatmap-range-btn').forEach(b => {
                        b.classList.toggle('active', b === btn);
                    });
                    updateMuscleHeatmap();
                });
            });

            const container = document.getElementById('heatmap-container');
            const tooltip = document.getElementById('heatmap-tooltip');
            if (container && tooltip) {
                const formatMuscleName = (m) => m === 'LowerBack' ? 'Lower Back' : m;

                let selectedTouchMuscle = null;

                const clearHover = () => {
                    selectedTouchMuscle = null;
                    container.classList.remove('has-hover');
                    container.querySelectorAll('.body-part.is-hovered').forEach(el => el.classList.remove('is-hovered'));
                    tooltip.classList.add('hidden');
                };

                const showForMuscle = (part, clientY) => {
                    const activeDays = Number(window._heatmapRangeDays) || 7;
                    const muscle = part.dataset.muscle;
                    const vol = (window._heatmapMuscleVolume && window._heatmapMuscleVolume[muscle]) || 0;
                    const tier = getHeatmapTier(vol, activeDays);
                    container.classList.add('has-hover');
                    container.querySelectorAll('.body-part.is-hovered').forEach(el => el.classList.remove('is-hovered'));
                    container.querySelectorAll(`.body-part[data-muscle="${muscle}"]`).forEach(el => el.classList.add('is-hovered'));

                    tooltip.innerHTML = `<div class="heatmap-tooltip-title"><span>${escapeHtml(formatMuscleName(muscle))}</span><span class="heatmap-tooltip-badge ${tier.cls}">${tier.label}</span></div><div class="heatmap-tooltip-meta">${vol} ${vol === 1 ? 'set' : 'sets'} in last ${activeDays} days</div>`;
                    tooltip.classList.remove('hidden', 'side-left', 'side-right');

                    // Position to the outer side of the hovered figure so it never covers any muscle
                    const fig = part.closest('.heatmap-figure');
                    const rect = container.getBoundingClientRect();
                    const isFront = fig && fig.classList.contains('front');
                    if (fig) {
                        const figRect = fig.getBoundingClientRect();
                        const gap = 14;
                        if (isFront) {
                            tooltip.classList.add('side-left');
                            tooltip.style.left = `${figRect.left - rect.left - gap}px`;
                        } else {
                            tooltip.classList.add('side-right');
                            tooltip.style.left = `${figRect.right - rect.left + gap}px`;
                        }
                    }
                    const top = Math.max(30, Math.min(rect.height - 30, clientY - rect.top));
                    tooltip.style.top = `${top}px`;
                };

                // Desktop hover (mouse only)
                container.addEventListener('pointermove', (e) => {
                    if (e.pointerType !== 'mouse') return;
                    const part = e.target.closest('.body-part[data-muscle]');
                    if (!part) {
                        clearHover();
                        return;
                    }
                    showForMuscle(part, e.clientY);
                });

                // Mobile tap toggle (stays visible after lifting finger)
                container.addEventListener('pointerdown', (e) => {
                    if (e.pointerType === 'mouse') return;
                    const part = e.target.closest('.body-part[data-muscle]');
                    if (!part) {
                        clearHover();
                        return;
                    }
                    const muscle = part.dataset.muscle;
                    if (selectedTouchMuscle === muscle) {
                        clearHover();
                    } else {
                        selectedTouchMuscle = muscle;
                        showForMuscle(part, e.clientY);
                    }
                });

                // Only clear on mouse leave — never clear a tapped muscle on touch end
                container.addEventListener('pointerleave', (e) => {
                    if (e.pointerType !== 'mouse') return;
                    clearHover();
                });

                // Tap outside the heatmap clears the selected muscle on mobile
                document.addEventListener('pointerdown', (e) => {
                    if (e.pointerType === 'mouse' || !selectedTouchMuscle) return;
                    if (!container.contains(e.target)) {
                        clearHover();
                    }
                });
            }
        }
    };

    const updateDataStatus = () => {
        const user = auth.currentUser;
        let userDisplay = 'Guest';
        if (user && user.email) {
            const emailParts = user.email.split('@');
            if (emailParts.length === 2) {
                const name = emailParts[0];
                const domain = emailParts[1];
                const maskedName = name.length > 4 ? name.substring(0, 4) + '*'.repeat(name.length - 4) : name;
                userDisplay = `${maskedName}@${domain}`;
            } else {
                userDisplay = user.email;
            }
        }
        if (elements.dataStatusWorkouts) elements.dataStatusWorkouts.textContent = data.length.toString();
        if (elements.dataStatusUser) elements.dataStatusUser.textContent = userDisplay;
    };
    const updateBodyWeightStats = () => {
        if (!bwData.length) {
            elements.bwCurrent.textContent = "--";
            elements.bwStart.textContent = "--";
            elements.bwChange.textContent = "--";
            return;
        }
        const current = bwData[bwData.length - 1].weight;
        const start = bwData[0].weight;
        const diff = (current - start);

        elements.bwCurrent.textContent = `${formatWeight(current)} ${getUnitLabel()}`;
        elements.bwStart.textContent = `${formatWeight(start)} ${getUnitLabel()}`;
        elements.bwChange.textContent = `${diff > 0 ? '+' : ''}${formatWeight(Math.abs(diff))} ${getUnitLabel()}`;
    };
    const updateStats = () => {
        elements.totalWorkouts.textContent = data.length;

        // Volume Calculation needs to account for units if we display it
        // We calculate raw KG volume first
        const rawVolume = data.reduce((s, w) => s + ((w.reps || 0) * (w.sets || 0) * (isBodyweightWorkout(w) ? 0 : (w.weight || 0))), 0);
        elements.totalVolume.textContent = Math.round(userPreferences.units === 'lbs' ? rawVolume * 2.20462 : rawVolume).toLocaleString();

        const mins = Math.round(data.reduce((s, w) => s + (w.durationMinutes || 0) + (w.durationSeconds || 0) / 60, 0));
        elements.totalTime.textContent = `${mins}m`;
        elements.caloriesBurned.textContent = Math.round(data.reduce((s, w) => s + calculateCalories(w), 0));
    };

    const updateAchievementsUI = () => {
        if (!gamificationModule) return;
        gamificationModule.renderRewards(elements.achievementsGrid);

        const progress = gamificationModule.getProgress();
        if (progress) {
            elements.achievementsProgress.textContent = `${progress.current} / ${progress.total} Unlocked`;
            const pct = Math.round((progress.current / progress.total) * 100);
            elements.achievementsProgressBar.style.width = `${pct}%`;
        }
    };

    const renderTierBadge = (tierInfo) => {
        if (!tierInfo || tierInfo.currentTier === 'unranked') return '';
        const icons = {
            wood: 'ri-medal-fill', iron: 'ri-medal-fill', gold: 'ri-medal-fill',
            diamond: 'ri-vip-diamond-fill', netherite: 'ri-meteor-fill',
            olympian: 'ri-shield-star-fill', inhuman: 'ri-fire-fill'
        };
        const icon = icons[tierInfo.currentTier] || 'ri-medal-fill';
        return `<span class="tier-badge ${tierInfo.currentTier}" title="${tierInfo.isFallback ? 'Beta: Estimated from Bench Press' : ''}"><i class="${icon}"></i> ${tierInfo.currentTier}</span>`;
    };

    const renderTierProgressBar = (tierInfo) => {
        if (!tierInfo || tierInfo.currentTier === 'inhuman') return '';
        return `
            <div class="tier-progress-container">
                <div class="tier-progress-label">
                    <span>${tierInfo.currentTier.toUpperCase()}</span>
                    <span>NEXT: ${tierInfo.nextTier.toUpperCase()}</span>
                </div>
                <div class="tier-progress-bg">
                    <div class="tier-progress-fill" style="width: ${tierInfo.progressPct}%;"></div>
                </div>
            </div>
        `;
    };

    let isCelebrationRunning = false;
    const celebrationQueue = [];

    const processCelebrationQueue = () => {
        if (isCelebrationRunning || celebrationQueue.length === 0) return;
        isCelebrationRunning = true;
        const { tier, exercise } = celebrationQueue.shift();

        const overlay = document.createElement('div');
        overlay.className = `tier-up-celebration ${tier}`;
        const titles = {
            wood: 'WOOD TIER', iron: 'IRON TIER', gold: 'GOLD TIER',
            diamond: 'DIAMOND TIER', netherite: 'NETHERITE TIER',
            olympian: 'OLYMPIAN!', inhuman: 'INHUMAN STRENGTH!'
        };
        overlay.innerHTML = `
            <h1>${titles[tier] || tier.toUpperCase()}</h1>
            <p style="color:#aaa; font-size:1.2rem;">You've reached a new rank in ${exercise}!</p>
        `;
        document.body.appendChild(overlay);

        // Use confetti if available
        if (window.confetti) {
            const colors = {
                wood: ['#8B6F47', '#a38253'], iron: ['#A8A9AD', '#ffffff'], gold: ['#FFD700', '#FFA500'],
                diamond: ['#4FD8FF', '#ffffff'], netherite: ['#2B1B33', '#8a2be2'],
                olympian: ['#D4AF37', '#ffffff'], inhuman: ['#FF1744', '#000000']
            };
            confetti({
                particleCount: 120,
                spread: 70,
                origin: { y: 0.6 },
                colors: colors[tier] || ['#bbbbbb']
            });
        }

        setTimeout(() => {
            overlay.classList.add('fade-out');
            setTimeout(() => {
                overlay.remove();
                isCelebrationRunning = false;
                setTimeout(processCelebrationQueue, 250);
            }, 500);
        }, 2600);
    };

    const triggerTierUpCelebration = (tier, exercise) => {
        celebrationQueue.push({ tier, exercise });
        processCelebrationQueue();
    };

    const triggerMultiTierCelebration = (upgrades) => {
        celebrationQueue.length = 0;

        const existing = document.getElementById('multi-tier-overlay');
        if (existing) {
            existing.remove();
            document.documentElement.classList.remove('no-scroll');
            document.body.classList.remove('no-scroll');
        }

        const overlay = document.createElement('div');
        overlay.id = 'multi-tier-overlay';
        overlay.className = 'multi-tier-overlay';

        const tierIcons = {
            wood: 'ri-medal-line',
            iron: 'ri-shield-fill',
            gold: 'ri-trophy-fill',
            diamond: 'ri-vip-diamond-fill',
            netherite: 'ri-fire-fill',
            olympian: 'ri-flashlight-fill',
            inhuman: 'ri-skull-fill'
        };

        const listItems = upgrades.map(u => {
            const icon = tierIcons[u.tier] || 'ri-medal-fill';
            return `
                <li class="multi-tier-item">
                    <span class="ex-name">${u.exercise}</span>
                    <span class="tier-badge ${u.tier}">
                        <i class="${icon}"></i> ${u.tier.toUpperCase()}
                    </span>
                </li>
            `;
        }).join('');

        overlay.innerHTML = `
            <div class="multi-tier-modal">
                <div class="multi-tier-header">
                    <i class="ri-trophy-fill multi-tier-icon"></i>
                    <h2 class="multi-tier-title">New Ranks Unlocked!</h2>
                    <p class="multi-tier-subtitle">You achieved <strong>${upgrades.length}</strong> new strength rankings:</p>
                </div>
                <ul class="multi-tier-list">
                    ${listItems}
                </ul>
                <button class="multi-tier-btn" id="btn-close-multi-tier">
                    <i class="ri-check-line"></i> Awesome!
                </button>
            </div>
        `;

        document.body.appendChild(overlay);
        document.documentElement.classList.add('no-scroll');
        document.body.classList.add('no-scroll');

        const handleWheel = (e) => {
            if (!e.target.closest('.multi-tier-list')) {
                e.preventDefault();
            }
        };
        const handleTouch = (e) => {
            if (!e.target.closest('.multi-tier-list')) {
                e.preventDefault();
            }
        };

        overlay.addEventListener('wheel', handleWheel, { passive: false });
        overlay.addEventListener('touchmove', handleTouch, { passive: false });

        if (window.confetti) {
            confetti({
                particleCount: 160,
                spread: 80,
                origin: { y: 0.5 },
                colors: ['#FFD700', '#FFA500', '#4FD8FF', '#f7797d', '#C6FFDD']
            });
        }

        const closeModal = () => {
            document.documentElement.classList.remove('no-scroll');
            document.body.classList.remove('no-scroll');
            overlay.removeEventListener('wheel', handleWheel);
            overlay.removeEventListener('touchmove', handleTouch);
            overlay.classList.add('closing');
            setTimeout(() => overlay.remove(), 250);
        };

        const closeBtn = overlay.querySelector('#btn-close-multi-tier');
        if (closeBtn) {
            closeBtn.onclick = closeModal;
        }
        overlay.onclick = (e) => {
            if (e.target === overlay) {
                closeModal();
            }
        };
    };

    let previousTiers = {}; // To detect new PR tier ups

    const updatePRSection = () => {
        const dashboardContainer = document.getElementById('league-dashboard-container');
        const emptyState = document.getElementById('league-empty-state');

        if (Object.keys(prMap).length === 0) {
            elements.prList.innerHTML = `<div class="empty-state" style="padding:1rem; text-align:center;"><img src="https://cdn-icons-png.flaticon.com/512/7486/7486803.png" style="width:60px; display:block; margin:0 auto 0.5rem; opacity:0.6;"><p style="opacity:0.7;">Log a workout to earn your trophy! <i class="ri-trophy-line"></i></p></div>`;
            if (emptyState) emptyState.style.display = 'block';
            return;
        }

        // Determine Bodyweight
        let userBw = null;
        if (bwData && bwData.length > 0) {
            userBw = bwData[bwData.length - 1].weight; // Most recent bodyweight
        }

        if (emptyState) {
            if (!userBw) {
                emptyState.innerHTML = 'Log your bodyweight to unlock Strength League rankings!';
                emptyState.style.display = 'block';
            } else {
                emptyState.style.display = 'none';
            }
        }

        // Sort by date achieved (descending) to show "recent" PRs
        const sortedPRs = Object.entries(prMap).sort((a, b) => {
            const dateA = new Date(prDates[a[0]] || 0);
            const dateB = new Date(prDates[b[0]] || 0);
            return dateB - dateA;
        });

        const initialCount = 5;
        const needsPagination = sortedPRs.length > initialCount;
        const displayedPRs = showAllPRs ? sortedPRs : sortedPRs.slice(0, initialCount);

        let leaguesHtml = '';
        const pendingTierUpgrades = [];

        if (userBw) {
            sortedPRs.forEach(([ex, wt]) => {
                const tierInfo = getLiftTier(ex, wt, userBw, userPreferences.strengthStandard || 'average');
                if (tierInfo && tierInfo.currentTier !== 'unranked') {
                    const prevTier = previousTiers[ex];
                    if (prevTier && prevTier !== tierInfo.currentTier) {
                        const tierOrder = ["wood", "iron", "gold", "diamond", "netherite", "olympian", "inhuman"];
                        if (tierOrder.indexOf(tierInfo.currentTier) > tierOrder.indexOf(prevTier)) {
                            pendingTierUpgrades.push({ tier: tierInfo.currentTier, exercise: ex });
                            // Also update firebase document
                            if (auth.currentUser) {
                                setDoc(doc(db, `users/${auth.currentUser.uid}/exerciseTiers`, ex.replace(/\//g, '-')), {
                                    currentTier: tierInfo.currentTier,
                                    achievedAt: Date.now(),
                                    bestLiftKg: wt
                                }, { merge: true });
                            }
                        }
                    }
                    previousTiers[ex] = tierInfo.currentTier;

                    leaguesHtml += `
                        <div class="league-card">
                            <div class="league-card-header">
                                <span class="league-card-exercise">${ex}</span>
                                ${renderTierBadge(tierInfo)}
                            </div>
                            <div class="league-card-pr">Current PR: ${wt} kg</div>
                            ${renderTierProgressBar(tierInfo)}
                        </div>
                    `;
                }
            });
        }

        // Trigger celebrations based on count
        if (pendingTierUpgrades.length > 2) {
            triggerMultiTierCelebration(pendingTierUpgrades);
        } else if (pendingTierUpgrades.length > 0) {
            pendingTierUpgrades.forEach(u => triggerTierUpCelebration(u.tier, u.exercise));
        }

        elements.prList.innerHTML = displayedPRs.map(([ex, wt]) => {
            return `
                <li class="pr-item">
                    <span class="pr-name"><i class="ri-trophy-fill pr-icon"></i>${ex}</span>
                    <span class="pr-weight">${formatWeight(wt)} ${getUnitLabel()}</span>
                </li>
            `;
        }).join('');

        // Re-apply PR search filter if active
        const prSearchInput = document.getElementById('pr-search-input');
        if (prSearchInput && prSearchInput.value) {
            prSearchInput.dispatchEvent(new Event('input'));
        }

        if (dashboardContainer && userBw) {
            if (leaguesHtml) {
                dashboardContainer.innerHTML = leaguesHtml;
            } else {
                dashboardContainer.innerHTML = '<div style="text-align:center; padding: 2rem; color: var(--text-light);">Log more compound lifts to see your strength tiers.</div>';
            }

            // Re-apply search filter if active
            const searchInput = document.getElementById('league-search-input');
            if (searchInput && searchInput.value) {
                searchInput.dispatchEvent(new Event('input'));
            }
        }

        const prSection = document.getElementById('pr-section');

        // Manage scrollable mode and hint
        const existingHint = document.getElementById('pr-scroll-hint');
        if (existingHint) existingHint.remove();

        if (showAllPRs && needsPagination) {
            elements.prList.classList.add('scrollable');
            if (prListCollapsedHeight > 0) {
                elements.prList.style.height = prListCollapsedHeight + 'px';
                elements.prList.style.maxHeight = prListCollapsedHeight + 'px';
            }
            const hint = document.createElement('div');
            hint.id = 'pr-scroll-hint';
            hint.className = 'pr-scroll-hint';
            hint.innerHTML = '<i class="ri-arrow-down-line"></i> scroll down for more';
            if (prSection) {
                prSection.appendChild(hint);
            } else {
                elements.prList.after(hint);
            }

            // Hide hint automatically when user starts scrolling
            elements.prList.onscroll = () => {
                if (elements.prList.scrollTop > 10) {
                    hint.classList.add('hidden');
                }
            };
        } else {
            elements.prList.classList.remove('scrollable');
            elements.prList.style.height = '';
            elements.prList.style.maxHeight = '';
            elements.prList.scrollTop = 0;
            elements.prList.onscroll = null;
            requestAnimationFrame(() => {
                if (elements.prList && !showAllPRs && elements.prList.offsetHeight > 0) {
                    prListCollapsedHeight = elements.prList.offsetHeight;
                }
            });
        }

        // Add Toggle Button if needed
        const existingBtn = document.getElementById('btn-toggle-prs');
        if (existingBtn) existingBtn.remove();

        if (needsPagination) {
            const toggleBtn = document.createElement('button');
            toggleBtn.id = 'btn-toggle-prs';
            toggleBtn.className = 'pr-toggle-btn';
            toggleBtn.innerHTML = showAllPRs ?
                `Show Less <i class="ri-arrow-up-s-line"></i>` :
                `Show All PRs (${sortedPRs.length}) <i class="ri-arrow-down-s-line"></i>`;

            toggleBtn.onclick = () => {
                if (!showAllPRs && elements.prList && elements.prList.offsetHeight > 0) {
                    prListCollapsedHeight = elements.prList.offsetHeight;
                }
                showAllPRs = !showAllPRs;
                updatePRSection();
            };

            if (prSection) {
                prSection.after(toggleBtn);
            } else {
                elements.prList.after(toggleBtn);
            }
        }
    };

    // --- HISTORY SECTION (REFINED WITH SCROLL DATE FILTER) ---
    const updateHistory = () => {
        const filterEx = document.getElementById('history-filter-exercise')?.value || '';
        const filterDate = document.getElementById('history-filter-date-input')?.value || '';

        // 1. Filtering Logic
        let filtered = data;
        let statusMessage = "";
        let isFiltered = false;

        if (filterEx) {
            filtered = filtered.filter(d => d.exercise === filterEx);
            isFiltered = true;
            statusMessage = `Showing all <strong>${filterEx}</strong>`;
        }

        if (filterDate) {
            filtered = filtered.filter(d => d.date.split('T')[0] === filterDate);
            isFiltered = true;
            const dateObj = new Date(filterDate);
            statusMessage = filterEx
                ? `Showing <strong>${filterEx}</strong> on <strong>${dateObj.toLocaleDateString()}</strong>`
                : `Showing workouts on <strong>${dateObj.toLocaleDateString()}</strong>`;
        }

        if (!isFiltered) {
            const sevenDaysAgo = new Date();
            sevenDaysAgo.setHours(0, 0, 0, 0);
            sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
            filtered = filtered.filter(d => new Date(d.date) >= sevenDaysAgo);
            statusMessage = "Showing history for the <strong>past 7 days</strong>";
        }

        // 2. Generate Dates for Scroller (Last 14 days)
        const dateItems = [];
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        for (let i = 0; i < 14; i++) {
            const d = new Date(today);
            d.setDate(today.getDate() - i);
            const iso = d.toISOString().split('T')[0];
            const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
            const dayNum = d.getDate();
            dateItems.push({ iso, dayName, dayNum });
        }

        // 3. Rebuild the Controls HTML
        const exercises = [...new Set(data.map(d => d.exercise))].sort();
        elements.historyControls.innerHTML = `
            <div class="filter-group">
                <label for="history-filter-exercise">Filter by Exercise</label>
                <select id="history-filter-exercise">
                    <option value="">All Exercises</option>
                    ${exercises.map(ex => `<option value="${ex}" ${ex === filterEx ? 'selected' : ''}>${ex}</option>`).join('')}
                </select>
            </div>

            <div class="date-scroller-container">
                <div class="date-scroller" id="history-date-scroller">
                    ${dateItems.map(item => `
                        <div class="date-item ${item.iso === filterDate ? 'active' : ''}" data-date="${item.iso}">
                            <span class="day-name">${item.dayName}</span>
                            <span class="day-number">${item.dayNum}</span>
                        </div>
                    `).join('')}
                </div>
                <div class="calendar-picker-wrapper">
                    <button class="btn-open-calendar" id="btn-history-calendar" title="Pick specific date">
                        <i class="ri-calendar-line"></i>
                    </button>
                    <input type="date" id="history-filter-date-input" value="${filterDate}" style="position:absolute; opacity:0; pointer-events:none; right:0; bottom:0;">
                </div>
            </div>

            <div class="history-status-bar">
                <span class="history-status-text">${statusMessage}</span>
                ${isFiltered ? `<button class="btn-clear-filters" id="btn-clear-history-filters"><i class="ri-close-line"></i> Clear</button>` : ''}
            </div>
        `;

        // 4. APPLY CUSTOM DROPDOWN STYLE
        const historySelect = document.getElementById('history-filter-exercise');
        applyCustomDropdown(historySelect);

        // 5. Re-attach listeners
        historySelect.addEventListener('change', updateFilteredHistory);

        // Date Scroller Clicks
        document.querySelectorAll('.date-item').forEach(item => {
            item.addEventListener('click', () => {
                const selectedDate = item.getAttribute('data-date');
                const dateInput = document.getElementById('history-filter-date-input');
                // If clicking an already active date, clear it
                dateInput.value = (dateInput.value === selectedDate) ? "" : selectedDate;
                updateHistory();
            });
        });

        // Calendar Button
        const calBtn = document.getElementById('btn-history-calendar');
        const dateInput = document.getElementById('history-filter-date-input');
        if (calBtn) {
            calBtn.addEventListener('click', () => dateInput.showPicker());
        }
        dateInput.addEventListener('change', updateHistory);

        // Clear Filters
        const clearBtn = document.getElementById('btn-clear-history-filters');
        if (clearBtn) {
            clearBtn.addEventListener('click', () => {
                document.getElementById('history-filter-exercise').value = "";
                document.getElementById('history-filter-date-input').value = "";
                updateHistory();
            });
        }

        if (!filtered.length) {
            elements.historyList.innerHTML = `<div class="empty-state" style="padding:2rem; text-align:center;"><img src="https://cdn-icons-png.flaticon.com/512/7486/7486744.png" style="width:80px; display:block; margin:0 auto 1rem; opacity:0.6;"><p style="opacity:0.7;">No workouts found for this selection. 💪</p></div>`;
            return;
        }
        const grouped = filtered.reduce((acc, d) => { const date = d.date.split('T')[0]; (acc[date] = acc[date] || []).push(d); return acc; }, {});
        const sortedDates = Object.keys(grouped).sort((a, b) => new Date(b) - new Date(a));

        const formatFriendlyDate = (dateStr) => {
            try {
                const parts = dateStr.split('-');
                if (parts.length === 3) {
                    const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    const target = new Date(d);
                    target.setHours(0, 0, 0, 0);
                    const diffDays = Math.round((today - target) / (1000 * 60 * 60 * 24));
                    const formatted = d.toLocaleDateString('en-US', {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric'
                    });
                    if (diffDays === 0) return `Today • ${formatted}`;
                    if (diffDays === 1) return `Yesterday • ${formatted}`;
                    return formatted;
                }
                return new Date(dateStr).toLocaleDateString();
            } catch (err) {
                return dateStr;
            }
        };

        const renderWorkoutCard = (e) => {
            const rawEx = e.exercise || 'Exercise';
            let cleanName = rawEx;
            let equip = '';

            const match = rawEx.match(/^(.*?)\s*\((.*?)\)$/);
            if (match) {
                cleanName = match[1].trim();
                equip = match[2].trim();
            } else {
                if (/\bbarbell\b/i.test(rawEx)) equip = 'Barbell';
                else if (/\bdumbbell\b/i.test(rawEx)) equip = 'Dumbbell';
                else if (/\bcable\b/i.test(rawEx)) equip = 'Cable';
                else if (/\bmachine\b/i.test(rawEx)) equip = 'Machine';
                else if (/\bsmith\b/i.test(rawEx)) equip = 'Smith Machine';
                else if (/\bbodyweight\b/i.test(rawEx) || /push up|pull up|chin up|dip|crunch|plank/i.test(rawEx)) equip = 'Bodyweight';
            }

            let muscle = '';
            if (typeof EXERCISE_MUSCLE_MAP !== 'undefined' && EXERCISE_MUSCLE_MAP[rawEx]) {
                muscle = EXERCISE_MUSCLE_MAP[rawEx][0];
            } else if (typeof EXERCISE_MUSCLE_MAP !== 'undefined') {
                const key = Object.keys(EXERCISE_MUSCLE_MAP).find(k => k.toLowerCase().startsWith(cleanName.toLowerCase()));
                if (key) muscle = EXERCISE_MUSCLE_MAP[key][0];
            }

            // Category-specific logo / icon matching user requirements
            const exLower = (rawEx + ' ' + cleanName).toLowerCase();
            const muscleLower = (muscle || '').toLowerCase();

            let iconHtml = '<i class="ri-user-heart-line"></i>';
            let avatarClass = 'other';

            if (
                muscleLower.includes('leg') ||
                muscleLower.includes('quad') ||
                muscleLower.includes('hamstring') ||
                muscleLower.includes('calv') ||
                muscleLower.includes('glute') ||
                exLower.includes('squat') ||
                exLower.includes('leg') ||
                exLower.includes('calf') ||
                exLower.includes('lunge') ||
                exLower.includes('deadlift')
            ) {
                iconHtml = '<img src="assets/images/legs-logo.png" class="whc-avatar-img img-legs" alt="Legs">';
                avatarClass = 'legs';
            } else if (
                muscleLower.includes('chest') ||
                exLower.includes('bench') ||
                exLower.includes('chest') ||
                exLower.includes('pec') ||
                exLower.includes('push up') ||
                exLower.includes('pushup') ||
                exLower.includes('fly')
            ) {
                iconHtml = '<img src="assets/images/chest-logo.png" class="whc-avatar-img img-chest" alt="Chest">';
                avatarClass = 'chest';
            } else if (
                muscleLower.includes('bicep') ||
                exLower.includes('bicep') ||
                exLower.includes('curl')
            ) {
                iconHtml = '<img src="assets/images/bicep-logo.png" class="whc-avatar-img img-bicep" alt="Bicep">';
                avatarClass = 'bicep';
            } else if (
                muscleLower.includes('yoga') ||
                muscleLower.includes('stretch') ||
                exLower.includes('yoga') ||
                exLower.includes('asana') ||
                exLower.includes('stretch') ||
                exLower.includes('pose') ||
                exLower.includes('pranayama') ||
                exLower.includes('meditation')
            ) {
                iconHtml = '<img src="assets/images/yoga-logo.png" class="whc-avatar-img img-yoga" alt="Yoga">';
                avatarClass = 'yoga';
            } else if (
                muscleLower.includes('back') ||
                muscleLower.includes('lat') ||
                exLower.includes('lat pulldown') ||
                exLower.includes('pull up') ||
                exLower.includes('pullup') ||
                exLower.includes('row')
            ) {
                iconHtml = '<img src="assets/images/back-logo.png" class="whc-avatar-img img-back" alt="Back">';
                avatarClass = 'back';
            } else {
                // Other exercises not categorisable like this: person with heart
                iconHtml = '<i class="ri-user-heart-line"></i>';
                avatarClass = 'other';
            }

            const unit = getUnitLabel();
            const isBW = isBodyweightWorkout(e);
            const displayWeight = formatWeight(e.weight);
            const totalVol = Math.round((isBW ? 0 : (e.weight || 0)) * (e.sets || 0) * (e.reps || 0));

            return `
                <div class="workout-history-card">
                    <div class="whc-top">
                        <div class="whc-avatar whc-avatar-${avatarClass}">
                            ${iconHtml}
                        </div>
                        <div class="whc-info">
                            <div class="whc-title-row">
                                <h4 class="whc-title" title="${rawEx}">${cleanName}</h4>
                            </div>
                            <div class="whc-tags">
                                ${isBW ? '<span class="whc-badge whc-badge-bw">Bodyweight</span>' : ''}
                                ${equip ? `<span class="whc-badge whc-badge-equip">${equip}</span>` : ''}
                                ${muscle ? `<span class="whc-badge whc-badge-muscle">${muscle}</span>` : ''}
                            </div>
                        </div>
                        <button class="delete-item-btn whc-btn-delete" data-id="${e.id}" title="Delete workout" aria-label="Delete workout">
                            <i class="ri-delete-bin-line"></i>
                        </button>
                    </div>
                    <div class="whc-stats-grid">
                        <div class="whc-stat-cell">
                            <span class="whc-stat-label">WEIGHT</span>
                            <span class="whc-stat-val">${isBW ? '<span class="whc-stat-bw">BW</span>' : `<strong>${displayWeight}</strong> <span class="whc-unit">${unit}</span>`}</span>
                        </div>
                        <div class="whc-stat-cell">
                            <span class="whc-stat-label">SETS × REPS</span>
                            <span class="whc-stat-val"><strong>${e.sets}</strong> × <strong>${e.reps}</strong></span>
                        </div>
                        <div class="whc-stat-cell">
                            <span class="whc-stat-label">TIME</span>
                            <span class="whc-stat-val"><strong>${e.durationMinutes || 0}</strong> <span class="whc-unit">min</span></span>
                        </div>
                        <div class="whc-stat-cell">
                            <span class="whc-stat-label">VOLUME</span>
                            <span class="whc-stat-val">${!isBW && e.weight > 0 ? `<strong>${formatWeight(totalVol)}</strong> <span class="whc-unit">${unit}</span>` : '<span class="whc-stat-bw">BW</span>'}</span>
                        </div>
                    </div>
                </div>
            `;
        };

        elements.historyList.innerHTML = sortedDates.map(date => {
            const count = grouped[date].length;
            const countLabel = count === 1 ? '1 exercise' : `${count} exercises`;
            return `
                <div class="history-date whc-date-group">
                    <div class="whc-date-header">
                        <div class="whc-date-title">
                            <i class="ri-calendar-event-line"></i>
                            <span>${formatFriendlyDate(date)}</span>
                        </div>
                        <span class="whc-date-badge">${countLabel}</span>
                    </div>
                    <div class="whc-cards-list">
                        ${grouped[date].map(e => renderWorkoutCard(e)).join('')}
                    </div>
                </div>
            `;
        }).join('');
    };

    const updateFilteredHistory = () => {
        // Just call updateHistory() - it will preserve the filter because it reads the value before rebuilding
        updateHistory();
    };

    // --- ANALYTICS DROPDOWN (WITH FIX) ---
    const updateAnalyticsDropdown = () => {
        const exercises = [...new Set(data.map(d => d.exercise))].sort();
        const sel = elements.analyticsExerciseSelect.value;
        elements.analyticsExerciseSelect.innerHTML = `<option value="All">All Exercises</option>${exercises.map(ex => `<option value="${ex}" ${ex === sel ? 'selected' : ''}>${ex}</option>`).join('')}`;

        // Apply Custom Style
        applyCustomDropdown(elements.analyticsExerciseSelect);
    };

    const updateChart = () => { if (analyticsChart) analyticsChart.destroy(); const sel = elements.analyticsExerciseSelect.value; let config = {}; if (currentChartType === 'bodyweight') { config = { type: 'line', data: { labels: bwData.map(d => d.date), datasets: [{ label: 'Body Weight', data: bwData.map(d => d.weight), borderColor: '#3498db', fill: true }] } }; } else if (currentChartType === 'weight' && sel !== 'All') { const sorted = data.filter(d => d.exercise === sel).sort((a, b) => new Date(a.date) - new Date(b.date)); config = { type: 'line', data: { labels: sorted.map(d => d.date), datasets: [{ label: 'Weight', data: sorted.map(d => d.weight), borderColor: '#10b981' }] } }; } else { config = { type: 'bar', data: { labels: ['No Data'], datasets: [{ label: 'Select Exercise for Progress', data: [] }] } }; } if (config.data && config.data.labels.length) analyticsChart = new Chart(elements.ctx, config); };

    // ==========================================
    // 6. REUSABLE CUSTOM DROPDOWN FUNCTION
    // ==========================================
    const applyCustomDropdown = (selectElement) => {
        if (!selectElement) return;
        if (selectElement.classList.contains('lm-hidden-select')) return; // Skip our strictly hidden selects

        // Hide native
        selectElement.classList.add('hidden-native');

        // Remove old wrapper
        let existingWrapper = selectElement.parentNode.querySelector('.custom-select-wrapper');
        if (existingWrapper) existingWrapper.remove();

        // Build Container
        const container = document.createElement('div'); container.className = 'custom-select-wrapper';
        const trigger = document.createElement('div'); trigger.className = 'custom-select-trigger';
        const selected = selectElement.options[selectElement.selectedIndex];

        const SUMO_SVG = `<svg width="1.25em" height="1.25em" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" style="margin-right:8px; display:inline-block; vertical-align:middle; flex-shrink:0;">
          <circle cx="15" cy="40" r="4" fill="#e0bcae"/>
          <circle cx="49" cy="40" r="4" fill="#e0bcae"/>
          <path d="M22 18 C 22 10, 42 10, 42 18 Z" fill="#534741"/>
          <rect x="40" y="14" width="12" height="2" fill="#777"/>
          <circle cx="46" cy="15" r="4" fill="#d05c5c"/>
          <path d="M12 40 C 12 18, 52 18, 52 40 L 46 40 C 42 26, 36 28, 32 28 C 28 28, 22 26, 18 40 Z" fill="#534741"/>
          <path d="M16 42 C 16 58, 24 62, 32 62 C 40 62, 48 58, 48 42 C 48 30, 44 28, 32 28 C 20 28, 16 30, 16 42 Z" fill="#f3d1c1"/>
          <path d="M24 16 C 24 12, 40 12, 40 16 L 40 20 L 38 20 L 38 17 L 36 17 L 36 20 L 34 20 L 34 17 L 32 17 L 32 20 L 30 20 L 30 17 L 28 17 L 28 20 L 26 20 L 26 17 L 24 17 Z" fill="#e1b858"/>
        </svg>`;

        const getIconHtml = (opt) => {
            if (!opt) return '';
            if (opt.dataset.customSvg === 'sumo') return SUMO_SVG;
            if (!opt.dataset.icon) return '';
            const color = opt.dataset.iconColor ? `color:${opt.dataset.iconColor};` : '';
            return `<i class="${opt.dataset.icon}" style="margin-right:8px;${color}"></i>`;
        };

        trigger.innerHTML = `<span class="trigger-text" style="display:flex;align-items:center;">${getIconHtml(selected)}${selected ? selected.textContent : 'Select...'}</span><i class="ri-arrow-down-s-line"></i>`;

        const optionsDiv = document.createElement('div'); optionsDiv.className = 'custom-options';

        // Search
        if (selectElement.options.length > 5 && !selectElement.classList.contains('no-search') && selectElement.id !== 'recipe-weight-unit') {
            const sBox = document.createElement('div'); sBox.className = 'dropdown-search-container';
            const sInp = document.createElement('input');
            sInp.className = 'dropdown-search-input';
            sInp.placeholder = '🔍 Search...';
            sInp.id = `${selectElement.id || 'select'}-search-input`;
            sInp.name = `${selectElement.id || 'select'}-search`;

            sInp.addEventListener('input', e => {
                const v = e.target.value.toLowerCase();
                optionsDiv.querySelectorAll('.custom-option').forEach(o => { if (o.textContent.toLowerCase().includes(v)) o.classList.remove('hidden-option'); else o.classList.add('hidden-option'); });
                optionsDiv.querySelectorAll('.custom-optgroup-wrapper').forEach(g => { let c = 0; g.querySelectorAll('.custom-option').forEach(o => { if (!o.classList.contains('hidden-option')) c++; }); g.querySelector('.custom-optgroup-label').classList.toggle('hidden-option', c === 0); });
            });
            sBox.addEventListener('click', e => e.stopPropagation()); sBox.appendChild(sInp); optionsDiv.appendChild(sBox);
        }

        // Build Items
        Array.from(selectElement.children).forEach(child => {
            if (child.tagName === 'OPTGROUP') {
                const grp = document.createElement('div'); grp.className = 'custom-optgroup-wrapper';
                const lbl = document.createElement('div'); lbl.className = 'custom-optgroup-label'; lbl.textContent = child.label; grp.appendChild(lbl);
                Array.from(child.children).forEach(opt => {
                    const div = document.createElement('div'); div.className = 'custom-option'; div.style.display = 'flex'; div.style.alignItems = 'center';
                    div.dataset.value = opt.value || opt.textContent.trim();
                    div.innerHTML = `${getIconHtml(opt)}${opt.textContent}`;
                    div.addEventListener('click', () => {
                        selectElement.value = opt.value; selectElement.dispatchEvent(new Event('change'));
                        const textSpan = trigger.querySelector('.trigger-text');
                        if (textSpan) textSpan.innerHTML = `${getIconHtml(opt)}${opt.textContent}`;
                        container.classList.remove('open');
                        optionsDiv.classList.remove('open');

                        // Specific Logic for Main Log Form
                        if (selectElement.id === 'exercise-select') {
                            handleAutoFill(opt.value);
                            // Update Image Preview
                            if (elements.exercisePreview && MUSCLE_IMAGES) {
                                const cat = child.label;
                                const img = MUSCLE_IMAGES[cat] || MUSCLE_IMAGES['default'];
                                elements.exercisePreview.style.backgroundImage = `url('${img}')`;
                                elements.previewLabel.textContent = `${cat} - ${opt.textContent}`;
                            }
                        }
                    });
                    grp.appendChild(div);
                });
                optionsDiv.appendChild(grp);
            } else if (child.tagName === 'OPTION') {
                // Skip the empty placeholder option in the exercise picker list (already shown in the trigger)
                if (selectElement.id === 'exercise-select' && !child.value) return;
                const div = document.createElement('div'); div.className = 'custom-option'; div.style.display = 'flex'; div.style.alignItems = 'center';
                if (child.selected || child.value === selectElement.value) div.classList.add('selected');
                div.dataset.value = child.value || child.textContent.trim();
                div.innerHTML = `${getIconHtml(child)}${child.textContent}`;
                div.addEventListener('click', () => {
                    selectElement.value = child.value; selectElement.dispatchEvent(new Event('change'));
                    optionsDiv.querySelectorAll('.custom-option').forEach(o => o.classList.remove('selected'));
                    div.classList.add('selected');
                    const textSpan = trigger.querySelector('.trigger-text');
                    if (textSpan) textSpan.innerHTML = `${getIconHtml(child)}${child.textContent}`;
                    container.classList.remove('open');
                    optionsDiv.classList.remove('open');
                    if (selectElement.id === 'exercise-select') handleAutoFill(child.value);
                });
                optionsDiv.appendChild(div);
            }
        });

        trigger.addEventListener('click', e => {
            e.stopPropagation();
            // Close other open placeholders
            document.querySelectorAll('.custom-select-wrapper.open').forEach(c => {
                if (c !== container) {
                    c.classList.remove('open');
                    const opts = c.querySelector('.custom-options');
                    if (opts) opts.classList.remove('open');
                }
            });
            container.classList.toggle('open');
            optionsDiv.classList.toggle('open');
        });
        document.addEventListener('click', e => {
            if (!container.contains(e.target)) {
                container.classList.remove('open');
                optionsDiv.classList.remove('open');
            }
        });

        container.appendChild(trigger); container.appendChild(optionsDiv);
        selectElement.parentNode.insertBefore(container, selectElement);
    };

    const handleAutoFill = (exerciseName) => {
        if (!exerciseName) return;
        const h = data.filter(item => item.exercise.toLowerCase() === exerciseName.toLowerCase());
        if (h.length > 0) {
            const l = h[h.length - 1];
            elements.form.reps.value = l.reps;
            elements.form.sets.value = l.sets;
            // Put raw KG in input, user sees KG. 
            // UX Decision: Always input in KG for now to avoid database mess, OR convert?
            // User requested: "switch the entire app to display lbs".
            // Ideally inputs should toggle too. 
            // COMPLEXITY: Converting input values on toggle.
            // SIMPLIFICATION: Input is always treated as raw value. Label changes.
            // If mode is LBS, we should autofill converted value?
            // Let's stick to raw for input to avoid double-conversion bugs for now, 
            // OR simply autofill raw. 
            // Better: Display converted value in placeholder/value if unit is LBS.
            if (isBodyweightWorkout(l)) {
                setWorkoutWeightMode('bodyweight');
                elements.form.weight.value = '';
            } else {
                setWorkoutWeightMode('weighted');
                let displayWeight = l.weight;
                if (userPreferences.units === 'lbs') displayWeight = (l.weight * 2.20462).toFixed(1);
                elements.form.weight.value = displayWeight;
            }
            if (l.durationMinutes !== undefined && elements.form['duration-minutes']) {
                elements.form['duration-minutes'].value = l.durationMinutes;
            }
            if (l.durationSeconds !== undefined && elements.form['duration-seconds']) {
                elements.form['duration-seconds'].value = l.durationSeconds;
            }
            showNotification(`Values loaded.`, "info");
            update1RM();
            if (typeof window.syncWheelsFromFormInputs === 'function') {
                window.syncWheelsFromFormInputs();
            }
        } else {
            elements.form.reps.value = '';
            elements.form.sets.value = '';
            elements.form.weight.value = '';
            if (elements.form['duration-minutes']) elements.form['duration-minutes'].value = '';
            if (elements.form['duration-seconds']) elements.form['duration-seconds'].value = '';
            update1RM();
            if (typeof window.syncWheelsFromFormInputs === 'function') {
                window.syncWheelsFromFormInputs();
            }
        }
    };
    window.handleAutoFill = handleAutoFill;
    const update1RM = () => {
        let w = parseFloat(elements.form.weight.value);
        const r = parseInt(elements.form.reps.value);
        const unit = (userPreferences && userPreferences.units === 'lbs') ? 'lbs' : 'kg';

        if (elements.rmDisplay) {
            elements.rmDisplay.classList.remove('hidden');
            const span = elements.rmDisplay.querySelector('span');
            const unitEl = elements.rmDisplay.querySelector('.rm-unit');
            if (unitEl) unitEl.textContent = unit;

            if (!isNaN(w) && !isNaN(r) && w > 0 && r > 0 && typeof calculate1RM === 'function') {
                const rm = calculate1RM(w, r);
                if (span) span.textContent = rm;
            } else {
                if (span) span.textContent = '-';
            }
        }
    };
    const startTimer = (seconds) => { clearInterval(timerInterval); elements.timerDisplay.classList.remove('hidden'); elements.timerCancel.classList.remove('hidden'); elements.timerWidget.classList.add('timer-active'); let t = seconds; const tick = () => elements.timerDisplay.textContent = `${Math.floor(t / 60).toString().padStart(2, '0')}:${(t % 60).toString().padStart(2, '0')}`; tick(); timerInterval = setInterval(() => { t--; if (t < 0) { clearInterval(timerInterval); playBeep(); elements.timerWidget.classList.remove('timer-active'); showNotification("Time's up!", "info"); } else tick(); }, 1000); };

    // ==========================================
    // CALCULATION HELPERS & REAL-TIME AUTO-CALCULATORS
    // ==========================================
    const calculateBMI = (h, w) => {
        const m = h / 100;
        return (w / (m * m)).toFixed(1);
    };

    const getBMICategory = (bmi) => {
        const b = parseFloat(bmi);
        if (b < 18.5) return "Underweight";
        if (b < 25) return "Normal weight";
        if (b < 30) return "Overweight";
        return "Obese";
    };

    const calculateBodyFat = (gender, h, w, n, hip) => {
        let bf = 0;
        try {
            if (gender === 'male') {
                if (w - n <= 0) return 0;
                bf = 495 / (1.0324 - 0.19077 * Math.log10(w - n) + 0.15456 * Math.log10(h)) - 450;
            } else {
                if (w + hip - n <= 0) return 0;
                bf = 495 / (1.29579 - 0.35004 * Math.log10(w + hip - n) + 0.22100 * Math.log10(h)) - 450;
            }
            return Math.max(0, bf).toFixed(1);
        } catch (e) {
            return 0;
        }
    };

    const getBFCategory = (gender, bf) => {
        bf = parseFloat(bf);
        if (gender === 'male') {
            if (bf < 6) return "Essential Fat";
            if (bf < 14) return "Athletes";
            if (bf < 18) return "Fitness";
            if (bf < 25) return "Average";
            return "Obese";
        } else {
            if (bf < 14) return "Essential Fat";
            if (bf < 21) return "Athletes";
            if (bf < 25) return "Fitness";
            if (bf < 32) return "Average";
            return "Obese";
        }
    };

    const calculate1RM = (w, r) => {
        const weight = parseFloat(w);
        const reps = parseInt(r);

        if (!weight || !reps || reps <= 0) return 0;
        if (reps === 1) return Math.round(weight);

        // Epley formula: 1RM = w * (1 + r/30)
        return Math.round(weight * (1 + reps / 30));
    };

    const setBmiHeightUnit = (unit) => {
        const isFt = (unit === 'ft');
        const unitVal = document.getElementById('bmi-height-unit-val');
        const cmBtn = document.getElementById('bmi-unit-cm-btn');
        const ftBtn = document.getElementById('bmi-unit-ft-btn');
        if (unitVal) unitVal.value = isFt ? 'ft' : 'cm';
        if (cmBtn) cmBtn.classList.toggle('active', !isFt);
        if (ftBtn) ftBtn.classList.toggle('active', isFt);

        if (isFt) {
            // Converting to FT: if CM is filled, convert to FT/IN
            const cmVal = parseFloat(elements.bmiHeight ? elements.bmiHeight.value : 0) || 0;
            if (cmVal > 0) {
                const totalInches = cmVal / 2.54;
                const ft = Math.floor(totalInches / 12);
                const inc = Math.round(totalInches % 12);
                if (elements.bmiHeightFt) elements.bmiHeightFt.value = ft;
                if (elements.bmiHeightIn) elements.bmiHeightIn.value = inc;
            }
            if (elements.bmiHeightCmWrapper) elements.bmiHeightCmWrapper.classList.add('hidden');
            if (elements.bmiHeightFtWrapper) {
                elements.bmiHeightFtWrapper.classList.remove('hidden');
                elements.bmiHeightFtWrapper.style.display = 'grid';
            }
        } else {
            // Converting to CM: if FT/IN is filled, convert to CM
            const ftVal = parseFloat(elements.bmiHeightFt ? elements.bmiHeightFt.value : 0) || 0;
            const inVal = parseFloat(elements.bmiHeightIn ? elements.bmiHeightIn.value : 0) || 0;
            if (ftVal > 0 || inVal > 0) {
                const cmVal = Math.round(((ftVal * 12) + inVal) * 2.54);
                if (elements.bmiHeight) elements.bmiHeight.value = cmVal;
            }
            if (elements.bmiHeightFtWrapper) {
                elements.bmiHeightFtWrapper.classList.add('hidden');
                elements.bmiHeightFtWrapper.style.display = 'none';
            }
            if (elements.bmiHeightCmWrapper) elements.bmiHeightCmWrapper.classList.remove('hidden');
        }
        autoCalculateBMI(false);
    };

    const setBfHeightUnit = (unit) => {
        const isFt = (unit === 'ft');
        const unitVal = document.getElementById('bf-height-unit-val');
        const cmBtn = document.getElementById('bf-unit-cm-btn');
        const ftBtn = document.getElementById('bf-unit-ft-btn');
        if (unitVal) unitVal.value = isFt ? 'ft' : 'cm';
        if (cmBtn) cmBtn.classList.toggle('active', !isFt);
        if (ftBtn) ftBtn.classList.toggle('active', isFt);

        if (isFt) {
            // Converting to FT: if CM is filled, convert to FT/IN
            const cmVal = parseFloat(elements.bfHeight ? elements.bfHeight.value : 0) || 0;
            if (cmVal > 0) {
                const totalInches = cmVal / 2.54;
                const ft = Math.floor(totalInches / 12);
                const inc = Math.round(totalInches % 12);
                if (elements.bfHeightFt) elements.bfHeightFt.value = ft;
                if (elements.bfHeightIn) elements.bfHeightIn.value = inc;
            }
            if (elements.bfHeightCmWrapper) elements.bfHeightCmWrapper.classList.add('hidden');
            if (elements.bfHeightFtWrapper) elements.bfHeightFtWrapper.classList.remove('hidden');
        } else {
            // Converting to CM: if FT/IN is filled, convert to CM
            const ftVal = parseFloat(elements.bfHeightFt ? elements.bfHeightFt.value : 0) || 0;
            const inVal = parseFloat(elements.bfHeightIn ? elements.bfHeightIn.value : 0) || 0;
            if (ftVal > 0 || inVal > 0) {
                const cmVal = Math.round(((ftVal * 12) + inVal) * 2.54);
                if (elements.bfHeight) elements.bfHeight.value = cmVal;
            }
            if (elements.bfHeightFtWrapper) elements.bfHeightFtWrapper.classList.add('hidden');
            if (elements.bfHeightCmWrapper) elements.bfHeightCmWrapper.classList.remove('hidden');
        }
        autoCalculateBodyFat(false);
    };

    const autoCalculateBMI = (showErrors = false) => {
        let h = 0;
        const unitVal = document.getElementById('bmi-height-unit-val');
        const unit = unitVal ? unitVal.value : 'cm';

        if (unit === 'ft') {
            const ft = parseFloat(elements.bmiHeightFt ? elements.bmiHeightFt.value : 0) || 0;
            const inc = parseFloat(elements.bmiHeightIn ? elements.bmiHeightIn.value : 0) || 0;
            if (ft > 0 || inc > 0) {
                h = ((ft * 12) + inc) * 2.54;
            }
        } else {
            h = parseFloat(elements.bmiHeight ? elements.bmiHeight.value : 0) || 0;
        }

        const w = parseFloat(elements.bmiWeight ? elements.bmiWeight.value : 0) || 0;

        if (h > 0 && w > 0) {
            const bmi = calculateBMI(h, w);
            const cat = getBMICategory(bmi);
            if (elements.bmiValue) elements.bmiValue.textContent = bmi;
            if (elements.bmiCategory) elements.bmiCategory.textContent = cat;
            if (elements.bmiResultsArea) elements.bmiResultsArea.classList.remove('hidden');

            // Save snapshot for AI Plan
            window.currentBmiSnapshot = {
                bmi: bmi,
                category: cat,
                height: h,
                weight: w,
                age: userPreferences.age || 25,
                sex: userPreferences.gender || 'Unknown'
            };
            return true;
        } else {
            if (showErrors) {
                if (!h && !w) showNotification("Enter height & weight", "error");
                else if (!h) showNotification("Enter height", "error");
                else if (!w) showNotification("Enter weight", "error");
            } else {
                if (elements.bmiResultsArea) elements.bmiResultsArea.classList.add('hidden');
            }
            return false;
        }
    };

    const autoCalculateBodyFat = (showErrors = false) => {
        if (!elements.bfGender) return false;
        const gender = elements.bfGender.value || 'male';
        let h = 0;

        const unitVal = document.getElementById('bf-height-unit-val');
        const unit = unitVal ? unitVal.value : 'cm';

        if (unit === 'ft') {
            const ft = parseFloat(elements.bfHeightFt ? elements.bfHeightFt.value : 0) || 0;
            const inc = parseFloat(elements.bfHeightIn ? elements.bfHeightIn.value : 0) || 0;
            if (ft > 0 || inc > 0) {
                h = ((ft * 12) + inc) * 2.54;
            }
        } else {
            h = parseFloat(elements.bfHeight ? elements.bfHeight.value : 0) || 0;
        }

        const w = parseFloat(elements.bfWaist ? elements.bfWaist.value : 0) || 0;
        const n = parseFloat(elements.bfNeck ? elements.bfNeck.value : 0) || 0;
        const isFemale = gender === 'female';
        const hip = (isFemale && elements.bfHip) ? (parseFloat(elements.bfHip.value) || 0) : 0;

        const hasAllFields = (h > 0 && w > 0 && n > 0 && (!isFemale || hip > 0));

        if (hasAllFields) {
            const bf = calculateBodyFat(gender, h, w, n, hip);
            if (bf && parseFloat(bf) > 0) {
                const cat = getBFCategory(gender, bf);
                if (elements.bfValue) {
                    elements.bfValue.textContent = bf + "%";
                    elements.bfValue.style.color = getComputedStyle(document.documentElement).getPropertyValue('--accent-end') || '#f43f5e';
                }
                if (elements.bfCategory) elements.bfCategory.textContent = cat;
                if (elements.bfResultsArea) elements.bfResultsArea.classList.remove('hidden');

                // Save snapshot for AI Diet Plan
                window.currentBmiSnapshot = {
                    bmi: bf + ' (Body Fat %)',
                    category: cat,
                    height: h,
                    weight: window.userPreferences?.weight || 70,
                    age: window.userPreferences?.age || 25,
                    sex: isFemale ? 'Female' : 'Male'
                };
                return true;
            } else {
                if (showErrors) showNotification("Invalid measurement values", "error");
                return false;
            }
        } else {
            if (showErrors) {
                if (!h || !w || !n) showNotification("Enter all required fields", "error");
                else if (isFemale && !hip) showNotification("Enter hip measurement", "error");
            } else {
                if (elements.bfResultsArea) elements.bfResultsArea.classList.add('hidden');
            }
            return false;
        }
    };

    const autoCalculate1RM = (showErrors = false) => {
        if (!elements.calcWeight || !elements.calcReps) return false;
        const w = parseFloat(elements.calcWeight.value) || 0;
        const r = parseInt(elements.calcReps.value) || 0;

        if (w > 0 && r > 0) {
            const max = calculate1RM(w, r);
            if (elements.calcMaxDisplay) elements.calcMaxDisplay.textContent = `${max} ${getUnitLabel()}`;
            if (elements.calcResultsArea) elements.calcResultsArea.classList.remove('hidden');
            if (elements.percentageList) {
                elements.percentageList.innerHTML = [95, 90, 85, 80, 75, 70, 65, 60].map(p => `<tr><td>${p}%</td><td>${Math.round(max * (p / 100))} ${getUnitLabel()}</td><td>~${Math.max(1, Math.round(30 * ((max / (max * (p / 100))) - 1)))} reps</td></tr>`).join('');
            }
            return true;
        } else {
            if (showErrors) {
                showNotification("Enter values", "error");
            } else {
                if (elements.calcResultsArea) elements.calcResultsArea.classList.add('hidden');
            }
            return false;
        }
    };

    // ==========================================
    // 7. LISTENERS
    // ==========================================
    const setupEventListeners = () => {
        // GLOBAL RIPPLE LISTENER
        document.addEventListener('mousedown', function (e) {
            const btn = e.target.closest('.ripple');
            if (!btn) return;

            const rect = btn.getBoundingClientRect();
            const diameter = Math.max(btn.clientWidth, btn.clientHeight);
            const radius = diameter / 2;

            const ripple = document.createElement('span');
            ripple.style.width = ripple.style.height = `${diameter}px`;
            ripple.style.left = `${e.clientX - rect.left - radius}px`;
            ripple.style.top = `${e.clientY - rect.top - radius}px`;
            ripple.classList.add('ripple-element');

            // Remove existing ripples to prevent buildup
            const existing = btn.querySelector('.ripple-element');
            if (existing) existing.remove();

            btn.appendChild(ripple);

            // Clean up
            setTimeout(() => {
                ripple.remove();
            }, 600);
        });

        // VIEW NAVIGATION
        elements.navItems.forEach(item => item.addEventListener('click', () => {
            const targetId = item.dataset.target;
            const targetView = document.getElementById(targetId);

            // Automatically close podium when switching tabs
            const viewPodium = document.getElementById('view-podium');
            if (viewPodium && viewPodium.classList.contains('active')) {
                viewPodium.classList.remove('active');
                document.body.classList.remove('no-scroll');
                const appHeader = document.querySelector('header');
                if (appHeader) appHeader.style.display = '';
            }

            // 1. Remove active class from all views
            elements.views.forEach(v => v.classList.remove('active-view'));

            // 2. Force CSS Reflow so the animation can restart
            void targetView.offsetWidth;

            // 3. Add active class to trigger the `glassFocusIn` animation
            targetView.classList.add('active-view');

            // Sync active state (Sidebar + Bottom Nav)
            const target = item.dataset.target;
            elements.navItems.forEach(n => n.classList.toggle('active', n.dataset.target === target));

            // Show timer only on Exercise Home tab
            if (elements.timerWidget) {
                elements.timerWidget.style.display = (appMode === 'exercise' && target === 'view-home') ? '' : 'none';
            }

            if (item.dataset.target === 'view-settings') {
                setTimeout(updateChart, 100);
                if (typeof populatePersonalDataUI === 'function') populatePersonalDataUI();
            }
            if (item.dataset.target === 'view-tools' || item.dataset.target === 'view-ai') {
                if (typeof syncPersonalDataToTools === 'function') syncPersonalDataToTools();
            }
            if (item.dataset.target === 'view-diet-history') {
                if (typeof window.updateDietHistory === 'function') window.updateDietHistory();
            }
            if (item.dataset.target === 'view-achievements') updateAchievementsUI();
        }));

        // Header Profile Click -> Open Settings
        const headerProfile = document.getElementById('header-profile');

        // ADD MEAL: Sub-mode toggle (Manual Entry / AI Scan)
        document.querySelectorAll('#view-diet-add-meal .add-meal-toggle-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('#view-diet-add-meal .add-meal-toggle-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                const target = btn.dataset.subview;
                document.querySelectorAll('.add-meal-subview').forEach(sv => sv.classList.remove('active'));
                const targetView = document.getElementById('subview-' + target);
                if (targetView) targetView.classList.add('active');
                if (target === 'recipes' && typeof window.loadRecipes === 'function') {
                    window.loadRecipes();
                }
                if (target === 'ai-scan' && typeof window.resetScanState === 'function') {
                    window.resetScanState();
                }
            });
        });

        // DIET COACH / PLANNER: Sub-mode toggle (AI Diet Coach / Diet Planner)
        document.querySelectorAll('.diet-coach-toggle-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.diet-coach-toggle-btn').forEach(b => {
                    b.classList.remove('active');
                    b.setAttribute('aria-selected', 'false');
                });
                btn.classList.add('active');
                btn.setAttribute('aria-selected', 'true');
                const target = btn.dataset.coachView;
                document.querySelectorAll('.diet-coach-subview').forEach(sv => {
                    sv.classList.remove('active');
                    sv.hidden = true;
                    sv.style.display = 'none';
                });
                const targetView = document.getElementById(target === 'chat' ? 'subview-diet-coach-chat' : 'subview-diet-coach-planner');
                if (targetView) {
                    targetView.classList.add('active');
                    targetView.hidden = false;
                    targetView.style.display = target === 'planner' ? 'flex' : 'block';
                }
                if (target === 'planner') {
                    if (typeof window.syncPlannerBiometrics === 'function') window.syncPlannerBiometrics();
                    if (typeof window.loadPastDietPlans === 'function') window.loadPastDietPlans();
                }
            });
        });
        const profilePopover = document.getElementById('profile-quick-popover');
        const btnProfileShareQr = document.getElementById('btn-profile-share-qr');
        const btnProfileToggleTheme = document.getElementById('btn-profile-toggle-theme');
        const btnProfileOpenSettings = document.getElementById('btn-profile-open-settings');
        const btnProfileLogout = document.getElementById('btn-profile-logout');
        const profileThemeIcon = document.getElementById('profile-theme-icon');
        const profileThemeSub = document.getElementById('profile-theme-sub');
        const shareDialog = document.getElementById('share-fittrack-dialog');
        const shareQrCodeWrap = document.getElementById('share-qr-code-wrap');
        const btnCloseShareQr = document.getElementById('btn-close-share-qr');
        const btnCopyFitTrackUrl = document.getElementById('btn-copy-fittrack-url');
        const btnNativeShareFitTrack = document.getElementById('btn-native-share-fittrack');

        const supportsPopover = Object.hasOwn(HTMLElement.prototype, 'popover');
        const popoverBgNodes = document.querySelectorAll('nav.sidebar, .container, #app-container-diet, .bottom-nav, #bottom-nav-exercise, #bottom-nav-diet, #timer-widget');
        const setProfilePopoverBackdropActive = (isOpen) => {
            document.body.classList.toggle('profile-popover-open', isOpen);
            if (headerProfile) headerProfile.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
            popoverBgNodes.forEach(node => {
                if (node) node.inert = isOpen;
            });
        };

        const closeProfilePopover = () => {
            if (!profilePopover) return;
            if (supportsPopover && profilePopover.matches(':popover-open')) {
                profilePopover.hidePopover();
            } else {
                profilePopover.classList.remove('is-open');
            }
            setProfilePopoverBackdropActive(false);
        };

        if (headerProfile && profilePopover) {
            if (supportsPopover) {
                profilePopover.addEventListener('toggle', (e) => {
                    setProfilePopoverBackdropActive(e.newState === 'open');
                });
            } else {
                headerProfile.removeAttribute('popovertarget');
                headerProfile.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const isOpen = profilePopover.classList.toggle('is-open');
                    setProfilePopoverBackdropActive(isOpen);
                });
                document.addEventListener('click', (e) => {
                    if (profilePopover.classList.contains('is-open') && !profilePopover.contains(e.target) && !headerProfile.contains(e.target)) {
                        e.preventDefault();
                        e.stopPropagation();
                        closeProfilePopover();
                    }
                }, true);
                document.addEventListener('keydown', (e) => {
                    if (e.key === 'Escape') closeProfilePopover();
                });
            }
        }

        if (btnProfileToggleTheme) {
            btnProfileToggleTheme.addEventListener('click', () => {
                applyDarkModeState(!userPreferences.darkMode, true);
            });
        }

        if (btnProfileOpenSettings) {
            btnProfileOpenSettings.addEventListener('click', () => {
                closeProfilePopover();
                const target = appMode === 'diet' ? 'view-diet-settings' : 'view-settings';
                const navItem = document.querySelector(`.nav-item[data-target="${target}"]`);
                if (navItem) navItem.click();
            });
        }

        if (btnProfileLogout) {
            btnProfileLogout.addEventListener('click', () => {
                closeProfilePopover();
                handleLogout();
            });
        }

        const openShareQrDialog = () => {
            if (!shareDialog) return;
            if (shareQrCodeWrap && !shareQrCodeWrap.dataset.rendered) {
                shareQrCodeWrap.innerHTML = createQrSvgString(FITTRACK_SHARE_URL);
                shareQrCodeWrap.dataset.rendered = '1';
            }
            if (typeof shareDialog.showModal === 'function') {
                shareDialog.showModal();
            } else {
                shareDialog.setAttribute('open', '');
            }
        };

        if (btnProfileShareQr) {
            btnProfileShareQr.addEventListener('click', () => {
                closeProfilePopover();
                openShareQrDialog();
            });
        }

        if (btnCloseShareQr && shareDialog) {
            btnCloseShareQr.addEventListener('click', () => {
                if (typeof shareDialog.close === 'function') shareDialog.close();
                else shareDialog.removeAttribute('open');
            });
        }

        // Report a Bug Dialog (emails report via /api/report-bug)
        const btnProfileReportBug = document.getElementById('btn-profile-report-bug');
        const reportBugDialog = document.getElementById('report-bug-dialog');
        const btnCloseReportBug = document.getElementById('btn-close-report-bug');
        const reportBugForm = document.getElementById('report-bug-form');
        const reportBugDesc = document.getElementById('report-bug-desc');
        const reportBugCounter = document.getElementById('report-bug-counter');
        const reportBugError = document.getElementById('report-bug-error');
        const reportBugSuccess = document.getElementById('report-bug-success');
        const btnSubmitBugReport = document.getElementById('btn-submit-bug-report');
        const btnDoneReportBug = document.getElementById('btn-done-report-bug');
        const reportBugChips = Array.from(document.querySelectorAll('.report-bug-chip'));
        const bugScreenshotInput = document.getElementById('report-bug-screenshot-input');
        const btnAttachBugScreenshot = document.getElementById('btn-attach-bug-screenshot');
        const reportBugPreview = document.getElementById('report-bug-preview');
        const reportBugPreviewImg = document.getElementById('report-bug-preview-img');
        const reportBugPreviewName = document.getElementById('report-bug-preview-name');
        const reportBugPreviewSize = document.getElementById('report-bug-preview-size');
        const btnRemoveBugScreenshot = document.getElementById('btn-remove-bug-screenshot');
        let selectedBugCategory = 'UI / Layout';
        let selectedBugScreenshot = null; // { dataUrl, fileName, mimeType }

        const formatBytesShort = (bytes) => {
            if (bytes < 1024) return `${bytes} B`;
            if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
            return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
        };

        const compressBugScreenshot = (file) => new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(new Error('Could not read the selected image.'));
            reader.onload = () => {
                const img = new Image();
                img.onerror = () => reject(new Error('Invalid image file.'));
                img.onload = () => {
                    const maxDim = 1280;
                    let { width, height } = img;
                    if (width > maxDim || height > maxDim) {
                        const scale = Math.min(maxDim / width, maxDim / height);
                        width = Math.max(1, Math.round(width * scale));
                        height = Math.max(1, Math.round(height * scale));
                    }
                    const canvas = document.createElement('canvas');
                    canvas.width = width;
                    canvas.height = height;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, width, height);
                    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
                    const base64Len = dataUrl.split(',')[1]?.length || 0;
                    const approxBytes = Math.round((base64Len * 3) / 4);
                    resolve({
                        dataUrl,
                        fileName: file.name || 'screenshot.jpg',
                        mimeType: 'image/jpeg',
                        approxBytes
                    });
                };
                img.src = reader.result;
            };
            reader.readAsDataURL(file);
        });

        const clearBugScreenshot = () => {
            selectedBugScreenshot = null;
            if (bugScreenshotInput) bugScreenshotInput.value = '';
            if (reportBugPreviewImg) reportBugPreviewImg.src = '';
            if (reportBugPreview) reportBugPreview.classList.add('hidden');
            if (btnAttachBugScreenshot) btnAttachBugScreenshot.classList.remove('hidden');
        };

        const resetReportBugModal = () => {
            selectedBugCategory = 'UI / Layout';
            reportBugChips.forEach((chip) => {
                const isFirst = chip.dataset.category === selectedBugCategory;
                chip.classList.toggle('active', isFirst);
                chip.setAttribute('aria-checked', String(isFirst));
            });
            if (reportBugDesc) reportBugDesc.value = '';
            if (reportBugCounter) reportBugCounter.textContent = '0 / 1500';
            if (reportBugError) {
                reportBugError.textContent = '';
                reportBugError.classList.add('hidden');
            }
            clearBugScreenshot();
            if (reportBugForm) reportBugForm.classList.remove('hidden');
            if (reportBugSuccess) reportBugSuccess.classList.add('hidden');
            if (btnSubmitBugReport) {
                btnSubmitBugReport.disabled = false;
                btnSubmitBugReport.innerHTML = '<i class="ri-send-plane-fill" aria-hidden="true"></i><span>Send Report</span>';
            }
        };

        if (btnAttachBugScreenshot && bugScreenshotInput) {
            btnAttachBugScreenshot.addEventListener('click', () => bugScreenshotInput.click());
        }
        if (btnRemoveBugScreenshot) {
            btnRemoveBugScreenshot.addEventListener('click', clearBugScreenshot);
        }
        if (bugScreenshotInput) {
            bugScreenshotInput.addEventListener('change', async () => {
                const file = bugScreenshotInput.files?.[0];
                if (!file) return;
                if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
                    if (reportBugError) {
                        reportBugError.textContent = 'Please select a PNG, JPG, or WebP screenshot.';
                        reportBugError.classList.remove('hidden');
                    }
                    clearBugScreenshot();
                    return;
                }
                if (reportBugError) reportBugError.classList.add('hidden');
                try {
                    const compressed = await compressBugScreenshot(file);
                    if (compressed.approxBytes > 3 * 1024 * 1024) {
                        throw new Error('Screenshot is still too large after compression. Try a smaller image.');
                    }
                    selectedBugScreenshot = {
                        dataUrl: compressed.dataUrl,
                        fileName: compressed.fileName,
                        mimeType: compressed.mimeType
                    };
                    if (reportBugPreviewImg) reportBugPreviewImg.src = compressed.dataUrl;
                    if (reportBugPreviewName) reportBugPreviewName.textContent = compressed.fileName;
                    if (reportBugPreviewSize) reportBugPreviewSize.textContent = formatBytesShort(compressed.approxBytes);
                    if (btnAttachBugScreenshot) btnAttachBugScreenshot.classList.add('hidden');
                    if (reportBugPreview) reportBugPreview.classList.remove('hidden');
                } catch (err) {
                    if (reportBugError) {
                        reportBugError.textContent = err.message || 'Could not process screenshot.';
                        reportBugError.classList.remove('hidden');
                    }
                    clearBugScreenshot();
                }
            });
        }

        const openReportBugDialog = () => {
            if (!reportBugDialog) return;
            resetReportBugModal();
            if (typeof reportBugDialog.showModal === 'function') {
                reportBugDialog.showModal();
            } else {
                reportBugDialog.setAttribute('open', '');
            }
            setTimeout(() => reportBugDesc?.focus(), 40);
        };

        const closeReportBugDialog = () => {
            if (!reportBugDialog) return;
            if (typeof reportBugDialog.close === 'function') reportBugDialog.close();
            else reportBugDialog.removeAttribute('open');
        };

        if (btnProfileReportBug) {
            btnProfileReportBug.addEventListener('click', () => {
                closeProfilePopover();
                openReportBugDialog();
            });
        }
        if (btnCloseReportBug) btnCloseReportBug.addEventListener('click', closeReportBugDialog);
        if (btnDoneReportBug) btnDoneReportBug.addEventListener('click', closeReportBugDialog);

        if (reportBugDialog) {
            reportBugDialog.addEventListener('click', (e) => {
                if (e.target === reportBugDialog) closeReportBugDialog();
            });
        }

        reportBugChips.forEach((chip) => {
            chip.addEventListener('click', () => {
                selectedBugCategory = chip.dataset.category || 'Other';
                reportBugChips.forEach((c) => {
                    const active = c === chip;
                    c.classList.toggle('active', active);
                    c.setAttribute('aria-checked', String(active));
                });
            });
        });

        if (reportBugDesc && reportBugCounter) {
            reportBugDesc.addEventListener('input', () => {
                reportBugCounter.textContent = `${reportBugDesc.value.length} / 1500`;
                if (reportBugError && !reportBugError.classList.contains('hidden')) {
                    reportBugError.classList.add('hidden');
                }
            });
            reportBugDesc.addEventListener('keydown', (e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && reportBugForm && !btnSubmitBugReport?.disabled) {
                    e.preventDefault();
                    reportBugForm.requestSubmit();
                }
            });
        }

        if (reportBugForm) {
            reportBugForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const description = (reportBugDesc?.value || '').trim();
                if (description.length < 5) {
                    if (reportBugError) {
                        reportBugError.textContent = 'Please describe the bug (at least 5 characters).';
                        reportBugError.classList.remove('hidden');
                    }
                    reportBugDesc?.focus();
                    return;
                }

                if (reportBugError) reportBugError.classList.add('hidden');
                if (btnSubmitBugReport) {
                    btnSubmitBugReport.disabled = true;
                    btnSubmitBugReport.innerHTML = '<span>Sending...</span>';
                }

                const activeViewEl = document.querySelector(
                    appMode === 'diet'
                        ? '#app-container-diet .view-section.active-view'
                        : '#app-container-exercise .view-section.active-view'
                );

                const FORMSUBMIT_ALIAS = 'b42c6ebae0382cdd0a67d2d83e32d9d4';
                const currentUser = auth.currentUser;
                const reporterEmail = (currentUser?.email || '').trim();
                const reporterUid = currentUser?.uid || '';
                const subject = `[FitTrack Bug] ${selectedBugCategory} — ${description.replace(/\s+/g, ' ').slice(0, 60)}`;
                const ctx = {
                    mode: appMode,
                    activeView: activeViewEl?.id || 'unknown',
                    screenSize: `${window.innerWidth}x${window.innerHeight}`,
                    theme: userPreferences.darkMode ? 'dark' : 'light',
                    inputStyle: userPreferences.workoutInputStyle || 'standard',
                    userAgent: navigator.userAgent,
                    pageUrl: window.location.href,
                    reportedAt: new Date().toISOString()
                };

                const fields = {
                    _subject: subject,
                    _template: 'table',
                    _captcha: 'false',
                    ...(reporterEmail ? { _replyto: reporterEmail } : {}),
                    Category: selectedBugCategory,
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
                    Screenshot: selectedBugScreenshot ? `Attached (${selectedBugScreenshot.fileName})` : 'None'
                };

                try {
                    let res;
                    if (selectedBugScreenshot && selectedBugScreenshot.dataUrl) {
                        const blob = await (await fetch(selectedBugScreenshot.dataUrl)).blob();
                        const formData = new FormData();
                        Object.entries(fields).forEach(([k, v]) => formData.append(k, String(v)));
                        formData.append('attachment', blob, selectedBugScreenshot.fileName || 'screenshot.jpg');
                        res = await fetch(`https://formsubmit.co/${FORMSUBMIT_ALIAS}`, {
                            method: 'POST',
                            headers: { 'Accept': 'application/json' },
                            body: formData
                        });
                    } else {
                        res = await fetch(`https://formsubmit.co/ajax/${FORMSUBMIT_ALIAS}`, {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'Accept': 'application/json'
                            },
                            body: JSON.stringify(fields)
                        });
                    }

                    const rawText = await res.text();
                    let data = {};
                    try { data = JSON.parse(rawText); } catch { }
                    const msg = String(data?.message || '');
                    const ok = data?.success === true || data?.success === 'true';

                    if (!res.ok && !msg.toLowerCase().includes('activation')) {
                        throw new Error(msg || `Could not send report (HTTP ${res.status}).`);
                    }
                    if (!selectedBugScreenshot && !ok && !msg.toLowerCase().includes('activation')) {
                        throw new Error(msg || 'Could not send report. Please try again.');
                    }

                    reportBugForm.classList.add('hidden');
                    if (reportBugSuccess) reportBugSuccess.classList.remove('hidden');
                    showNotification('Bug report sent — thank you!', 'success');
                } catch (err) {
                    console.error('Report bug error:', err);
                    if (reportBugError) {
                        reportBugError.textContent = err.message || 'Could not send report. Please try again.';
                        reportBugError.classList.remove('hidden');
                    }
                    if (btnSubmitBugReport) {
                        btnSubmitBugReport.disabled = false;
                        btnSubmitBugReport.innerHTML = '<i class="ri-send-plane-fill" aria-hidden="true"></i><span>Send Report</span>';
                    }
                }
            });
        }

        if (shareDialog && !('closedBy' in HTMLDialogElement.prototype)) {
            const isOutsideDialog = (e) => {
                const r = shareDialog.getBoundingClientRect();
                return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
            };
            let pressedOutside = false;
            shareDialog.addEventListener('pointerdown', (e) => { pressedOutside = isOutsideDialog(e); });
            shareDialog.addEventListener('pointerup', (e) => {
                if (pressedOutside && isOutsideDialog(e)) shareDialog.close();
            });
        }

        // Scroll lock for Share QR modal, Report a Bug modal & Profile Quick Popover (covers Safari where overscroll-behavior on non-scrollable/backdrop is unsupported)
        if (shareDialog || reportBugDialog || profilePopover) {
            let touchStartY = 0;
            const isProfilePopoverOpen = () => {
                if (!profilePopover) return false;
                return supportsPopover
                    ? profilePopover.matches(':popover-open')
                    : profilePopover.classList.contains('is-open');
            };
            const getActiveLockedOverlay = () => {
                if (reportBugDialog?.open) return reportBugDialog;
                if (shareDialog?.open) return shareDialog;
                if (isProfilePopoverOpen()) return profilePopover;
                return null;
            };
            const syncDialogScrollLock = () => {
                const locked = Boolean(reportBugDialog?.open || shareDialog?.open || isProfilePopoverOpen());
                document.body.classList.toggle('dialog-scroll-lock', locked);
            };
            [shareDialog, reportBugDialog].forEach((dlg) => {
                if (!dlg) return;
                dlg.addEventListener('close', syncDialogScrollLock);
                new MutationObserver(syncDialogScrollLock).observe(dlg, { attributes: true, attributeFilter: ['open'] });
            });
            if (profilePopover) {
                if (supportsPopover) {
                    profilePopover.addEventListener('toggle', syncDialogScrollLock);
                } else {
                    new MutationObserver(syncDialogScrollLock).observe(profilePopover, { attributes: true, attributeFilter: ['class'] });
                }
            }
            const isScrollableAtDelta = (el, deltaY) => {
                if (!el || el.scrollHeight <= el.clientHeight + 1) return false;
                if (deltaY < 0 && el.scrollTop <= 0) return false;
                if (deltaY > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 1) return false;
                return true;
            };
            const canScrollWithinOverlay = (activeEl, target, deltaY) => {
                let node = target instanceof Element ? target : null;
                while (node && node !== activeEl) {
                    const style = window.getComputedStyle(node);
                    const overflowY = style.overflowY;
                    if ((overflowY === 'auto' || overflowY === 'scroll') && isScrollableAtDelta(node, deltaY)) {
                        return true;
                    }
                    node = node.parentElement;
                }
                return isScrollableAtDelta(activeEl, deltaY);
            };
            const isPointInsideEl = (el, clientX, clientY) => {
                const r = el.getBoundingClientRect();
                return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
            };

            document.addEventListener('touchstart', (e) => {
                if (!getActiveLockedOverlay() || !e.touches.length) return;
                touchStartY = e.touches[0].clientY;
            }, { passive: true });

            document.addEventListener('touchmove', (e) => {
                const activeEl = getActiveLockedOverlay();
                if (!activeEl || !e.touches.length) return;
                const touch = e.touches[0];
                const deltaY = touchStartY - touch.clientY;
                if (!isPointInsideEl(activeEl, touch.clientX, touch.clientY) || !canScrollWithinOverlay(activeEl, e.target, deltaY)) {
                    e.preventDefault();
                }
            }, { passive: false });

            document.addEventListener('wheel', (e) => {
                const activeEl = getActiveLockedOverlay();
                if (!activeEl) return;
                if (!isPointInsideEl(activeEl, e.clientX, e.clientY) || !canScrollWithinOverlay(activeEl, e.target, e.deltaY)) {
                    e.preventDefault();
                }
            }, { passive: false });
        }

        const copyTimers = new WeakMap();
        let lastCopyAnnouncement = '';
        const reportCopyStatus = (button, ok) => {
            const tip = button?.nextElementSibling;
            if (!button || !tip) return;
            clearTimeout(copyTimers.get(button));
            button.removeAttribute('data-copied');
            button.removeAttribute('data-failed');
            let message = ok ? 'Copied' : 'Copy failed';
            if (message === lastCopyAnnouncement) message += '\u00A0';
            lastCopyAnnouncement = message;
            tip.textContent = '';
            void button.offsetWidth;
            button.setAttribute(ok ? 'data-copied' : 'data-failed', '');
            requestAnimationFrame(() => { tip.textContent = message; });
            copyTimers.set(button, setTimeout(() => {
                button.removeAttribute('data-copied');
                button.removeAttribute('data-failed');
                tip.textContent = '';
            }, 2000));
        };

        const copyFitTrackLink = async (feedbackBtn) => {
            try {
                if (navigator.clipboard?.writeText) {
                    await navigator.clipboard.writeText(FITTRACK_SHARE_URL);
                } else {
                    const prev = document.activeElement;
                    const ta = Object.assign(document.createElement('textarea'), { value: FITTRACK_SHARE_URL });
                    ta.setAttribute('readonly', '');
                    ta.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
                    document.body.append(ta);
                    ta.select();
                    const ok = document.execCommand('copy');
                    ta.remove();
                    prev?.focus({ preventScroll: true });
                    if (!ok) throw new Error('Copy failed');
                }
                if (feedbackBtn) reportCopyStatus(feedbackBtn, true);
                return true;
            } catch {
                if (feedbackBtn) reportCopyStatus(feedbackBtn, false);
                return false;
            }
        };

        if (btnCopyFitTrackUrl) {
            btnCopyFitTrackUrl.addEventListener('click', () => copyFitTrackLink(btnCopyFitTrackUrl));
        }

        if (btnNativeShareFitTrack) {
            btnNativeShareFitTrack.addEventListener('click', async () => {
                if (navigator.share) {
                    try {
                        await navigator.share({
                            title: 'FitTrack Gym Tracker',
                            text: 'Track your workouts & nutrition with FitTrack',
                            url: FITTRACK_SHARE_URL
                        });
                        return;
                    } catch (err) {
                        if (err?.name === 'AbortError') return;
                    }
                }
                const copied = await copyFitTrackLink(btnCopyFitTrackUrl);
                if (copied) showNotification('FitTrack link copied to clipboard!');
            });
        }

        elements.themeToggle.addEventListener('change', (e) => {
            applyDarkModeState(e.target.checked, true);
        });
        elements.timerToggleIcon.addEventListener('click', () => elements.timerWidget.classList.toggle('open')); elements.timerBtns.forEach(btn => btn.addEventListener('click', () => startTimer(parseInt(btn.dataset.time)))); elements.timerCancel.addEventListener('click', () => { clearInterval(timerInterval); elements.timerDisplay.classList.add('hidden'); elements.timerCancel.classList.add('hidden'); elements.timerWidget.classList.remove('timer-active'); });

        // Custom Text Input Toggle & Confirm
        const exerciseActionBtns = document.getElementById('exercise-action-btns');
        const confirmCustomExerciseBtn = document.getElementById('confirm-custom-exercise-btn');

        const setCustomExerciseMode = (open) => {
            isCustomInput = open;
            elements.toggleInputBtn.classList.toggle('active', open);
            elements.toggleInputBtn.setAttribute('aria-expanded', String(open));
            if (exerciseActionBtns) exerciseActionBtns.classList.toggle('is-custom', open);
            if (confirmCustomExerciseBtn) {
                confirmCustomExerciseBtn.setAttribute('aria-hidden', String(!open));
                confirmCustomExerciseBtn.setAttribute('tabindex', open ? '0' : '-1');
            }
            const customContainer = elements.exerciseSelect.parentNode.querySelector('.custom-select-wrapper');
            if (open) {
                if (customContainer) customContainer.style.display = 'none';
                elements.exerciseSelect.removeAttribute('required');
                elements.exerciseText.classList.remove('hidden');
                elements.exerciseText.setAttribute('required', 'true');
                elements.exerciseText.focus();
            } else {
                elements.exerciseText.classList.add('hidden');
                elements.exerciseText.removeAttribute('required');
                if (customContainer) customContainer.style.display = 'block';
                elements.exerciseSelect.setAttribute('required', 'true');
            }
        };

        const confirmCustomExercise = () => {
            const name = (elements.exerciseText?.value || '').trim();
            if (!name) {
                showNotification('Please enter a custom exercise name.', 'error');
                elements.exerciseText?.focus();
                return;
            }
            // Reuse existing option (case-insensitive) or add under a "Custom" optgroup
            const selectEl = elements.exerciseSelect;
            let matchedOpt = Array.from(selectEl.options).find(
                (opt) => opt.value && opt.value.toLowerCase() === name.toLowerCase()
            );
            if (!matchedOpt) {
                let customGroup = Array.from(selectEl.querySelectorAll('optgroup')).find(
                    (g) => g.label.toLowerCase() === 'custom'
                );
                if (!customGroup) {
                    customGroup = document.createElement('optgroup');
                    customGroup.label = 'Custom';
                    selectEl.appendChild(customGroup);
                }
                matchedOpt = document.createElement('option');
                matchedOpt.value = name;
                matchedOpt.textContent = name;
                customGroup.appendChild(matchedOpt);
            }
            matchedOpt.selected = true;
            selectEl.value = matchedOpt.value;
            selectEl.dispatchEvent(new Event('change'));
            if (typeof applyCustomDropdown === 'function') {
                applyCustomDropdown(selectEl);
            }
            const customTriggerText = selectEl.parentNode.querySelector('.custom-select-wrapper .trigger-text');
            if (customTriggerText) {
                customTriggerText.textContent = matchedOpt.textContent;
            }
            handleAutoFill(matchedOpt.value);
            elements.exerciseText.value = '';
            setCustomExerciseMode(false);
            showNotification(`Selected "${matchedOpt.value}"!`);
        };

        elements.toggleInputBtn.addEventListener('click', () => {
            setCustomExerciseMode(!isCustomInput);
        });

        if (confirmCustomExerciseBtn) {
            confirmCustomExerciseBtn.addEventListener('click', confirmCustomExercise);
        }

        elements.exerciseText.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                confirmCustomExercise();
            } else if (e.key === 'Escape') {
                setCustomExerciseMode(false);
            }
        });

        elements.exerciseText.addEventListener('blur', () => handleAutoFill(elements.exerciseText.value));
        elements.exerciseText.addEventListener('blur', () => handleAutoFill(elements.exerciseText.value));
        elements.form.weight.addEventListener('input', update1RM); elements.form.reps.addEventListener('input', update1RM);

        // 1RM Real-time & Button Listeners
        if (elements.calcWeight) elements.calcWeight.addEventListener('input', () => autoCalculate1RM(false));
        if (elements.calcReps) elements.calcReps.addEventListener('input', () => autoCalculate1RM(false));
        if (elements.btnCalculate) {
            elements.btnCalculate.addEventListener('click', () => autoCalculate1RM(true));
        }

        // BMI Listener & Real-time Auto-Calculation
        if (elements.btnCalculateBMI) {
            // Unit Toggle Buttons
            const bmiCmBtn = document.getElementById('bmi-unit-cm-btn');
            const bmiFtBtn = document.getElementById('bmi-unit-ft-btn');
            if (bmiCmBtn) bmiCmBtn.addEventListener('click', () => setBmiHeightUnit('cm'));
            if (bmiFtBtn) bmiFtBtn.addEventListener('click', () => setBmiHeightUnit('ft'));

            // Real-time live inputs
            [elements.bmiHeight, elements.bmiHeightFt, elements.bmiHeightIn, elements.bmiWeight].forEach(inp => {
                if (inp) inp.addEventListener('input', () => autoCalculateBMI(false));
            });

            // Refresh
            if (elements.bmiRefreshBtn) {
                elements.bmiRefreshBtn.addEventListener('click', () => {
                    if (elements.bmiHeight) elements.bmiHeight.value = '';
                    if (elements.bmiHeightFt) elements.bmiHeightFt.value = '';
                    if (elements.bmiHeightIn) elements.bmiHeightIn.value = '';
                    if (elements.bmiWeight) elements.bmiWeight.value = '';
                    if (elements.bmiResultsArea) elements.bmiResultsArea.classList.add('hidden');
                    showNotification("BMI Calculator Reset", "info");
                });
            }

            elements.btnCalculateBMI.addEventListener('click', () => {
                autoCalculateBMI(true);
            });

            // --- AI Diet Plan Logic ---
            const cleanDietText = (str) => {
                if (!str || typeof str !== 'string') return '';
                return str.replace(/\s*\([^)]*\)/g, '').trim();
            };

            window.syncPlannerBiometrics = () => {
                const pd = (typeof getPersonalData === 'function') ? getPersonalData() : (userPreferences.personalData || {});
                const weight = pd.weight || userPreferences.weight || '--';
                const height = pd.height || userPreferences.height || '--';
                const rawGoal = elements.dietPrefGoal ? elements.dietPrefGoal.value : (userPreferences.goalType || 'Maintain');
                const goal = cleanDietText(rawGoal) || 'Maintain';

                let bmi = '--';
                let cat = '';
                if (parseFloat(weight) > 0 && parseFloat(height) > 0) {
                    const hM = parseFloat(height) / 100;
                    bmi = (parseFloat(weight) / (hM * hM)).toFixed(1);
                    if (bmi < 18.5) cat = ' (Underweight)';
                    else if (bmi < 25) cat = ' (Normal)';
                    else if (bmi < 30) cat = ' (Overweight)';
                    else cat = ' (Obese)';
                }

                const statW = document.getElementById('planner-stat-weight');
                const statH = document.getElementById('planner-stat-height');
                const statBmi = document.getElementById('planner-stat-bmi');
                const statGoal = document.getElementById('planner-stat-goal');

                if (statW) statW.textContent = weight !== '--' ? `${weight} kg` : '--';
                if (statH) statH.textContent = height !== '--' ? `${height} cm` : '--';
                if (statBmi) statBmi.textContent = bmi !== '--' ? `${bmi}${cat}` : '--';
                if (statGoal) statGoal.textContent = goal;
            };

            const renderActiveDietPlan = (planObj) => {
                window._hasActiveDietPlanRendered = true;
                const p = planObj.planData;
                if (!p) return;

                window.currentRenderedPlan = planObj;
                window.currentRenderedPlanId = planObj.id || null;

                const emptyState = document.getElementById('planner-empty-state');
                if (emptyState) emptyState.style.display = 'none';

                const planDateElem = document.getElementById('planner-plan-date');
                if (planDateElem && planObj.createdAt) {
                    planDateElem.textContent = 'Generated: ' + new Date(planObj.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
                }

                const cleanGoal = cleanDietText(planObj.goalAtTimeOfGeneration || 'Maintain');
                const planTitle = planObj.customName || (cleanGoal ? `${cleanGoal} Diet Plan` : 'Current Diet Plan');
                const titleElem = document.getElementById('planner-active-plan-title');
                if (titleElem) titleElem.textContent = planTitle;

                if (elements.btnRenameActiveDietPlan) {
                    if (window.currentRenderedPlanId) {
                        elements.btnRenameActiveDietPlan.classList.remove('hidden');
                    } else {
                        elements.btnRenameActiveDietPlan.classList.add('hidden');
                    }
                }

                if (elements.btnDeleteActiveDietPlan) {
                    if (window.currentRenderedPlanId) {
                        elements.btnDeleteActiveDietPlan.classList.remove('hidden');
                    } else {
                        elements.btnDeleteActiveDietPlan.classList.add('hidden');
                    }
                }

                if (elements.aiPlanSummary) elements.aiPlanSummary.textContent = p.summary || '';
                if (elements.aiPlanCalories) elements.aiPlanCalories.textContent = `${p.dailyCalorieTarget || 0} kcal`;
                if (elements.aiPlanMacros) elements.aiPlanMacros.textContent = `${p.macros?.protein_g || 0}g P | ${p.macros?.carbs_g || 0}g C | ${p.macros?.fats_g || 0}g F`;

                if (elements.aiPlanMeals) {
                    const totalTargetCals = Number(p.dailyCalorieTarget) || (p.meals || []).reduce((acc, cur) => acc + (Number(cur.approxCalories) || 0), 0) || 2000;
                    const totalProtein = Number(p.macros?.protein_g) || 0;
                    const totalCarbs = Number(p.macros?.carbs_g) || 0;
                    const totalFats = Number(p.macros?.fats_g) || 0;

                    elements.aiPlanMeals.innerHTML = (p.meals || []).map(m => {
                        const mealCals = Number(m.approxCalories) || 0;
                        const ratio = totalTargetCals > 0 ? (mealCals / totalTargetCals) : (1 / Math.max(1, (p.meals || []).length));

                        // Use meal-specific macros if provided, otherwise compute proportional macros from daily targets
                        const pG = (m.macros && typeof m.macros.protein_g === 'number' && m.macros.protein_g > 0)
                            ? m.macros.protein_g
                            : Math.round(totalProtein * ratio);
                        const cG = (m.macros && typeof m.macros.carbs_g === 'number' && m.macros.carbs_g > 0)
                            ? m.macros.carbs_g
                            : Math.round(totalCarbs * ratio);
                        const fG = (m.macros && typeof m.macros.fats_g === 'number' && m.macros.fats_g > 0)
                            ? m.macros.fats_g
                            : Math.round(totalFats * ratio);

                        // Extract and normalize food items
                        let itemsArr = [];
                        if (Array.isArray(m.items) && m.items.length > 0) {
                            itemsArr = m.items;
                        } else if (typeof m.items === 'string' && m.items.trim()) {
                            itemsArr = m.items.split(/\n|,/).map(s => s.trim()).filter(Boolean);
                        } else if (m.description) {
                            itemsArr = [m.description];
                        }

                        const itemsHtml = itemsArr.length > 0
                            ? `<ul class="planner-meal-items" style="list-style: none; padding: 0; margin: 0.75rem 0 0 0; display: flex; flex-direction: column; gap: 8px;">
                                ${itemsArr.map(item => `
                                    <li style="display: flex; align-items: flex-start; gap: 10px; font-size: 0.9rem; color: var(--text-color); line-height: 1.45; background: rgba(0, 0, 0, 0.15); padding: 8px 12px; border-radius: 8px; border: 1px solid rgba(255, 255, 255, 0.04);">
                                        <i class="ri-checkbox-circle-fill" style="color: var(--accent-start); font-size: 1rem; margin-top: 1px; flex-shrink: 0;"></i>
                                        <span>${escapeHtml(item)}</span>
                                    </li>
                                `).join('')}
                               </ul>`
                            : `<div style="font-size: 0.85rem; color: var(--text-light); margin-top: 6px;">Balanced whole foods to meet ${mealCals} kcal target.</div>`;

                        return `
                        <div class="planner-meal-card" style="background: rgba(255,255,255,0.04); padding: 14px 16px; border-radius: 12px; border: 1px solid var(--border-color); display: flex; flex-direction: column; gap: 4px;">
                            <div class="planner-meal-header" style="display: flex; justify-content: space-between; align-items: center;">
                                <strong style="color: var(--text-color); font-size: 1.05rem; font-weight: 700;">${escapeHtml(m.name)}</strong>
                                <span class="planner-meal-cals" style="font-size: 0.85rem; background: rgba(var(--accent-start-rgb, 255, 128, 8), 0.15); color: var(--accent-end); padding: 3px 10px; border-radius: 20px; font-weight: 700;">${mealCals} kcal</span>
                            </div>
                            
                            <div class="planner-meal-macros" style="display: flex; gap: 14px; flex-wrap: wrap; font-size: 0.82rem; font-weight: 600; padding: 4px 0;">
                                <span style="color: #38bdf8; display: inline-flex; align-items: center; gap: 4px;"><i class="ri-fire-fill"></i> ${pG}g Protein</span>
                                <span style="color: #fbbf24; display: inline-flex; align-items: center; gap: 4px;"><i class="ri-seedling-fill"></i> ${cG}g Carbs</span>
                                <span style="color: #f472b6; display: inline-flex; align-items: center; gap: 4px;"><i class="ri-drop-fill"></i> ${fG}g Fat</span>
                            </div>

                            ${itemsHtml}
                        </div>`;
                    }).join('');
                }

                if (elements.aiPlanNotes) {
                    elements.aiPlanNotes.innerHTML = (p.notes || []).map(n => `<li>${escapeHtml(n)}</li>`).join('');
                }
                if (elements.aiDietPlanCard) elements.aiDietPlanCard.classList.remove('hidden');
            };

            window.loadPastDietPlans = async () => {
                const user = auth.currentUser;
                if (!user) return;
                try {
                    const q = query(collection(db, `users/${user.uid}/dietPlans`), orderBy("createdAt", "desc"));
                    const snap = await getDocs(q);
                    if (snap.empty) {
                        if (elements.pastPlansList) elements.pastPlansList.innerHTML = `<div style="text-align: center; color: var(--text-light); font-size: 0.9rem;">No past plans found.</div>`;
                        const emptyState = document.getElementById('planner-empty-state');
                        if (emptyState) emptyState.style.display = 'block';
                        if (elements.aiDietPlanCard) elements.aiDietPlanCard.classList.add('hidden');
                        if (elements.btnDeleteActiveDietPlan) elements.btnDeleteActiveDietPlan.classList.add('hidden');
                        if (elements.btnRenameActiveDietPlan) elements.btnRenameActiveDietPlan.classList.add('hidden');
                        const planDateElem = document.getElementById('planner-plan-date');
                        if (planDateElem) planDateElem.textContent = '';
                        const titleElem = document.getElementById('planner-active-plan-title');
                        if (titleElem) titleElem.textContent = 'Current Diet Plan';
                        return;
                    }
                    let html = '';
                    let first = true;
                    snap.forEach(docSnap => {
                        const d = { id: docSnap.id, ...docSnap.data() };
                        if (first && !window._hasActiveDietPlanRendered) {
                            renderActiveDietPlan(d);
                            first = false;
                        }
                        const cleanGoal = cleanDietText(d.goalAtTimeOfGeneration || 'Maintain');
                        const cleanType = cleanDietText(d.dietType || 'Any');
                        const planName = d.customName || (cleanGoal ? `${cleanGoal} Plan` : 'Diet Plan');
                        const dateStr = new Date(d.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
                        const cals = d.planData?.dailyCalorieTarget || 0;
                        const macros = d.planData?.macros;
                        const macrosText = macros ? `${macros.protein_g || 0}g P • ${macros.carbs_g || 0}g C • ${macros.fats_g || 0}g F` : '';
                        const isActive = window.currentRenderedPlanId === docSnap.id;

                        const metaParts = [dateStr, cleanGoal];
                        if (cleanType && cleanType.toLowerCase() !== 'any') metaParts.push(cleanType);

                        html += `
                        <div class="past-plan-item ${isActive ? 'is-active' : ''}" data-plan-id="${docSnap.id}" onclick='window.renderPastPlan(${JSON.stringify(d).replace(/'/g, "&#39;")})'>
                            <div class="past-plan-info">
                                <div class="past-plan-title">${escapeHtml(planName)}</div>
                                <div class="past-plan-sub">
                                    <span>${metaParts.map(p => escapeHtml(p)).join(' • ')}</span>
                                </div>
                                ${macrosText ? `<div class="past-plan-macros">${escapeHtml(macrosText)}</div>` : ''}
                            </div>
                            <div class="past-plan-side">
                                <span class="past-plan-cals">${cals} kcal</span>
                                <div class="past-plan-actions">
                                    <button type="button" class="btn-action-past-plan btn-rename-past-plan" title="Rename this plan" onclick="event.stopPropagation(); window.openRenameDietPlanModal('${docSnap.id}', '${escapeHtml(planName).replace(/'/g, "\\'")}')">
                                        <i class="ri-edit-2-line"></i>
                                    </button>
                                    <button type="button" class="btn-action-past-plan btn-delete-past-plan" title="Delete this plan" onclick="event.stopPropagation(); window.deleteDietPlan('${docSnap.id}')">
                                        <i class="ri-delete-bin-line"></i>
                                    </button>
                                </div>
                            </div>
                        </div>`;
                    });
                    if (elements.pastPlansList) elements.pastPlansList.innerHTML = html;
                } catch (e) {
                    console.error("Failed to load past plans", e);
                }
            };

            window.openRenameDietPlanModal = (planId, currentName) => {
                if (!planId) return;
                window._renamingPlanId = planId;
                const overlay = document.getElementById('rename-diet-plan-overlay');
                const input = document.getElementById('rename-diet-plan-input');
                if (overlay && input) {
                    input.value = currentName || '';
                    overlay.classList.remove('hidden');
                    setTimeout(() => {
                        input.focus();
                        input.select();
                    }, 50);
                }
            };

            window.closeRenameDietPlanModal = () => {
                const overlay = document.getElementById('rename-diet-plan-overlay');
                if (overlay) overlay.classList.add('hidden');
                window._renamingPlanId = null;
            };

            window.saveRenamedDietPlan = async () => {
                const planId = window._renamingPlanId;
                const input = document.getElementById('rename-diet-plan-input');
                if (!planId || !input) return;

                const newName = input.value.trim();
                if (!newName) {
                    showNotification("Please enter a name for the diet plan.", "warning");
                    return;
                }

                const user = auth.currentUser;
                if (!user) {
                    showNotification("Please log in to manage diet plans.", "error");
                    return;
                }

                const btnSave = document.getElementById('btn-rename-plan-save');
                try {
                    if (btnSave) {
                        btnSave.disabled = true;
                        btnSave.textContent = "Saving...";
                    }

                    await setDoc(doc(db, `users/${user.uid}/dietPlans`, planId), { customName: newName }, { merge: true });

                    if (window.currentRenderedPlanId === planId) {
                        const titleElem = document.getElementById('planner-active-plan-title');
                        if (titleElem) titleElem.textContent = newName;
                        if (window.currentRenderedPlan) window.currentRenderedPlan.customName = newName;
                    }

                    window.closeRenameDietPlanModal();
                    showNotification("Diet plan renamed!", "success");
                    await window.loadPastDietPlans();
                } catch (err) {
                    console.error("Error renaming diet plan:", err);
                    showNotification("Failed to rename diet plan.", "error");
                } finally {
                    if (btnSave) {
                        btnSave.disabled = false;
                        btnSave.textContent = "Save";
                    }
                }
            };

            window.deleteDietPlan = async (planId) => {
                if (!planId) return;

                const executeDeletion = async () => {
                    const user = auth.currentUser;
                    if (!user) {
                        showNotification("Please log in to manage diet plans.", "error");
                        return;
                    }
                    try {
                        await deleteDoc(doc(db, `users/${user.uid}/dietPlans`, planId));
                        showNotification("Diet plan deleted successfully.", "info");

                        // If the currently viewed plan was deleted:
                        if (window.currentRenderedPlanId === planId) {
                            window.currentRenderedPlanId = null;
                            window._hasActiveDietPlanRendered = false;

                            if (elements.aiDietPlanCard) elements.aiDietPlanCard.classList.add('hidden');
                            if (elements.btnDeleteActiveDietPlan) elements.btnDeleteActiveDietPlan.classList.add('hidden');
                            if (elements.btnRenameActiveDietPlan) elements.btnRenameActiveDietPlan.classList.add('hidden');
                            const emptyState = document.getElementById('planner-empty-state');
                            if (emptyState) emptyState.style.display = 'block';
                            const planDateElem = document.getElementById('planner-plan-date');
                            if (planDateElem) planDateElem.textContent = '';
                            const titleElem = document.getElementById('planner-active-plan-title');
                            if (titleElem) titleElem.textContent = 'Current Diet Plan';

                            if (userPreferences.latestDietPlanId === planId) {
                                userPreferences.latestDietPlanId = null;
                                userPreferences.lastPlanGenerationTime = null;
                                try {
                                    await setDoc(doc(db, "users", user.uid, "private", "data"), { preferences: userPreferences }, { merge: true });
                                } catch (prefErr) {
                                    console.error("Failed to sync preferences after deleting plan:", prefErr);
                                }
                            }
                        }

                        // Refresh past plans list (will render next plan if active plan was deleted and plans remain)
                        await window.loadPastDietPlans();
                    } catch (err) {
                        console.error("Error deleting diet plan:", err);
                        showNotification("Failed to delete diet plan.", "error");
                    }
                };

                if (typeof window.showConfirmDialog === 'function') {
                    window.showConfirmDialog(
                        "Delete Diet Plan?",
                        "Are you sure you want to delete this diet plan? This action cannot be undone.",
                        executeDeletion
                    );
                } else if (confirm("Are you sure you want to delete this diet plan? This action cannot be undone.")) {
                    await executeDeletion();
                }
            };

            window.renderPastPlan = (d) => {
                renderActiveDietPlan(d);
                document.querySelectorAll('.past-plan-item').forEach(el => {
                    el.classList.toggle('is-active', el.dataset.planId === d.id);
                });
                if (elements.aiDietPlanCard) elements.aiDietPlanCard.scrollIntoView({ behavior: 'smooth' });
            };

            // Custom Select Dropdown Initializer for Diet Prefs
            const initDietCustomSelect = (wrapperId) => {
                const wrapper = document.getElementById(wrapperId);
                if (!wrapper) return;

                const trigger = wrapper.querySelector('.custom-select-trigger');
                const options = wrapper.querySelectorAll('.custom-option');
                const hiddenInput = wrapper.querySelector('input[type="hidden"]');
                const triggerText = trigger.querySelector('span');

                trigger.addEventListener('click', (e) => {
                    document.querySelectorAll('.custom-select-wrapper').forEach(other => {
                        if (other !== wrapper) {
                            other.classList.remove('open');
                            const otherOptions = other.querySelector('.custom-options');
                            if (otherOptions) otherOptions.classList.remove('open');
                        }
                    });

                    wrapper.classList.toggle('open');
                    const menu = wrapper.querySelector('.custom-options');
                    if (menu) menu.classList.toggle('open');
                    e.stopPropagation();
                });

                options.forEach(option => {
                    option.addEventListener('click', () => {
                        const val = option.getAttribute('data-value');
                        const text = option.textContent;

                        hiddenInput.value = val;
                        triggerText.textContent = text;

                        options.forEach(opt => opt.classList.remove('selected'));
                        option.classList.add('selected');

                        wrapper.classList.remove('open');
                        const menu = wrapper.querySelector('.custom-options');
                        if (menu) menu.classList.remove('open');
                    });
                });
            };

            // Initialize all three custom selects
            initDietCustomSelect('diet-pref-goal-wrapper');
            initDietCustomSelect('diet-pref-type-wrapper');
            initDietCustomSelect('diet-pref-strictness-wrapper');

            const showDietPrefModal = () => {
                // Ensure biometric snapshot exists or construct from saved personal data
                if (!window.currentBmiSnapshot) {
                    const pd = (typeof getPersonalData === 'function') ? getPersonalData() : (userPreferences.personalData || {});
                    const h = parseFloat(pd.height || userPreferences.height || 0);
                    const w = parseFloat(pd.weight || userPreferences.weight || 0);
                    const age = parseInt(pd.age || userPreferences.age || 25, 10);
                    const gender = pd.gender || userPreferences.gender || 'Unknown';

                    if (h > 0 && w > 0) {
                        const bmi = (w / ((h / 100) * (h / 100))).toFixed(1);
                        let cat = 'Normal weight';
                        if (bmi < 18.5) cat = 'Underweight';
                        else if (bmi < 25) cat = 'Normal weight';
                        else if (bmi < 30) cat = 'Overweight';
                        else cat = 'Obese';

                        window.currentBmiSnapshot = {
                            bmi: bmi,
                            category: cat,
                            height: h,
                            weight: w,
                            age: age,
                            sex: gender
                        };
                    } else {
                        return showNotification("Please enter your height and weight in Settings or Tools first.", "info");
                    }
                }

                const lastGen = userPreferences.lastPlanGenerationTime;
                if (lastGen) {
                    const now = Date.now();
                    const hoursDiff = (now - lastGen) / (1000 * 60 * 60);
                    if (hoursDiff < 24) {
                        const hoursLeft = Math.ceil(24 - hoursDiff);
                        return showNotification(`Wait ${hoursLeft}h to generate another plan.`, "error");
                    }
                }

                if (userPreferences.goalType) {
                    if (userPreferences.goalType.includes('Cut')) elements.dietPrefGoal.value = 'Cut (Lose Weight)';
                    else if (userPreferences.goalType.includes('Bulk')) elements.dietPrefGoal.value = 'Bulk (Gain Weight)';
                    else elements.dietPrefGoal.value = 'Maintain';
                }

                // Sync custom select trigger text and selection classes
                const goalVal = elements.dietPrefGoal.value;
                const wrapper = document.getElementById('diet-pref-goal-wrapper');
                if (wrapper) {
                    const triggerText = wrapper.querySelector('.custom-select-trigger span');
                    if (triggerText) triggerText.textContent = goalVal;
                    wrapper.querySelectorAll('.custom-option').forEach(opt => {
                        if (opt.getAttribute('data-value') === goalVal) {
                            opt.classList.add('selected');
                        } else {
                            opt.classList.remove('selected');
                        }
                    });
                }

                if (typeof window.syncPlannerBiometrics === 'function') window.syncPlannerBiometrics();
                elements.dietPrefsOverlay.classList.remove('hidden');
            };

            if (elements.btnGenerateDietPlan) {
                elements.btnGenerateDietPlan.addEventListener('click', showDietPrefModal);
            }
            if (elements.btnGenerateDietPlanBf) {
                elements.btnGenerateDietPlanBf.addEventListener('click', showDietPrefModal);
            }
            if (elements.btnGenerateDietPlanMain) {
                elements.btnGenerateDietPlanMain.addEventListener('click', showDietPrefModal);
            }
            if (elements.btnEditPlannerPrefs) {
                elements.btnEditPlannerPrefs.addEventListener('click', showDietPrefModal);
            }
            if (elements.btnToolsGotoDietPlanner) {
                elements.btnToolsGotoDietPlanner.addEventListener('click', () => {
                    const dietBtn = document.querySelector('#global-mode-toggle .toggle-btn[data-mode="diet"]');
                    if (dietBtn) dietBtn.click();
                    const coachNav = document.querySelector('.nav-item[data-target="view-diet-ai-coach"]');
                    if (coachNav) coachNav.click();
                    const plannerToggle = document.querySelector('.diet-coach-toggle-btn[data-coach-view="planner"]');
                    if (plannerToggle) plannerToggle.click();
                });
            }

            if (elements.btnCancelDietPlan) {
                elements.btnCancelDietPlan.addEventListener('click', () => {
                    elements.dietPrefsOverlay.classList.add('hidden');
                });
            }

            if (elements.btnConfirmDietPlan) {
                elements.btnConfirmDietPlan.addEventListener('click', async () => {
                    const user = auth.currentUser;
                    if (!user) return showNotification("Please sign in first.", "error");

                    elements.dietPrefsOverlay.classList.add('hidden');
                    const ogText = elements.btnGenerateDietPlan ? elements.btnGenerateDietPlan.innerHTML : '';
                    if (elements.btnGenerateDietPlan) {
                        elements.btnGenerateDietPlan.innerHTML = '<span class="diet-plan-loader"><i class="ri-fork-line loader-fork"></i><i class="ri-knife-line loader-knife"></i></span> Generating...';
                        elements.btnGenerateDietPlan.disabled = true;
                    }
                    const ogTextBf = elements.btnGenerateDietPlanBf ? elements.btnGenerateDietPlanBf.innerHTML : '';
                    if (elements.btnGenerateDietPlanBf) {
                        elements.btnGenerateDietPlanBf.innerHTML = '<span class="diet-plan-loader"><i class="ri-fork-line loader-fork"></i><i class="ri-knife-line loader-knife"></i></span> Generating...';
                        elements.btnGenerateDietPlanBf.disabled = true;
                    }
                    const ogTextMain = elements.btnGenerateDietPlanMain ? elements.btnGenerateDietPlanMain.innerHTML : '';
                    if (elements.btnGenerateDietPlanMain) {
                        elements.btnGenerateDietPlanMain.innerHTML = '<span class="diet-plan-loader"><i class="ri-fork-line loader-fork"></i><i class="ri-knife-line loader-knife"></i></span> Generating...';
                        elements.btnGenerateDietPlanMain.disabled = true;
                    }

                    try {
                        let parsedData = null;
                        const specialReq = elements.dietPrefSpecial ? elements.dietPrefSpecial.value.trim() : "";
                        for (let i = 0; i < 2; i++) {
                            const res = await fetch('/api/generate-diet-plan', {
                                method: 'POST',
                                headers: await getAuthHeaders(),
                                body: JSON.stringify({
                                    uid: user.uid,
                                    ...window.currentBmiSnapshot,
                                    goal: elements.dietPrefGoal.value,
                                    dietType: elements.dietPrefType.value,
                                    strictness: elements.dietPrefStrictness.value,
                                    specialRequirements: specialReq
                                })
                            });
                            if (!res.ok) {
                                if (res.status === 429) {
                                    const errData = await res.json().catch(() => ({}));
                                    throw new Error(errData.error || 'You have reached the rate limit try again after 10 minutes');
                                }
                                throw new Error('API failed');
                            }
                            const data = await res.json();
                            if (data.success && data.planData) {
                                parsedData = data.planData;
                                break;
                            }
                        }

                        if (!parsedData) throw new Error('Failed to generate plan.');

                        const cleanGoal = cleanDietText(elements.dietPrefGoal.value) || 'Maintain';
                        const cleanType = cleanDietText(elements.dietPrefType.value) || 'Any';
                        const newPlanObj = {
                            createdAt: Date.now(),
                            bmiSnapshot: window.currentBmiSnapshot,
                            goalAtTimeOfGeneration: cleanGoal,
                            dietType: cleanType,
                            customName: `${cleanGoal} Plan`,
                            strictness: elements.dietPrefStrictness.value,
                            specialRequirements: specialReq,
                            planData: parsedData
                        };

                        const docRef = await addDoc(collection(db, `users/${user.uid}/dietPlans`), newPlanObj);

                        userPreferences.lastPlanGenerationTime = Date.now();
                        userPreferences.latestDietPlanId = docRef.id;
                        await setDoc(doc(db, "users", user.uid, "private", "data"), { preferences: userPreferences }, { merge: true });

                        newPlanObj.id = docRef.id;
                        renderActiveDietPlan(newPlanObj);
                        showNotification("Diet Plan Generated!", "success");
                        window.loadPastDietPlans();
                        if (typeof window.syncPlannerBiometrics === 'function') window.syncPlannerBiometrics();
                    } catch (err) {
                        console.error(err);
                        showNotification("Failed to generate plan. Try again.", "error");
                    } finally {
                        if (elements.btnGenerateDietPlan) {
                            elements.btnGenerateDietPlan.innerHTML = ogText;
                            elements.btnGenerateDietPlan.disabled = false;
                        }
                        if (elements.btnGenerateDietPlanBf) {
                            elements.btnGenerateDietPlanBf.innerHTML = ogTextBf;
                            elements.btnGenerateDietPlanBf.disabled = false;
                        }
                        if (elements.btnGenerateDietPlanMain) {
                            elements.btnGenerateDietPlanMain.innerHTML = ogTextMain;
                            elements.btnGenerateDietPlanMain.disabled = false;
                        }
                    }
                });
            }

            if (elements.btnCloseDietPlan) {
                elements.btnCloseDietPlan.addEventListener('click', () => {
                    elements.aiDietPlanCard.classList.add('hidden');
                });
            }

            if (elements.btnDeleteActiveDietPlan) {
                elements.btnDeleteActiveDietPlan.addEventListener('click', () => {
                    if (window.currentRenderedPlanId) {
                        window.deleteDietPlan(window.currentRenderedPlanId);
                    }
                });
            }

            if (elements.btnRenameActiveDietPlan) {
                elements.btnRenameActiveDietPlan.addEventListener('click', () => {
                    if (window.currentRenderedPlanId) {
                        const currentTitle = document.getElementById('planner-active-plan-title')?.textContent || '';
                        window.openRenameDietPlanModal(window.currentRenderedPlanId, currentTitle);
                    }
                });
            }

            if (elements.btnRenamePlanCancel) {
                elements.btnRenamePlanCancel.addEventListener('click', window.closeRenameDietPlanModal);
            }

            if (elements.btnRenamePlanSave) {
                elements.btnRenamePlanSave.addEventListener('click', window.saveRenamedDietPlan);
            }

            if (elements.renameDietPlanOverlay) {
                elements.renameDietPlanOverlay.addEventListener('click', (e) => {
                    if (e.target === elements.renameDietPlanOverlay) window.closeRenameDietPlanModal();
                });
            }

            if (elements.renameDietPlanInput) {
                elements.renameDietPlanInput.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        window.saveRenamedDietPlan();
                    } else if (e.key === 'Escape') {
                        window.closeRenameDietPlanModal();
                    }
                });
            }

            if (elements.pastPlansHeader) {
                elements.pastPlansHeader.addEventListener('click', () => {
                    elements.pastPlansContent.classList.toggle('hidden');
                    const isHidden = elements.pastPlansContent.classList.contains('hidden');
                    elements.pastPlansToggleIcon.style.transform = isHidden ? 'rotate(0deg)' : 'rotate(180deg)';
                });
            }
        }

        // Body Fat Listener & Real-time Auto-Calculation
        if (elements.bfGender) {
            elements.bfGender.addEventListener('change', (e) => {
                if (e.target.value === 'female') elements.bfFemaleInputs.classList.remove('hidden');
                else elements.bfFemaleInputs.classList.add('hidden');
                autoCalculateBodyFat(false);
            });
        }

        // Body Fat Unit Toggle Buttons
        const bfCmBtn = document.getElementById('bf-unit-cm-btn');
        const bfFtBtn = document.getElementById('bf-unit-ft-btn');
        if (bfCmBtn) bfCmBtn.addEventListener('click', () => setBfHeightUnit('cm'));
        if (bfFtBtn) bfFtBtn.addEventListener('click', () => setBfHeightUnit('ft'));

        // Real-time live inputs for Body Fat
        [elements.bfHeight, elements.bfHeightFt, elements.bfHeightIn, elements.bfWaist, elements.bfNeck, elements.bfHip].forEach(inp => {
            if (inp) inp.addEventListener('input', () => autoCalculateBodyFat(false));
        });

        if (elements.btnCalculateBF) {
            elements.btnCalculateBF.addEventListener('click', () => {
                autoCalculateBodyFat(true);
            });
        }

        // Body Fat Info Modal Listeners
        if (elements.btnBfInfo) {
            elements.btnBfInfo.addEventListener('click', () => {
                elements.modalBfInfo.classList.remove('hidden');
            });
        }

        if (elements.closeBfInfo) {
            elements.closeBfInfo.addEventListener('click', () => {
                elements.modalBfInfo.classList.add('hidden');
            });
        }

        if (elements.btnCloseBfInfoModal) {
            elements.btnCloseBfInfoModal.addEventListener('click', () => {
                elements.modalBfInfo.classList.add('hidden');
            });
        }

        // Close on outside click
        window.addEventListener('click', (e) => {
            if (e.target === elements.modalBfInfo) {
                elements.modalBfInfo.classList.add('hidden');
            }
            if (elements.modalLeagueInfo && e.target === elements.modalLeagueInfo) {
                elements.modalLeagueInfo.classList.add('hidden');
            }
        });

        // Strength League Info Modal Listeners
        if (elements.btnLeagueInfo) {
            elements.btnLeagueInfo.addEventListener('click', () => {
                if (elements.modalLeagueInfo) elements.modalLeagueInfo.classList.remove('hidden');
            });
        }
        if (elements.closeLeagueInfo) {
            elements.closeLeagueInfo.addEventListener('click', () => {
                if (elements.modalLeagueInfo) elements.modalLeagueInfo.classList.add('hidden');
            });
        }
        if (elements.btnCloseLeagueInfoModal) {
            elements.btnCloseLeagueInfoModal.addEventListener('click', () => {
                if (elements.modalLeagueInfo) elements.modalLeagueInfo.classList.add('hidden');
            });
        }
        elements.historyList.addEventListener('click', async (e) => {
            const deleteBtn = e.target.closest('.delete-item-btn');
            if (deleteBtn) {
                const tempId = deleteBtn.dataset.id;
                window.showConfirmDialog("Delete Workout?", "Are you sure you want to delete this workout?", async () => {
                    if (await deleteWorkoutFromServer(tempId)) {
                        data = data.filter(i => i.id !== tempId);
                        updateAllUI();
                        showNotification("Deleted.");
                    }
                });
            }
        });
        elements.bwForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const w = parseFloat(elements.bwInput.value);
            if (w) {
                const btn = elements.bwForm.querySelector('button[type="submit"]');
                const origTxt = btn.innerHTML;
                btn.innerHTML = '<i class="ri-scales-3-fill" style="display:inline-block; animation: icon-weigh 0.6s ease-in-out;"></i> Logged!';
                btn.disabled = true;
                if (navigator.vibrate) navigator.vibrate(50);

                const id = await addBodyWeightToServer({ weight: w, date: elements.bwDate.value });
                bwData.push({ id, weight: w, date: elements.bwDate.value });
                bwData.sort((a, b) => new Date(a.date) - new Date(b.date));
                updateAllUI();
                showNotification("Logged.");

                if (navigator.vibrate) navigator.vibrate([100, 50, 100]);

                setTimeout(() => {
                    btn.innerHTML = origTxt;
                    btn.disabled = false;
                }, 1200);
            }
        });

        // Exercise data export (workouts)
        elements.exportBtn.addEventListener('click', () => {
            if (!data.length) return showNotification("No data to export.", "error");
            const { jsPDF } = window.jspdf;
            const doc = new jsPDF();
            const accent = [247, 121, 125];

            // ── Header ──
            doc.setFillColor(...accent);
            doc.rect(0, 0, 210, 28, 'F');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(18); doc.setTextColor(255, 255, 255);
            doc.text('FitTrack Workout Report', 14, 12);
            doc.setFontSize(9); doc.setFont('helvetica', 'normal');
            doc.text(`Generated: ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`, 14, 21);

            let y = 38;

            // ── Quick Stats ──
            doc.setFontSize(11); doc.setFont('helvetica', 'bold'); doc.setTextColor(72, 75, 106);
            doc.text('Summary', 14, y); y += 6;
            doc.setFontSize(9); doc.setFont('helvetica', 'normal'); doc.setTextColor(100, 100, 120);
            const totalVol = data.reduce((s, w) => s + ((w.weight || 0) * (w.sets || 1) * (w.reps || 1)), 0);
            doc.text(`Total Workouts: ${data.length}`, 14, y);
            doc.text(`Total Volume: ${totalVol >= 1000 ? (totalVol / 1000).toFixed(1) + 't' : Math.round(totalVol) + ' kg'}`, 90, y);
            y += 10;

            // ── Workout History Table ──
            doc.setFontSize(11); doc.setFont('helvetica', 'bold'); doc.setTextColor(72, 75, 106);
            doc.text('Workout History', 14, y); y += 4;
            doc.autoTable({
                startY: y,
                head: [['Date', 'Exercise', 'Reps', 'Sets', 'Weight']],
                body: [...data].reverse().map(w => [
                    w.date ? new Date(w.date).toLocaleDateString('en-GB') : '--',
                    w.exercise || '--',
                    w.reps || '--',
                    w.sets || '--',
                    w.weight && !isBodyweightWorkout(w) ? `${w.weight} kg` : (isBodyweightWorkout(w) ? 'BW' : '--')
                ]),
                headStyles: { fillColor: accent, textColor: 255, fontStyle: 'bold' },
                alternateRowStyles: { fillColor: [250, 248, 255] },
                styles: { fontSize: 8, cellPadding: 3 },
                margin: { left: 14, right: 14 },
            });

            // ── PR List ──
            y = doc.lastAutoTable.finalY + 10;
            if (Object.keys(prMap).length > 0) {
                doc.setFontSize(11); doc.setFont('helvetica', 'bold'); doc.setTextColor(72, 75, 106);
                doc.text('Personal Records', 14, y); y += 4;
                doc.autoTable({
                    startY: y,
                    head: [['Exercise', 'Best Weight']],
                    body: Object.entries(prMap).sort(([a], [b]) => a.localeCompare(b)).map(([ex, wt]) => [ex, `${wt} kg`]),
                    headStyles: { fillColor: accent, textColor: 255, fontStyle: 'bold' },
                    alternateRowStyles: { fillColor: [250, 248, 255] },
                    styles: { fontSize: 8, cellPadding: 3 },
                    margin: { left: 14, right: 14 },
                });
            }

            doc.save('fittrack-report.pdf');
            showNotification('PDF exported! 📄');
        });

        // Diet data export (meals + water, last 7 days)
        if (elements.dietExportBtn) {
            elements.dietExportBtn.addEventListener('click', async () => {
                const user = auth.currentUser;
                if (!user) return showNotification("Please sign in to export diet data.", "error");

                const weekly = await dietService.getWeeklyDietData(db, user.uid);
                if (!weekly.success || !weekly.data || weekly.data.length === 0) {
                    return showNotification("No diet data to export.", "error");
                }

                const hasAnyData = weekly.data.some(d =>
                    (d.calories || 0) > 0 ||
                    (d.protein || 0) > 0 ||
                    (d.carbs || 0) > 0 ||
                    (d.fat || 0) > 0 ||
                    (d.waterMl || 0) > 0
                );
                if (!hasAnyData) return showNotification("No diet data to export.", "error");

                const { jsPDF } = window.jspdf;
                const doc = new jsPDF();
                const accent = [94, 234, 212]; // teal for diet

                // Header
                doc.setFillColor(...accent);
                doc.rect(0, 0, 210, 28, 'F');
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(18);
                doc.setTextColor(255, 255, 255);
                doc.text('FitTrack Diet Report', 14, 12);
                doc.setFontSize(9);
                doc.setFont('helvetica', 'normal');
                doc.text(`Generated: ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`, 14, 21);

                let yDiet = 38;

                // Summary
                doc.setFontSize(11);
                doc.setFont('helvetica', 'bold');
                doc.setTextColor(72, 75, 106);
                doc.text('Weekly Summary', 14, yDiet);
                yDiet += 6;

                const totalCals = weekly.data.reduce((s, d) => s + (d.calories || 0), 0);
                const totalProtein = weekly.data.reduce((s, d) => s + (d.protein || 0), 0);
                const totalCarbs = weekly.data.reduce((s, d) => s + (d.carbs || 0), 0);
                const totalFat = weekly.data.reduce((s, d) => s + (d.fat || 0), 0);
                const totalWater = weekly.data.reduce((s, d) => s + (d.waterMl || 0), 0);

                doc.setFontSize(9);
                doc.setFont('helvetica', 'normal');
                doc.setTextColor(100, 100, 120);
                doc.text(`Total Calories: ${Math.round(totalCals)} kcal`, 14, yDiet);
                doc.text(`Total Protein: ${Math.round(totalProtein)} g`, 14, yDiet + 5);
                doc.text(`Total Carbs: ${Math.round(totalCarbs)} g`, 14, yDiet + 10);
                doc.text(`Total Fat: ${Math.round(totalFat)} g`, 14, yDiet + 15);
                doc.text(`Total Water: ${Math.round(totalWater)} ml`, 14, yDiet + 20);
                yDiet += 30;

                // Daily table
                doc.setFontSize(11);
                doc.setFont('helvetica', 'bold');
                doc.setTextColor(72, 75, 106);
                doc.text('Daily Breakdown (Last 7 Days)', 14, yDiet);
                yDiet += 8;

                doc.setFontSize(8);
                doc.setFont('helvetica', 'bold');
                doc.text('Date', 14, yDiet);
                doc.text('Calories', 40, yDiet);
                doc.text('Protein (g)', 70, yDiet);
                doc.text('Carbs (g)', 100, yDiet);
                doc.text('Fat (g)', 130, yDiet);
                doc.text('Water (ml)', 160, yDiet);
                yDiet += 4;

                doc.setFont('helvetica', 'normal');
                weekly.data.forEach(day => {
                    if (yDiet > 280) {
                        doc.addPage();
                        yDiet = 20;
                    }
                    doc.text(day.date, 14, yDiet);
                    doc.text(String(Math.round(day.calories || 0)), 40, yDiet);
                    doc.text(String(Math.round(day.protein || 0)), 70, yDiet);
                    doc.text(String(Math.round(day.carbs || 0)), 100, yDiet);
                    doc.text(String(Math.round(day.fat || 0)), 130, yDiet);
                    doc.text(String(Math.round(day.waterMl || 0)), 160, yDiet);
                    yDiet += 5;
                });

                doc.save('fittrack-diet-report.pdf');
                showNotification("Diet PDF exported.");
            });
        }
        elements.importInput.addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = async (ev) => { try { const i = JSON.parse(ev.target.result); if (i.workouts) for (const w of i.workouts) await addWorkoutToServer(w); if (i.bodyweight) for (const b of i.bodyweight) await addBodyWeightToServer(b); await loadDataFromServer(); updateAllUI(); showNotification("Imported!"); } catch (err) { showNotification("Import failed", "error"); } }; r.readAsText(f); });
        elements.importBtn.addEventListener('click', () => elements.importInput.click());
        elements.clearBtn.addEventListener('click', async () => {
            window.showConfirmDialog("Clear All Data?", "This will permanently delete all your workouts and body weight data.", async () => {
                await clearAllDataOnServer();
                data = [];
                bwData = [];
                updateAllUI();
            });
        });

        // ==========================================
        // DIET: QUANTITY TYPE & INTERACTIVE STEPPER
        // ==========================================
        const updateDietQtyUI = (type) => {
            const isLiquid = type === 'liquid';
            if (elements.dietQtyUnit) {
                elements.dietQtyUnit.textContent = isLiquid ? 'ml' : 'srv';
            }
            if (elements.dietQuantity) {
                elements.dietQuantity.min = isLiquid ? '0' : '0.25';
                elements.dietQuantity.step = isLiquid ? '50' : '1';
                elements.dietQuantity.placeholder = isLiquid ? '250' : '1';
            }
        };

        // Initialize portion unit on setup
        updateDietQtyUI(elements.dietQuantityType?.value || 'quantitative');

        if (elements.dietQuantityType) {
            elements.dietQuantityType.addEventListener('change', () => {
                const type = elements.dietQuantityType.value;
                const isLiquid = type === 'liquid';
                const curVal = parseFloat(elements.dietQuantity?.value);

                if (isLiquid) {
                    // Switched to liquid: default to 250ml if empty or small quantity
                    if (isNaN(curVal) || curVal <= 10) {
                        if (elements.dietQuantity) elements.dietQuantity.value = '250';
                    }
                } else {
                    // Switched to quantitative: default to 1 if large liquid quantity
                    if (isNaN(curVal) || curVal >= 50) {
                        if (elements.dietQuantity) elements.dietQuantity.value = '1';
                    }
                }
                updateDietQtyUI(type);
            });
        }

        if (elements.btnQtyUp) {
            elements.btnQtyUp.addEventListener('click', () => {
                const type = elements.dietQuantityType?.value || 'quantitative';
                let cur = parseFloat(elements.dietQuantity?.value);
                if (type === 'liquid') {
                    if (isNaN(cur) || cur < 0) cur = 0;
                    cur += 50;
                } else {
                    if (isNaN(cur) || cur < 0) cur = 0;
                    cur = Math.floor(cur) + 1;
                }
                if (elements.dietQuantity) elements.dietQuantity.value = cur;
            });
        }

        if (elements.btnQtyDown) {
            elements.btnQtyDown.addEventListener('click', () => {
                const type = elements.dietQuantityType?.value || 'quantitative';
                let cur = parseFloat(elements.dietQuantity?.value);
                if (type === 'liquid') {
                    if (isNaN(cur)) cur = 250;
                    cur = Math.max(0, cur - 50);
                } else {
                    if (isNaN(cur)) cur = 1;
                    cur = Math.max(1, Math.round(cur - 1));
                }
                if (elements.dietQuantity) elements.dietQuantity.value = cur;
            });
        }

        // ==========================================
        // DIET: LOG MEAL SUBMIT
        // ==========================================
        if (elements.dietForm) {
            elements.dietForm.addEventListener('reset', () => {
                setTimeout(() => {
                    if (elements.dietQuantityType) {
                        elements.dietQuantityType.value = 'quantitative';
                        if (typeof applyCustomDropdown === 'function') {
                            applyCustomDropdown(elements.dietQuantityType);
                        }
                    }
                    if (elements.dietQuantity) elements.dietQuantity.value = '1';
                    updateDietQtyUI('quantitative');
                }, 0);
            });

            elements.dietForm.addEventListener('submit', async (e) => {
                e.preventDefault();

                const user = auth.currentUser;
                if (!user) {
                    return showNotification("Please log in to log a meal.", "error");
                }

                const rawFoodName = elements.dietFoodName.value.trim();
                const qtyType = elements.dietQuantityType?.value || 'quantitative';
                const rawQty = (elements.dietQuantity?.value || '').trim();
                const qtyNum = parseFloat(rawQty);

                let qtyDisplay = '';
                if (qtyType === 'liquid') {
                    const finalNum = !isNaN(qtyNum) && qtyNum >= 0 ? qtyNum : 250;
                    qtyDisplay = `${finalNum}ml`;
                } else {
                    const finalNum = !isNaN(qtyNum) && qtyNum > 0 ? qtyNum : 1;
                    qtyDisplay = finalNum === 1 ? '1 serving' : `${finalNum} servings`;
                }

                let finalFoodName = rawFoodName;
                if (qtyType === 'liquid') {
                    if (!rawFoodName.toLowerCase().includes('ml')) {
                        finalFoodName = `${rawFoodName} (${qtyDisplay})`;
                    }
                } else {
                    const num = !isNaN(qtyNum) && qtyNum > 0 ? qtyNum : 1;
                    if (num !== 1 && !rawFoodName.toLowerCase().includes(`(${num}x)`) && !rawFoodName.toLowerCase().includes(`(${num})`)) {
                        finalFoodName = `${rawFoodName} (${num}x)`;
                    }
                }

                const mealData = {
                    mealType: elements.dietMealType.value,
                    foodName: finalFoodName,
                    quantity: qtyDisplay,
                    quantityType: qtyType,
                    calories: parseFloat(elements.dietCalories.value) || 0,
                    protein: parseFloat(elements.dietProtein.value) || 0,
                    carbs: parseFloat(elements.dietCarbs.value) || 0,
                    fat: parseFloat(elements.dietFat.value) || 0
                };

                const originalBtnText = elements.btnSubmitMeal.innerHTML;
                elements.btnSubmitMeal.innerHTML = '<i class="ri-loader-4-line ri-spin"></i> Logging...';
                elements.btnSubmitMeal.disabled = true;

                try {
                    const today = getLocalDateString();
                    const result = await dietService.addMeal(db, user.uid, today, mealData);

                    if (result.success) {
                        if (gamificationModule) gamificationModule.logDailyDiet(today);
                        showNotification(`Logged ${mealData.calories} kcal for ${mealData.mealType}! 🍎`);
                        elements.dietForm.reset();
                        elements.dietMealType.value = "Breakfast"; // Reset selected opt
                        if (typeof applyCustomDropdown === 'function') applyCustomDropdown(elements.dietMealType);
                        // Re-arm realtime listeners so Dashboard & History reflect the new meal instantly
                        if (window.updateDietDashboard) window.updateDietDashboard();
                        if (window.updateDietHistory) window.updateDietHistory(today);
                        if (window.clearWeeklyDietCache) window.clearWeeklyDietCache();
                        checkDietGamificationAsync();
                    } else {
                        throw new Error(result.error);
                    }
                } catch (err) {
                    console.error("Meal Log Error:", err);
                    showNotification("Failed to log meal.", "error");
                } finally {
                    elements.btnSubmitMeal.innerHTML = originalBtnText;
                    elements.btnSubmitMeal.disabled = false;
                }
            });
        }

        // ==========================================
        // DIET: RECIPES & QUICK LOG
        // ==========================================
        const btnCreateRecipeModal = document.getElementById('btn-create-recipe-modal');
        const recipeModalOverlay = document.getElementById('recipe-modal-overlay');
        const btnCancelRecipe = document.getElementById('btn-cancel-recipe');
        const recipeCreateForm = document.getElementById('recipe-create-form');
        const recipeMealType = document.getElementById('recipe-meal-type');
        const recipesListGrid = document.getElementById('recipes-list-grid');

        // Style the custom select for recipes
        const recipeWeightUnit = document.getElementById('recipe-weight-unit');
        if (recipeMealType && typeof applyCustomDropdown === 'function') {
            applyCustomDropdown(recipeMealType);
        }
        if (recipeWeightUnit && typeof applyCustomDropdown === 'function') {
            applyCustomDropdown(recipeWeightUnit);
        }

        let editingRecipeId = null;

        const formatServingBadge = (weight, unit) => {
            if (!weight) return '';
            const u = (unit || 'g').trim();
            if (['g', 'kg', 'oz', 'ml'].includes(u)) {
                return `(${weight}${u})`;
            }
            const needsPlural = Number(weight) > 1 && ['piece', 'serving', 'cup'].includes(u);
            return `(${weight} ${u}${needsPlural ? 's' : ''})`;
        };

        const showRecipeModal = () => {
            if (recipeModalOverlay) {
                recipeModalOverlay.classList.remove('hidden');
            }
        };

        const showCreateRecipeModal = () => {
            editingRecipeId = null;
            const modalTitle = document.getElementById('recipe-modal-title');
            const modalDesc = document.getElementById('recipe-modal-desc');
            const submitBtnText = document.getElementById('btn-submit-recipe-text');
            const submitBtnIcon = document.getElementById('btn-submit-recipe-icon');

            if (modalTitle) modalTitle.innerHTML = '<i class="ri-restaurant-line" style="color: var(--accent-end);"></i> Create Custom Recipe';
            if (modalDesc) modalDesc.textContent = 'Save a recipe to log it with a single click.';
            if (submitBtnText) submitBtnText.textContent = 'Save Recipe';
            if (submitBtnIcon) submitBtnIcon.className = 'ri-save-line';

            if (recipeCreateForm) recipeCreateForm.reset();
            const weightInput = document.getElementById('recipe-weight-input');
            if (weightInput) weightInput.value = '';
            const weightUnit = document.getElementById('recipe-weight-unit');
            if (weightUnit) {
                weightUnit.value = 'g';
                if (typeof applyCustomDropdown === 'function') {
                    applyCustomDropdown(weightUnit);
                }
            }
            if (recipeMealType && typeof applyCustomDropdown === 'function') {
                recipeMealType.value = "Snack";
                applyCustomDropdown(recipeMealType);
            }

            showRecipeModal();
        };

        const openEditRecipeModal = (recipe) => {
            editingRecipeId = recipe.id;
            const modalTitle = document.getElementById('recipe-modal-title');
            const modalDesc = document.getElementById('recipe-modal-desc');
            const submitBtnText = document.getElementById('btn-submit-recipe-text');
            const submitBtnIcon = document.getElementById('btn-submit-recipe-icon');

            if (modalTitle) modalTitle.innerHTML = '<i class="ri-edit-line" style="color: var(--accent-end);"></i> Edit Recipe';
            if (modalDesc) modalDesc.textContent = 'Update your recipe ingredients or nutritional values.';
            if (submitBtnText) submitBtnText.textContent = 'Update Recipe';
            if (submitBtnIcon) submitBtnIcon.className = 'ri-check-line';

            // Populate form fields
            const nameInput = document.getElementById('recipe-name-input');
            const weightInput = document.getElementById('recipe-weight-input');
            const calInput = document.getElementById('recipe-calories-input');
            const protInput = document.getElementById('recipe-protein-input');
            const carbInput = document.getElementById('recipe-carbs-input');
            const fatInput = document.getElementById('recipe-fat-input');

            if (nameInput) nameInput.value = recipe.recipeName || '';
            if (weightInput) weightInput.value = recipe.weight || '';
            if (calInput) calInput.value = recipe.calories ?? '';
            if (protInput) protInput.value = recipe.protein ?? '';
            if (carbInput) carbInput.value = recipe.carbs ?? '';
            if (fatInput) fatInput.value = recipe.fat ?? '';

            if (recipeMealType) {
                recipeMealType.value = recipe.mealType || 'Snack';
                if (typeof applyCustomDropdown === 'function') {
                    applyCustomDropdown(recipeMealType);
                }
            }
            const weightUnit = document.getElementById('recipe-weight-unit');
            if (weightUnit) {
                weightUnit.value = recipe.weightUnit || 'g';
                if (typeof applyCustomDropdown === 'function') {
                    applyCustomDropdown(weightUnit);
                }
            }

            showRecipeModal();
        };

        const hideRecipeModal = () => {
            editingRecipeId = null;
            if (recipeModalOverlay) {
                recipeModalOverlay.classList.add('hidden');
                if (recipeCreateForm) recipeCreateForm.reset();
                const weightInput = document.getElementById('recipe-weight-input');
                if (weightInput) weightInput.value = '';
                const weightUnit = document.getElementById('recipe-weight-unit');
                if (weightUnit) {
                    weightUnit.value = 'g';
                    if (typeof applyCustomDropdown === 'function') {
                        applyCustomDropdown(weightUnit);
                    }
                }
                if (recipeMealType && typeof applyCustomDropdown === 'function') {
                    recipeMealType.value = "Snack";
                    applyCustomDropdown(recipeMealType);
                }
                const modalTitle = document.getElementById('recipe-modal-title');
                const modalDesc = document.getElementById('recipe-modal-desc');
                const submitBtnText = document.getElementById('btn-submit-recipe-text');
                const submitBtnIcon = document.getElementById('btn-submit-recipe-icon');

                if (modalTitle) modalTitle.innerHTML = '<i class="ri-restaurant-line" style="color: var(--accent-end);"></i> Create Custom Recipe';
                if (modalDesc) modalDesc.textContent = 'Save a recipe to log it with a single click.';
                if (submitBtnText) submitBtnText.textContent = 'Save Recipe';
                if (submitBtnIcon) submitBtnIcon.className = 'ri-save-line';
            }
        };

        if (btnCreateRecipeModal) {
            btnCreateRecipeModal.addEventListener('click', showCreateRecipeModal);
        }
        if (btnCancelRecipe) {
            btnCancelRecipe.addEventListener('click', hideRecipeModal);
        }

        let cachedRecipes = null;

        const renderRecipeCards = (recipes) => {
            if (recipes && recipes.length > 0) {
                recipesListGrid.innerHTML = '';
                recipes.forEach(recipe => {
                    const card = document.createElement('div');
                    card.className = 'recipe-card';
                    const servingBadge = formatServingBadge(recipe.weight, recipe.weightUnit);
                    card.innerHTML = `
                        <div class="recipe-card-header">
                            <h4 class="recipe-name">${recipe.recipeName}${servingBadge ? ` <span style="font-size: 0.8rem; color: var(--text-light); font-weight: normal;">${servingBadge}</span>` : ''}</h4>
                            <span class="recipe-type" data-type="${recipe.mealType}">${recipe.mealType}</span>
                        </div>
                        <div class="recipe-macros">
                            <div class="recipe-macro-item">
                                <span class="recipe-macro-val" style="color: #0ea5e9;">${recipe.calories}</span>
                                <span class="recipe-macro-lbl">kcal</span>
                            </div>
                            <div class="recipe-macro-item">
                                <span class="recipe-macro-val" style="color: #3b82f6;">${recipe.protein}g</span>
                                <span class="recipe-macro-lbl">Protein</span>
                            </div>
                            <div class="recipe-macro-item">
                                <span class="recipe-macro-val" style="color: #8b5cf6;">${recipe.carbs}g</span>
                                <span class="recipe-macro-lbl">Carbs</span>
                            </div>
                            <div class="recipe-macro-item">
                                <span class="recipe-macro-val" style="color: #ec4899;">${recipe.fat}g</span>
                                <span class="recipe-macro-lbl">Fat</span>
                            </div>
                        </div>
                        <div class="recipe-actions">
                            <button class="btn-primary btn-recipe-log" data-id="${recipe.id}">
                                <i class="ri-add-circle-line"></i> Quick Log
                            </button>
                            <button class="btn-recipe-edit" data-id="${recipe.id}" title="Edit Recipe">
                                <i class="ri-edit-line"></i>
                            </button>
                            <button class="btn-recipe-delete" data-id="${recipe.id}" title="Delete Recipe">
                                <i class="ri-delete-bin-line"></i>
                            </button>
                        </div>
                    `;

                    // Quick Log Handler
                    card.querySelector('.btn-recipe-log').addEventListener('click', async (e) => {
                        const btn = e.currentTarget;
                        const originalContent = btn.innerHTML;
                        btn.innerHTML = '<i class="ri-loader-4-line ri-spin"></i> Logging...';
                        btn.disabled = true;

                        try {
                            const user = auth.currentUser;
                            const today = getLocalDateString();
                            const mealData = {
                                mealType: recipe.mealType,
                                foodName: servingBadge ? `${recipe.recipeName} ${servingBadge}` : recipe.recipeName,
                                calories: recipe.calories,
                                protein: recipe.protein,
                                carbs: recipe.carbs,
                                fat: recipe.fat
                            };
                            const logResult = await dietService.addMeal(db, user.uid, today, mealData);
                            if (logResult.success) {
                                if (gamificationModule) gamificationModule.logDailyDiet(today);
                                showNotification(`Logged ${recipe.recipeName} successfully! 🍎`, 'success');
                                // Update dashboard & history in background
                                if (window.updateDietDashboard) window.updateDietDashboard();
                                if (window.updateDietHistory) window.updateDietHistory(today);
                                if (window.clearWeeklyDietCache) window.clearWeeklyDietCache();
                                checkDietGamificationAsync();
                            } else {
                                showNotification('Failed to log recipe meal.', 'error');
                            }
                        } catch (err) {
                            console.error('Quick Log recipe error:', err);
                            showNotification('Failed to log recipe meal.', 'error');
                        } finally {
                            btn.innerHTML = originalContent;
                            btn.disabled = false;
                        }
                    });

                    // Edit Handler
                    card.querySelector('.btn-recipe-edit').addEventListener('click', (e) => {
                        e.stopPropagation();
                        openEditRecipeModal(recipe);
                    });

                    // Delete Handler
                    card.querySelector('.btn-recipe-delete').addEventListener('click', async (e) => {
                        // Use custom confirm if available
                        const confirmDelete = confirm(`Are you sure you want to delete the recipe "${recipe.recipeName}"?`);
                        if (!confirmDelete) return;

                        const btn = e.currentTarget;
                        const user = auth.currentUser;
                        btn.innerHTML = '<i class="ri-loader-4-line ri-spin"></i>';
                        btn.disabled = true;

                        try {
                            const delResult = await dietService.deleteRecipe(db, user.uid, recipe.id);
                            if (delResult.success) {
                                showNotification(`Deleted recipe "${recipe.recipeName}"`, 'success');
                                window.loadRecipes(true);
                            } else {
                                showNotification('Failed to delete recipe.', 'error');
                            }
                        } catch (err) {
                            console.error('Delete recipe error:', err);
                            showNotification('Failed to delete recipe.', 'error');
                        }
                    });

                    recipesListGrid.appendChild(card);
                });
            } else {
                recipesListGrid.innerHTML = `
                    <div class="recipes-empty">
                        <i class="ri-folder-info-line"></i>
                        <p>No saved recipes yet. Create one to enable quick logging!</p>
                    </div>
                `;
            }
        };

        window.loadRecipes = async (forceRefresh = false) => {
            const user = auth.currentUser;
            if (!user) return;

            // If we have cached recipes and aren't forcing a refresh, render immediately
            if (cachedRecipes && !forceRefresh) {
                renderRecipeCards(cachedRecipes);
                return;
            }

            const skeletonCard = `
                <div class="recipe-card recipe-skeleton">
                  <div class="skel skel-line skel-title"></div>
                  <div class="skel skel-chip"></div>
                  <div class="recipe-macros" style="margin-top:1rem;">
                    <div class="skel skel-block"></div>
                    <div class="skel skel-block"></div>
                    <div class="skel skel-block"></div>
                    <div class="skel skel-block"></div>
                  </div>
                  <div class="skel skel-btn"></div>
                </div>`;
            recipesListGrid.innerHTML = skeletonCard + skeletonCard + skeletonCard;

            try {
                const res = await dietService.getRecipes(db, user.uid);
                if (res.success) {
                    cachedRecipes = res.recipes;
                    renderRecipeCards(cachedRecipes);
                } else if (!cachedRecipes) {
                    recipesListGrid.innerHTML = `
                        <div class="recipes-empty">
                            <i class="ri-error-warning-line" style="color: #ef4444;"></i>
                            <p>Failed to load recipes.</p>
                        </div>
                    `;
                }
            } catch (error) {
                console.error("Error loading recipes:", error);
                if (!cachedRecipes) {
                    recipesListGrid.innerHTML = `
                        <div class="recipes-empty">
                            <i class="ri-error-warning-line" style="color: #ef4444;"></i>
                            <p>Failed to load recipes.</p>
                        </div>
                    `;
                }
            }
        };

        // Form submit handler for saving a new recipe
        if (recipeCreateForm) {
            recipeCreateForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const user = auth.currentUser;
                if (!user) return;

                const submitBtn = document.getElementById('btn-submit-recipe');
                const originalBtnText = submitBtn.innerHTML;
                submitBtn.innerHTML = '<i class="ri-loader-4-line ri-spin"></i> Saving...';
                submitBtn.disabled = true;

                const recipeData = {
                    recipeName: document.getElementById('recipe-name-input').value.trim(),
                    mealType: recipeMealType.value,
                    weight: parseFloat(document.getElementById('recipe-weight-input').value) || 0,
                    weightUnit: (document.getElementById('recipe-weight-unit') || {}).value || 'g',
                    calories: parseFloat(document.getElementById('recipe-calories-input').value) || 0,
                    protein: parseFloat(document.getElementById('recipe-protein-input').value) || 0,
                    carbs: parseFloat(document.getElementById('recipe-carbs-input').value) || 0,
                    fat: parseFloat(document.getElementById('recipe-fat-input').value) || 0
                };

                try {
                    if (editingRecipeId) {
                        const updateResult = await dietService.updateRecipe(db, user.uid, editingRecipeId, recipeData);
                        if (updateResult.success) {
                            showNotification(`Updated recipe "${recipeData.recipeName}"!`, 'success');
                            hideRecipeModal();
                            window.loadRecipes(true);
                        } else {
                            showNotification('Failed to update recipe.', 'error');
                        }
                    } else {
                        const saveResult = await dietService.saveRecipe(db, user.uid, recipeData);
                        if (saveResult.success) {
                            showNotification(`Saved recipe "${recipeData.recipeName}"!`, 'success');
                            hideRecipeModal();
                            window.loadRecipes(true);
                        } else {
                            showNotification('Failed to save recipe.', 'error');
                        }
                    }
                } catch (err) {
                    console.error('Save/Update recipe error:', err);
                    showNotification('Failed to save recipe.', 'error');
                } finally {
                    submitBtn.innerHTML = originalBtnText;
                    submitBtn.disabled = false;
                }
            });
        }

        // ==========================================
        // DIET: DASHBOARD OBSERVERS & RENDER
        // ==========================================
        let unsubscribeMeals = null;
        let unsubscribeWater = null;
        let currentWaterMl = 0; // Tracks today's water total for button guards

        window.updateDietDashboard = () => {
            const user = auth.currentUser;
            if (!user) return; // Safe to call regardless of current appMode — just arms realtime listeners

            if (unsubscribeMeals) unsubscribeMeals();
            if (unsubscribeWater) unsubscribeWater();

            const today = getLocalDateString();

            unsubscribeMeals = dietService.observeMealsByDate(db, user.uid, today, (result) => {
                if (result.success) {
                    renderDietMacros(result.meals);
                }
            });

            unsubscribeWater = dietService.observeWaterByDate(db, user.uid, today, (result) => {
                if (result.success) {
                    renderDietWater(result.totalMl);
                }
            });
        };

        const renderDietMacros = (meals) => {
            let totalCals = 0; let totalProtein = 0; let totalCarbs = 0; let totalFat = 0;
            meals.forEach(m => {
                totalCals += (m.calories || 0); totalProtein += (m.protein || 0);
                totalCarbs += (m.carbs || 0); totalFat += (m.fat || 0);
            });

            const goal = userPreferences.calorieTarget || 2000;
            const remaining = Math.max(0, goal - totalCals);

            if (elements.dietCaloriesConsumed) elements.dietCaloriesConsumed.textContent = Math.round(totalCals);
            if (elements.dietCaloriesGoal) elements.dietCaloriesGoal.textContent = goal;
            if (elements.dietCaloriesRemaining) elements.dietCaloriesRemaining.textContent = Math.round(remaining);

            // Circular Ring (circumference = 283)
            const circleLength = 283;
            const pctCals = Math.min(100, (totalCals / goal) * 100);
            if (elements.calorieProgressRing) {
                elements.calorieProgressRing.style.strokeDashoffset = circleLength - (circleLength * pctCals / 100);
            }

            // Macro goals based on user targets or calorie target
            const pGoal = (userPreferences.dietMacros && userPreferences.dietMacros.protein) || userPreferences.proteinTarget || 120;
            const fGoal = (userPreferences.dietMacros && userPreferences.dietMacros.fat) || Math.round((goal * 0.25) / 9) || 67;
            const cGoal = (userPreferences.dietMacros && userPreferences.dietMacros.carbs) || Math.round((goal - (pGoal * 4) - (fGoal * 9)) / 4) || 200;

            if (elements.dietProteinVal) elements.dietProteinVal.textContent = `${Math.round(totalProtein)} / ${pGoal}g`;
            if (elements.dietProteinBar) elements.dietProteinBar.style.width = Math.min(100, (totalProtein / pGoal) * 100) + '%';
            if (elements.dietCarbsVal) elements.dietCarbsVal.textContent = `${Math.round(totalCarbs)} / ${cGoal}g`;
            if (elements.dietCarbsBar) elements.dietCarbsBar.style.width = Math.min(100, (totalCarbs / cGoal) * 100) + '%';
            if (elements.dietFatVal) elements.dietFatVal.textContent = `${Math.round(totalFat)} / ${fGoal}g`;
            if (elements.dietFatBar) elements.dietFatBar.style.width = Math.min(100, (totalFat / fGoal) * 100) + '%';
        };

        const WATER_UNIT_KEY = 'dietWaterUnit';
        const WATER_UNITS = ['ml', 'L', 'glasses'];
        const GLASS_ML = 250;
        let waterDisplayUnit = (() => {
            try {
                const saved = localStorage.getItem(WATER_UNIT_KEY);
                return WATER_UNITS.includes(saved) ? saved : 'ml';
            } catch {
                return 'ml';
            }
        })();
        let isWaterRequestBusy = false;
        let waterBarAnimTimer = null;

        const WATER_HISTORY_CACHE_TTL_MS = 60 * 1000;
        let syncTodayWaterHistory = null;

        const getWaterGoal = () => {
            const raw = Number(userPreferences.waterTarget) || 2500;
            return Math.max(500, Math.min(8000, Math.round(raw)));
        };

        const formatWaterAmount = (ml, unit = waterDisplayUnit) => {
            const safeMl = Math.max(0, Math.round(Number(ml) || 0));
            if (unit === 'L') {
                const liters = (safeMl / 1000).toFixed(2).replace(/\.?0+$/, '');
                return `${liters} L`;
            }
            if (unit === 'glasses') {
                const count = Math.round((safeMl / GLASS_ML) * 10) / 10;
                return `${count} ${count === 1 ? 'glass' : 'glasses'}`;
            }
            return `${safeMl.toLocaleString()} ml`;
        };

        const renderDietWater = (totalMl) => {
            currentWaterMl = Math.max(0, Math.round(Number(totalMl) || 0)); // Keep state in sync with Firestore
            const waterGoal = getWaterGoal();
            const rawPct = waterGoal > 0 ? (currentWaterMl / waterGoal) * 100 : 0;
            const barPct = Math.min(100, rawPct);
            const pctRounded = Math.round(rawPct);
            const goalMet = currentWaterMl >= waterGoal;

            const waterCard = document.getElementById('dd-water-card');
            const progressBarEl = document.getElementById('diet-water-progressbar');
            const pctEl = document.getElementById('diet-water-pct');
            const remainingEl = document.getElementById('diet-water-remaining');

            if (elements.dietWaterVal) {
                if (waterDisplayUnit === 'L') {
                    const goalL = (waterGoal / 1000).toFixed(2).replace(/\.?0+$/, '');
                    elements.dietWaterVal.textContent = `Goal: ${goalL} L`;
                } else if (waterDisplayUnit === 'glasses') {
                    const goalG = Math.round((waterGoal / GLASS_ML) * 10) / 10;
                    elements.dietWaterVal.textContent = `Goal: ${goalG} glasses`;
                } else {
                    elements.dietWaterVal.textContent = `Goal: ${waterGoal.toLocaleString()} ml`;
                }
            }

            if (elements.dietWaterBar) {
                elements.dietWaterBar.style.width = `${barPct}%`;
                elements.dietWaterBar.classList.toggle('is-goal-met', goalMet);
                elements.dietWaterBar.classList.toggle('is-empty', currentWaterMl <= 0);
            }
            if (waterCard) waterCard.classList.toggle('is-goal-met', goalMet);

            if (progressBarEl) {
                progressBarEl.setAttribute('aria-valuemax', String(waterGoal));
                progressBarEl.setAttribute('aria-valuenow', String(currentWaterMl));
            }

            const curGlasses = Math.round((currentWaterMl / GLASS_ML) * 10) / 10;
            const goalGlasses = Math.round((waterGoal / GLASS_ML) * 10) / 10;

            if (pctEl) {
                if (goalMet) {
                    pctEl.innerHTML = `<i class="ri-checkbox-circle-fill" aria-hidden="true"></i> Goal reached! • ${curGlasses} / ${goalGlasses} glasses`;
                } else {
                    pctEl.textContent = `${pctRounded}% • ${curGlasses} / ${goalGlasses} glasses`;
                }
            }

            if (remainingEl) {
                if (goalMet) {
                    const extra = currentWaterMl - waterGoal;
                    remainingEl.textContent = extra > 0 ? `+${formatWaterAmount(extra)} over` : 'Target met';
                } else {
                    remainingEl.textContent = `${formatWaterAmount(waterGoal - currentWaterMl)} left`;
                }
            }

            if (elements.btnSubWater) {
                elements.btnSubWater.disabled = isWaterRequestBusy || currentWaterMl <= 0;
            }

            if (typeof syncTodayWaterHistory === 'function') {
                syncTodayWaterHistory(currentWaterMl);
            }
        };

        const setWaterControlsBusy = (busy) => {
            isWaterRequestBusy = busy;
            if (elements.btnAddWater) elements.btnAddWater.disabled = busy;
            if (elements.btnSubWater) elements.btnSubWater.disabled = busy || currentWaterMl <= 0;
            document.querySelectorAll('.dd-water-preset-btn').forEach(btn => {
                btn.disabled = busy;
            });
            const addCustomBtn = document.getElementById('btn-add-custom-water');
            if (addCustomBtn) addCustomBtn.disabled = busy;
        };

        const logWaterDelta = async (deltaMl, triggerEl = null, restoreHtml = null) => {
            const user = auth.currentUser;
            if (!user) return showNotification("Please log in.", "error");
            if (isWaterRequestBusy) return;

            const safeDelta = deltaMl < 0
                ? -Math.min(Math.abs(deltaMl), currentWaterMl)
                : Math.round(deltaMl);

            if (safeDelta === 0) {
                showNotification("Water intake is already at 0 ml.", "info");
                return false;
            }

            const prevTotal = currentWaterMl;
            const waterGoal = getWaterGoal();

            setWaterControlsBusy(true);
            if (triggerEl && restoreHtml) {
                triggerEl.innerHTML = safeDelta > 0
                    ? '<i class="ri-drop-fill animate-droplet-fall" aria-hidden="true"></i>'
                    : '<i class="ri-drop-fill animate-droplet-rise" aria-hidden="true"></i>';
            }

            const today = getLocalDateString();
            const result = await dietService.addWater(db, user.uid, today, safeDelta);

            if (result.success) {
                const newTotal = (result.data && typeof result.data.totalMl === 'number')
                    ? Math.max(0, Math.round(result.data.totalMl))
                    : Math.max(0, prevTotal + safeDelta);
                renderDietWater(newTotal);

                if (safeDelta > 0) {
                    const progressBarEl = document.getElementById('diet-water-progressbar');
                    if (progressBarEl) {
                        const hitGoalNow = prevTotal < waterGoal && newTotal >= waterGoal;
                        if (waterBarAnimTimer) clearTimeout(waterBarAnimTimer);
                        progressBarEl.classList.remove('is-surging', 'is-celebrating');
                        void progressBarEl.offsetWidth; // Reflow to re-trigger on rapid taps
                        if (hitGoalNow) {
                            progressBarEl.classList.add('is-celebrating');
                            waterBarAnimTimer = setTimeout(() => progressBarEl.classList.remove('is-celebrating'), 1100);
                        } else {
                            progressBarEl.classList.add('is-surging');
                            waterBarAnimTimer = setTimeout(() => progressBarEl.classList.remove('is-surging'), 750);
                        }
                    }
                    const warnTier1 = Math.max(3500, waterGoal + 500);
                    const warnTier2 = Math.max(4000, waterGoal + 1000);
                    const warnTier3 = Math.max(4500, waterGoal + 1500);
                    if (newTotal >= warnTier3) {
                        if (typeof showWaterWarningModal === 'function') {
                            showWaterWarningModal(newTotal, waterGoal, 'red');
                        } else {
                            showNotification(`⚠️ Water intoxication risk! You've logged ${newTotal.toLocaleString()} ml today.`, 'error');
                        }
                    } else if (newTotal >= warnTier2) {
                        if (typeof showWaterWarningModal === 'function') {
                            showWaterWarningModal(newTotal, waterGoal, 'yellow');
                        } else {
                            showNotification(`⚠️ High water intake (${newTotal.toLocaleString()} ml today). Slow down!`, 'info');
                        }
                    } else if (newTotal >= warnTier1) {
                        if (typeof showWaterWarningModal === 'function') {
                            showWaterWarningModal(newTotal, waterGoal, 'theme');
                        } else {
                            showNotification(`💧 Added ${safeDelta} ml — you're at ${newTotal.toLocaleString()} ml today. Stay mindful of your limits!`, 'info');
                        }
                    } else if (prevTotal < waterGoal && newTotal >= waterGoal) {
                        showNotification(`🎉 Daily water goal reached (${newTotal.toLocaleString()} ml)!`);
                    } else {
                        showNotification(`Added ${safeDelta} ml water! 💧`);
                    }
                    checkDietGamificationAsync();
                } else {
                    showNotification(`Removed ${Math.abs(safeDelta)} ml water.`);
                }
                if (window.updateDietHistory) window.updateDietHistory(today);
            } else {
                showNotification(safeDelta > 0 ? "Failed to add water." : "Failed to remove water.", "error");
            }

            if (triggerEl && restoreHtml) {
                triggerEl.innerHTML = restoreHtml;
            }
            setWaterControlsBusy(false);
            return result.success;
        };

        // Click the display pill to cycle units (ml / L / glasses)
        if (elements.dietWaterVal) {
            elements.dietWaterVal.addEventListener('click', () => {
                const nextIdx = (WATER_UNITS.indexOf(waterDisplayUnit) + 1) % WATER_UNITS.length;
                waterDisplayUnit = WATER_UNITS[nextIdx];
                try {
                    localStorage.setItem(WATER_UNIT_KEY, waterDisplayUnit);
                } catch { }
                renderDietWater(currentWaterMl);
            });
        }

        // Primary Add / Subtract buttons (clean single icon + amount)
        if (elements.btnAddWater) {
            elements.btnAddWater.addEventListener('click', () => {
                logWaterDelta(GLASS_ML, elements.btnAddWater, '<i class="ri-add-line" aria-hidden="true"></i><span>250 ml</span>');
            });
        }

        if (elements.btnSubWater) {
            elements.btnSubWater.addEventListener('click', () => {
                logWaterDelta(-GLASS_ML, elements.btnSubWater, '<i class="ri-subtract-line" aria-hidden="true"></i><span>250 ml</span>');
            });
        }

        // Inline Daily Water Goal Editor
        const editGoalBtn = document.getElementById('btn-edit-water-goal');
        const goalEditor = document.getElementById('water-goal-editor');
        const goalInput = document.getElementById('water-goal-input');
        const saveGoalBtn = document.getElementById('btn-save-water-goal');
        const cancelGoalBtn = document.getElementById('btn-cancel-water-goal');

        const toggleGoalEditor = (open) => {
            if (!goalEditor || !editGoalBtn) return;
            goalEditor.classList.toggle('hidden', !open);
            editGoalBtn.setAttribute('aria-expanded', String(open));
            if (open && goalInput) {
                goalInput.value = getWaterGoal();
                goalInput.focus();
                goalInput.select();
            }
        };

        const commitWaterGoal = () => {
            if (!goalInput) return;
            const parsed = parseInt(goalInput.value, 10);
            if (!Number.isFinite(parsed) || parsed < 500 || parsed > 8000) {
                showNotification("Enter a daily water goal between 500 and 8,000 ml.", "error");
                goalInput.focus();
                return;
            }
            userPreferences.waterTarget = parsed;
            const settingsWaterInput = document.getElementById('setting-water-target');
            if (settingsWaterInput) settingsWaterInput.value = parsed;
            if (typeof savePreferences === 'function') savePreferences();
            toggleGoalEditor(false);
            renderDietWater(currentWaterMl);
            showNotification(`Daily water goal updated to ${parsed.toLocaleString()} ml.`);
        };

        if (editGoalBtn) {
            editGoalBtn.addEventListener('click', () => {
                const isOpen = goalEditor && !goalEditor.classList.contains('hidden');
                toggleGoalEditor(!isOpen);
            });
        }
        if (saveGoalBtn) saveGoalBtn.addEventListener('click', commitWaterGoal);
        if (cancelGoalBtn) cancelGoalBtn.addEventListener('click', () => toggleGoalEditor(false));
        if (goalInput) {
            goalInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    commitWaterGoal();
                } else if (e.key === 'Escape') {
                    toggleGoalEditor(false);
                }
            });
        }

        // Inline Custom Water Amount Editor
        const toggleCustomBtn = document.getElementById('btn-toggle-custom-water');
        const customRow = document.getElementById('water-custom-row');
        const customInput = document.getElementById('water-custom-input');
        const addCustomBtn = document.getElementById('btn-add-custom-water');
        const cancelCustomBtn = document.getElementById('btn-cancel-custom-water');

        const toggleCustomRow = (open) => {
            if (!customRow || !toggleCustomBtn) return;
            customRow.classList.toggle('hidden', !open);
            toggleCustomBtn.setAttribute('aria-expanded', String(open));
            if (open && customInput) {
                customInput.value = '';
                customInput.focus();
            }
        };

        const commitCustomWater = async () => {
            if (!customInput) return;
            const parsed = parseInt(customInput.value, 10);
            if (!Number.isFinite(parsed) || parsed < 50 || parsed > 2500) {
                showNotification("Enter a custom amount between 50 and 2,500 ml.", "error");
                customInput.focus();
                return;
            }
            const ok = await logWaterDelta(parsed, addCustomBtn, 'Add');
            if (ok) toggleCustomRow(false);
        };

        if (toggleCustomBtn) {
            toggleCustomBtn.addEventListener('click', () => {
                const isOpen = customRow && !customRow.classList.contains('hidden');
                toggleCustomRow(!isOpen);
            });
        }
        if (addCustomBtn) addCustomBtn.addEventListener('click', commitCustomWater);
        if (cancelCustomBtn) cancelCustomBtn.addEventListener('click', () => toggleCustomRow(false));
        if (customInput) {
            customInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    commitCustomWater();
                } else if (e.key === 'Escape') {
                    toggleCustomRow(false);
                }
            });
        }

        // Collapsible Water Intake History (7 days default, optional 30 days)
        const waterHistoryToggle = document.getElementById('btn-toggle-water-history');
        const waterHistoryPanel = document.getElementById('water-history-panel');
        const waterHistoryRangeBadge = document.getElementById('water-history-range-badge');
        const waterHistorySummary = document.getElementById('water-history-summary');
        const waterHistoryList = document.getElementById('water-history-list');
        const waterHistoryTabs = Array.from(document.querySelectorAll('.dd-water-history-tab'));

        let waterHistoryOpen = false;
        let waterHistoryDays = 7;
        let waterHistoryCache = { uid: null, maxDays: 0, fetchedAt: 0, byDate: new Map() };
        let waterHistoryLoading = false;
        let waterHistoryRequestId = 0;

        const getRecentLocalDates = (numDays) => {
            const dates = [];
            const today = new Date();
            for (let i = 0; i < numDays; i++) {
                const d = new Date(today);
                d.setDate(today.getDate() - i);
                dates.push(getLocalDateString(d));
            }
            return dates; // Newest first (index 0 = today)
        };

        const formatHistoryDateLabel = (dateStr, todayStr, yesterdayStr) => {
            const [y, m, d] = dateStr.split('-').map(Number);
            const dt = new Date(y, m - 1, d);
            const shortDate = dt.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
            const weekday = dt.toLocaleDateString(undefined, { weekday: 'short' });
            if (dateStr === todayStr) return { title: 'Today', sub: shortDate };
            if (dateStr === yesterdayStr) return { title: 'Yesterday', sub: shortDate };
            return { title: weekday, sub: shortDate };
        };

        const renderWaterHistoryError = (message) => {
            if (!waterHistoryList) return;
            waterHistoryList.setAttribute('aria-busy', 'false');
            if (waterHistorySummary) waterHistorySummary.textContent = '';
            waterHistoryList.innerHTML = `
                <div class="dd-water-history-state">
                    <span>${message}</span>
                    <button type="button" class="dd-water-history-retry" id="btn-retry-water-history">Retry</button>
                </div>
            `;
            const retryBtn = document.getElementById('btn-retry-water-history');
            if (retryBtn) {
                retryBtn.addEventListener('click', () => loadWaterHistory(waterHistoryDays, true));
            }
        };

        const renderWaterHistorySkeleton = (days) => {
            if (!waterHistoryList) return;
            waterHistoryList.setAttribute('aria-busy', 'true');
            const rowCount = days === 30 ? 6 : 5;
            const widths = ['62%', '54%', '46%', '58%', '44%', '52%'];
            const rows = Array.from({ length: rowCount }, (_, i) => {
                const delay = `${i * 0.07}s`;
                return `
                    <div class="dd-water-history-row is-skeleton" aria-hidden="true">
                        <div class="dd-water-history-date">
                            <span class="dd-water-history-skel-bar dd-water-history-skel-day" style="width: ${widths[i % widths.length]}; animation-delay: ${delay};"></span>
                            <span class="dd-water-history-skel-bar dd-water-history-skel-sub" style="animation-delay: ${delay};"></span>
                        </div>
                        <span class="dd-water-history-skel-bar dd-water-history-skel-track" style="animation-delay: ${delay};"></span>
                        <span class="dd-water-history-skel-bar dd-water-history-skel-val" style="animation-delay: ${delay};"></span>
                    </div>
                `;
            }).join('');
            waterHistoryList.innerHTML = `<span class="dd-water-history-sr-only" role="status">Fetching water history...</span>${rows}`;
            if (waterHistorySummary) {
                waterHistorySummary.innerHTML = '<span class="dd-water-history-skel-bar dd-water-history-skel-summary" aria-hidden="true"></span>';
            }
        };

        const renderWaterHistory = () => {
            if (!waterHistoryList) return;
            waterHistoryList.setAttribute('aria-busy', 'false');
            if (waterHistoryRangeBadge) {
                waterHistoryRangeBadge.textContent = `(${waterHistoryDays} days)`;
            }

            const goal = getWaterGoal();
            const dates = getRecentLocalDates(waterHistoryDays);
            const todayStr = dates[0];
            const yesterdayStr = dates[1] || '';

            let totalSum = 0;
            let goalMetCount = 0;

            const rowsHtml = dates.map((dateStr) => {
                const rawMl = dateStr === todayStr
                    ? currentWaterMl
                    : (waterHistoryCache.byDate.get(dateStr) || 0);
                const ml = Math.max(0, Math.round(Number(rawMl) || 0));
                const pct = goal > 0 ? Math.min(100, Math.round((ml / goal) * 100)) : 0;
                const met = ml >= goal;
                totalSum += ml;
                if (met) goalMetCount += 1;

                const { title, sub } = formatHistoryDateLabel(dateStr, todayStr, yesterdayStr);
                const valClass = met ? 'is-goal-met' : (ml === 0 ? 'is-empty' : '');
                const formatted = formatWaterAmount(ml);

                return `
                    <div class="dd-water-history-row${dateStr === todayStr ? ' is-today' : ''}" data-date="${dateStr}">
                        <div class="dd-water-history-date">
                            <span class="dd-water-history-day">${title}</span>
                            <span class="dd-water-history-subdate">${sub}</span>
                        </div>
                        <div class="dd-water-history-bar-wrap" title="${pct}% of ${formatWaterAmount(goal)} goal">
                            <div class="dd-water-history-bar-fill${met ? ' is-goal-met' : ''}" style="width: ${pct}%;"></div>
                        </div>
                        <span class="dd-water-history-val ${valClass}">
                            ${met ? '<i class="ri-checkbox-circle-fill" aria-hidden="true"></i>' : ''}
                            <span>${formatted}</span>
                        </span>
                    </div>
                `;
            }).join('');

            waterHistoryList.innerHTML = rowsHtml;

            if (waterHistorySummary) {
                const avgMl = Math.round(totalSum / dates.length);
                waterHistorySummary.innerHTML = `<span>Avg <strong>${formatWaterAmount(avgMl)}</strong></span><span>•</span><span>Met <strong>${goalMetCount}/${dates.length}</strong></span>`;
            }
        };

        const syncTodayWaterHistoryImpl = (todayMl) => {
            const todayStr = getLocalDateString();
            const user = auth.currentUser;
            if (user && waterHistoryCache.uid === user.uid) {
                waterHistoryCache.byDate.set(todayStr, Math.max(0, Math.round(Number(todayMl) || 0)));
            }
            if (waterHistoryOpen && !waterHistoryLoading && waterHistoryCache.uid === user?.uid && waterHistoryCache.maxDays > 0) {
                renderWaterHistory();
            }
        };
        syncTodayWaterHistory = syncTodayWaterHistoryImpl;

        const loadWaterHistory = async (days, forceRefresh = false) => {
            const user = auth.currentUser;
            if (!user) {
                if (waterHistoryList) {
                    if (waterHistorySummary) waterHistorySummary.textContent = '';
                    waterHistoryList.innerHTML = '<div class="dd-water-history-state"><span>Please log in to view your water history.</span></div>';
                }
                return;
            }

            if (waterHistoryCache.uid !== user.uid) {
                waterHistoryCache = { uid: user.uid, maxDays: 0, fetchedAt: 0, byDate: new Map() };
            }

            const cacheIsFresh = !forceRefresh
                && waterHistoryCache.maxDays >= days
                && (Date.now() - waterHistoryCache.fetchedAt) < WATER_HISTORY_CACHE_TTL_MS;

            if (cacheIsFresh) {
                renderWaterHistory();
                return;
            }

            const reqId = ++waterHistoryRequestId;
            waterHistoryLoading = true;
            renderWaterHistorySkeleton(days);

            let res;
            try {
                res = await Promise.race([
                    dietService.getWaterHistory(db, user.uid, days),
                    new Promise((_, reject) =>
                        setTimeout(() => reject(new Error('Water history request timed out')), 12000)
                    )
                ]);
            } catch (err) {
                console.error('Water history fetch failed:', err);
                if (reqId !== waterHistoryRequestId) return;
                waterHistoryLoading = false;
                renderWaterHistoryError('Could not load water history.');
                return;
            }
            if (reqId !== waterHistoryRequestId) return; // Ignore stale response
            waterHistoryLoading = false;

            if (!res || !res.success) {
                renderWaterHistoryError('Could not load water history.');
                return;
            }

            res.data.forEach((entry) => {
                waterHistoryCache.byDate.set(entry.date, entry.totalMl);
            });
            waterHistoryCache.byDate.set(getLocalDateString(), currentWaterMl);
            waterHistoryCache.maxDays = Math.max(waterHistoryCache.maxDays, days);
            waterHistoryCache.fetchedAt = Date.now();

            renderWaterHistory();
        };

        const setWaterHistoryRange = (days) => {
            waterHistoryDays = days === 30 ? 30 : 7;
            waterHistoryTabs.forEach((tab) => {
                const isSelected = Number(tab.dataset.days) === waterHistoryDays;
                tab.classList.toggle('active', isSelected);
                tab.setAttribute('aria-selected', String(isSelected));
            });
            if (waterHistoryRangeBadge) {
                waterHistoryRangeBadge.textContent = `(${waterHistoryDays} days)`;
            }
            if (waterHistoryOpen) {
                loadWaterHistory(waterHistoryDays);
            }
        };

        if (waterHistoryToggle && waterHistoryPanel) {
            waterHistoryToggle.addEventListener('click', () => {
                waterHistoryOpen = !waterHistoryOpen;
                waterHistoryToggle.setAttribute('aria-expanded', String(waterHistoryOpen));
                waterHistoryPanel.classList.toggle('hidden', !waterHistoryOpen);
                if (waterHistoryOpen) {
                    loadWaterHistory(waterHistoryDays);
                }
            });
        }

        waterHistoryTabs.forEach((tab) => {
            tab.addEventListener('click', () => {
                const days = Number(tab.dataset.days) === 30 ? 30 : 7;
                const cacheIsFresh = waterHistoryCache.maxDays >= days
                    && (Date.now() - waterHistoryCache.fetchedAt) < WATER_HISTORY_CACHE_TTL_MS;
                if (days === waterHistoryDays && waterHistoryOpen && cacheIsFresh) return;
                setWaterHistoryRange(days);
            });
        });

        // Excess Water Intake Warning Modal (only dismissed by tapping "Understood")
        const waterWarningModal = document.getElementById('modal-water-warning');
        const waterWarningCard = document.getElementById('water-warning-card');
        const waterWarningIcon = document.getElementById('water-warning-icon');
        const waterWarningTitle = document.getElementById('water-warning-title');
        const waterWarningStat = document.getElementById('water-warning-stat');
        const waterWarningDesc = document.getElementById('water-warning-desc');
        const waterWarningTips = document.getElementById('water-warning-tips');
        const waterWarningBtn = document.getElementById('btn-water-warning-understood');
        let waterWarningPrevFocus = null;
        let waterWarningOpen = false;

        const WATER_WARNING_TIERS = {
            theme: {
                className: 'is-theme',
                icon: 'ri-drop-fill',
                title: 'Hydration Check-In',
                desc: 'You have gone past your daily water goal. Stay mindful of how much you are drinking and pace yourself.',
                tips: [
                    'Sip gradually instead of drinking large amounts at once.',
                    'Listen to your body and thirst cues.',
                    'You can slow down for the rest of the day.'
                ]
            },
            yellow: {
                className: 'is-yellow',
                icon: 'ri-alert-fill',
                title: 'High Water Intake Caution',
                desc: 'You are well over your daily target. Drinking too much too quickly can strain your electrolyte balance.',
                tips: [
                    'Take a break from drinking for the next hour.',
                    'Have electrolytes or a light meal if you have been sweating.',
                    'Avoid forcing extra water past thirst.'
                ]
            },
            red: {
                className: 'is-red',
                icon: 'ri-error-warning-fill',
                title: 'Excess Water Intake Warning',
                desc: 'Drinking too much water too quickly can dilute sodium levels in your blood and lead to <strong>water intoxication (hyponatremia)</strong>, which can be dangerous.',
                tips: [
                    'Pause drinking for a while and listen to your thirst.',
                    'Avoid consuming more than ~800–1,000 ml per hour.',
                    'Seek medical advice if you feel nauseous, dizzy, or confused.'
                ]
            }
        };

        const blockWaterWarningTouchScroll = (e) => {
            if (!waterWarningOpen) return;
            if (waterWarningCard && !waterWarningCard.contains(e.target)) {
                e.preventDefault();
            }
        };

        const trapWaterWarningKeys = (e) => {
            if (!waterWarningOpen) return;
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                if (waterWarningCard) {
                    waterWarningCard.classList.remove('is-shaking');
                    void waterWarningCard.offsetWidth;
                    waterWarningCard.classList.add('is-shaking');
                }
            } else if (e.key === 'Tab' && waterWarningBtn) {
                e.preventDefault();
                waterWarningBtn.focus();
            }
        };

        const closeWaterWarningModal = () => {
            if (!waterWarningModal || !waterWarningOpen) return;
            waterWarningOpen = false;
            waterWarningModal.classList.add('hidden');
            document.documentElement.classList.remove('water-warning-scroll-lock');
            document.body.classList.remove('water-warning-scroll-lock');
            document.removeEventListener('touchmove', blockWaterWarningTouchScroll);
            document.removeEventListener('keydown', trapWaterWarningKeys, true);
            if (waterWarningPrevFocus && typeof waterWarningPrevFocus.focus === 'function') {
                waterWarningPrevFocus.focus();
            }
            waterWarningPrevFocus = null;
        };

        function showWaterWarningModal(loggedMl, goalMl, tier = 'red') {
            if (!waterWarningModal) return;
            const cfg = WATER_WARNING_TIERS[tier] || WATER_WARNING_TIERS.red;
            waterWarningPrevFocus = document.activeElement;
            if (waterWarningCard) {
                waterWarningCard.classList.remove('is-theme', 'is-yellow', 'is-red', 'is-shaking');
                waterWarningCard.classList.add(cfg.className);
            }
            if (waterWarningIcon) {
                waterWarningIcon.className = cfg.icon;
            }
            if (waterWarningTitle) {
                waterWarningTitle.textContent = cfg.title;
            }
            if (waterWarningStat) {
                waterWarningStat.textContent = `Logged: ${Math.round(loggedMl).toLocaleString()} ml • Goal: ${Math.round(goalMl).toLocaleString()} ml`;
            }
            if (waterWarningDesc) {
                waterWarningDesc.innerHTML = cfg.desc;
            }
            if (waterWarningTips) {
                waterWarningTips.innerHTML = cfg.tips.map(t => `<li>${t}</li>`).join('');
            }
            waterWarningOpen = true;
            waterWarningModal.classList.remove('hidden');
            document.documentElement.classList.add('water-warning-scroll-lock');
            document.body.classList.add('water-warning-scroll-lock');
            document.addEventListener('touchmove', blockWaterWarningTouchScroll, { passive: false });
            document.addEventListener('keydown', trapWaterWarningKeys, true);
            if (waterWarningBtn) {
                setTimeout(() => waterWarningBtn.focus(), 20);
            }
        }

        if (waterWarningBtn) {
            waterWarningBtn.addEventListener('click', closeWaterWarningModal);
        }

        if (waterWarningModal) {
            waterWarningModal.addEventListener('click', (e) => {
                if (e.target === waterWarningModal && waterWarningCard) {
                    waterWarningCard.classList.remove('is-shaking');
                    void waterWarningCard.offsetWidth;
                    waterWarningCard.classList.add('is-shaking');
                }
            });
        }

        // Initial render so button disabled state and meta row match on first paint
        window.refreshDietWater = () => renderDietWater(currentWaterMl);
        renderDietWater(currentWaterMl);

        // MAIN SUBMIT
        elements.form.addEventListener('submit', async (e) => {
            e.preventDefault();
            let ex = isCustomInput ? elements.exerciseText.value.trim() : elements.exerciseSelect.value;
            if (isCustomInput && ex) ex = ex.charAt(0).toUpperCase() + ex.slice(1);
            if (!ex) return showNotification("Select exercise.", "error");

            const isBW = currentWeightMode === 'bodyweight';

            // Wheel input sync & validation
            if (userPreferences.workoutInputStyle === 'wheel' && typeof wheelControllers !== 'undefined') {
                if (wheelControllers.reps && wheelControllers.sets && wheelControllers.weight) {
                    const wheelReps = parseInt(wheelControllers.reps.value) || 0;
                    const wheelSets = parseInt(wheelControllers.sets.value) || 0;
                    const wheelWeight = isBW ? 0 : (parseFloat(wheelControllers.weight.value) || 0);
                    if (wheelReps <= 0) return showNotification("Please set reps greater than 0.", "error");
                    if (wheelSets <= 0) return showNotification("Please set sets greater than 0.", "error");
                    elements.form.reps.value = wheelReps;
                    elements.form.sets.value = wheelSets;
                    elements.form.weight.value = isBW ? '' : wheelWeight;
                    if (wheelControllers.durationMin && elements.form['duration-minutes']) {
                        elements.form['duration-minutes'].value = wheelControllers.durationMin.value;
                    }
                    if (wheelControllers.durationSec && elements.form['duration-seconds']) {
                        elements.form['duration-seconds'].value = wheelControllers.durationSec.value;
                    }
                }
            }

            // CONVERT INPUT WEIGHT TO KG IF IN LBS MODE
            let inputWeight = 0;
            if (!isBW) {
                inputWeight = parseFloat(elements.form.weight.value);
                if (isNaN(inputWeight) || inputWeight < 0) {
                    return showNotification("Please enter a valid weight or switch to Bodyweight.", "error");
                }
                if (userPreferences.units === 'lbs') {
                    inputWeight = inputWeight / 2.20462;
                }
            }

            const nw = {
                exercise: ex,
                reps: parseInt(elements.form.reps.value),
                sets: parseInt(elements.form.sets.value),
                weight: isBW ? 0 : parseFloat(inputWeight.toFixed(2)), // Store in KG
                isBodyweight: isBW,
                durationMinutes: parseInt(elements.form['duration-minutes'].value) || 0,
                durationSeconds: parseInt(elements.form['duration-seconds'].value) || 0,
                date: new Date().toISOString().split('T')[0],
                timestamp: new Date().toISOString()
            };

            const prevWeightedMax = data.filter(d => d.exercise === ex && !isBodyweightWorkout(d)).reduce((m, c) => Math.max(m, c.weight || 0), 0);
            const prevBwMaxReps = data.filter(d => d.exercise === ex && isBodyweightWorkout(d)).reduce((m, c) => Math.max(m, c.reps || 0), 0);
            const isPR = isBW ? (prevBwMaxReps > 0 && nw.reps > prevBwMaxReps) : (nw.weight > 0 && nw.weight > prevWeightedMax);
            try {
                const submitBtn = elements.form.querySelector('button[type="submit"]');
                const origTxt = submitBtn.innerHTML;
                const dumbbellSVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" style="display:inline-block; animation: icon-pump 0.6s ease-in-out; margin-right: 6px; vertical-align: middle;"><path d="M6 5V19H4V16H2V8H4V5H6ZM18 5V19H20V16H22V8H20V5H18ZM16 11V13H8V11H16Z"></path></svg>`;
                submitBtn.innerHTML = dumbbellSVG + ' Logged!';
                submitBtn.disabled = true;
                if (navigator.vibrate) navigator.vibrate(50);

                const id = await addWorkoutToServer(nw); data.push({ ...nw, id }); updateAllUI();

                // Check Routine Progress
                if (routinesModule && routinesModule.checkProgress(ex)) {
                    triggerConfetti();
                    showNotification("Routine Complete!", "success");
                    if (gamificationModule) gamificationModule.unlock('routine_complete');
                }

                // Check Milestones
                if (gamificationModule) {
                    gamificationModule.checkMilestones(data, nw);
                }

                if (isPR) {
                    triggerConfetti();
                    playBeep();
                    showNotification(isBW ? `🏆 NEW BW PR: ${nw.reps} reps!` : `🏆 NEW PR: ${formatWeight(nw.weight)} ${getUnitLabel()}!`, "success");
                    if (navigator.vibrate) navigator.vibrate([200, 100, 200, 100, 200]);
                } else {
                    showNotification(isBW ? `Logged ${ex} (Bodyweight)!` : "Added!", "info");
                    if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
                }

                elements.form.reps.value = '';
                elements.form.sets.value = '';
                elements.form.weight.value = '';
                setWorkoutWeightMode('weighted');
                update1RM();
                if (!isCustomInput) {
                    const customContainer = elements.exerciseSelect.parentNode.querySelector('.custom-select-wrapper');
                    const triggerText = customContainer ? customContainer.querySelector('.trigger-text') : null;
                    if (triggerText) triggerText.textContent = 'Select an exercise';
                }

                setTimeout(() => {
                    submitBtn.innerHTML = origTxt;
                    submitBtn.disabled = false;
                }, 1200);
            } catch (e) {
                const submitBtn = elements.form.querySelector('button[type="submit"]');
                submitBtn.innerHTML = "Add Workout";
                submitBtn.disabled = false;
            }
        });

        elements.chartTabs.forEach(t => t.addEventListener('click', () => {
            document.querySelector('.chart-tab.active')?.classList.remove('active');
            t.classList.add('active');

            const type = t.dataset.chart;
            const medalsDiv = document.getElementById('medals-display');
            const chartsDiv = document.querySelector('.chart-container');

            if (type === 'awards') {
                if (chartsDiv) chartsDiv.classList.add('hidden');
                if (medalsDiv) {
                    medalsDiv.classList.remove('hidden');
                    if (gamificationModule) gamificationModule.renderRewards(medalsDiv);
                }
            } else {
                if (medalsDiv) medalsDiv.classList.add('hidden');
                if (chartsDiv) chartsDiv.classList.remove('hidden');
                currentChartType = type;
                updateChart();
            }
        }));
        elements.analyticsExerciseSelect.addEventListener('change', updateChart);
        elements.bwDate.value = new Date().toISOString().split('T')[0];
    };

    // ==========================================
    // THEME CUSTOMIZATION
    // ==========================================
    // THEME CUSTOMIZATION
    // ==========================================
    const THEMES = [
        { name: 'Moonlit Astroid', start: '#0f2027', middle: '#203a43', end: '#4ca1af', text: '#ffffff' },
        { name: 'Megatron', start: '#c6ffdd', middle: '#fbd786', end: '#f7797d', text: '#1e293b' },
        { name: 'Cool Sky', start: '#2980b9', end: '#6dd5fa', text: '#ffffff' },
        { name: 'Ultra Violet', start: '#654ea3', end: '#eaafc8', text: '#ffffff' },
        { name: 'Burning Orange', start: '#ff416c', end: '#ff4b2b', text: '#ffffff' },
        { name: 'Mango', start: '#ffe259', end: '#ffa751', text: '#1e293b' },
        { name: 'Pidget', start: '#ee9ca7', end: '#ffdde1', text: '#1e293b' },
        { name: 'Snowflake', start: '#b5c6e0', end: '#ebf4f5', text: '#1e293b' },
        { name: 'Emerald Glow', start: '#10b981', end: '#6ee7b7', text: '#1e293b' },
        { name: 'Flower', start: '#dcffbd', end: '#cc86d1', text: '#1e293b' },
        { name: 'Midnight Indigo', start: '#6366f1', end: '#a855f7', text: '#ffffff' },
        { name: 'Peach Sea', start: '#e6ae8c', end: '#a8cecf', text: '#1e293b' },
        { name: 'Sin City Red', start: '#ed213a', end: '#93291e', text: '#ffffff' },
        { name: 'Hersheys', start: '#1e130c', end: '#9a8478', text: '#ffffff' }
    ];

    let currentActiveTheme = THEMES[0];
    let stagedThemeIndex = 0;

    const initThemes = () => {
        const grid = document.getElementById('theme-grid');
        const modalGrid = document.getElementById('modal-theme-grid');
        const themeModalOverlay = document.getElementById('theme-modal-overlay');
        const btnCloseModal = document.getElementById('btn-close-theme-modal');
        const btnApplyModal = document.getElementById('btn-apply-modal-theme');

        if (!grid) return;

        // 1. Render Top 5 Themes + 6th "All Themes" button in Settings card (2 rows of 3)
        const topThemes = THEMES.slice(0, 5);
        const topThemesHtml = topThemes.map((theme, index) => {
            const gradient = theme.middle
                ? `linear-gradient(135deg, ${theme.start}, ${theme.middle}, ${theme.end})`
                : `linear-gradient(135deg, ${theme.start}, ${theme.end})`;

            return `
                <div class="theme-option" data-index="${index}" role="button" tabindex="0">
                    <div class="theme-preview" style="background: ${gradient};"></div>
                    <div class="theme-name">${theme.name}</div>
                </div>
            `;
        }).join('');

        const moreBtnHtml = `
            <div class="theme-option theme-more-option" id="btn-open-theme-modal" role="button" tabindex="0" title="More themes">
                <div class="theme-preview theme-more-preview">
                    <img src="assets/theme-palette-icon.svg" alt="More" style="width: 24px; height: 24px; pointer-events: none;">
                </div>
                <div class="theme-name" id="theme-more-btn-label">More</div>
            </div>
        `;

        grid.innerHTML = topThemesHtml + moreBtnHtml;

        // 2. Render All Themes in the Modal Grid
        if (modalGrid) {
            modalGrid.innerHTML = THEMES.map((theme, index) => {
                const gradient = theme.middle
                    ? `linear-gradient(135deg, ${theme.start}, ${theme.middle}, ${theme.end})`
                    : `linear-gradient(135deg, ${theme.start}, ${theme.end})`;

                return `
                    <div class="modal-theme-option" data-index="${index}" role="button" tabindex="0">
                        <div class="modal-theme-check">✓</div>
                        <div class="theme-preview" style="background: ${gradient};"></div>
                        <div class="theme-name">${theme.name}</div>
                    </div>
                `;
            }).join('');
        }

        // Helper: Dynamically adapt the APPLY THEME button to preview the selected theme
        const updateModalApplyBtnPreview = (theme) => {
            if (!btnApplyModal || !theme) return;
            const gradient = theme.middle
                ? `linear-gradient(135deg, ${theme.start}, ${theme.middle}, ${theme.end})`
                : `linear-gradient(135deg, ${theme.start}, ${theme.end})`;

            btnApplyModal.style.background = gradient;
            btnApplyModal.style.color = theme.text || '#ffffff';
            btnApplyModal.style.boxShadow = 'none';
        };

        // Modal Helpers: Open / Close with background scroll lock
        const openThemeModal = () => {
            if (!themeModalOverlay) return;
            themeModalOverlay.classList.remove('hidden');
            document.body.classList.add('no-scroll');
            document.documentElement.classList.add('no-scroll');

            // Find current active theme index
            const currentIdx = THEMES.findIndex(t => t.name === currentActiveTheme.name);
            stagedThemeIndex = currentIdx >= 0 ? currentIdx : 0;
            const stagedTheme = THEMES[stagedThemeIndex] || THEMES[0];

            // Highlight in modal & adapt preview button
            if (modalGrid) {
                modalGrid.querySelectorAll('.modal-theme-option').forEach(opt => {
                    const idx = parseInt(opt.dataset.index, 10);
                    opt.classList.toggle('selected', idx === stagedThemeIndex);
                });
                const selectedOpt = modalGrid.querySelector(`.modal-theme-option[data-index="${stagedThemeIndex}"]`);
                if (selectedOpt) {
                    selectedOpt.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                }
            }
            updateModalApplyBtnPreview(stagedTheme);
        };

        const closeThemeModal = () => {
            if (!themeModalOverlay) return;
            themeModalOverlay.classList.add('hidden');
            document.body.classList.remove('no-scroll');
            document.documentElement.classList.remove('no-scroll');
        };

        // 3. Listeners for Settings Theme Options
        grid.querySelectorAll('.theme-option:not(.theme-more-option)').forEach(opt => {
            opt.addEventListener('click', () => {
                const idx = parseInt(opt.dataset.index, 10);
                const theme = THEMES[idx];
                applyTheme(theme, true);
            });
        });

        // 4. Listener for 6th "All Themes" button
        const moreBtn = document.getElementById('btn-open-theme-modal');
        if (moreBtn) {
            moreBtn.addEventListener('click', openThemeModal);
        }

        // 5. Listeners inside Theme Modal (Live Preview on Click)
        if (modalGrid) {
            modalGrid.querySelectorAll('.modal-theme-option').forEach(opt => {
                opt.addEventListener('click', () => {
                    stagedThemeIndex = parseInt(opt.dataset.index, 10);
                    modalGrid.querySelectorAll('.modal-theme-option').forEach(o => o.classList.remove('selected'));
                    opt.classList.add('selected');
                    const stagedTheme = THEMES[stagedThemeIndex] || THEMES[0];
                    updateModalApplyBtnPreview(stagedTheme);
                });
            });
        }

        if (btnCloseModal) {
            btnCloseModal.addEventListener('click', closeThemeModal);
        }

        if (themeModalOverlay) {
            themeModalOverlay.addEventListener('click', (e) => {
                if (e.target === themeModalOverlay) {
                    closeThemeModal();
                }
            });
        }

        // 6. APPLY THEME button listener
        if (btnApplyModal) {
            btnApplyModal.addEventListener('click', () => {
                const selectedTheme = THEMES[stagedThemeIndex] || THEMES[0];
                applyTheme(selectedTheme, true);
                closeThemeModal();
            });
        }

        // Close modal on Escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && themeModalOverlay && !themeModalOverlay.classList.contains('hidden')) {
                closeThemeModal();
            }
        });

        // 7. Load saved theme (sync with updated THEMES palette)
        const savedTheme = localStorage.getItem('appTheme');
        if (savedTheme) {
            try {
                const parsed = JSON.parse(savedTheme);
                const themeName = parsed.name === 'Coal' ? 'Mango' : (parsed.name === 'Neon Cyber' ? 'Peach Sea' : (parsed.name === 'Sunset Bliss' ? 'Flower' : parsed.name));
                const theme = THEMES.find(t => t.name === themeName) || parsed;
                applyTheme(theme, false); // Don't save again, just apply
            } catch (e) {
                console.error("Failed to load saved theme:", e);
                applyTheme(THEMES[0], false);
            }
        } else {
            applyTheme(THEMES[0], false);
        }
    };

    const applyTheme = (theme, save = true) => {
        currentActiveTheme = theme;
        const root = document.documentElement;

        // Construct gradient string
        const gradient = theme.middle
            ? `linear-gradient(135deg, ${theme.start}, ${theme.middle}, ${theme.end})`
            : `linear-gradient(135deg, ${theme.start}, ${theme.end})`;

        // Set Variables
        root.style.setProperty('--accent-start', theme.start);
        root.style.setProperty('--accent-end', theme.end);
        root.style.setProperty('--accent-gradient', gradient);
        root.style.setProperty('--accent-text', theme.text || '#ffffff');

        // Update Mobile Status Bar (meta theme-color)
        const metaThemeColor = document.querySelector("meta[name=theme-color]");
        if (metaThemeColor) {
            metaThemeColor.setAttribute("content", theme.start);
        }

        // Update FAIT rate limit SVG gradient stops
        const stopStart = document.getElementById('quota-stop-start');
        const stopEnd = document.getElementById('quota-stop-end');
        if (stopStart) {
            stopStart.setAttribute('stop-color', theme.start);
            stopStart.style.stopColor = theme.start;
        }
        if (stopEnd) {
            stopEnd.setAttribute('stop-color', theme.end);
            stopEnd.style.stopColor = theme.end;
        }

        // Update Active States in Settings & Modal Grids
        const grid = document.getElementById('theme-grid');
        const modalGrid = document.getElementById('modal-theme-grid');
        const themeIndex = THEMES.findIndex(t => t.name === theme.name);

        if (grid) {
            grid.querySelectorAll('.theme-option').forEach(o => o.classList.remove('active'));
            const moreBtn = document.getElementById('btn-open-theme-modal');
            const moreLabel = document.getElementById('theme-more-btn-label');

            if (themeIndex >= 0 && themeIndex < 5) {
                const activeOpt = grid.querySelector(`.theme-option[data-index="${themeIndex}"]`);
                if (activeOpt) activeOpt.classList.add('active');
            } else if (moreBtn) {
                moreBtn.classList.add('active');
            }
            if (moreLabel) moreLabel.textContent = 'More';
        }

        if (modalGrid && themeIndex >= 0) {
            modalGrid.querySelectorAll('.modal-theme-option').forEach(o => o.classList.remove('selected'));
            const selectedOpt = modalGrid.querySelector(`.modal-theme-option[data-index="${themeIndex}"]`);
            if (selectedOpt) selectedOpt.classList.add('selected');
        }

        if (save) {
            localStorage.setItem('appTheme', JSON.stringify(theme));
            showNotification(`Theme set to ${theme.name}`, 'success');
        }
        // LOGOUT BTN LISTENERS (exercise + diet)
        if (elements.logoutBtn) elements.logoutBtn.addEventListener('click', handleLogout);
        if (elements.dietLogoutBtn) elements.dietLogoutBtn.addEventListener('click', handleLogout);
    };

    function applyDarkModeState(isDark, persist = true) {
        document.documentElement.classList.toggle('dark-mode', isDark);
        document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
        document.body.classList.toggle('dark-mode', isDark);
        userPreferences.darkMode = isDark;
        if (elements.themeToggle) elements.themeToggle.checked = isDark;
        const pToggle = document.getElementById('btn-profile-toggle-theme');
        const pIcon = document.getElementById('profile-theme-icon');
        const pSub = document.getElementById('profile-theme-sub');
        if (pToggle) pToggle.setAttribute('aria-pressed', isDark ? 'true' : 'false');
        if (pIcon) pIcon.className = isDark ? 'ri-moon-clear-line' : 'ri-sun-line';
        if (pSub) pSub.textContent = isDark ? 'Dark Mode' : 'Light Mode';
        if (persist) {
            savePreferences();
            updateChart();
        }
    }

    // Preferences Logic ==============================
    const initPreferences = () => {
        const saved = localStorage.getItem('appPreferences');
        if (saved) userPreferences = { ...userPreferences, ...JSON.parse(saved) };

        // Apply Font
        applyFont(userPreferences.font || 'modern');
        // Apply Compact Mode
        applyCompactMode(userPreferences.compactMode || false);
        // Apply Dark Mode
        applyDarkModeState(Boolean(userPreferences.darkMode), false);
        // Apply Units
        applyUnits(userPreferences.units || 'kg');
        // Apply Avatar
        applyAvatar(userPreferences.avatar, userPreferences.avatarType);

        setupPreferenceListeners();
        initPersonalData();
    };

    const setupPreferenceListeners = () => {
        // Font
        document.querySelectorAll('.segment-btn[data-font]').forEach(btn => {
            btn.addEventListener('click', () => {
                const font = btn.dataset.font;
                userPreferences.font = font;
                applyFont(font);
                savePreferences();
            });
        });

        // Compact Mode
        const compactToggle = document.getElementById('compact-toggle');
        if (compactToggle) {
            compactToggle.checked = userPreferences.compactMode;
            compactToggle.addEventListener('change', (e) => {
                userPreferences.compactMode = e.target.checked;
                applyCompactMode(e.target.checked);
                savePreferences();
            });
        }

        // Units
        const unitToggle = document.getElementById('unit-toggle');
        if (unitToggle) {
            unitToggle.checked = userPreferences.units === 'lbs';
            unitToggle.addEventListener('change', (e) => {
                userPreferences.units = e.target.checked ? 'lbs' : 'kg';
                applyUnits(userPreferences.units);
                savePreferences();
            });
        }

        // Strength Standard
        const strengthStandardSelect = document.getElementById('strength-standard-select');
        if (strengthStandardSelect) {
            strengthStandardSelect.value = userPreferences.strengthStandard || 'average';
            strengthStandardSelect.addEventListener('change', (e) => {
                userPreferences.strengthStandard = e.target.value;
                savePreferences();
                updatePRSection(); // Re-render PR badges on change
            });
            if (typeof applyCustomDropdown === 'function') {
                applyCustomDropdown(strengthStandardSelect);
            }
        }

        // Workout Input Style
        document.querySelectorAll('.segment-btn[data-input-style]').forEach(btn => {
            // Mark the active button based on saved preference
            if (btn.dataset.inputStyle === (userPreferences.workoutInputStyle || 'standard')) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
            btn.addEventListener('click', () => {
                document.querySelectorAll('.segment-btn[data-input-style]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                userPreferences.workoutInputStyle = btn.dataset.inputStyle;
                savePreferences();
                // Notify log workout section of style change
                if (typeof applyWorkoutInputStyle === 'function') applyWorkoutInputStyle(userPreferences.workoutInputStyle);
            });
        });

        // Avatar Upload with Cropper.js
        const fileInput = document.getElementById('avatar-upload');
        const uploadBtn = document.getElementById('btn-upload-avatar');
        const emojiBtn = document.getElementById('btn-emoji-avatar');

        // Cropper elements
        const modalCropAvatar = document.getElementById('modal-crop-avatar');
        const cropTarget = document.getElementById('crop-target');
        const btnCropCancel = document.getElementById('btn-crop-cancel');
        const btnCropUse = document.getElementById('btn-crop-use');
        const btnRotateLeft = document.getElementById('btn-crop-rotate-left');
        const btnRotateRight = document.getElementById('btn-crop-rotate-right');
        const cropErrorMsg = document.getElementById('crop-error-msg');

        let cropperInstance = null;

        if (uploadBtn && fileInput && modalCropAvatar) {
            uploadBtn.addEventListener('click', () => fileInput.click());

            fileInput.addEventListener('change', (e) => {
                const file = e.target.files[0];
                if (file) {
                    const reader = new FileReader();
                    reader.onload = (ev) => {
                        // Open modal
                        modalCropAvatar.classList.remove('hidden');
                        cropErrorMsg.style.display = 'none';
                        cropTarget.src = ev.target.result;

                        if (cropperInstance) {
                            cropperInstance.destroy();
                        }

                        // Initialize cropper
                        cropperInstance = new Cropper(cropTarget, {
                            aspectRatio: 1,
                            viewMode: 1,
                            dragMode: 'move',
                            checkOrientation: true,
                        });
                    };
                    reader.readAsDataURL(file);
                }
            });

            btnCropCancel.addEventListener('click', () => {
                if (cropperInstance) {
                    cropperInstance.destroy();
                    cropperInstance = null;
                }
                modalCropAvatar.classList.add('hidden');
                fileInput.value = ''; // allow re-selecting same file
            });

            btnRotateLeft.addEventListener('click', () => {
                if (cropperInstance) cropperInstance.rotate(-90);
            });

            btnRotateRight.addEventListener('click', () => {
                if (cropperInstance) cropperInstance.rotate(90);
            });

            btnCropUse.addEventListener('click', () => {
                if (!cropperInstance) return;

                // Set loading state
                const originalText = btnCropUse.innerHTML;
                btnCropUse.innerHTML = '<i class="ri-loader-4-line ri-spin"></i> Processing...';
                btnCropUse.disabled = true;
                cropErrorMsg.style.display = 'none';

                const canvas = cropperInstance.getCroppedCanvas({ width: 512, height: 512 });
                if (!canvas) {
                    cropErrorMsg.textContent = 'Failed to crop image.';
                    cropErrorMsg.style.display = 'block';
                    btnCropUse.innerHTML = originalText;
                    btnCropUse.disabled = false;
                    return;
                }

                // Attempt to compress
                let quality = 0.8;

                const processBlob = (blob) => {
                    const reader = new FileReader();
                    reader.onload = (ev) => {
                        const base64Data = ev.target.result;
                        // Approximate size in bytes (Base64 is ~4/3 of binary size)
                        const sizeKB = (base64Data.length * 0.75) / 1024;

                        if (sizeKB > 400 && quality > 0.4) {
                            // Retry with lower quality
                            quality -= 0.2;
                            canvas.toBlob(processBlob, 'image/jpeg', quality);
                            return;
                        } else if (sizeKB > 1000) {
                            // Failsafe against absolute limit
                            cropErrorMsg.textContent = 'Image too large. Please select a simpler image.';
                            cropErrorMsg.style.display = 'block';
                            btnCropUse.innerHTML = originalText;
                            btnCropUse.disabled = false;
                            return;
                        }

                        // Proceed to save
                        userPreferences.avatar = base64Data;
                        userPreferences.avatarType = 'image';
                        applyAvatar(userPreferences.avatar, 'image');
                        savePreferences();

                        // Sync with Firestore
                        if (currentUserProfile && auth.currentUser) {
                            currentUserProfile.avatar = userPreferences.avatar;
                            currentUserProfile.avatarType = 'image';

                            setDoc(doc(db, "users", auth.currentUser.uid), {
                                avatar: userPreferences.avatar,
                                avatarType: 'image'
                            }, { merge: true }).then(() => {
                                // Success
                                showNotification("Profile photo updated successfully", "success");
                                if (cropperInstance) {
                                    cropperInstance.destroy();
                                    cropperInstance = null;
                                }
                                modalCropAvatar.classList.add('hidden');
                                fileInput.value = '';
                                btnCropUse.innerHTML = originalText;
                                btnCropUse.disabled = false;
                            }).catch((err) => {
                                console.error('Error saving avatar:', err);
                                cropErrorMsg.textContent = 'Failed to upload. Please try again.';
                                cropErrorMsg.style.display = 'block';
                                btnCropUse.innerHTML = originalText;
                                btnCropUse.disabled = false;
                            });
                        } else {
                            // Not logged in, just close modal
                            showNotification("Profile photo updated successfully", "success");
                            if (cropperInstance) {
                                cropperInstance.destroy();
                                cropperInstance = null;
                            }
                            modalCropAvatar.classList.add('hidden');
                            fileInput.value = '';
                            btnCropUse.innerHTML = originalText;
                            btnCropUse.disabled = false;
                        }
                    };
                    reader.readAsDataURL(blob);
                };

                canvas.toBlob(processBlob, 'image/jpeg', quality);
            });
        }

        if (emojiBtn) {
            emojiBtn.addEventListener('click', () => {
                const emoji = prompt("Enter an emoji for your avatar:", "🦁");
                if (emoji) {
                    userPreferences.avatar = emoji;
                    userPreferences.avatarType = 'emoji';
                    applyAvatar(emoji, 'emoji');
                    savePreferences();

                    // Sync with Firestore
                    if (currentUserProfile && auth.currentUser) {
                        currentUserProfile.avatar = emoji;
                        currentUserProfile.avatarType = 'emoji';
                        setDoc(doc(db, "users", auth.currentUser.uid), {
                            avatar: emoji,
                            avatarType: 'emoji'
                        }, { merge: true });
                    }
                }
            });
        }
    };

    const applyFont = (font) => {
        document.body.classList.remove('font-modern', 'font-tech', 'font-classic');
        document.body.classList.add(`font-${font}`);

        // Update UI state
        document.querySelectorAll('.segment-btn[data-font]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.font === font);
        });
    };

    const applyCompactMode = (isCompact) => {
        document.body.classList.toggle('mode-compact', isCompact);
    };

    const applyUnits = (unit) => {
        const isLbs = unit === 'lbs';
        document.getElementById('unit-label-kg')?.classList.toggle('active', !isLbs);
        document.getElementById('unit-label-lbs')?.classList.toggle('active', isLbs);

        // Update labels throughout app
        const inputs = document.querySelectorAll('label[for="weight"]');
        inputs.forEach(l => l.innerHTML = `Weight (${unit}):`);
        const inputs2 = document.querySelectorAll('input[id*="weight"]:not(#recipe-weight-input)');
        inputs2.forEach(i => i.placeholder = unit === 'lbs' ? 'Weight (lbs)' : 'Weight (kg)');

        // Update personal data weight unit
        const pdWeightUnit = document.getElementById('pd-weight-unit');
        if (pdWeightUnit) pdWeightUnit.textContent = unit;
        const pdWeightInput = document.getElementById('pd-weight');
        if (pdWeightInput) pdWeightInput.placeholder = unit === 'lbs' ? 'Weight (lbs)' : 'Weight (kg)';

        // Refresh UI
        updateAllUI();
        if (typeof updateWheelUnitDisplay === 'function') updateWheelUnitDisplay(unit);
    };

    const applyAvatar = (content, type) => {
        if (!content) return;

        const headerAvatar = document.querySelector('.header-right .header-avatar');
        const headerProfileDiv = document.querySelector('.header-right .profile-pic');
        const preview = document.getElementById('avatar-preview-settings');
        const oldEmoji = document.getElementById('emoji-preview');
        if (oldEmoji) oldEmoji.remove();

        if (type === 'image') {
            if (headerAvatar) {
                headerAvatar.src = content;
                headerAvatar.style.display = 'block';
            }
            if (headerProfileDiv) {
                headerProfileDiv.innerHTML = `<img class="header-avatar" src="${content}" style="width:100%; height:100%; object-fit:cover;">`;
            }

            if (preview) {
                preview.src = content;
                preview.style.display = 'block';
            }
        } else {
            const emojiHTML = `<div style="font-size: 1.5rem; display:flex; justify-content:center; align-items:center; height:100%;">${content}</div>`;
            if (headerProfileDiv) {
                headerProfileDiv.innerHTML = emojiHTML;
            }
            if (preview) {
                preview.style.display = 'none';
                preview.parentNode.insertAdjacentHTML('afterbegin', `<div id="emoji-preview" class="avatar-emoji-display">${content}</div>`);
            }
        }
    };

    const savePreferences = () => {
        localStorage.setItem('appPreferences', JSON.stringify(userPreferences));
    };

    // ==========================================
    // PERSONAL DATA MANAGEMENT & CROSS-TOOL AUTO-SYNC
    // ==========================================

    const getPersonalData = () => {
        if (userPreferences.personalData && typeof userPreferences.personalData === 'object') {
            return userPreferences.personalData;
        }
        const local = localStorage.getItem('personalData');
        if (local) {
            try {
                userPreferences.personalData = JSON.parse(local);
                return userPreferences.personalData;
            } catch (e) { }
        }
        return {
            gender: 'male',
            age: '',
            height: '',
            heightUnit: 'cm',
            heightFt: '',
            heightIn: '',
            weight: '',
            activityLevel: 'moderate',
            neck: '',
            waist: '',
            hip: ''
        };
    };

    const updateSaveButtonState = () => {
        const btnSave = document.getElementById('btn-save-personal-data');
        if (!btnSave) return;
        const pd = getPersonalData() || {};

        const unitVal = document.getElementById('pd-height-unit-val');
        const curGender = document.getElementById('pd-gender')?.value || 'male';
        const curAge = document.getElementById('pd-age')?.value?.trim() || '';
        const curUnit = unitVal?.value || 'cm';
        const curHeightCm = document.getElementById('pd-height-cm')?.value?.trim() || '';
        const curHeightFt = document.getElementById('pd-height-ft')?.value?.trim() || '';
        const curHeightIn = document.getElementById('pd-height-in')?.value?.trim() || '';
        const curWeight = document.getElementById('pd-weight')?.value?.trim() || '';
        const curActivity = document.getElementById('pd-activity')?.value || 'moderate';
        const curNeck = document.getElementById('pd-neck')?.value?.trim() || '';
        const curWaist = document.getElementById('pd-waist')?.value?.trim() || '';
        const curHip = document.getElementById('pd-hip')?.value?.trim() || '';

        const savedGender = pd.gender || 'male';
        const savedAge = (pd.age !== undefined && pd.age !== null && pd.age !== '') ? String(pd.age) : '';
        const savedUnit = pd.heightUnit || 'cm';
        const savedHeightCm = (pd.height !== undefined && pd.height !== null && pd.height !== '') ? String(pd.height) : '';
        const savedHeightFt = (pd.heightFt !== undefined && pd.heightFt !== null && pd.heightFt !== '') ? String(pd.heightFt) : '';
        const savedHeightIn = (pd.heightIn !== undefined && pd.heightIn !== null && pd.heightIn !== '') ? String(pd.heightIn) : '';
        const savedWeight = (pd.weight !== undefined && pd.weight !== null && pd.weight !== '') ? String(pd.weight) : '';
        const savedActivity = pd.activityLevel || 'moderate';
        const savedNeck = (pd.neck !== undefined && pd.neck !== null && pd.neck !== '') ? String(pd.neck) : '';
        const savedWaist = (pd.waist !== undefined && pd.waist !== null && pd.waist !== '') ? String(pd.waist) : '';
        const savedHip = (pd.hip !== undefined && pd.hip !== null && pd.hip !== '') ? String(pd.hip) : '';

        let isHeightChanged = false;
        if (curUnit !== savedUnit) {
            isHeightChanged = true;
        } else if (curUnit === 'cm') {
            isHeightChanged = (curHeightCm !== savedHeightCm);
        } else {
            isHeightChanged = (curHeightFt !== savedHeightFt || curHeightIn !== savedHeightIn);
        }

        const isChanged = (
            curGender !== savedGender ||
            curAge !== savedAge ||
            isHeightChanged ||
            curWeight !== savedWeight ||
            curActivity !== savedActivity ||
            curNeck !== savedNeck ||
            curWaist !== savedWaist ||
            (curGender === 'female' ? (curHip !== savedHip) : false)
        );

        btnSave.disabled = !isChanged;
    };

    const populatePersonalDataUI = () => {
        const pd = getPersonalData();
        const genderSelect = document.getElementById('pd-gender');
        const ageInput = document.getElementById('pd-age');
        const heightCmInput = document.getElementById('pd-height-cm');
        const heightFtInput = document.getElementById('pd-height-ft');
        const heightInInput = document.getElementById('pd-height-in');
        const weightInput = document.getElementById('pd-weight');
        const weightUnit = document.getElementById('pd-weight-unit');
        const activitySelect = document.getElementById('pd-activity');
        const neckInput = document.getElementById('pd-neck');
        const waistInput = document.getElementById('pd-waist');
        const hipInput = document.getElementById('pd-hip');
        const hipField = document.getElementById('pd-hip-field');
        const measurementsGrid = document.getElementById('pd-measurements-grid');
        const heightCmWrap = document.getElementById('pd-height-cm-wrap');
        const heightFtWrap = document.getElementById('pd-height-ft-wrap');
        const cmBtn = document.getElementById('pd-unit-cm-btn');
        const ftBtn = document.getElementById('pd-unit-ft-btn');
        const unitVal = document.getElementById('pd-height-unit-val');

        let heightCm = pd.height;
        let heightFt = pd.heightFt;
        let heightIn = pd.heightIn;

        if (heightFt !== undefined || heightIn !== undefined) {
            const ftNum = parseFloat(heightFt) || 0;
            const inNum = parseFloat(heightIn) || 0;
            if (ftNum > 0 || inNum > 0) {
                if (!heightCm) heightCm = Math.round(((ftNum * 12) + inNum) * 2.54);
            }
        } else if (heightCm !== undefined) {
            const cmNum = parseFloat(heightCm) || 0;
            if (cmNum > 0) {
                const totalIn = cmNum / 2.54;
                if (heightFt === undefined) heightFt = Math.floor(totalIn / 12);
                if (heightIn === undefined) heightIn = Math.round(totalIn % 12);
            }
        }

        if (genderSelect && pd.gender) genderSelect.value = pd.gender;
        if (ageInput && pd.age !== undefined) ageInput.value = pd.age;
        if (heightCmInput && heightCm !== undefined) heightCmInput.value = heightCm;
        if (heightFtInput && heightFt !== undefined) heightFtInput.value = heightFt;
        if (heightInInput && heightIn !== undefined) heightInInput.value = heightIn;
        if (weightInput && pd.weight !== undefined) weightInput.value = pd.weight;
        if (weightUnit) weightUnit.textContent = userPreferences.units || 'kg';
        if (activitySelect && pd.activityLevel) activitySelect.value = pd.activityLevel;
        if (neckInput && pd.neck !== undefined) neckInput.value = pd.neck;
        if (waistInput && pd.waist !== undefined) waistInput.value = pd.waist;
        if (hipInput && pd.hip !== undefined) hipInput.value = pd.hip;

        if (typeof applyCustomDropdown === 'function') {
            if (genderSelect) applyCustomDropdown(genderSelect);
            if (activitySelect) applyCustomDropdown(activitySelect);
        }

        // Height unit toggle
        const isFt = pd.heightUnit === 'ft';
        if (unitVal) unitVal.value = isFt ? 'ft' : 'cm';
        if (isFt) {
            if (ftBtn) ftBtn.classList.add('active');
            if (cmBtn) cmBtn.classList.remove('active');
            if (heightCmWrap) heightCmWrap.classList.add('hidden');
            if (heightFtWrap) heightFtWrap.classList.remove('hidden');
        } else {
            if (cmBtn) cmBtn.classList.add('active');
            if (ftBtn) ftBtn.classList.remove('active');
            if (heightFtWrap) heightFtWrap.classList.add('hidden');
            if (heightCmWrap) heightCmWrap.classList.remove('hidden');
        }

        // Hip field visibility based on gender
        const isFemale = (pd.gender === 'female');
        if (hipField) {
            if (isFemale) hipField.classList.remove('hidden');
            else hipField.classList.add('hidden');
        }
        if (measurementsGrid) {
            if (isFemale) measurementsGrid.classList.add('has-female');
            else measurementsGrid.classList.remove('has-female');
        }

        updateSaveButtonState();
    };

    const syncPersonalDataToTools = () => {
        const pd = getPersonalData();
        if (!pd) return;

        let heightCm = pd.height;
        let heightFt = pd.heightFt;
        let heightIn = pd.heightIn;

        if (heightFt !== undefined || heightIn !== undefined) {
            const ftNum = parseFloat(heightFt) || 0;
            const inNum = parseFloat(heightIn) || 0;
            if (ftNum > 0 || inNum > 0) {
                if (!heightCm) heightCm = Math.round(((ftNum * 12) + inNum) * 2.54);
            }
        } else if (heightCm !== undefined) {
            const cmNum = parseFloat(heightCm) || 0;
            if (cmNum > 0) {
                const totalIn = cmNum / 2.54;
                if (heightFt === undefined) heightFt = Math.floor(totalIn / 12);
                if (heightIn === undefined) heightIn = Math.round(totalIn % 12);
            }
        }

        // 1. Sync to BMI Calculator
        const bmiHeight = document.getElementById('bmi-height');
        const bmiHeightFt = document.getElementById('bmi-height-ft');
        const bmiHeightIn = document.getElementById('bmi-height-in');
        const bmiWeight = document.getElementById('bmi-weight');

        if (bmiHeight && heightCm) bmiHeight.value = heightCm;
        if (bmiHeightFt && heightFt) bmiHeightFt.value = heightFt;
        if (bmiHeightIn && heightIn !== undefined) bmiHeightIn.value = heightIn;
        if (bmiWeight && pd.weight) bmiWeight.value = pd.weight;

        setBmiHeightUnit(pd.heightUnit || 'cm');

        // 2. Sync to Body Fat % Calculator
        const bfGender = document.getElementById('bf-gender');
        const bfHeight = document.getElementById('bf-height');
        const bfHeightFt = document.getElementById('bf-height-ft');
        const bfHeightIn = document.getElementById('bf-height-in');
        const bfWaist = document.getElementById('bf-waist');
        const bfNeck = document.getElementById('bf-neck');
        const bfHip = document.getElementById('bf-hip');
        const bfFemaleInputs = document.getElementById('bf-female-inputs');

        if (bfGender && pd.gender) {
            bfGender.value = pd.gender;
            if (bfFemaleInputs) {
                if (pd.gender === 'female') bfFemaleInputs.classList.remove('hidden');
                else bfFemaleInputs.classList.add('hidden');
            }
        }

        if (bfHeight && heightCm) bfHeight.value = heightCm;
        if (bfHeightFt && heightFt) bfHeightFt.value = heightFt;
        if (bfHeightIn && heightIn !== undefined) bfHeightIn.value = heightIn;
        if (bfWaist && pd.waist) bfWaist.value = pd.waist;
        if (bfNeck && pd.neck) bfNeck.value = pd.neck;
        if (bfHip && pd.hip) bfHip.value = pd.hip;

        setBfHeightUnit(pd.heightUnit || 'cm');

        // 3. Sync to Calorie Questionnaire
        const cqAge = document.getElementById('cq-age');
        const cqGender = document.getElementById('cq-gender');
        const cqHeightCm = document.getElementById('cq-height-cm');
        const cqHeightFt = document.getElementById('cq-height-ft');
        const cqHeightIn = document.getElementById('cq-height-in');
        const cqWeight = document.getElementById('cq-weight');
        const cqActivity = document.getElementById('cq-activity');
        const cqCmRadio = document.querySelector('input[name="cq-height-unit"][value="cm"]');
        const cqFtRadio = document.querySelector('input[name="cq-height-unit"][value="ft"]');
        const cqCmWrap = document.getElementById('cq-height-cm-wrapper');
        const cqFtWrap = document.getElementById('cq-height-ft-wrapper');

        if (cqAge && pd.age) cqAge.value = pd.age;
        if (cqGender && pd.gender) {
            cqGender.value = pd.gender;
            const cqGenderText = document.querySelector('#cq-gender-wrapper .custom-select-trigger span');
            if (cqGenderText) cqGenderText.textContent = pd.gender.charAt(0).toUpperCase() + pd.gender.slice(1);
        }
        if (cqWeight && pd.weight) cqWeight.value = pd.weight;
        if (cqActivity && pd.activityLevel) {
            cqActivity.value = pd.activityLevel;
            const cqActivityText = document.querySelector('#cq-activity-wrapper .custom-select-trigger span');
            if (cqActivityText) {
                const opt = document.querySelector(`#cq-activity-wrapper .custom-option[data-value="${pd.activityLevel}"]`);
                if (opt) cqActivityText.textContent = opt.textContent;
            }
        }

        if (cqHeightCm && heightCm) cqHeightCm.value = heightCm;
        if (cqHeightFt && heightFt) cqHeightFt.value = heightFt;
        if (cqHeightIn && heightIn !== undefined) cqHeightIn.value = heightIn;

        if (pd.heightUnit === 'ft') {
            if (cqFtRadio) cqFtRadio.checked = true;
            if (cqCmWrap) cqCmWrap.classList.add('hidden');
            if (cqFtWrap) cqFtWrap.classList.remove('hidden');
        } else {
            if (cqCmRadio) cqCmRadio.checked = true;
            if (cqFtWrap) cqFtWrap.classList.add('hidden');
            if (cqCmWrap) cqCmWrap.classList.remove('hidden');
        }

        // Auto-calculate BMI & Body Fat % immediately with auto-filled values
        if (typeof autoCalculateBMI === 'function') autoCalculateBMI(false);
        if (typeof autoCalculateBodyFat === 'function') autoCalculateBodyFat(false);
    };

    const savePersonalData = async (data, showToast = true) => {
        userPreferences.personalData = { ...getPersonalData(), ...data };

        // Keep top-level preferences in sync
        if (data.weight) userPreferences.weight = parseFloat(data.weight);
        if (data.age) userPreferences.age = parseInt(data.age);
        if (data.gender) userPreferences.gender = data.gender;
        if (data.activityLevel) userPreferences.activityLevel = data.activityLevel;

        localStorage.setItem('personalData', JSON.stringify(userPreferences.personalData));
        localStorage.setItem('appPreferences', JSON.stringify(userPreferences));

        if (typeof auth !== 'undefined' && auth.currentUser) {
            try {
                // Save to private subcollection: users/{uid}/private/data (Only owner can read/write)
                const privateDataRef = doc(db, "users", auth.currentUser.uid, "private", "data");
                await setDoc(privateDataRef, { personalData: userPreferences.personalData }, { merge: true });
                if (currentUserProfile) {
                    currentUserProfile.personalData = userPreferences.personalData;
                }
            } catch (e) {
                console.warn("Firestore private personalData save warning:", e);
            }
        }

        populatePersonalDataUI();
        syncPersonalDataToTools();

        if (showToast) {
            showNotification("Personal data saved & synced across tools!", "success");
        }
    };

    const initPersonalData = () => {
        // Height unit toggle buttons (CM / FT)
        const cmBtn = document.getElementById('pd-unit-cm-btn');
        const ftBtn = document.getElementById('pd-unit-ft-btn');
        const unitVal = document.getElementById('pd-height-unit-val');
        const heightCmWrap = document.getElementById('pd-height-cm-wrap');
        const heightFtWrap = document.getElementById('pd-height-ft-wrap');
        const heightCmInput = document.getElementById('pd-height-cm');
        const heightFtInput = document.getElementById('pd-height-ft');
        const heightInInput = document.getElementById('pd-height-in');

        const setHeightUnit = (unit) => {
            if (unit === 'ft') {
                if (ftBtn) ftBtn.classList.add('active');
                if (cmBtn) cmBtn.classList.remove('active');
                if (unitVal) unitVal.value = 'ft';
                if (heightCmWrap) heightCmWrap.classList.add('hidden');
                if (heightFtWrap) heightFtWrap.classList.remove('hidden');

                // Convert CM to FT/IN if CM is filled
                const cmVal = parseFloat(heightCmInput?.value) || 0;
                if (cmVal > 0) {
                    const totalInches = cmVal / 2.54;
                    const feet = Math.floor(totalInches / 12);
                    const inches = Math.round(totalInches % 12);
                    if (heightFtInput) heightFtInput.value = feet;
                    if (heightInInput) heightInInput.value = inches;
                }
            } else {
                if (cmBtn) cmBtn.classList.add('active');
                if (ftBtn) ftBtn.classList.remove('active');
                if (unitVal) unitVal.value = 'cm';
                if (heightFtWrap) heightFtWrap.classList.add('hidden');
                if (heightCmWrap) heightCmWrap.classList.remove('hidden');

                // Convert FT/IN to CM if FT/IN filled
                const ftVal = parseFloat(heightFtInput?.value) || 0;
                const inVal = parseFloat(heightInInput?.value) || 0;
                if (ftVal > 0 || inVal > 0) {
                    const cmVal = Math.round(((ftVal * 12) + inVal) * 2.54);
                    if (heightCmInput) heightCmInput.value = cmVal;
                }
            }
            updateSaveButtonState();
        };

        if (cmBtn) cmBtn.addEventListener('click', () => setHeightUnit('cm'));
        if (ftBtn) ftBtn.addEventListener('click', () => setHeightUnit('ft'));

        // Gender toggle for hip field
        const genderSelect = document.getElementById('pd-gender');
        const hipField = document.getElementById('pd-hip-field');
        const measurementsGrid = document.getElementById('pd-measurements-grid');

        const updateHipVisibility = () => {
            const isFemale = (genderSelect?.value === 'female');
            if (hipField) {
                if (isFemale) hipField.classList.remove('hidden');
                else hipField.classList.add('hidden');
            }
            if (measurementsGrid) {
                if (isFemale) measurementsGrid.classList.add('has-female');
                else measurementsGrid.classList.remove('has-female');
            }
        };

        if (genderSelect) {
            genderSelect.addEventListener('change', () => {
                updateHipVisibility();
                updateSaveButtonState();
            });
        }

        // Remove error state and update button active state on input/change
        document.querySelectorAll('#personal-data-form input, #personal-data-form select').forEach(el => {
            el.addEventListener('input', () => {
                el.classList.remove('pd-input-error');
                updateSaveButtonState();
            });
            el.addEventListener('change', () => {
                el.classList.remove('pd-input-error');
                updateSaveButtonState();
            });
        });

        // Save Button listener with full validation
        const btnSave = document.getElementById('btn-save-personal-data');
        if (btnSave) {
            btnSave.addEventListener('click', () => {
                // Clear any previous error styling
                document.querySelectorAll('#personal-data-form .pd-input').forEach(el => el.classList.remove('pd-input-error'));

                const gender = document.getElementById('pd-gender')?.value || 'male';
                const ageInput = document.getElementById('pd-age');
                const ageVal = ageInput?.value?.trim();
                const weightInput = document.getElementById('pd-weight');
                const weightVal = weightInput?.value?.trim();
                const heightUnit = unitVal?.value || 'cm';
                const heightCmInput = document.getElementById('pd-height-cm');
                const heightCmVal = heightCmInput?.value?.trim();
                const heightFtInput = document.getElementById('pd-height-ft');
                const heightFtVal = heightFtInput?.value?.trim();
                const heightInInput = document.getElementById('pd-height-in');
                const heightInVal = heightInInput?.value?.trim();
                const activityLevel = document.getElementById('pd-activity')?.value || 'moderate';
                const neckInput = document.getElementById('pd-neck');
                const neckVal = neckInput?.value?.trim();
                const waistInput = document.getElementById('pd-waist');
                const waistVal = waistInput?.value?.trim();
                const hipInput = document.getElementById('pd-hip');
                const hipVal = hipInput?.value?.trim();

                // ── Strict Validation ──

                // 1. Validate Age
                const parsedAge = parseInt(ageVal);
                if (!ageVal || isNaN(parsedAge) || parsedAge < 10 || parsedAge > 120) {
                    if (ageInput) {
                        ageInput.classList.add('pd-input-error');
                        ageInput.focus();
                    }
                    return showNotification("Please enter a valid age (10 - 120 yrs)", "error");
                }

                // 2. Validate Height
                let computedCm = '';
                if (heightUnit === 'cm') {
                    const parsedCm = parseFloat(heightCmVal);
                    if (!heightCmVal || isNaN(parsedCm) || parsedCm < 50 || parsedCm > 260) {
                        if (heightCmInput) {
                            heightCmInput.classList.add('pd-input-error');
                            heightCmInput.focus();
                        }
                        return showNotification("Please enter your height in cm (50 - 260 cm)", "error");
                    }
                    computedCm = parsedCm;
                } else {
                    const parsedFt = parseFloat(heightFtVal);
                    const parsedIn = parseFloat(heightInVal) || 0;
                    if (!heightFtVal || isNaN(parsedFt) || parsedFt < 1 || parsedFt > 8 || parsedIn < 0 || parsedIn >= 12) {
                        if (heightFtInput) {
                            heightFtInput.classList.add('pd-input-error');
                            heightFtInput.focus();
                        }
                        return showNotification("Please enter a valid height in feet (1-8) and inches (0-11)", "error");
                    }
                    computedCm = Math.round(((parsedFt * 12) + parsedIn) * 2.54 * 10) / 10;
                }

                // 3. Validate Weight
                const parsedWeight = parseFloat(weightVal);
                if (!weightVal || isNaN(parsedWeight) || parsedWeight < 20 || parsedWeight > 500) {
                    if (weightInput) {
                        weightInput.classList.add('pd-input-error');
                        weightInput.focus();
                    }
                    return showNotification("Please enter a valid weight (20 - 500)", "error");
                }

                // 4. Validate Neck
                const parsedNeck = parseFloat(neckVal);
                if (!neckVal || isNaN(parsedNeck) || parsedNeck < 15 || parsedNeck > 100) {
                    if (neckInput) {
                        neckInput.classList.add('pd-input-error');
                        neckInput.focus();
                    }
                    return showNotification("Please enter your neck measurement (15 - 100 cm)", "error");
                }

                // 5. Validate Waist
                const parsedWaist = parseFloat(waistVal);
                if (!waistVal || isNaN(parsedWaist) || parsedWaist < 30 || parsedWaist > 250) {
                    if (waistInput) {
                        waistInput.classList.add('pd-input-error');
                        waistInput.focus();
                    }
                    return showNotification("Please enter your waist measurement (30 - 250 cm)", "error");
                }

                // 6. Validate Hip (Females only)
                if (gender === 'female') {
                    const parsedHip = parseFloat(hipVal);
                    if (!hipVal || isNaN(parsedHip) || parsedHip < 30 || parsedHip > 250) {
                        if (hipInput) {
                            hipInput.classList.add('pd-input-error');
                            hipInput.focus();
                        }
                        return showNotification("Please enter your hip measurement (required for females)", "error");
                    }
                }

                // All criteria fulfilled -> Proceed to save
                const newData = {
                    gender: gender,
                    age: parsedAge,
                    height: computedCm,
                    heightUnit: heightUnit,
                    heightFt: heightFtVal ? parseFloat(heightFtVal) : '',
                    heightIn: heightInVal ? parseFloat(heightInVal) : '',
                    weight: parsedWeight,
                    activityLevel: activityLevel,
                    neck: parsedNeck,
                    waist: parsedWaist,
                    hip: gender === 'female' ? parseFloat(hipVal) : ''
                };

                savePersonalData(newData, true);
            });
        }

        populatePersonalDataUI();
        syncPersonalDataToTools();
    };


    // Helper to convert hex to rgba for the background glow
    const hexToRgba = (hex, alpha) => {
        let c;
        if (/^#([A-Fa-f0-9]{3}){1,2}$/.test(hex)) {
            c = hex.substring(1).split('');
            if (c.length == 3) {
                c = [c[0], c[0], c[1], c[1], c[2], c[2]];
            }
            c = '0x' + c.join('');
            return 'rgba(' + [(c >> 16) & 255, (c >> 8) & 255, c & 255].join(',') + ',' + alpha + ')';
        }
        return hex; // Fallback
    };

    let routinesModule = null;
    let gamificationModule = null;

    // ==========================================
    // DIET MODE: AI FOOD SCANNER LOGIC
    // ==========================================
    const initAIFoodScanner = () => {
        let selectedFile = null;

        // ── S24 Fix: Recover from Android tab discard ──
        // If the browser killed our tab while camera was open,
        // sessionStorage will still have the flag on page reload.
        const SCAN_PENDING_KEY = 'fittrack_scan_pending';

        if (sessionStorage.getItem(SCAN_PENDING_KEY)) {
            sessionStorage.removeItem(SCAN_PENDING_KEY);
            // Tab was discarded while camera was open — nudge user back to scan view
            setTimeout(() => {
                showNotification('Camera session was interrupted. Please try scanning again.', 'info');
                // Auto-navigate back to AI scan view if possible
                const addMealNav = document.querySelector('.nav-item[data-target="view-diet-add-meal"]');
                if (addMealNav) {
                    addMealNav.click();
                    const scanBtn = document.querySelector('.add-meal-toggle-btn[data-subview="ai-scan"]');
                    if (scanBtn) scanBtn.click();
                }
            }, 500);
        }

        const scanInputCam = document.getElementById('ai-scan-file-input-cam');
        const scanInputGal = document.getElementById('ai-scan-file-input-gal');
        const btnScanCam = document.getElementById('btn-scan-cam');
        const btnScanGal = document.getElementById('btn-scan-gal');

        if (btnScanCam && scanInputCam) {
            btnScanCam.addEventListener('click', (e) => {
                e.stopPropagation();
                sessionStorage.setItem(SCAN_PENDING_KEY, '1');
                scanInputCam.click();
            });
        }

        if (btnScanGal && scanInputGal) {
            btnScanGal.addEventListener('click', (e) => {
                e.stopPropagation();
                sessionStorage.setItem(SCAN_PENDING_KEY, '1');
                scanInputGal.click();
            });
        }

        const resetScanState = () => {
            selectedFile = null;
            if (scanInputCam) scanInputCam.value = '';
            if (scanInputGal) scanInputGal.value = '';
            if (elements.scanPreQty) elements.scanPreQty.value = '';
            if (elements.scanPreDetails) elements.scanPreDetails.value = '';
            document.querySelectorAll('.fs-quick-chip.active').forEach(c => c.classList.remove('active'));

            const dropzoneWrapper = document.querySelector('.fs-dropzone-wrapper');
            if (dropzoneWrapper) dropzoneWrapper.classList.remove('hidden');

            elements.scanUploadZone?.classList.remove('has-preview');
            if (elements.scanPreviewWrapper) elements.scanPreviewWrapper.classList.add('hidden');
            if (elements.scanPreviewImg) {
                elements.scanPreviewImg.classList.add('hidden');
                elements.scanPreviewImg.src = '';
            }
            if (elements.scanPreDetailsCard) {
                elements.scanPreDetailsCard.classList.remove('is-analyzing');
                elements.scanPreDetailsCard.classList.add('hidden');
            }
            if (elements.btnAnalyzeFood) {
                elements.btnAnalyzeFood.innerHTML = '<span class="fs-analyze-btn-text">Analyze meal</span>';
            }
            const photoStatusText = document.getElementById('fs-photo-status-text');
            if (photoStatusText) photoStatusText.textContent = 'Photo ready to scan';

            if (elements.scanResults) elements.scanResults.classList.add('hidden');
            if (elements.scanResultsPhoto) elements.scanResultsPhoto.src = '';
            if (elements.resultsPhotoCalBadge) elements.resultsPhotoCalBadge.textContent = 'Verified by AI';
            if (elements.scanLoader) elements.scanLoader.classList.add('hidden');
            if (elements.scanCorrectionText) elements.scanCorrectionText.value = '';
            if (elements.btnRefineScan) elements.btnRefineScan.disabled = true;

            const scanPage = document.querySelector('.fs-page');
            if (scanPage) {
                scanPage.querySelector('.fs-hero')?.classList.remove('hidden');
                scanPage.querySelector('.fs-dropzone-wrapper')?.classList.remove('hidden');
                scanPage.querySelector('.fs-features')?.classList.remove('hidden');
            }
            const dropInner = elements.scanUploadZone?.querySelector('.fs-dropzone-inner');
            if (dropInner) dropInner.style.display = 'flex';
        };
        window.resetScanState = resetScanState;

        // Dynamic Macro Ratio Bar update
        const updateMacroRatioBar = () => {
            const pro = Math.max(0, parseFloat(elements.scanProtein?.value) || 0);
            const carb = Math.max(0, parseFloat(elements.scanCarbs?.value) || 0);
            const fat = Math.max(0, parseFloat(elements.scanFat?.value) || 0);

            const calProt = pro * 4;
            const calCarb = carb * 4;
            const calFat = fat * 9;
            const totalMacroCals = calProt + calCarb + calFat;

            if (totalMacroCals > 0) {
                const protPct = Math.round((calProt / totalMacroCals) * 100);
                const carbPct = Math.round((calCarb / totalMacroCals) * 100);
                const fatPct = Math.max(0, 100 - protPct - carbPct);

                if (elements.fsBarProt) elements.fsBarProt.style.width = `${protPct}%`;
                if (elements.fsBarCarb) elements.fsBarCarb.style.width = `${carbPct}%`;
                if (elements.fsBarFat) elements.fsBarFat.style.width = `${fatPct}%`;

                if (elements.fsPctProt) elements.fsPctProt.textContent = `${protPct}%`;
                if (elements.fsPctCarb) elements.fsPctCarb.textContent = `${carbPct}%`;
                if (elements.fsPctFat) elements.fsPctFat.textContent = `${fatPct}%`;
            } else {
                if (elements.fsBarProt) elements.fsBarProt.style.width = '33.3%';
                if (elements.fsBarCarb) elements.fsBarCarb.style.width = '33.3%';
                if (elements.fsBarFat) elements.fsBarFat.style.width = '33.4%';

                if (elements.fsPctProt) elements.fsPctProt.textContent = '--%';
                if (elements.fsPctCarb) elements.fsPctCarb.textContent = '--%';
                if (elements.fsPctFat) elements.fsPctFat.textContent = '--%';
            }
        };

        // Live re-calculation when user manually adjusts protein, carbs, or fat
        [elements.scanProtein, elements.scanCarbs, elements.scanFat].forEach(inp => {
            if (inp) inp.addEventListener('input', updateMacroRatioBar);
        });

        if (elements.scanCalories) {
            elements.scanCalories.addEventListener('input', () => {
                if (elements.resultsPhotoCalBadge) {
                    const cals = elements.scanCalories.value.trim();
                    elements.resultsPhotoCalBadge.textContent = cals ? `${cals} kcal detected` : 'Verified by AI';
                }
            });
        }

        if (elements.btnResultsRetake) {
            elements.btnResultsRetake.addEventListener('click', (e) => {
                e.stopPropagation();
                resetScanState();
            });
        }

        // Handle File Selection & Render Preview for both inputs
        const handleFileSelect = (e) => {
            // Clear pending flag — user returned successfully
            sessionStorage.removeItem(SCAN_PENDING_KEY);

            const file = e.target.files[0];
            if (!file) return;

            // Accept any size — large images are auto-compressed before upload
            if (file.size > 5 * 1024 * 1024) {
                showNotification('Large image detected — it will be auto-compressed before scanning.', 'info');
            }

            selectedFile = file;

            // Hide the upload dropzone wrapper & hero so Step 2 card takes center stage
            const dropzoneWrapper = document.querySelector('.fs-dropzone-wrapper');
            if (dropzoneWrapper) dropzoneWrapper.classList.add('hidden');

            const scanPage = document.querySelector('.fs-page');
            if (scanPage) {
                scanPage.querySelector('.fs-hero')?.classList.add('hidden');
                scanPage.querySelector('.fs-features')?.classList.add('hidden');
            }

            if (elements.scanPreviewWrapper) elements.scanPreviewWrapper.classList.remove('hidden');
            if (elements.scanPreviewImg) {
                elements.scanPreviewImg.src = URL.createObjectURL(file);
                elements.scanPreviewImg.classList.remove('hidden');
            }

            // Show Step 2: Meal Details & Quantity Card
            if (elements.scanPreDetailsCard) {
                elements.scanPreDetailsCard.classList.remove('hidden');
            }

            // Reset States
            if (elements.scanResults) elements.scanResults.classList.add('hidden');
            if (elements.scanLoader) elements.scanLoader.classList.add('hidden');
        };

        if (scanInputCam) scanInputCam.addEventListener('change', handleFileSelect);
        if (scanInputGal) scanInputGal.addEventListener('change', handleFileSelect);

        // Retake / Change photo button
        if (elements.btnScanRetake) {
            elements.btnScanRetake.addEventListener('click', (e) => {
                e.stopPropagation();
                resetScanState();
            });
        }

        // Cancel button in pre-details card
        if (elements.btnPreScanCancel) {
            elements.btnPreScanCancel.addEventListener('click', (e) => {
                e.stopPropagation();
                resetScanState();
            });
        }

        // Quick suggestion chips for portion / details
        document.querySelectorAll('.fs-quick-chip').forEach(chip => {
            chip.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const type = chip.getAttribute('data-type');
                const val = chip.getAttribute('data-val');
                if (type === 'qty' && elements.scanPreQty) {
                    if (elements.scanPreQty.value.trim() === val) {
                        elements.scanPreQty.value = '';
                        chip.classList.remove('active');
                    } else {
                        elements.scanPreQty.value = val;
                        document.querySelectorAll('.fs-quick-chip[data-type="qty"]').forEach(c => c.classList.remove('active'));
                        chip.classList.add('active');
                    }
                    elements.scanPreQty.focus();
                } else if (type === 'details' && elements.scanPreDetails) {
                    const current = elements.scanPreDetails.value.trim();
                    if (current.includes(val)) {
                        const updated = current.replace(val, '').replace(/,\s*,/g, ',').replace(/^,\s*|,\s*$/g, '').trim();
                        elements.scanPreDetails.value = updated;
                        chip.classList.remove('active');
                    } else {
                        elements.scanPreDetails.value = current ? `${current}, ${val}` : val;
                        chip.classList.add('active');
                    }
                    elements.scanPreDetails.focus();
                }
            });
        });

        // Clear pending flag if user returns to browser without picking a file
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
                // Small delay — the 'change' event fires slightly after visibility
                setTimeout(() => {
                    sessionStorage.removeItem(SCAN_PENDING_KEY);
                }, 1000);
            }
        });

        // Handle Form Submission -> Compress -> Express API
        if (elements.btnAnalyzeFood) {
            elements.btnAnalyzeFood.addEventListener('click', async () => {
                const user = auth.currentUser;
                if (!user) {
                    showNotification('Please sign in to analyze food.', 'error');
                    return;
                }
                if (!selectedFile) return;

                const qtyHint = (elements.scanPreQty?.value || '').trim();
                const userNotes = (elements.scanPreDetails?.value || '').trim();

                try {
                    // UI Toggle: Option 3 — Seamless in-place analyzing state
                    if (elements.scanPreDetailsCard) {
                        elements.scanPreDetailsCard.classList.add('is-analyzing');
                    }
                    if (elements.btnAnalyzeFood) {
                        elements.btnAnalyzeFood.innerHTML = '<span class="fs-btn-inline-spinner"></span>Analyzing meal...';
                    }
                    const photoStatusText = document.getElementById('fs-photo-status-text');
                    if (photoStatusText) {
                        photoStatusText.textContent = 'Analyzing nutrition...';
                    }

                    const scanPage = document.querySelector('.fs-page');
                    if (scanPage) {
                        scanPage.querySelector('.fs-features')?.classList.add('hidden');
                    }

                    // 1. Compress + Encode Image Client-Side (keeps payload under body limit)
                    const compressImage = (file) => new Promise((resolve, reject) => {
                        const sizeInMB = file.size / (1024 * 1024);
                        let MAX_DIM, QUALITY;
                        if (sizeInMB > 10) {
                            MAX_DIM = 400; QUALITY = 0.5;
                        } else if (sizeInMB > 5) {
                            MAX_DIM = 600; QUALITY = 0.6;
                        } else {
                            MAX_DIM = 800; QUALITY = 0.7;
                        }

                        const img = new Image();
                        const objectUrl = URL.createObjectURL(file);
                        img.onload = () => {
                            try {
                                let { width, height } = img;
                                if (width > MAX_DIM || height > MAX_DIM) {
                                    if (width > height) { height = Math.round(height * MAX_DIM / width); width = MAX_DIM; }
                                    else { width = Math.round(width * MAX_DIM / height); height = MAX_DIM; }
                                }
                                const canvas = document.createElement('canvas');
                                canvas.width = width;
                                canvas.height = height;
                                canvas.getContext('2d').drawImage(img, 0, 0, width, height);
                                URL.revokeObjectURL(objectUrl);
                                const dataUrl = canvas.toDataURL('image/jpeg', QUALITY);
                                canvas.width = 0; canvas.height = 0;
                                resolve({ base64: dataUrl.split(',')[1], mimeType: 'image/jpeg' });
                            } catch (err) {
                                URL.revokeObjectURL(objectUrl);
                                reject(new Error('Image too large to process. Please use a lower camera resolution or pick from gallery.'));
                            }
                        };
                        img.onerror = () => {
                            URL.revokeObjectURL(objectUrl);
                            reject(new Error('Could not read image file.'));
                        };
                        img.src = objectUrl;
                    });

                    const { base64: base64Data, mimeType: compressedMimeType } = await compressImage(selectedFile);

                    // 2. Transmit compressed base64 & details to Vercel/Express endpoint
                    const aiResponse = await fetch('/api/analyze-food', {
                        method: 'POST',
                        headers: await getAuthHeaders(),
                        body: JSON.stringify({
                            imageBase64: base64Data,
                            mimeType: compressedMimeType,
                            uid: user.uid,
                            quantityHint: qtyHint,
                            userNotes: userNotes
                        })
                    });

                    if (!aiResponse.ok) {
                        const errData = await aiResponse.json().catch(() => ({}));
                        if (aiResponse.status === 429) {
                            throw new Error(errData.error || 'You have reached the rate limit. Please try again shortly.');
                        }
                        throw new Error(errData.error || 'AI Engine failed to analyze the meal. Please try again.');
                    }

                    const payload = await aiResponse.json();
                    if (!payload.success || !payload.data) throw new Error('Invalid JSON Payload Returned.');

                    const aiData = payload.data; // { food, estimatedQuantity, calories, protein, carbs, fat }

                    // 3. Map Data to Editable Macro Fields
                    elements.scanFoodName.value = aiData.food || '';
                    elements.scanFoodQty.value = aiData.estimatedQuantity || qtyHint || '';
                    elements.scanCalories.value = aiData.calories || 0;
                    elements.scanProtein.value = aiData.protein || 0;
                    elements.scanCarbs.value = aiData.carbs || 0;
                    elements.scanFat.value = aiData.fat || 0;

                    // Sync meal photo preview and calorie badge to Split-Card results
                    if (elements.scanResultsPhoto && elements.scanPreviewImg) {
                        elements.scanResultsPhoto.src = elements.scanPreviewImg.src;
                    }
                    if (elements.resultsPhotoCalBadge) {
                        elements.resultsPhotoCalBadge.textContent = `${aiData.calories || 0} kcal detected`;
                    }
                    updateMacroRatioBar();

                    // Clean up in-place analyzing state & hide pre-details card
                    if (elements.scanPreDetailsCard) {
                        elements.scanPreDetailsCard.classList.remove('is-analyzing');
                        elements.scanPreDetailsCard.classList.add('hidden');
                    }
                    if (elements.btnAnalyzeFood) {
                        elements.btnAnalyzeFood.innerHTML = '<span class="fs-analyze-btn-text">Analyze meal</span>';
                    }
                    if (photoStatusText) {
                        photoStatusText.textContent = 'Photo ready to scan';
                    }

                    // Toggle Views — hide upload zone & loader, show results
                    if (elements.scanUploadZone?.closest('.fs-dropzone-wrapper')) {
                        elements.scanUploadZone.closest('.fs-dropzone-wrapper').classList.add('hidden');
                    }
                    if (elements.scanLoader) elements.scanLoader.classList.add('hidden');
                    elements.scanResults.classList.remove('hidden');
                    if (elements.scanCorrectionText) elements.scanCorrectionText.value = '';
                    if (elements.btnRefineScan) elements.btnRefineScan.disabled = true;

                } catch (e) {
                    console.error(e);
                    showNotification(e.message || 'Error communicating with AI engine.', 'error');

                    // Reset in-place analyzing state so user can retry or adjust notes without losing anything
                    if (elements.scanPreDetailsCard) {
                        elements.scanPreDetailsCard.classList.remove('is-analyzing');
                        elements.scanPreDetailsCard.classList.remove('hidden');
                    }
                    if (elements.btnAnalyzeFood) {
                        elements.btnAnalyzeFood.innerHTML = '<span class="fs-analyze-btn-text">Analyze meal</span>';
                    }
                    const photoStatusText = document.getElementById('fs-photo-status-text');
                    if (photoStatusText) {
                        photoStatusText.textContent = 'Photo ready to scan';
                    }
                    if (elements.scanLoader) elements.scanLoader.classList.add('hidden');

                    const scanPage = document.querySelector('.fs-page');
                    if (scanPage) {
                        scanPage.querySelector('.fs-features')?.classList.remove('hidden');
                    }
                }
            });
        }

        // Confirmation Actions
        elements.btnCancelScan.addEventListener('click', () => {
            resetScanState();
        });

        elements.btnConfirmScan.addEventListener('click', async () => {
            const user = auth.currentUser;
            if (!user) return;

            // Validate Numerics
            const cals = parseInt(elements.scanCalories.value);
            const pro = parseFloat(elements.scanProtein.value);
            const carb = parseFloat(elements.scanCarbs.value);
            const fat = parseFloat(elements.scanFat.value);
            const fName = elements.scanFoodName.value.trim();

            if (!fName || isNaN(cals)) {
                showNotification('Food name and valid calories are required.', 'error');
                return;
            }

            try {
                const today = getLocalDateString();

                const safeFoodName = elements.scanFoodQty.value.trim()
                    ? `${fName} (${elements.scanFoodQty.value.trim()})`
                    : fName;

                // Short label for notifications so long AI descriptions don't flood the screen
                const displayFoodName = (() => {
                    const base = fName.split('with')[0].split(',')[0].trim() || fName;
                    const MAX_NAME = 40;
                    if (base.length <= MAX_NAME) return base;
                    return base.slice(0, MAX_NAME - 1) + '…';
                })();

                const payloadObj = {
                    foodName: safeFoodName,
                    calories: cals,
                    protein: isNaN(pro) ? 0 : pro,
                    carbs: isNaN(carb) ? 0 : carb,
                    fat: isNaN(fat) ? 0 : fat,
                    mealType: 'Snack', // Defaulting to Snack for AI scans since you can't infer intent directly
                    scannedViaAI: true
                };

                await dietService.addMeal(db, user.uid, today, payloadObj);
                showNotification(`Added ${displayFoodName} via AI successfully!`, 'success');
                if (gamificationModule) {
                    gamificationModule.logAIScan();
                    gamificationModule.logDailyDiet(today);
                }
                if (window.updateDietDashboard) window.updateDietDashboard();
                if (window.updateDietHistory) window.updateDietHistory(today);
                if (window.clearWeeklyDietCache) window.clearWeeklyDietCache();
                checkDietGamificationAsync();

                // Clean Up Form
                elements.btnCancelScan.click();
            } catch (err) {
                console.error('Save AI Meal error:', err);
                showNotification('Failed to save AI meal reading.', 'error');
            }
        });

        // Optional: refine macros based on a user correction note
        const updateRefineBtnState = () => {
            const hasText = (elements.scanCorrectionText?.value || '').trim().length > 0;
            if (elements.btnRefineScan) {
                elements.btnRefineScan.disabled = !hasText;
            }
        };

        if (elements.scanCorrectionText) {
            elements.scanCorrectionText.addEventListener('input', updateRefineBtnState);
        }
        updateRefineBtnState();

        if (elements.btnRefineScan) {
            elements.btnRefineScan.addEventListener('click', async () => {
                const user = auth.currentUser;
                if (!user) {
                    showNotification('Please sign in to refine macros.', 'error');
                    return;
                }

                const note = (elements.scanCorrectionText?.value || '').trim();
                if (!note) {
                    showNotification('Tell the AI what is wrong first.', 'error');
                    return;
                }

                try {
                    elements.btnRefineScan.disabled = true;
                    elements.btnRefineScan.innerHTML = '<i class="ri-loader-4-line ri-spin"></i>';

                    const body = {
                        uid: user.uid,
                        currentFood: (elements.scanFoodName.value || '').trim(),
                        quantity: (elements.scanFoodQty.value || '').trim(),
                        calories: Number(elements.scanCalories.value) || 0,
                        protein: Number(elements.scanProtein.value) || 0,
                        carbs: Number(elements.scanCarbs.value) || 0,
                        fat: Number(elements.scanFat.value) || 0,
                        correction: note
                    };

                    const resp = await fetch('/api/refine-food', {
                        method: 'POST',
                        headers: await getAuthHeaders(),
                        body: JSON.stringify(body)
                    });

                    if (!resp.ok) {
                        if (resp.status === 429) {
                            const errData = await resp.json().catch(() => ({}));
                            throw new Error(errData.error || 'You have reached the rate limit try again after 10 minutes');
                        }
                        throw new Error('AI refinement failed.');
                    }

                    const payload = await resp.json();
                    if (!payload.success || !payload.data) throw new Error('Invalid refinement payload.');

                    const ai = payload.data;
                    if (ai.food) elements.scanFoodName.value = ai.food;
                    if (ai.estimatedQuantity) elements.scanFoodQty.value = ai.estimatedQuantity;
                    if (typeof ai.calories === 'number') elements.scanCalories.value = ai.calories;
                    if (typeof ai.protein === 'number') elements.scanProtein.value = ai.protein;
                    if (typeof ai.carbs === 'number') elements.scanCarbs.value = ai.carbs;
                    if (typeof ai.fat === 'number') elements.scanFat.value = ai.fat;

                    if (elements.resultsPhotoCalBadge && typeof ai.calories === 'number') {
                        elements.resultsPhotoCalBadge.textContent = `${ai.calories} kcal detected`;
                    }
                    updateMacroRatioBar();

                    showNotification('Updated macros based on your correction.');
                } catch (err) {
                    console.error('Refine scan error:', err);
                    showNotification('Could not refine macros. Please adjust manually.', 'error');
                } finally {
                    elements.btnRefineScan.innerHTML = 'Refine';
                    updateRefineBtnState();
                }
            });
        }
    };

    // ==========================================
    // 8. DIET HISTORY & ANALYTICS INIT
    // ==========================================
    let historyWeeklyCalsChart = null;
    let historyWeeklyProteinChart = null;
    let currentDietHistoryDate = getLocalDateString();
    let currentDietHistoryMealFilter = '';
    let unsubscribeDietHistoryMeals = null;
    let unsubscribeDietHistoryWater = null;
    let latestDietHistoryMeals = [];
    let latestDietHistoryWater = 0;

    const updateDailyDietHistoryUI = (meals, tWater) => {
        const user = auth.currentUser;
        if (!user) return;

        const calGoal = userPreferences.calorieTarget || 2000;
        let filteredMeals = meals || [];
        if (currentDietHistoryMealFilter) {
            filteredMeals = filteredMeals.filter(m => m.mealType === currentDietHistoryMealFilter);
        }

        let tCals = 0, tPro = 0, tCarb = 0, tFat = 0;
        const mealList = document.getElementById('history-meal-list');
        if (!mealList) return;
        mealList.innerHTML = '';

        if (filteredMeals.length === 0) {
            mealList.innerHTML = `
                <div class="dh-meal-empty">
                    <div class="dh-empty-icon"><i class="ri-restaurant-2-line"></i></div>
                    <div class="dh-empty-title">No meals logged yet</div>
                    <div class="dh-empty-sub">Meals logged for this day will appear here automatically.</div>
                </div>
            `;
        } else {
            const proSvg = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-1px"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`;
            const carbSvg = `<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" style="display:inline-block;vertical-align:-1px"><path d="M2 22 16 8"/><path d="M3.47 12.53 5 11l1.53 1.53a3.5 3.5 0 0 1 0 4.94L5 19l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"/><path d="M7.47 8.53 9 7l1.53 1.53a3.5 3.5 0 0 1 0 4.94L9 15l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"/><path d="M11.47 4.53 13 3l1.53 1.53a3.5 3.5 0 0 1 0 4.94L13 11l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"/><path d="M20 2h2v2a4 4 0 0 1-4 4h-2V6a4 4 0 0 1 4-4Z"/></svg>`;
            const fatSvg = `<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" style="display:inline-block;vertical-align:-1px"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>`;

            filteredMeals.forEach(m => {
                tCals += (m.calories || 0); tPro += (m.protein || 0); tCarb += (m.carbs || 0); tFat += (m.fat || 0);

                const mealType = m.mealType || 'Snack';
                const mealTypeLower = mealType.toLowerCase();

                let mealIcon = 'ri-apple-line';
                if (mealTypeLower === 'breakfast') mealIcon = 'ri-sun-foggy-line';
                else if (mealTypeLower === 'lunch') mealIcon = 'ri-restaurant-line';
                else if (mealTypeLower === 'dinner') mealIcon = 'ri-moon-clear-line';
                else if (mealTypeLower === 'snack') mealIcon = 'ri-flashlight-line';

                // Separate title and portion cleanly
                const rawName = m.foodName || 'Meal Item';
                const portionMatch = rawName.match(/^(.*?)\s*(\([^)]+\))$/);
                let title = rawName;
                let portion = '';
                if (portionMatch) {
                    title = portionMatch[1].trim();
                    portion = portionMatch[2].replace(/^\(|\)$/g, '').trim();
                } else if (m.quantity) {
                    portion = `${m.quantity} ${m.quantityType || ''}`.trim();
                }

                const card = document.createElement('div');
                card.className = `dh-meal-card dh-meal-type-${mealTypeLower}`;
                card.innerHTML = `
                    <div class="dh-meal-avatar">
                        <i class="${mealIcon}"></i>
                    </div>
                    <div class="dh-meal-main">
                        <div class="dh-meal-header">
                            <span class="dh-meal-title" title="${title}">${title}</span>
                            <span class="dh-meal-tag ${mealTypeLower}">${mealType}</span>
                        </div>
                        ${portion ? `<div class="dh-meal-portion"><i class="ri-scales-3-line"></i> ${portion}</div>` : ''}
                        <div class="dh-meal-macro-chips">
                            <span class="dh-macro-pill pro" title="Protein">
                                ${proSvg}
                                <span class="macro-val">${m.protein || 0}g</span>
                            </span>
                            <span class="dh-macro-pill carb" title="Carbs">
                                ${carbSvg}
                                <span class="macro-val">${m.carbs || 0}g</span>
                            </span>
                            <span class="dh-macro-pill fat" title="Fat">
                                ${fatSvg}
                                <span class="macro-val">${m.fat || 0}g</span>
                            </span>
                        </div>
                    </div>
                    <div class="dh-meal-right">
                        <div class="dh-meal-cals-badge">
                            <span class="dh-cals-num">${m.calories || 0}</span>
                            <span class="dh-cals-unit">kcal</span>
                        </div>
                        <button class="dh-btn-delete" data-id="${m.id}" title="Delete Meal" aria-label="Delete Meal">
                            <i class="ri-delete-bin-7-line"></i>
                        </button>
                    </div>
                `;
                mealList.appendChild(card);
            });
        }

        const calsEl = document.getElementById('history-daily-cals');
        const protEl = document.getElementById('history-daily-protein');
        const carbsEl = document.getElementById('history-daily-carbs');
        const fatEl = document.getElementById('history-daily-fat');
        const waterEl = document.getElementById('history-daily-water');

        if (calsEl) calsEl.textContent = Math.round(tCals);
        if (protEl) protEl.textContent = Math.round(tPro) + 'g';
        if (carbsEl) carbsEl.textContent = Math.round(tCarb) + 'g';
        if (fatEl) fatEl.textContent = Math.round(tFat) + 'g';

        const wGoal = 2500;
        if (waterEl) waterEl.textContent = `${tWater || 0}/${wGoal}ml`;

        // Calorie progress bar
        const pct = Math.min(100, Math.round((tCals / calGoal) * 100));
        const barFill = document.getElementById('dh-calorie-bar-fill');
        const barText = document.getElementById('dh-calorie-bar-text');
        if (barFill) barFill.style.width = pct + '%';
        if (barText) barText.textContent = `${Math.round(tCals)} / ${calGoal} kcal`;

        // Bind Delete events
        mealList.querySelectorAll('.dh-btn-delete').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const id = e.currentTarget.dataset.id;
                if (confirm("Delete this meal?")) {
                    await dietService.deleteMeal(db, user.uid, currentDietHistoryDate, id);
                    if (window.clearWeeklyDietCache) window.clearWeeklyDietCache();
                    showNotification("Meal deleted.", "info");
                }
            });
        });
    };

    const renderDietDailyHistory = async () => {
        const user = auth.currentUser;
        if (!user) return;

        const date = currentDietHistoryDate;
        const controlsContainer = document.getElementById('diet-history-controls');

        // 1. Generate Dates for Scroller (Last 14 days)
        const dateItems = [];
        const today = new Date();

        for (let i = 0; i < 14; i++) {
            const d = new Date(today);
            d.setDate(today.getDate() - i);
            const iso = getLocalDateString(d);
            const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
            const dayNum = d.getDate();
            dateItems.push({ iso, dayName, dayNum });
        }

        // 2. Build Controls HTML
        const mealsList = ['Breakfast', 'Lunch', 'Snack', 'Dinner'];
        if (controlsContainer) {
            controlsContainer.innerHTML = `
                <div class="filter-group">
                    <label for="history-filter-meal">Filter by Meal</label>
                    <select id="history-filter-meal">
                        <option value="">All Meals</option>
                        ${mealsList.map(m => `<option value="${m}" ${m === currentDietHistoryMealFilter ? 'selected' : ''}>${m}</option>`).join('')}
                    </select>
                </div>

                <div class="date-scroller-container">
                    <div class="date-scroller" id="diet-history-date-scroller">
                        ${dateItems.map(item => `
                            <div class="date-item ${item.iso === currentDietHistoryDate ? 'active' : ''}" data-date="${item.iso}">
                                <span class="day-name">${item.dayName}</span>
                                <span class="day-number">${item.dayNum}</span>
                            </div>
                        `).join('')}
                    </div>
                    <div class="calendar-picker-wrapper">
                        <button class="btn-open-calendar" id="btn-diet-history-calendar" title="Pick specific date">
                            <i class="ri-calendar-line"></i>
                        </button>
                        <input type="date" id="diet-history-filter-date-input" value="${currentDietHistoryDate}" style="position:absolute; opacity:0; pointer-events:none; right:0; bottom:0;">
                    </div>
                </div>
                
                <div class="history-status-bar" style="margin-top: 1rem; display: flex; justify-content: space-between; align-items: center;">
                    <span class="history-status-text">
                        ${currentDietHistoryMealFilter ? `Showing <strong>${currentDietHistoryMealFilter}</strong> on ` : `Showing meals on `}
                        <strong>${new Date(currentDietHistoryDate + 'T00:00:00').toLocaleDateString()}</strong>
                    </span>
                    ${currentDietHistoryMealFilter ? `<button class="btn-clear-filters" id="btn-clear-diet-history-filters"><i class="ri-close-line"></i> Clear</button>` : ''}
                </div>
            `;

            // 3. APPLY CUSTOM DROPDOWN STYLE
            const mealSelect = document.getElementById('history-filter-meal');
            if (mealSelect) {
                applyCustomDropdown(mealSelect);
                mealSelect.addEventListener('change', (e) => {
                    currentDietHistoryMealFilter = e.target.value;
                    updateDailyDietHistoryUI(latestDietHistoryMeals, latestDietHistoryWater);
                    const statusText = document.querySelector('.history-status-text');
                    if (statusText) {
                        statusText.innerHTML = `${currentDietHistoryMealFilter ? `Showing <strong>${currentDietHistoryMealFilter}</strong> on ` : `Showing meals on `}<strong>${new Date(currentDietHistoryDate).toLocaleDateString()}</strong>`;
                    }
                });
            }

            document.querySelectorAll('#diet-history-date-scroller .date-item').forEach(item => {
                item.addEventListener('click', () => {
                    currentDietHistoryDate = item.getAttribute('data-date');
                    renderDietDailyHistory();
                });
            });

            const calBtn = document.getElementById('btn-diet-history-calendar');
            const dateInput = document.getElementById('diet-history-filter-date-input');
            if (calBtn && dateInput) calBtn.addEventListener('click', () => dateInput.showPicker());
            if (dateInput) {
                dateInput.addEventListener('change', (e) => {
                    currentDietHistoryDate = e.target.value;
                    renderDietDailyHistory();
                });
            }

            const clearBtn = document.getElementById('btn-clear-diet-history-filters');
            if (clearBtn) {
                clearBtn.addEventListener('click', () => {
                    currentDietHistoryMealFilter = '';
                    renderDietDailyHistory();
                });
            }
        }

        // 4. Set up Real-Time Listeners for the Selected Date
        if (unsubscribeDietHistoryMeals) {
            unsubscribeDietHistoryMeals();
            unsubscribeDietHistoryMeals = null;
        }
        if (unsubscribeDietHistoryWater) {
            unsubscribeDietHistoryWater();
            unsubscribeDietHistoryWater = null;
        }

        // Immediate snapshot fetch
        const [mealsRes, waterRes] = await Promise.allSettled([
            dietService.getMealsByDate(db, user.uid, date),
            dietService.getWaterByDate(db, user.uid, date)
        ]);

        if (mealsRes.status === 'fulfilled' && mealsRes.value && mealsRes.value.success) {
            latestDietHistoryMeals = mealsRes.value.meals;
        } else {
            latestDietHistoryMeals = [];
        }
        if (waterRes.status === 'fulfilled' && waterRes.value && waterRes.value.success) {
            latestDietHistoryWater = waterRes.value.totalMl;
        } else {
            latestDietHistoryWater = 0;
        }
        updateDailyDietHistoryUI(latestDietHistoryMeals, latestDietHistoryWater);

        // Attach Realtime Live Observation for Instant Self-Refreshing!
        unsubscribeDietHistoryMeals = dietService.observeMealsByDate(db, user.uid, date, (result) => {
            if (result && result.success) {
                latestDietHistoryMeals = result.meals;
                updateDailyDietHistoryUI(latestDietHistoryMeals, latestDietHistoryWater);
            }
        });

        unsubscribeDietHistoryWater = dietService.observeWaterByDate(db, user.uid, date, (waterResult) => {
            if (waterResult && waterResult.success) {
                latestDietHistoryWater = waterResult.totalMl;
                updateDailyDietHistoryUI(latestDietHistoryMeals, latestDietHistoryWater);
            }
        });
    };
    let weeklyDietCache = null;
    let weeklyDietCacheTime = 0;

    window.clearWeeklyDietCache = () => {
        weeklyDietCache = null;
        weeklyDietCacheTime = 0;
    };

    const renderDietWeeklyHistory = async () => {
        const user = auth.currentUser;
        if (!user) return;

        // Use cache if it's less than 5 minutes old
        const now = Date.now();
        if (weeklyDietCache && (now - weeklyDietCacheTime < 300000)) {
            // Data is cached, skip the loading banner
            renderWeeklyData(weeklyDietCache);
            return;
        }

        const insightsBanner = document.getElementById('diet-weekly-insights');
        insightsBanner.innerHTML = `<i class="ri-loader-4-line spin" style="margin-right:0.5rem;"></i> Loading analytics...`;

        try {
            const res = await dietService.getWeeklyDietData(db, user.uid);
            if (!res.success) throw new Error(res.error);

            weeklyDietCache = res.data;
            weeklyDietCacheTime = now;
            renderWeeklyData(res.data);

        } catch (error) {
            console.error("Render weekly history error:", error);
            insightsBanner.innerHTML = `<i class="ri-error-warning-line" style="color: #f43f5e; margin-right:0.5rem;"></i> <span>Failed to load weekly analytics.</span>`;
        }
    };

    const renderWeeklyData = (dataArr) => {
        const insightsBanner = document.getElementById('diet-weekly-insights');
        let sumCals = 0, sumPro = 0;
        let highestPro = -1, highestProDay = "-";
        let lowestCal = 99999, lowestCalDay = "-";

        const labels = [];
        const calsData = [];
        const proData = [];

        dataArr.forEach(d => {
            const dayStr = d.date.substring(5); // MM-DD
            labels.push(dayStr);
            calsData.push(d.calories);
            proData.push(d.protein);

            sumCals += d.calories;
            sumPro += d.protein;

            if (d.protein > highestPro) { highestPro = d.protein; highestProDay = dayStr; }
            if (d.calories > 0 && d.calories < lowestCal) { lowestCal = d.calories; lowestCalDay = dayStr; }
        });

        if (lowestCal === 99999) lowestCalDay = "N/A"; // No data

        const avgCals = Math.round(sumCals / 7);
        const avgPro = Math.round(sumPro / 7);

        document.getElementById('history-weekly-avg-cals').textContent = avgCals;
        document.getElementById('history-weekly-avg-protein').textContent = avgPro + 'g';
        document.getElementById('history-weekly-best-protein').textContent = highestProDay !== "-" ? `${highestPro}g (${highestProDay})` : '-';
        document.getElementById('history-weekly-lowest-cals').textContent = lowestCalDay !== "N/A" ? `${lowestCal} (${lowestCalDay})` : '-';

        const calsCtx = document.getElementById('chart-weekly-calories').getContext('2d');
        const proCtx = document.getElementById('chart-weekly-protein').getContext('2d');

        if (historyWeeklyCalsChart) historyWeeklyCalsChart.destroy();
        historyWeeklyCalsChart = new Chart(calsCtx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Calories',
                    data: calsData,
                    backgroundColor: 'rgba(99, 102, 241, 0.8)',
                    borderRadius: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: { y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' } }, x: { grid: { display: false } } }
            }
        });

        if (historyWeeklyProteinChart) historyWeeklyProteinChart.destroy();
        historyWeeklyProteinChart = new Chart(proCtx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Protein (g)',
                    data: proData,
                    borderColor: '#f43f5e',
                    backgroundColor: 'rgba(244, 63, 94, 0.1)',
                    borderWidth: 2,
                    tension: 0.3,
                    fill: true,
                    pointBackgroundColor: '#f43f5e'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: { y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' } }, x: { grid: { display: false } } }
            }
        });

        // Generate Insights
        let insightText = "You logged data consistently this week.";
        const todayCals = calsData[6];
        const todayPro = proData[6];

        if (avgCals === 0) {
            insightText = "Start logging your meals to see weekly insights here!";
            insightsBanner.style.background = "rgba(255,255,255,0.1)";
            insightsBanner.style.borderColor = "rgba(255,255,255,0.2)";
        } else if (todayCals > 0 && todayCals > avgCals * 1.2) {
            insightText = `You consumed ${(todayCals - avgCals)} more calories today than your weekly average.`;
            insightsBanner.style.background = "rgba(244, 63, 94, 0.1)"; // Red tint
            insightsBanner.style.borderColor = "rgba(244, 63, 94, 0.2)";
        } else if (todayPro > avgPro && avgPro > 0) {
            insightText = `Great job! Your protein intake today is higher than your weekly average.`;
            insightsBanner.style.background = "rgba(16, 185, 129, 0.1)"; // Green tint
            insightsBanner.style.borderColor = "rgba(16, 185, 129, 0.2)";
        } else {
            insightsBanner.style.background = "rgba(99, 102, 241, 0.1)"; // Default tint
            insightsBanner.style.borderColor = "rgba(99, 102, 241, 0.2)";
        }

        insightsBanner.innerHTML = `<i class="ri-lightbulb-flash-line" style="margin-right:0.5rem;"></i> <span>${insightText}</span>`;
    }; // End of renderWeeklyData

    const initDietHistory = () => {
        const btnDaily = document.getElementById('btn-diet-daily');
        const btnWeekly = document.getElementById('btn-diet-weekly');
        const containerDaily = document.getElementById('diet-daily-container');
        const containerWeekly = document.getElementById('diet-weekly-container');
        const dateInput = document.getElementById('diet-history-date');
        const toggleTrack = document.getElementById('dh-toggle-track');
        const btnDatePrev = document.getElementById('btn-date-prev');
        const btnDateNext = document.getElementById('btn-date-next');
        const dhDateText = document.getElementById('dh-date-text');

        // Format date as "Fri, 6 Mar 2026" or "Today" / "Yesterday"
        const formatDateLabel = (dateStr) => {
            const [y, m, d] = dateStr.split('-').map(Number);
            // Compare with today (local time, no timezone shift)
            const todayStr = new Date().toLocaleDateString('en-CA');
            const yestDate = new Date(); yestDate.setDate(yestDate.getDate() - 1);
            const yestStr = yestDate.toLocaleDateString('en-CA');
            if (dateStr === todayStr) return 'Today';
            if (dateStr === yestStr) return 'Yesterday';
            const dateObj = new Date(y, m - 1, d);
            return dateObj.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
        };

        // Shift date by N days, clamp to today
        const shiftDate = (days) => {
            if (!dateInput) return;
            const cur = new Date(dateInput.value + 'T00:00:00');
            cur.setDate(cur.getDate() + days);
            const todayDate = new Date();
            if (cur > todayDate) return; // don't allow future dates
            const newVal = cur.toLocaleDateString('en-CA');
            dateInput.value = newVal;
            if (dhDateText) dhDateText.textContent = formatDateLabel(newVal);
            dateInput.dispatchEvent(new Event('change'));
        };

        // Set default date to today
        const today = new Date().toISOString().split('T')[0];
        if (dateInput) {
            dateInput.value = today;
            if (dhDateText) dhDateText.textContent = 'Today';
        }

        // Arrow button handlers
        if (btnDatePrev) btnDatePrev.addEventListener('click', () => shiftDate(-1));
        if (btnDateNext) btnDateNext.addEventListener('click', () => shiftDate(+1));

        // Toggle Handlers with sliding track
        if (btnDaily && btnWeekly) {
            btnDaily.addEventListener('click', () => {
                btnDaily.classList.add('active');
                btnWeekly.classList.remove('active');
                if (toggleTrack) toggleTrack.classList.remove('right');
                containerDaily.style.display = 'block';
                containerWeekly.style.display = 'none';
                renderDietDailyHistory();
            });

            btnWeekly.addEventListener('click', () => {
                btnWeekly.classList.add('active');
                btnDaily.classList.remove('active');
                if (toggleTrack) toggleTrack.classList.add('right');
                containerWeekly.style.display = 'block';
                containerDaily.style.display = 'none';
                renderDietWeeklyHistory();
            });
        }

        // Expose global update trigger for other modules and tabs
        window.updateDietHistory = (targetDate) => {
            if (targetDate) {
                currentDietHistoryDate = targetDate;
            }
            if (btnDaily && btnDaily.classList.contains('active')) {
                renderDietDailyHistory();
            } else if (btnWeekly && btnWeekly.classList.contains('active')) {
                renderDietWeeklyHistory();
            } else {
                renderDietDailyHistory();
            }
        };

        // History Route Trigger on ALL nav items (both sidebar and mobile bottom nav)
        document.querySelectorAll('.nav-item[data-target="view-diet-history"]').forEach(nav => {
            nav.addEventListener('click', () => {
                if (typeof window.updateDietHistory === 'function') {
                    window.updateDietHistory();
                }
            });
        });

        // Initial render if user is already authenticated
        if (auth.currentUser) {
            renderDietDailyHistory();
        }
    };


    // ==========================================
    // 9. DIET GAMIFICATION
    // ==========================================
    const checkDietGamificationAsync = async () => {
        if (!gamificationModule) return;
        const user = auth.currentUser;
        if (!user) return;
        try {
            const weeklyDataRes = await dietService.getWeeklyDietData(db, user.uid, 14);
            if (weeklyDataRes.success) {
                gamificationModule.checkDietMilestones(weeklyDataRes.data, userPreferences.dietMacros);
            }
        } catch (e) {
            console.error("Error checking diet milestones", e);
        }
    };

    const initDietGamification = () => {
        const dietBadgesNavs = document.querySelectorAll('.nav-item[data-target="view-diet-badges"]');
        dietBadgesNavs.forEach(nav => {
            nav.addEventListener('click', () => {
                const container = document.getElementById('diet-medals-container');
                if (gamificationModule && container) {
                    gamificationModule.renderRewards(container, 'diet');
                }
            });
        });
    };

    // ==========================================
    // 10. INIT
    // ==========================================
    const init = async () => {
        applyCustomDropdown(elements.exerciseSelect);
        if (elements.dietMealType) applyCustomDropdown(elements.dietMealType);
        if (elements.dietQuantityType) applyCustomDropdown(elements.dietQuantityType);
        const lbSelect = document.getElementById('leaderboard-exercise-select');
        if (lbSelect) applyCustomDropdown(lbSelect);

        initAIFoodScanner(); // Initialize diet analyzer listeners
        initDietHistory();   // Initialize Diet History view and charts
        initDietGamification(); // Initialize Diet Badges

        setupEventListeners();
        initAuth(); // New Auth Flow
        initThemes();
        initPreferences();

        // Init Modules
        routinesModule = initRoutines(app, db, auth, elements);
        gamificationModule = initGamification(db, auth);
        initFoodDatabase({
            db,
            auth,
            dietService,
            gamificationModule,
            showNotification,
            checkDietGamificationAsync
        });

        // Hide loader initially, but UI might be locked until auth
        hideLoader();
    };

    // ==========================================
    // 9. AUTHENTICATION LOGIC
    // ==========================================
    const initAuth = () => {
        const loginScreen = document.getElementById('login-screen');
        const installStep = document.getElementById('login-install-step');
        const authStep = document.getElementById('login-auth-step');
        const pwaInstallBtn = document.getElementById('btn-pwa-install');
        const pwaLaterBtn = document.getElementById('btn-pwa-later');
        const installManualGuide = document.getElementById('install-manual-guide');
        const installManualText = document.getElementById('install-manual-text');
        const appContent = document.querySelectorAll('nav.sidebar, header, .container, #app-container-diet, .bottom-nav, #bottom-nav-exercise, #bottom-nav-diet');

        const isAppInstalled = () =>
            window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

        const showAuthStep = () => {
            if (installStep) installStep.hidden = true;
            if (authStep) authStep.hidden = false;
        };

        const showLogin = () => {
            loginScreen.classList.add('active');
            appContent.forEach(el => { if (el) el.style.display = 'none'; });
            const installDone = sessionStorage.getItem('fittrack_install_prompt_done') === '1';
            if (!isAppInstalled() && !installDone && installStep && authStep) {
                installStep.hidden = false;
                authStep.hidden = true;
                if (installManualGuide) installManualGuide.hidden = true;
                if (pwaLaterBtn) pwaLaterBtn.textContent = 'Later';
            } else {
                showAuthStep();
            }
        };

        const hideLogin = () => {
            loginScreen.classList.remove('active');
            appContent.forEach(el => { if (el) el.style.display = ''; });
        };

        if (pwaInstallBtn) {
            pwaInstallBtn.addEventListener('click', async () => {
                if (deferredInstallPrompt) {
                    try {
                        deferredInstallPrompt.prompt();
                        const { outcome } = await deferredInstallPrompt.userChoice;
                        deferredInstallPrompt = null;
                        if (outcome === 'accepted') {
                            sessionStorage.setItem('fittrack_install_prompt_done', '1');
                            showNotification('Installing FitTrack...');
                            showAuthStep();
                        }
                    } catch (err) {
                        console.warn('Install prompt error:', err);
                        showAuthStep();
                    }
                    return;
                }

                // Fallback for iOS Safari & browsers without beforeinstallprompt
                const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
                    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
                if (installManualText) {
                    installManualText.innerHTML = isIOS
                        ? '<strong>On iPhone / iPad Safari:</strong><br>1. Tap the <strong>Share</strong> icon in Safari\'s toolbar.<br>2. Select <strong>Add to Home Screen</strong>.'
                        : '<strong>Install from your browser:</strong><br>Open your browser menu and select <strong>Install FitTrack</strong> or <strong>Add to Home Screen</strong>.';
                }
                if (installManualGuide) installManualGuide.hidden = false;
                if (pwaLaterBtn) pwaLaterBtn.textContent = 'Continue to Sign In';
            });
        }

        if (pwaLaterBtn) {
            pwaLaterBtn.addEventListener('click', () => {
                sessionStorage.setItem('fittrack_install_prompt_done', '1');
                showAuthStep();
            });
        }

        // Google Sign-In Button
        const googleSignInBtn = document.getElementById('btn-google-signin');
        if (googleSignInBtn) {
            googleSignInBtn.addEventListener('click', async () => {
                const provider = new GoogleAuthProvider();
                try {
                    await signInWithPopup(auth, provider);
                } catch (error) {
                    console.error('Google sign-in error:', error);
                    showNotification(error.message || 'Sign-in failed. Please try again.', 'error');
                }
            });
        }

        const updateProfilePopoverUser = (user) => {
            const nameEl = document.getElementById('profile-popover-name');
            const emailEl = document.getElementById('profile-popover-email');
            if (!nameEl || !emailEl) return;
            if (user) {
                nameEl.textContent = user.displayName || (user.email ? user.email.split('@')[0] : 'FitTrack Member');
                emailEl.textContent = user.email || 'Signed in';
            } else {
                nameEl.textContent = 'FitTrack Member';
                emailEl.textContent = 'Signed out';
            }
        };

        // AUTH STATE LISTENER
        onAuthStateChanged(auth, async (user) => {
            if (user) {
                // User is signed in
                updateProfilePopoverUser(user);
                hideLogin();

                // Show persistent syncing toast
                showNotification("Syncing data...", "info", true);

                updateDataStatus();

                // Track all initial fetches
                const fetchPromises = [];

                // Load Gamification & Routines Data
                if (routinesModule && routinesModule.loadRoutinesFromServer) {
                    fetchPromises.push(routinesModule.loadRoutinesFromServer(user.uid));
                }
                if (gamificationModule && gamificationModule.loadGamificationFromServer) {
                    fetchPromises.push(gamificationModule.loadGamificationFromServer(user.uid));
                }

                // Initialize Social Profile
                if (window.initUserProfile) {
                    fetchPromises.push(window.initUserProfile(user));
                }

                // Load Workout and Bodyweight Data
                fetchPromises.push(loadDataFromServer());

                // Diet dashboard listeners & cache
                if (window.updateDietDashboard) {
                    fetchPromises.push(Promise.resolve().then(() => window.updateDietDashboard()));
                }
                if (window.loadPastDietPlans) {
                    fetchPromises.push(Promise.resolve().then(() => window.loadPastDietPlans()));
                }

                // Wait for all fetches to resolve/reject
                await Promise.allSettled(fetchPromises);

                // Hide syncing toast
                hideNotification();

                // Show welcome back after sync completes
                showNotification(`Welcome back, ${user.displayName || user.email}!`);

                updateAllUI();

                // Trigger an initial render of Diet History and arm realtime listeners
                if (typeof window.updateDietHistory === 'function') {
                    window.updateDietHistory();
                }
            } else {
                // User is signed out, show login screen
                updateProfilePopoverUser(null);
                showLogin();
            }
        });
    };

    // LOGOUT FUNCTION
    const handleLogout = async () => {
        window.showConfirmDialog("Log Out?", "Do you want to log out from this account?", async () => {
            try {
                await signOut(auth);
                showNotification("Logged out successfully.");
            } catch (error) {
                console.error(error);
                showNotification("Failed to log out.", "error");
            }
        });
    };

    // ─────────────────────────────────────────────────────────────
    // NEW: GLOBAL MODE FEATURE
    // ─────────────────────────────────────────────────────────────
    const initGlobalModeToggle = () => {
        const toggleBtns = document.querySelectorAll('#global-mode-toggle .toggle-btn');
        const slider = document.getElementById('mode-slider');
        const appContainerExercise = document.getElementById('app-container-exercise');
        const appContainerDiet = document.getElementById('app-container-diet');

        // Note: elements.navExercise and elements.navDiet are used below instead of a single bottomNav

        toggleBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const selectedMode = btn.dataset.mode;
                if (appMode === selectedMode) return;

                // Update state
                appMode = selectedMode;

                // Update UI Buttons
                toggleBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');

                // Update Slider
                slider.className = `slider ${selectedMode}`;

                // Swap Containers cleanly
                if (appMode === 'exercise') {
                    appContainerDiet.classList.add('hidden-mode');
                    appContainerExercise.classList.remove('hidden-mode');

                    // Show Exercise Navigation
                    elements.sidebarDiet.style.display = '';
                    elements.sidebarDiet.classList.add('hidden-mode');
                    elements.sidebarExercise.style.display = '';
                    elements.sidebarExercise.classList.remove('hidden-mode');
                    elements.navDiet.classList.add('hidden-mode');
                    elements.navExercise.classList.remove('hidden-mode');

                    // Auto-route to home if no active tab in exercise
                    const activeExerciseItem = elements.sidebarExercise.querySelector('.active');
                    if (!activeExerciseItem) {
                        document.querySelector('.nav-item[data-target="view-home"]').click();
                    } else if (elements.timerWidget) {
                        elements.timerWidget.style.display = activeExerciseItem.dataset.target === 'view-home' ? '' : 'none';
                    }

                } else if (appMode === 'diet') {
                    appContainerExercise.classList.add('hidden-mode');
                    appContainerDiet.classList.remove('hidden-mode');

                    // Hide rest timer in Diet mode
                    if (elements.timerWidget) {
                        elements.timerWidget.style.display = 'none';
                    }

                    // Show Diet Navigation
                    elements.sidebarExercise.style.display = '';
                    elements.sidebarExercise.classList.add('hidden-mode');
                    elements.sidebarDiet.style.display = '';
                    elements.sidebarDiet.classList.remove('hidden-mode');
                    elements.navExercise.classList.add('hidden-mode');
                    elements.navDiet.classList.remove('hidden-mode');

                    // Auto-route specifically to dashboard
                    const hasActiveDiet = elements.sidebarDiet.querySelector('.active');
                    if (!hasActiveDiet) document.querySelector('.nav-item[data-target="view-diet-dashboard"]').click();

                    if (window.updateDietDashboard) window.updateDietDashboard();
                    if (window.updateDietHistory) window.updateDietHistory();
                }
            });
        });
    };

    initGlobalModeToggle(); // INITIALIZE GLOBAL MODE

    init();

    // ==========================================
    // 9. AI ASSISTANT LOGIC (Exercise)
    // ==========================================
    const aiChatInput = document.getElementById('ai-chat-input');
    const aiChatSend = document.getElementById('ai-chat-send');
    const aiChatMessages = document.getElementById('ai-chat-messages');

    const appendMessage = (text, sender) => {
        const msgDiv = document.createElement('div');
        msgDiv.className = `ai-message ${sender}`;
        msgDiv.style.alignSelf = sender === 'user' ? 'flex-end' : 'flex-start';
        msgDiv.style.background = sender === 'user' ? 'var(--accent-gradient)' : 'var(--input-bg)';
        msgDiv.style.color = sender === 'user' ? '#fff' : 'var(--text)';
        msgDiv.style.padding = '1rem';
        msgDiv.style.borderRadius = '12px';
        msgDiv.style.maxWidth = '80%';
        msgDiv.style.lineHeight = '1.5';
        msgDiv.innerHTML = text;
        aiChatMessages.appendChild(msgDiv);
        aiChatMessages.scrollTop = aiChatMessages.scrollHeight;
    };

    const handleSendAI = async () => {
        const query = aiChatInput.value.trim();
        if (!query) return;

        appendMessage(query, 'user');
        aiChatInput.value = '';

        const typingId = 'typing-' + Date.now();
        const typingDiv = document.createElement('div');
        typingDiv.id = typingId;
        typingDiv.className = 'ai-message bot typing-indicator';
        typingDiv.style.alignSelf = 'flex-start';
        typingDiv.style.background = 'transparent';
        typingDiv.style.padding = '1rem';
        typingDiv.innerHTML = '<span class="dot" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--text-light);margin-right:4px;"></span><span class="dot" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--text-light);margin-right:4px;"></span><span class="dot" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--text-light);"></span>';
        aiChatMessages.appendChild(typingDiv);
        aiChatMessages.scrollTop = aiChatMessages.scrollHeight;

        try {
            const recentData = data.slice(-30);
            const historyContext = JSON.stringify(recentData.map(d => ({
                date: d.date,
                exercise: d.exercise,
                reps: d.reps,
                sets: d.sets,
                weight: isBodyweightWorkout(d) ? 'Bodyweight' : d.weight,
                ...(isBodyweightWorkout(d) ? { isBodyweight: true } : {})
            })));
            const fullPrompt = `User Query: ${query}\n\nUser Workout History Context (Last 30 workouts): ${historyContext}`;

            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: await getAuthHeaders(),
                body: JSON.stringify({ prompt: fullPrompt })
            });

            const typingEl = document.getElementById(typingId);
            if (typingEl) typingEl.remove();

            // Extract rate limit headers for speedometer
            const remHeader = response.headers.get('X-RateLimit-Remaining');
            const limitHeader = response.headers.get('X-RateLimit-Limit');

            if (!response.ok) {
                const errData = await response.json().catch(() => ({}));
                if (errData.rateLimit) {
                    updateSpeedometerGauge(errData.rateLimit.remaining, errData.rateLimit.limit);
                } else if (remHeader !== null) {
                    updateSpeedometerGauge(parseInt(remHeader, 10), parseInt(limitHeader || '5', 10));
                }

                if (response.status === 429) {
                    updateSpeedometerGauge(0, 5);
                    appendMessage(errData.error || 'You have reached the rate limit, try again after 10 minutes', 'bot');
                } else if (response.status === 502) {
                    appendMessage(errData.error || 'AI service is temporarily unavailable. Please try again in a moment.', 'bot');
                } else {
                    appendMessage("Sorry, I'm having trouble connecting. Please try again.", 'bot');
                }
                return;
            }

            const result = await response.json();
            if (result.rateLimit) {
                updateSpeedometerGauge(result.rateLimit.remaining, result.rateLimit.limit);
            } else if (remHeader !== null) {
                updateSpeedometerGauge(parseInt(remHeader, 10), parseInt(limitHeader || '5', 10));
            }

            let formattedText = result.text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
            formattedText = formattedText.replace(/\*(.*?)\*/g, '<em>$1</em>');
            formattedText = formattedText.replace(/\n/g, '<br/>');
            appendMessage(formattedText, 'bot');
        } catch (err) {
            console.error(err);
            const typingEl = document.getElementById(typingId);
            if (typingEl) typingEl.remove();
            appendMessage("An error occurred. Ensure you are running on a server.", 'bot');
        }
    };

    // ==========================================
    // SLEEK AI QUOTA PILL HELPER
    // ==========================================
    let gaugeAutoRecoveryTimer = null;
    const updateSpeedometerGauge = (remaining, maxLimit = 5) => {
        const widgetEl = document.getElementById('ai-speedometer-widget');
        const countEl = document.getElementById('speedometer-count');
        const needleEl = document.getElementById('gauge-needle-line');
        const fillPath = document.getElementById('gauge-fill-path');
        if (!widgetEl || !countEl) return;

        const rem = Math.max(0, Math.min(maxLimit, Number(remaining) ?? maxLimit));
        countEl.textContent = rem;

        // Ratio of available queries (0.0 to 1.0)
        const ratio = rem / maxLimit;

        // Needle rotation (if legacy needle exists)
        if (needleEl) {
            const angle = -90 + (ratio * 180);
            needleEl.style.transform = `rotate(${angle}deg)`;
        }

        // Circular progress ring strokeDashoffset: Circumference = 60
        if (fillPath) {
            const totalCircumference = 60;
            const offset = totalCircumference * (1 - ratio);
            fillPath.style.strokeDashoffset = `${offset}`;
        }

        // Color states matching brand theme
        widgetEl.classList.remove('gauge-state-theme', 'gauge-state-green', 'gauge-state-amber', 'gauge-state-red');
        if (rem >= 3) {
            widgetEl.classList.add('gauge-state-theme');
        } else if (rem >= 1) {
            widgetEl.classList.add('gauge-state-amber');
        } else {
            widgetEl.classList.add('gauge-state-red');
        }

        // Smooth gradual tick back up over 60s
        if (gaugeAutoRecoveryTimer) clearInterval(gaugeAutoRecoveryTimer);
        if (rem < maxLimit) {
            let currentRem = rem;
            gaugeAutoRecoveryTimer = setInterval(() => {
                currentRem++;
                updateSpeedometerGauge(currentRem, maxLimit);
                if (currentRem >= maxLimit) {
                    clearInterval(gaugeAutoRecoveryTimer);
                }
            }, 12000);
        }
    };

    if (aiChatSend && aiChatInput) {
        aiChatSend.addEventListener('click', handleSendAI);
        aiChatInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') handleSendAI(); });
    }

    // ==========================================
    // 10. AI DIET COACH 2.0
    // ==========================================
    const dcInput = document.getElementById('dc-input');
    const dcSendBtn = document.getElementById('dc-send-btn');
    const dcMessages = document.getElementById('dc-messages');
    const dcClearBtn = document.getElementById('dc-clear-btn');
    const dcStatus = document.getElementById('dc-status');
    let dcConversationHistory = []; // Session-based memory
    let dcContext = {};
    let dcInitialized = false;

    const dcAppendMsg = (text, sender) => {
        // Remove welcome if present
        const welcome = dcMessages.querySelector('.dc-welcome');
        if (welcome) welcome.remove();

        const div = document.createElement('div');
        div.className = `ai-message ${sender}`;
        let formatted = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
        formatted = formatted.replace(/\*(.*?)\*/g, '<em>$1</em>');
        formatted = formatted.replace(/\n/g, '<br/>');
        div.innerHTML = formatted;
        dcMessages.appendChild(div);
        dcMessages.scrollTop = dcMessages.scrollHeight;
    };

    const dcShowTyping = () => {
        const div = document.createElement('div');
        div.className = 'ai-message bot typing-indicator';
        div.id = 'dc-typing';
        div.innerHTML = '<span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span>';
        dcMessages.appendChild(div);
        dcMessages.scrollTop = dcMessages.scrollHeight;
    };

    const dcRemoveTyping = () => {
        const t = document.getElementById('dc-typing');
        if (t) t.remove();
    };

    const dcLoadContext = async () => {
        if (!auth.currentUser) return;
        const uid = auth.currentUser.uid;
        const today = new Date().toISOString().split('T')[0];

        try {
            // Get today's meals
            const todayRes = await dietService.getMealsByDate(db, uid, today);
            const todayMeals = (todayRes.success && todayRes.meals) ? todayRes.meals : [];
            let tCals = 0, tProt = 0, tCarbs = 0, tFat = 0;
            todayMeals.forEach(m => {
                tCals += Number(m.calories) || 0;
                tProt += Number(m.protein) || 0;
                tCarbs += Number(m.carbs) || 0;
                tFat += Number(m.fat) || 0;
            });

            // Get today's water
            const waterRes = await dietService.getWaterByDate(db, uid, today);
            const todayWater = waterRes?.totalMl || 0;

            // Get weekly data for averages
            let weeklyAvgCalories = 'N/A', weeklyAvgProtein = 'N/A', proteinConsistency = 'N/A';
            try {
                const weeklyRes = await dietService.getWeeklyDietData(db, uid);
                const weekly = (weeklyRes.success && weeklyRes.data) ? weeklyRes.data : [];
                if (weekly.length > 0) {
                    const totalCals = weekly.reduce((s, d) => s + (d.calories || 0), 0);
                    const totalProt = weekly.reduce((s, d) => s + (d.protein || 0), 0);
                    weeklyAvgCalories = Math.round(totalCals / weekly.length);
                    weeklyAvgProtein = Math.round(totalProt / weekly.length);
                    const protTarget = userPreferences.proteinTarget || 120;
                    const daysMetTarget = weekly.filter(d => (d.protein || 0) >= protTarget).length;
                    proteinConsistency = Math.round((daysMetTarget / weekly.length) * 100);
                }
            } catch (e) { console.warn('Weekly data fetch failed:', e); }

            // Calculate streak (consecutive days with logged meals)
            let streak = todayMeals.length > 0 ? 1 : 0;
            if (streak > 0) {
                for (let i = 1; i <= 30; i++) {
                    const d = new Date();
                    d.setDate(d.getDate() - i);
                    const dateStr = d.toISOString().split('T')[0];
                    const mRes = await dietService.getMealsByDate(db, uid, dateStr);
                    const meals = (mRes.success && mRes.meals) ? mRes.meals : [];
                    if (meals.length > 0) streak++;
                    else break;
                }
            }

            dcContext = {
                todayCalories: Math.round(tCals),
                todayProtein: Math.round(tProt),
                todayCarbs: Math.round(tCarbs),
                todayFat: Math.round(tFat),
                todayWater: todayWater,
                calorieTarget: userPreferences.calorieTarget || 2000,
                proteinTarget: userPreferences.proteinTarget || 120,
                waterTarget: userPreferences.waterTarget || 2500,
                weeklyAvgCalories,
                weeklyAvgProtein,
                proteinConsistency,
                currentStreak: streak,
                goalType: userPreferences.goalType || 'Maintain',
                coachingStyle: userPreferences.coachingStyle || 'Balanced'
            };

            if (dcStatus) dcStatus.textContent = `${Math.round(tCals)} / ${dcContext.calorieTarget} kcal today`;
            dcInitialized = true;

            // Proactive insight on first open
            if (userPreferences.proactiveInsights && dcConversationHistory.length === 0) {
                dcShowTyping();
                try {
                    const resp = await fetch('/api/diet-coach', {
                        method: 'POST',
                        headers: await getAuthHeaders(),
                        body: JSON.stringify({
                            message: 'Give me a quick overview of my nutrition today so far. Include one actionable tip.',
                            context: dcContext,
                            history: []
                        })
                    });
                    dcRemoveTyping();
                    if (resp.ok) {
                        const result = await resp.json();
                        dcAppendMsg(result.text, 'bot');
                        dcConversationHistory.push({ role: 'user', text: 'Give me an overview of my nutrition today.' });
                        dcConversationHistory.push({ role: 'model', text: result.text });
                    }
                } catch (e) {
                    dcRemoveTyping();
                    console.warn('Proactive insight failed:', e);
                }
            }
        } catch (err) {
            console.error('Diet Coach context load error:', err);
            if (dcStatus) dcStatus.textContent = 'Context unavailable';
        }
    };

    const dcHandleSend = async () => {
        const msg = dcInput.value.trim();
        if (!msg) return;

        dcAppendMsg(msg, 'user');
        dcInput.value = '';
        dcShowTyping();

        try {
            const resp = await fetch('/api/diet-coach', {
                method: 'POST',
                headers: await getAuthHeaders(),
                body: JSON.stringify({
                    message: msg,
                    context: dcContext,
                    history: dcConversationHistory.slice(-20) // Last 10 exchanges
                })
            });

            dcRemoveTyping();
            if (!resp.ok) {
                const errData = await resp.json().catch(() => ({}));
                if (resp.status === 429) {
                    dcAppendMsg(errData.error || 'You have reached the rate limit, try again after 10 minutes', 'bot');
                } else if (resp.status === 502) {
                    dcAppendMsg(errData.error || 'AI service is temporarily unavailable. Please try again in a moment.', 'bot');
                } else {
                    dcAppendMsg("Sorry, I'm having trouble connecting to the server.", 'bot');
                }
                return;
            }

            const result = await resp.json();
            dcAppendMsg(result.text, 'bot');

            // Save to session history
            dcConversationHistory.push({ role: 'user', text: msg });
            dcConversationHistory.push({ role: 'model', text: result.text });
        } catch (err) {
            dcRemoveTyping();
            dcAppendMsg("An error occurred. Please try again.", 'bot');
        }
    };

    // Diet Coach event listeners
    if (dcSendBtn && dcInput) {
        dcSendBtn.addEventListener('click', dcHandleSend);
        dcInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') dcHandleSend(); });
    }

    if (dcClearBtn) {
        dcClearBtn.addEventListener('click', () => {
            dcConversationHistory = [];
            dcMessages.innerHTML = `<div class="dc-welcome"><div class="dc-welcome-icon"><i class="ri-sparkling-2-fill"></i></div><h3>Hi! I'm your Diet Coach 🥗</h3><p>Ask me about your nutrition, meal planning, macro targets, or get personalized advice based on your real data.</p></div>`;
            dcInitialized = false;
            if (dcStatus) dcStatus.textContent = 'Chat cleared';
        });
    }

    // Load context when Diet Coach view is activated
    const observer = new MutationObserver(() => {
        const coachView = document.getElementById('view-diet-ai-coach');
        if (coachView && coachView.classList.contains('active-view') && !dcInitialized) {
            dcLoadContext();
        }
    });
    const coachView = document.getElementById('view-diet-ai-coach');
    if (coachView) observer.observe(coachView, { attributes: true, attributeFilter: ['class'] });

    // ==========================================
    // 11. SETTINGS — NEW FIELDS LISTENERS
    // ==========================================
    const initNewSettings = () => {
        // Calorie Target
        const calInput = document.getElementById('setting-calorie-target');
        if (calInput) {
            calInput.value = userPreferences.calorieTarget || 2000;
            calInput.addEventListener('change', () => {
                userPreferences.calorieTarget = parseInt(calInput.value) || 2000;
                savePreferences();
            });
        }

        // Protein Target
        const protInput = document.getElementById('setting-protein-target');
        if (protInput) {
            protInput.value = userPreferences.proteinTarget || 120;
            protInput.addEventListener('change', () => {
                userPreferences.proteinTarget = parseInt(protInput.value) || 120;
                savePreferences();
            });
        }

        // Water Target
        const waterInput = document.getElementById('setting-water-target');
        if (waterInput) {
            waterInput.value = userPreferences.waterTarget || 2500;
            waterInput.addEventListener('change', () => {
                const parsed = parseInt(waterInput.value, 10) || 2500;
                const clamped = Math.max(500, Math.min(8000, parsed));
                waterInput.value = clamped;
                userPreferences.waterTarget = clamped;
                savePreferences();
                if (typeof window.refreshDietWater === 'function') window.refreshDietWater();
            });
        }

        // Goal Type
        const goalSelect = document.getElementById('setting-goal-type');
        if (goalSelect) {
            goalSelect.value = userPreferences.goalType || 'Maintain';
            goalSelect.addEventListener('change', () => {
                userPreferences.goalType = goalSelect.value;
                savePreferences();
            });
            if (typeof applyCustomDropdown === 'function') {
                applyCustomDropdown(goalSelect);
            }
        }

        // Coaching Style Pills
        document.querySelectorAll('.ds-pill[data-coach]').forEach(pill => {
            if (pill.dataset.coach === (userPreferences.coachingStyle || 'Balanced')) {
                pill.classList.add('active');
            } else {
                pill.classList.remove('active');
            }
            pill.addEventListener('click', () => {
                document.querySelectorAll('.ds-pill[data-coach]').forEach(p => p.classList.remove('active'));
                pill.classList.add('active');
                userPreferences.coachingStyle = pill.dataset.coach;
                savePreferences();
            });
        });

        // Meal Type Pills (Log Meal)
        document.querySelectorAll('.lm-pill[data-meal]').forEach(pill => {
            pill.addEventListener('click', () => {
                document.querySelectorAll('.lm-pill[data-meal]').forEach(p => p.classList.remove('active'));
                pill.classList.add('active');
                const sel = document.getElementById('diet-meal-type');
                if (sel) sel.value = pill.dataset.meal;
            });
        });
        // Proactive Insights
        const proactiveToggle = document.getElementById('setting-proactive-insights');
        if (proactiveToggle) {
            proactiveToggle.checked = userPreferences.proactiveInsights !== false;
            proactiveToggle.addEventListener('change', () => {
                userPreferences.proactiveInsights = proactiveToggle.checked;
                savePreferences();
            });
        }

        // Macro Display Mode
        document.querySelectorAll('.segment-btn[data-macro-mode]').forEach(btn => {
            if (btn.dataset.macroMode === (userPreferences.macroDisplayMode || 'absolute')) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
            btn.addEventListener('click', () => {
                document.querySelectorAll('.segment-btn[data-macro-mode]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                userPreferences.macroDisplayMode = btn.dataset.macroMode;
                savePreferences();
            });
        });
    };

    initNewSettings();

    // ==========================================
    // CALORIE INTAKE QUESTIONNAIRE
    // ==========================================
    const initCalorieQuestionnaire = () => {
        const modal = document.getElementById('modal-calorie-quest');
        const form = document.getElementById('calorie-quest-form');
        const btnSkip = document.getElementById('btn-skip-quest');
        const btnCalculate = document.getElementById('btn-calculate-quest');
        const ageInput = document.getElementById('cq-age');
        const genderSelect = document.getElementById('cq-gender');
        const heightInputCm = document.getElementById('cq-height-cm');
        const heightInputFt = document.getElementById('cq-height-ft');
        const heightInputIn = document.getElementById('cq-height-in');
        const heightUnitRadios = document.querySelectorAll('input[name="cq-height-unit"]');
        const weightInput = document.getElementById('cq-weight');
        const activitySelect = document.getElementById('cq-activity');
        const goalTypeSelect = document.getElementById('cq-goal-type');
        const resultsArea = document.getElementById('cq-results-area');
        const resultMacros = document.getElementById('cq-result-macros');

        if (!modal || !form) return;

        // ── Custom Dropdown Initialization Logic ──
        const initCustomSelect = (wrapperId) => {
            const wrapper = document.getElementById(wrapperId);
            if (!wrapper) return;

            const trigger = wrapper.querySelector('.custom-select-trigger');
            const options = wrapper.querySelectorAll('.custom-option');
            const hiddenInput = wrapper.querySelector('input[type="hidden"]');
            const triggerText = trigger.querySelector('span');

            trigger.addEventListener('click', (e) => {
                // Close other open dropdowns first
                document.querySelectorAll('.custom-select-wrapper').forEach(other => {
                    if (other !== wrapper) {
                        other.classList.remove('open');
                        const otherOptions = other.querySelector('.custom-options');
                        if (otherOptions) otherOptions.classList.remove('open');
                    }
                });

                wrapper.classList.toggle('open');
                const menu = wrapper.querySelector('.custom-options');
                if (menu) menu.classList.toggle('open');
                e.stopPropagation();
            });

            options.forEach(option => {
                option.addEventListener('click', () => {
                    const val = option.getAttribute('data-value');
                    const text = option.textContent;

                    hiddenInput.value = val;
                    triggerText.textContent = text;

                    options.forEach(opt => opt.classList.remove('selected'));
                    option.classList.add('selected');

                    wrapper.classList.remove('open');
                    const menu = wrapper.querySelector('.custom-options');
                    if (menu) menu.classList.remove('open');
                });
            });
        };

        // Initialize all three custom dropdowns
        initCustomSelect('cq-gender-wrapper');
        initCustomSelect('cq-activity-wrapper');
        initCustomSelect('cq-goal-type-wrapper');

        // Close dropdowns when clicking outside
        document.addEventListener('click', () => {
            document.querySelectorAll('.custom-select-wrapper').forEach(w => {
                w.classList.remove('open');
                const menu = w.querySelector('.custom-options');
                if (menu) menu.classList.remove('open');
            });
        });

        // ── Height Unit Toggle Handler ──
        heightUnitRadios.forEach(radio => {
            radio.addEventListener('change', (e) => {
                const isCm = e.target.value === 'cm';
                const cmWrapper = document.getElementById('cq-height-cm-wrapper');
                const ftWrapper = document.getElementById('cq-height-ft-wrapper');

                if (isCm) {
                    const ft = parseFloat(heightInputFt?.value) || 0;
                    const inches = parseFloat(heightInputIn?.value) || 0;
                    if (ft > 0 || inches > 0) {
                        const cm = Math.round(((ft * 12) + inches) * 2.54);
                        if (heightInputCm) heightInputCm.value = cm;
                    }
                    if (cmWrapper) cmWrapper.classList.remove('hidden');
                    if (ftWrapper) ftWrapper.classList.add('hidden');
                    heightInputCm.setAttribute('required', 'true');
                    heightInputFt.removeAttribute('required');
                    heightInputIn.removeAttribute('required');
                } else {
                    const cm = parseFloat(heightInputCm?.value) || 0;
                    if (cm > 0) {
                        const totalInches = cm / 2.54;
                        const ft = Math.floor(totalInches / 12);
                        const inc = Math.round(totalInches % 12);
                        if (heightInputFt) heightInputFt.value = ft;
                        if (heightInputIn) heightInputIn.value = inc;
                    }
                    if (cmWrapper) cmWrapper.classList.add('hidden');
                    if (ftWrapper) ftWrapper.classList.remove('hidden');
                    heightInputCm.removeAttribute('required');
                    heightInputFt.setAttribute('required', 'true');
                    heightInputIn.setAttribute('required', 'true');
                }
            });
        });

        // Get height in CM regardless of unit
        const getHeightInCm = () => {
            const unitRadio = document.querySelector('input[name="cq-height-unit"]:checked');
            if (!unitRadio) return 0;

            if (unitRadio.value === 'cm') {
                return parseInt(heightInputCm.value) || 0;
            } else {
                const ft = parseInt(heightInputFt.value) || 0;
                const inches = parseInt(heightInputIn.value) || 0;
                return Math.round((ft * 30.48) + (inches * 2.54));
            }
        };

        // Calculate maintenance calories using Mifflin-St Jeor equation
        const calculateMaintenanceCalories = (age, gender, heightCm, weight, activity) => {
            // Mifflin-St Jeor BMR
            let bmr;
            if (gender === 'male') {
                bmr = 10 * weight + 6.25 * heightCm - 5 * age + 5;
            } else {
                bmr = 10 * weight + 6.25 * heightCm - 5 * age - 161;
            }

            // Activity multipliers - Fixed mapping to match custom dropdown values
            const activityMultipliers = {
                'sedentary': 1.2,
                'lightly': 1.375,
                'moderately': 1.55,
                'very': 1.725,
                'extremely': 1.9
            };

            const multiplier = activityMultipliers[activity] || 1.2;
            return Math.round(bmr * multiplier);
        };

        // Calculate macros based on goal type and scientific formulas
        const calculateMacrosForGoal = (tdee, goalType, weight) => {
            let targetCalories, proteinG, fatG, carbG;
            const type = (goalType || 'Maintain').toUpperCase();

            // 1. Calculate target calories and protein based on goal
            switch (type) {
                case 'CUT':
                    targetCalories = Math.round(tdee * 0.85); // 15% deficit
                    proteinG = Math.round(weight * 2.0);      // 2.0g per kg
                    break;
                case 'BULK':
                    targetCalories = Math.round(tdee * 1.10); // 10% surplus
                    proteinG = Math.round(weight * 1.8);      // 1.8g per kg
                    break;
                case 'RECOMP':
                case 'MAINTAIN':
                default:
                    targetCalories = tdee;                    // Maintenance
                    proteinG = Math.round(weight * 1.7);      // 1.7g per kg
                    break;
            }

            // 2. Calculate fat intake (standard for all goals: 0.8g per kg)
            fatG = Math.round(weight * 0.8);

            // 3. Calculate carbs from remaining calories
            const proteinCalories = proteinG * 4;
            const fatCalories = fatG * 9;
            const remainingCalories = targetCalories - (proteinCalories + fatCalories);

            carbG = Math.round(remainingCalories / 4);

            return { targetCalories, proteinG, carbG, fatG };
        };

        // Form submission with goal type
        if (btnCalculate) {
            btnCalculate.addEventListener('click', async (e) => {
                e.preventDefault();

                const age = parseInt(ageInput.value);
                const gender = genderSelect.value;
                const height = getHeightInCm();
                const weight = parseFloat(weightInput.value);
                const activity = activitySelect.value;
                const goalType = goalTypeSelect.value || 'Maintain';

                if (!age || !gender || !height || !weight || !activity) {
                    showNotification('Please fill in all fields', 'error');
                    return;
                }

                if (height < 100 || height > 250) {
                    showNotification('Please enter a valid height', 'error');
                    return;
                }

                if (weight < 30 || weight > 300) {
                    showNotification('Please enter a valid weight', 'error');
                    return;
                }

                // Calculate maintenance (TDEE)
                const tdee = calculateMaintenanceCalories(age, gender, height, weight, activity);

                // Calculate macros based on goal
                const macros = calculateMacrosForGoal(tdee, goalType, weight);

                // Update preferences
                userPreferences.calorieTarget = macros.targetCalories;
                userPreferences.proteinTarget = macros.proteinG;
                userPreferences.carbTarget = macros.carbG;
                userPreferences.fatTarget = macros.fatG;
                userPreferences.goalType = goalType;
                savePreferences();

                // Update UI settings values immediately
                const calInput = document.getElementById('setting-calorie-target');
                const protInput = document.getElementById('setting-protein-target');
                const dietGoalText = document.getElementById('diet-calories-goal');
                const goalTypeTrigger = document.querySelector('#cq-goal-type-wrapper .custom-select-trigger span');

                if (calInput) calInput.value = macros.targetCalories;
                if (protInput) protInput.value = macros.proteinG;
                if (dietGoalText) dietGoalText.textContent = macros.targetCalories;

                // Update persistent Goal Type UI if it exists in settings view
                const settingGoalType = document.getElementById('setting-goal-type');
                if (settingGoalType) settingGoalType.value = goalType;

                // Display results in modal
                resultMacros.innerHTML = `
                    <div style="display:grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-top: 1.5rem;">
                        <div style="background: var(--input-bg); padding: 1.5rem; border-radius: 16px; text-align: center;">
                            <div style="font-size: 0.75rem; font-weight: 700; text-transform: uppercase; color: var(--text-light); margin-bottom: 0.5rem;">Daily Calories</div>
                            <div style="font-size: 2rem; font-weight: 800; background: var(--accent-gradient); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;">${macros.targetCalories}</div>
                            <div style="font-size: 0.85rem; color: var(--text-light); margin-top: 0.5rem;">${goalType} Mode</div>
                        </div>
                        <div style="display: grid; grid-template-rows: repeat(3, 1fr); gap: 0.6rem;">
                            <div style="background: rgba(247, 121, 125, 0.15); padding: 0.8rem; border-radius: 12px; border-left: 3px solid #f7797d;">
                                <div style="font-size: 0.7rem; font-weight: 600; color: var(--text-light); text-transform: uppercase;">Protein</div>
                                <div style="font-size: 1.3rem; font-weight: 700; color: #f7797d;">${macros.proteinG}g</div>
                            </div>
                            <div style="background: rgba(251, 215, 134, 0.15); padding: 0.8rem; border-radius: 12px; border-left: 3px solid #fbd786;">
                                <div style="font-size: 0.7rem; font-weight: 600; color: var(--text-light); text-transform: uppercase;">Carbs</div>
                                <div style="font-size: 1.3rem; font-weight: 700; color: #fbd786;">${macros.carbG}g</div>
                            </div>
                            <div style="background: rgba(198, 255, 221, 0.15); padding: 0.8rem; border-radius: 12px; border-left: 3px solid #c6ffdd;">
                                <div style="font-size: 0.7rem; font-weight: 600; color: var(--text-light); text-transform: uppercase;">Fat</div>
                                <div style="font-size: 1.3rem; font-weight: 700; color: #c6ffdd;">${macros.fatG}g</div>
                            </div>
                        </div>
                    </div>
                `;

                resultsArea.classList.remove('hidden');

                // Show success notification
                showNotification(
                    `✅ Goals Set!\nCalories: ${macros.targetCalories} | Protein: ${macros.proteinG}g | Carbs: ${macros.carbG}g | Fat: ${macros.fatG}g`,
                    'success'
                );

                // Mark as completed
                localStorage.setItem('calorieQuestCompleted', 'true');

                // Close modal after delay
                setTimeout(() => {
                    modal.classList.add('hidden');
                    // Refresh dashboard to reflect new goals
                    if (window.updateDietDashboard) window.updateDietDashboard();
                }, 1500);
            });
        }

        // Check if user has completed questionnaire
        const hasCompletedQuest = localStorage.getItem('calorieQuestCompleted');

        // Show questionnaire on first diet visit if not completed
        const dietDashboard = document.getElementById('view-diet-dashboard');
        if (dietDashboard && !hasCompletedQuest) {
            const showQuestOnce = () => {
                if (!localStorage.getItem('calorieQuestCompleted')) {
                    modal.classList.remove('hidden');
                }
                // Remove this listener after first trigger
                document.removeEventListener('dietDashboardShown', showQuestOnce);
            };
            document.addEventListener('dietDashboardShown', showQuestOnce);
        }

        // Manual trigger for settings
        const btnRecalculate = document.getElementById('btn-recalculate-main');
        if (btnRecalculate) {
            btnRecalculate.addEventListener('click', () => {
                localStorage.removeItem('calorieQuestCompleted');
                resultsArea.classList.add('hidden');
                modal.classList.remove('hidden');
            });
        }

        // Skip button
        btnSkip.addEventListener('click', () => {
            localStorage.setItem('calorieQuestCompleted', 'true');
            modal.classList.add('hidden');
            showNotification('You can recalculate anytime from Settings', 'info');
        });

        // Close on outside click
        window.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.classList.add('hidden');
            }
        });
    };

    // --- Strength League Search ---
    const initLeagueSearch = () => {
        const searchContainer = document.getElementById('league-search-container');
        const searchInput = document.getElementById('league-search-input');
        const searchBtn = document.getElementById('league-search-btn');
        const dashboard = document.getElementById('league-dashboard-container');

        if (!searchContainer || !searchInput || !searchBtn || !dashboard) return;

        searchBtn.addEventListener('click', () => {
            searchContainer.classList.toggle('active');
            if (searchContainer.classList.contains('active')) {
                searchInput.focus();
            } else {
                searchInput.value = '';
                searchInput.dispatchEvent(new Event('input')); // trigger reset
            }
        });

        searchInput.addEventListener('input', (e) => {
            const query = e.target.value.toLowerCase();
            const cards = dashboard.querySelectorAll('.league-card');
            cards.forEach(card => {
                const exNameElem = card.querySelector('.league-card-exercise');
                if (exNameElem) {
                    const exName = exNameElem.textContent.toLowerCase();
                    if (exName.includes(query)) {
                        card.style.display = 'flex';
                    } else {
                        card.style.display = 'none';
                    }
                }
            });
        });
    };
    initLeagueSearch();

    // --- PR Search ---
    const initPRSearch = () => {
        const searchContainer = document.getElementById('pr-search-container');
        const searchInput = document.getElementById('pr-search-input');
        const searchBtn = document.getElementById('pr-search-btn');
        const prList = document.getElementById('pr-list');

        if (!searchContainer || !searchInput || !searchBtn || !prList) return;

        searchBtn.addEventListener('click', () => {
            searchContainer.classList.toggle('active');
            if (searchContainer.classList.contains('active')) {
                searchInput.focus();
            } else {
                searchInput.value = '';
                searchInput.dispatchEvent(new Event('input')); // trigger reset
            }
        });

        searchInput.addEventListener('input', (e) => {
            const query = e.target.value.toLowerCase();
            const items = prList.querySelectorAll('.pr-item');
            items.forEach(item => {
                const exNameElem = item.querySelector('.pr-name');
                if (exNameElem) {
                    const exName = exNameElem.textContent.toLowerCase();
                    if (exName.includes(query)) {
                        item.style.display = 'flex';
                    } else {
                        item.style.display = 'none';
                    }
                }
            });
        });
    };
    initPRSearch();

    initCalorieQuestionnaire();

    // ==========================================
    // SOCIAL / LEADERBOARD LOGIC
    // ==========================================

    const FRIEND_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const generateFriendCode = () => {
        const bytes = new Uint8Array(6);
        if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
            window.crypto.getRandomValues(bytes);
        } else {
            for (let i = 0; i < 6; i++) bytes[i] = Math.floor(Math.random() * 256);
        }
        let code = '';
        for (let i = 0; i < 6; i++) {
            code += FRIEND_CODE_ALPHABET[bytes[i] % FRIEND_CODE_ALPHABET.length];
        }
        return code;
    };

    let cachedFriendRequests = null;
    let cachedSentRequests = null;
    let friendNotes = {};
    let inviteLinkHandled = false;

    const getFriendDisplayInfo = (friendUid, liveDisplayName) => {
        const liveName = (liveDisplayName || '').trim();
        const note = (friendUid && friendNotes && friendNotes[friendUid]) ? friendNotes[friendUid] : null;
        const nickname = note && typeof note.nickname === 'string' ? note.nickname.trim() : '';
        const initialName = note && typeof note.initialName === 'string' ? note.initialName.trim() : '';

        if (nickname) {
            return {
                primaryName: nickname,
                subLabel: (liveName && liveName !== nickname) ? liveName : null
            };
        }
        if (initialName && liveName && initialName !== liveName) {
            return {
                primaryName: liveName,
                subLabel: `was ${initialName}`
            };
        }
        return {
            primaryName: liveName || initialName || 'Athlete',
            subLabel: null
        };
    };

    const renderSocialAvatarHtml = (displayName, avatar, avatarType, baseClass = 'social-user-avatar') => {
        const initial = (displayName || 'Athlete').trim().charAt(0).toUpperCase() || 'A';
        const safeInitial = escapeHtml(initial);
        const isSafeImageUrl = typeof avatar === 'string' && (
            avatar.startsWith('data:image/') ||
            avatar.startsWith('https://') ||
            avatar.startsWith('http://')
        );
        if (avatarType === 'image' && isSafeImageUrl) {
            return `<div class="${baseClass}"><img src="${escapeHtml(avatar)}" alt="${safeInitial}" data-initial="${safeInitial}" onerror="this.parentElement.textContent=this.dataset.initial;"></div>`;
        }
        if (avatarType === 'emoji' && typeof avatar === 'string' && avatar.trim()) {
            return `<div class="${baseClass} is-emoji">${escapeHtml(avatar.trim())}</div>`;
        }
        return `<div class="${baseClass}">${safeInitial}</div>`;
    };

    const updateSocialRequestsBadge = (count) => {
        const badges = document.querySelectorAll('.social-requests-badge');
        const safeCount = Math.max(0, Number(count) || 0);
        const label = safeCount > 9 ? '9+' : String(safeCount);
        badges.forEach(badge => {
            badge.textContent = label;
            badge.classList.toggle('hidden', safeCount === 0);
        });
    };

    const getLeaderboardExerciseIconHtml = (displayExercise) => {
        let iconColor = 'var(--primary-color)';
        let iconPaths = '';
        let isFill = false;

        if (displayExercise.includes('Bicep')) {
            iconColor = '#ff9f43';
            iconPaths = `<path d="M12.409 13.017A5 5 0 0 1 22 15c0 3.866-4 7-9 7-4.077 0-8.153-.82-10.371-2.462-.426-.316-.631-.832-.62-1.362C2.118 12.723 2.627 2 10 2a3 3 0 0 1 3 3 2 2 0 0 1-2 2c-1.105 0-1.64-.444-2-1" /><path d="M15 14a5 5 0 0 0-7.584 2" /><path d="M9.964 6.825C8.019 7.977 9.5 13 8 15" />`;
        } else if (displayExercise.includes('Bench') || displayExercise.includes('Chest')) {
            return `<img src="assets/images/chest-logo.png" class="leaderboard-icon img-chest" alt="Chest Logo">`;
        } else if (displayExercise.includes('Squat') || displayExercise.includes('Legs')) {
            return `<img src="assets/images/legs-logo.png" class="leaderboard-icon img-legs" alt="Legs Logo">`;
        } else if (displayExercise.includes('Deadlift')) {
            iconColor = '#ff6b6b';
            iconPaths = `<path d="M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z" /><path d="m2.5 21.5 1.4-1.4" /><path d="m20.1 3.9 1.4-1.4" /><path d="M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z" /><path d="m9.6 14.4 4.8-4.8" />`;
        } else if (displayExercise.includes('Lat Pulldown') || displayExercise.includes('Back')) {
            return `<img src="assets/images/back-logo.png" class="leaderboard-icon img-back" alt="Back Logo">`;
        } else {
            isFill = true;
            iconPaths = `<path d="M12 23a7.5 7.5 0 0 0 7.5-7.5c0-3.3-1.6-5.8-3.6-7.8-1-.9-1.8-1.8-1.8-3 0-1.6 1.4-2.8 2.5-3.8A10.8 10.8 0 0 0 12 1a10.8 10.8 0 0 0-4.6 2.9c1 .8 2.4 2 2.4 3.6 0 1.2-.8 2.1-1.8 3-2 2-3.6 4.5-3.6 7.8A7.5 7.5 0 0 0 12 23Z"/>`;
        }

        return `<svg xmlns="http://www.w3.org/2000/svg" class="leaderboard-icon" viewBox="0 0 24 24" fill="${isFill ? 'currentColor' : 'none'}" stroke="${isFill ? 'none' : 'currentColor'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color: ${iconColor}; filter: drop-shadow(0 0 5px ${iconColor}40);">${iconPaths}</svg>`;
    };

    const applyInviteLinkFromUrl = () => {
        if (inviteLinkHandled) return;
        const params = new URLSearchParams(window.location.search);
        const rawCode = params.get('addFriend');
        if (!rawCode) return;
        inviteLinkHandled = true;
        const cleaned = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
        const codeInput = document.getElementById('add-friend-input');
        if (cleaned.length === 6 && codeInput) {
            codeInput.value = cleaned;
            const socialNav = document.querySelector('.nav-item[data-target="view-social"]');
            if (socialNav) socialNav.click();
            showNotification('Friend code pre-filled — tap Send Request!', 'info');
        }
        params.delete('addFriend');
        const nextQuery = params.toString();
        const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
        window.history.replaceState({}, document.title, nextUrl);
    };

    window.initUserProfile = async (user) => {
        const userRef = doc(db, "users", user.uid);
        const privateDataRef = doc(db, "users", user.uid, "private", "data");
        const docSnap = await getDoc(userRef);

        if (docSnap.exists()) {
            currentUserProfile = docSnap.data();
            let needsUpdate = false;

            if (!currentUserProfile.uid) {
                currentUserProfile.uid = user.uid;
                needsUpdate = true;
            }
            if (!currentUserProfile.friendCode || !/^[A-Z0-9]{6}$/.test(currentUserProfile.friendCode)) {
                currentUserProfile.friendCode = generateFriendCode();
                needsUpdate = true;
            }
            if (!currentUserProfile.friends) {
                currentUserProfile.friends = [];
                needsUpdate = true;
            } else if (Array.isArray(currentUserProfile.friends)) {
                // Self-healing migration: Remove any duplicate friend UIDs in Firestore
                const uniqueFriends = Array.from(new Set(currentUserProfile.friends));
                if (uniqueFriends.length !== currentUserProfile.friends.length) {
                    currentUserProfile.friends = uniqueFriends;
                    needsUpdate = true;
                }
            }
            if (!currentUserProfile.prs) {
                currentUserProfile.prs = {};
                needsUpdate = true;
            }
            if (!currentUserProfile.displayName || currentUserProfile.displayName === 'undefined') {
                currentUserProfile.displayName = user.displayName || user.email || 'Gym Bro';
                if (currentUserProfile.displayName === 'undefined') currentUserProfile.displayName = 'Gym Bro';
                needsUpdate = true;
            }

            // Backward compatibility migration:
            // Move legacy personalData from public root document to private subcollection users/{uid}/private/data
            if (currentUserProfile.personalData) {
                try {
                    await setDoc(privateDataRef, { personalData: currentUserProfile.personalData }, { merge: true });
                    await setDoc(userRef, { personalData: deleteField() }, { merge: true });
                    delete currentUserProfile.personalData;
                } catch (migErr) {
                    console.warn("[profile] Legacy personalData migration warning:", migErr);
                }
            }

            // Backward compatibility migration:
            // Move legacy preferences from public root document to private subcollection users/{uid}/private/data
            if (currentUserProfile.preferences) {
                try {
                    await setDoc(privateDataRef, { preferences: currentUserProfile.preferences }, { merge: true });
                    await setDoc(userRef, { preferences: deleteField() }, { merge: true });
                    delete currentUserProfile.preferences;
                } catch (migErr) {
                    console.warn("[profile] Legacy preferences migration warning:", migErr);
                }
            }

            if (needsUpdate) {
                await setDoc(userRef, currentUserProfile, { merge: true });
            }

            // Ensure /friendCodes/{code} lookup doc exists for this user (enables code lookup without listing /users)
            if (currentUserProfile.friendCode && /^[A-Z0-9]{6}$/.test(currentUserProfile.friendCode)) {
                try {
                    const codeRef = doc(db, "friendCodes", currentUserProfile.friendCode);
                    const codeSnap = await getDoc(codeRef);
                    if (!codeSnap.exists()) {
                        await setDoc(codeRef, {
                            uid: user.uid,
                            displayName: (currentUserProfile.displayName || 'Athlete').slice(0, 200)
                        });
                    }
                } catch (codeErr) {
                    console.warn("[friends] Could not register friendCode lookup:", codeErr);
                }
            }

            // Sync Firestore avatar to local preferences
            if (currentUserProfile.avatar) {
                userPreferences.avatar = currentUserProfile.avatar;
                userPreferences.avatarType = currentUserProfile.avatarType || 'image';
                applyAvatar(userPreferences.avatar, userPreferences.avatarType);
                savePreferences();
            }

            // Load personalData & private preferences from private subcollection (users/{uid}/private/data)
            try {
                const privateSnap = await getDoc(privateDataRef);
                if (privateSnap.exists()) {
                    const privData = privateSnap.data();
                    if (privData.personalData) {
                        userPreferences.personalData = privData.personalData;
                        currentUserProfile.personalData = privData.personalData;
                        localStorage.setItem('personalData', JSON.stringify(userPreferences.personalData));
                        if (typeof populatePersonalDataUI === 'function') populatePersonalDataUI();
                        if (typeof syncPersonalDataToTools === 'function') syncPersonalDataToTools();
                    }
                    if (privData.preferences) {
                        if (privData.preferences.lastPlanGenerationTime !== undefined) {
                            userPreferences.lastPlanGenerationTime = privData.preferences.lastPlanGenerationTime;
                        }
                        if (privData.preferences.latestDietPlanId !== undefined) {
                            userPreferences.latestDietPlanId = privData.preferences.latestDietPlanId;
                        }
                    }
                    if (privData.friendNotes && typeof privData.friendNotes === 'object') {
                        friendNotes = { ...privData.friendNotes };
                    }
                }
            } catch (privErr) {
                console.warn("[profile] Could not read private personalData:", privErr);
            }
        } else {
            let friendCode = generateFriendCode();
            let dName = user.displayName;
            if (!dName || dName === 'undefined') dName = user.email;
            if (!dName || dName === 'undefined') dName = 'Gym Bro';

            // Reserve a unique /friendCodes/{code} doc (up to 5 tries)
            for (let attempt = 0; attempt < 5; attempt++) {
                try {
                    const codeRef = doc(db, "friendCodes", friendCode);
                    const codeSnap = await getDoc(codeRef);
                    if (!codeSnap.exists()) {
                        await setDoc(codeRef, {
                            uid: user.uid,
                            displayName: dName.slice(0, 200)
                        });
                        break;
                    }
                } catch (codeErr) {
                    console.warn("[friends] Friend code reservation retry:", codeErr);
                }
                friendCode = generateFriendCode();
            }

            // Public profile document (strictly public fields only)
            currentUserProfile = {
                uid: user.uid,
                displayName: dName,
                friendCode: friendCode,
                friends: [],
                prs: {}
            };
            await setDoc(userRef, currentUserProfile);
            // Save biometric data strictly into private subcollection (owner only)
            await setDoc(privateDataRef, { personalData: getPersonalData() });
        }

        const codeElem = document.getElementById('my-friend-code');
        if (codeElem) codeElem.innerText = currentUserProfile.friendCode;

        if (!window._userProfileListener) {
            window._userProfileListener = onSnapshot(userRef, async (snap) => {
                if (snap.exists()) {
                    const rawData = snap.data();
                    const cleanFriends = Array.isArray(rawData.friends)
                        ? Array.from(new Set(rawData.friends))
                        : [];
                    currentUserProfile = { ...currentUserProfile, ...rawData, friends: cleanFriends };
                    const liveCodeElem = document.getElementById('my-friend-code');
                    if (liveCodeElem && currentUserProfile.friendCode) liveCodeElem.innerText = currentUserProfile.friendCode;

                    // Sync Firestore avatar to local preferences
                    if (currentUserProfile.avatar) {
                        userPreferences.avatar = currentUserProfile.avatar;
                        userPreferences.avatarType = currentUserProfile.avatarType || 'image';
                        applyAvatar(userPreferences.avatar, userPreferences.avatarType);
                        savePreferences();
                    }

                    await loadFriendsProfiles();
                    renderCurrentFriends();
                    renderSentRequests(cachedSentRequests);
                    if (typeof populateLeaderboardExercises === 'function') populateLeaderboardExercises();
                    if (typeof renderLeaderboard === 'function') renderLeaderboard();
                }
            });
        } else {
            // Only manually fetch and render if snapshot listener was already attached
            await loadFriendsProfiles();
            await renderFriendRequests(cachedFriendRequests);
            renderCurrentFriends();
            renderSentRequests(cachedSentRequests);
            if (typeof populateLeaderboardExercises === 'function') populateLeaderboardExercises();
            if (typeof renderLeaderboard === 'function') renderLeaderboard();
        }

        // Real-time listener for private biometric data & friendNotes
        if (!window._privateDataListener) {
            window._privateDataListener = onSnapshot(privateDataRef, (snap) => {
                if (snap.exists()) {
                    const privData = snap.data();
                    if (privData.personalData) {
                        userPreferences.personalData = privData.personalData;
                        if (currentUserProfile) currentUserProfile.personalData = privData.personalData;
                        localStorage.setItem('personalData', JSON.stringify(userPreferences.personalData));
                        if (typeof populatePersonalDataUI === 'function') populatePersonalDataUI();
                        if (typeof syncPersonalDataToTools === 'function') syncPersonalDataToTools();
                    }
                    if (privData.friendNotes && typeof privData.friendNotes === 'object') {
                        friendNotes = { ...privData.friendNotes };
                        renderCurrentFriends();
                        if (typeof renderLeaderboard === 'function') renderLeaderboard();
                    }
                }
            });
        }

        // Real-time listener for incoming friendRequests subcollection (reuses snapshot directly — no extra getDocs)
        if (!window._friendRequestsListener) {
            window._friendRequestsListener = onSnapshot(collection(db, "users", user.uid, "friendRequests"), (snap) => {
                const seenReqs = new Set();
                const requestDocs = [];
                snap.forEach(d => {
                    if (!seenReqs.has(d.id)) {
                        seenReqs.add(d.id);
                        requestDocs.push({ reqUid: d.id, ...d.data() });
                    }
                });
                cachedFriendRequests = requestDocs;
                renderFriendRequests(cachedFriendRequests);
            }, (err) => {
                console.warn("[friends] Error listening to friendRequests subcollection:", err);
            });
        }

        // Real-time listener for outgoing sentRequests subcollection
        if (!window._sentRequestsListener) {
            window._sentRequestsListener = onSnapshot(collection(db, "users", user.uid, "sentRequests"), (snap) => {
                const sentDocs = [];
                snap.forEach(d => {
                    sentDocs.push({ toUid: d.id, ...d.data() });
                });
                cachedSentRequests = sentDocs;
                renderSentRequests(cachedSentRequests);
            }, (err) => {
                console.warn("[friends] Error listening to sentRequests subcollection:", err);
            });
        }

        applyInviteLinkFromUrl();
    };

    const loadFriendsProfiles = async () => {
        if (!currentUserProfile || !currentUserProfile.friends || currentUserProfile.friends.length === 0) {
            friendsProfiles = [];
            return;
        }

        // Deduplicate friend UIDs before fetching
        const uniqueFriendUids = Array.from(new Set(currentUserProfile.friends));
        try {
            const snaps = await Promise.all(
                uniqueFriendUids.map(fUid => getDoc(doc(db, "users", fUid)).catch(err => {
                    console.warn(`[friends] Failed to load profile for ${fUid}:`, err);
                    return null;
                }))
            );
            const seenUids = new Set();
            friendsProfiles = [];
            const missingInitialNotes = {};
            for (const s of snaps) {
                if (s && s.exists() && !seenUids.has(s.id)) {
                    seenUids.add(s.id);
                    const data = s.data();
                    friendsProfiles.push({ ...data, uid: s.id });

                    // Backfill initialName once for existing friends so future name changes are always traceable
                    const liveName = (data.displayName || '').trim();
                    if (liveName && (!friendNotes[s.id] || !friendNotes[s.id].initialName)) {
                        const updatedNote = { ...(friendNotes[s.id] || {}), initialName: liveName };
                        friendNotes[s.id] = updatedNote;
                        missingInitialNotes[s.id] = updatedNote;
                    }
                }
            }
            if (Object.keys(missingInitialNotes).length > 0 && auth.currentUser) {
                setDoc(doc(db, "users", auth.currentUser.uid, "private", "data"), { friendNotes: missingInitialNotes }, { merge: true })
                    .catch(err => console.warn("[friends] Could not backfill friendNotes:", err));
            }
        } catch (e) {
            console.error("[friends] Error loading friend profiles in batch:", e);
            friendsProfiles = [];
        }
    };

    let friendRequestsRenderToken = 0;
    const renderFriendRequests = async (providedDocs = null) => {
        const container = document.getElementById('friend-requests-container');
        const listElem = document.getElementById('friend-requests-list');
        if (!container || !listElem || !currentUserProfile) return;

        const thisReqToken = ++friendRequestsRenderToken;

        let requestDocs = Array.isArray(providedDocs) ? providedDocs : cachedFriendRequests;
        if (!Array.isArray(requestDocs)) {
            requestDocs = [];
            try {
                const reqSnap = await getDocs(collection(db, "users", currentUserProfile.uid, "friendRequests"));
                const seenReqs = new Set();
                reqSnap.forEach(d => {
                    if (!seenReqs.has(d.id)) {
                        seenReqs.add(d.id);
                        requestDocs.push({ reqUid: d.id, ...d.data() });
                    }
                });
                cachedFriendRequests = requestDocs;
            } catch (e) {
                console.warn("[friends] Error reading friendRequests subcollection:", e);
            }
        }

        // Discard if another render was triggered while fetching
        if (thisReqToken !== friendRequestsRenderToken) return;

        updateSocialRequestsBadge(requestDocs.length);

        if (requestDocs.length === 0) {
            listElem.innerHTML = `
                <div class="social-empty-state">
                    <i class="ri-inbox-line"></i>
                    <span>No pending requests</span>
                </div>`;
            return;
        }

        const fragment = document.createDocumentFragment();
        const missingProfileUids = [];
        for (const itemData of requestDocs) {
            const reqUid = itemData.reqUid;
            const cachedProfile = pendingUserAvatarCache.get(reqUid);
            if (cachedProfile === undefined && reqUid) missingProfileUids.push(reqUid);
            const displayName = cachedProfile?.displayName || itemData.displayName || itemData.fromName || 'Athlete';
            const safeName = escapeHtml(displayName);
            const item = document.createElement('div');
            item.className = 'social-user-item';

            item.innerHTML = `
                <div class="social-user-info">
                    ${renderSocialAvatarHtml(displayName, cachedProfile?.avatar, cachedProfile?.avatarType)}
                    <div class="social-user-name">${safeName}</div>
                </div>
                <div style="display: flex; gap: 0.4rem;">
                    <button class="social-btn-accept">Accept</button>
                    <button class="social-btn-decline">Decline</button>
                </div>
            `;
            item.querySelector('.social-btn-accept').addEventListener('click', () => acceptFriendRequest(reqUid));
            item.querySelector('.social-btn-decline').addEventListener('click', () => declineFriendRequest(reqUid));
            fragment.appendChild(item);
        }

        listElem.innerHTML = '';
        listElem.appendChild(fragment);

        if (missingProfileUids.length > 0) {
            const results = await Promise.all(missingProfileUids.map(fetchPendingUserProfile));
            if (thisReqToken === friendRequestsRenderToken && results.some(p => p && (p.avatar || p.displayName))) {
                renderFriendRequests(requestDocs);
            }
        }
    };

    const pendingUserAvatarCache = new Map();
    const pendingAvatarInFlight = new Map();

    const fetchPendingUserProfile = async (uid) => {
        if (!uid) return null;
        if (pendingUserAvatarCache.has(uid)) return pendingUserAvatarCache.get(uid);
        const existingFriend = friendsProfiles.find(f => f.uid === uid);
        if (existingFriend) {
            const info = {
                displayName: existingFriend.displayName || null,
                avatar: existingFriend.avatar || null,
                avatarType: existingFriend.avatarType || null
            };
            pendingUserAvatarCache.set(uid, info);
            return info;
        }
        if (pendingAvatarInFlight.has(uid)) return pendingAvatarInFlight.get(uid);

        const promise = getDoc(doc(db, "users", uid))
            .then(snap => {
                if (snap.exists()) {
                    const data = snap.data();
                    const info = {
                        displayName: data.displayName || null,
                        avatar: data.avatar || null,
                        avatarType: data.avatarType || null
                    };
                    pendingUserAvatarCache.set(uid, info);
                    return info;
                }
                pendingUserAvatarCache.set(uid, null);
                return null;
            })
            .catch(() => {
                // Pending doc may no longer exist (e.g. declined); cache null to avoid retrying
                pendingUserAvatarCache.set(uid, null);
                return null;
            })
            .finally(() => {
                pendingAvatarInFlight.delete(uid);
            });

        pendingAvatarInFlight.set(uid, promise);
        return promise;
    };

    let sentRequestsRenderToken = 0;
    const verifiedSentRequestUids = new Set();
    const renderSentRequests = (providedDocs = null) => {
        const section = document.getElementById('sent-requests-section');
        const listElem = document.getElementById('sent-requests-list');
        if (!section || !listElem || !currentUserProfile) return;

        const thisSentToken = ++sentRequestsRenderToken;
        const allSent = Array.isArray(providedDocs) ? providedDocs : (Array.isArray(cachedSentRequests) ? cachedSentRequests : []);
        const friendSet = new Set(currentUserProfile.friends || []);
        const pendingSent = [];

        for (const req of allSent) {
            const toUid = req.toUid;
            if (!toUid) continue;
            if (friendSet.has(toUid)) {
                // Self-heal stale sentRequests doc once accepted
                deleteDoc(doc(db, "users", currentUserProfile.uid, "sentRequests", toUid)).catch(() => { });
                continue;
            }
            pendingSent.push(req);
        }

        if (pendingSent.length === 0) {
            section.classList.add('hidden');
            listElem.innerHTML = '';
            return;
        }

        section.classList.remove('hidden');
        const fragment = document.createDocumentFragment();
        const missingProfileUids = [];
        for (const req of pendingSent) {
            const cachedProfile = pendingUserAvatarCache.get(req.toUid);
            if (cachedProfile === undefined && req.toUid) missingProfileUids.push(req.toUid);
            const displayName = cachedProfile?.displayName || req.displayName || 'Athlete';
            const safeName = escapeHtml(displayName);
            const item = document.createElement('div');
            item.className = 'social-user-item';
            item.innerHTML = `
                <div class="social-user-info">
                    ${renderSocialAvatarHtml(displayName, cachedProfile?.avatar, cachedProfile?.avatarType)}
                    <div class="social-user-name">${safeName}</div>
                </div>
                <button class="social-btn-cancel" type="button">Cancel</button>
            `;
            item.querySelector('.social-btn-cancel').addEventListener('click', () => cancelSentFriendRequest(req.toUid));
            fragment.appendChild(item);
        }

        listElem.innerHTML = '';
        listElem.appendChild(fragment);

        // Self-heal stale sentRequests if recipient declined while offline / before rules deploy
        const unverifiedUids = pendingSent.map(r => r.toUid).filter(uid => uid && !verifiedSentRequestUids.has(uid));
        if (unverifiedUids.length > 0 && auth.currentUser) {
            const myUid = auth.currentUser.uid;
            Promise.all(unverifiedUids.map(async (toUid) => {
                try {
                    const reqSnap = await getDoc(doc(db, "users", toUid, "friendRequests", myUid));
                    if (!reqSnap.exists()) {
                        await deleteDoc(doc(db, "users", myUid, "sentRequests", toUid)).catch(() => { });
                        if (Array.isArray(cachedSentRequests)) {
                            cachedSentRequests = cachedSentRequests.filter(r => r.toUid !== toUid);
                        }
                        return true;
                    }
                    verifiedSentRequestUids.add(toUid);
                } catch (_) {
                    // Ignore permission errors if older rules are still deployed
                }
                return false;
            })).then(removedFlags => {
                if (removedFlags.some(Boolean) && thisSentToken === sentRequestsRenderToken) {
                    renderSentRequests(cachedSentRequests);
                }
            });
        }

        if (missingProfileUids.length > 0) {
            Promise.all(missingProfileUids.map(fetchPendingUserProfile)).then(results => {
                if (thisSentToken === sentRequestsRenderToken && results.some(p => p && (p.avatar || p.displayName))) {
                    renderSentRequests(allSent);
                }
            });
        }
    };

    window.cancelSentFriendRequest = async (targetUid) => {
        if (!currentUserProfile || !auth.currentUser || !targetUid) return;
        try {
            const myUid = currentUserProfile.uid;
            const batch = writeBatch(db);
            batch.delete(doc(db, "users", targetUid, "friendRequests", myUid));
            batch.delete(doc(db, "users", myUid, "sentRequests", targetUid));
            await batch.commit();

            if (Array.isArray(cachedSentRequests)) {
                cachedSentRequests = cachedSentRequests.filter(r => r.toUid !== targetUid);
                renderSentRequests(cachedSentRequests);
            }
            showNotification('Friend request cancelled.', 'info');
        } catch (e) {
            console.error("Error cancelling sent request:", e);
            showNotification("Failed to cancel friend request.", "error");
        }
    };

    let isManagingFriends = false;

    const renderCurrentFriends = () => {
        const container = document.getElementById('current-friends-container');
        const listElem = document.getElementById('current-friends-list');
        const btnManage = document.getElementById('btn-manage-friends');
        if (!container || !listElem || !currentUserProfile) return;

        // Reuse cached friendsProfiles loaded by loadFriendsProfiles() (avoids duplicate getDoc reads)
        const friends = Array.from(new Set(currentUserProfile.friends || []));
        if (friends.length === 0) {
            isManagingFriends = false;
            container.classList.remove('is-managing');
            if (btnManage) {
                btnManage.style.display = 'none';
                btnManage.classList.remove('active');
                btnManage.innerHTML = '<i class="ri-pencil-line"></i>';
                btnManage.title = 'Manage Friends';
            }
            listElem.innerHTML = `
                <div class="social-empty-state">
                    <i class="ri-user-shared-line"></i>
                    <span>No friends yet</span>
                </div>`;
            return;
        }

        if (btnManage) {
            btnManage.style.display = 'inline-flex';
            btnManage.classList.toggle('active', isManagingFriends);
            btnManage.innerHTML = isManagingFriends ? '<i class="ri-check-line"></i>' : '<i class="ri-pencil-line"></i>';
            btnManage.title = isManagingFriends ? 'Done Managing Friends' : 'Manage Friends';
            btnManage.setAttribute('aria-label', btnManage.title);
        }
        container.classList.toggle('is-managing', isManagingFriends);

        const friendSet = new Set(friends);
        const seenUids = new Set();
        const fragment = document.createDocumentFragment();

        for (const friendData of friendsProfiles) {
            const friendUid = friendData.uid;
            if (!friendUid || !friendSet.has(friendUid) || seenUids.has(friendUid)) continue;
            seenUids.add(friendUid);

            const liveName = friendData.displayName || 'Athlete';
            const { primaryName, subLabel } = getFriendDisplayInfo(friendUid, liveName);
            const safePrimary = escapeHtml(primaryName);
            const subHtml = subLabel ? `<div class="social-user-sublabel">${escapeHtml(subLabel)}</div>` : '';
            const item = document.createElement('div');
            item.className = 'social-user-item';

            item.innerHTML = `
                <div class="social-user-info">
                    ${renderSocialAvatarHtml(primaryName, friendData.avatar, friendData.avatarType)}
                    <div class="social-user-text">
                        <div class="social-user-name">${safePrimary}</div>
                        ${subHtml}
                    </div>
                </div>
                <div class="social-manage-actions">
                    <button class="social-btn-nickname" type="button" title="Set Nickname" aria-label="Set Nickname">
                        <i class="ri-edit-line"></i>
                    </button>
                    <button class="social-btn-remove" type="button">
                        <i class="ri-user-unfollow-line"></i> Remove
                    </button>
                </div>
            `;
            item.querySelector('.social-btn-nickname').addEventListener('click', () => editFriendNickname(friendUid, liveName));
            item.querySelector('.social-btn-remove').addEventListener('click', () => removeFriend(friendUid, primaryName));
            fragment.appendChild(item);
        }

        listElem.innerHTML = '';
        listElem.appendChild(fragment);
    };

    document.getElementById('btn-manage-friends')?.addEventListener('click', () => {
        isManagingFriends = !isManagingFriends;
        const container = document.getElementById('current-friends-container');
        const btnManage = document.getElementById('btn-manage-friends');
        if (container) container.classList.toggle('is-managing', isManagingFriends);
        if (btnManage) {
            btnManage.classList.toggle('active', isManagingFriends);
            btnManage.innerHTML = isManagingFriends ? '<i class="ri-check-line"></i>' : '<i class="ri-pencil-line"></i>';
            btnManage.title = isManagingFriends ? 'Done Managing Friends' : 'Manage Friends';
            btnManage.setAttribute('aria-label', btnManage.title);
        }
    });

    window.editFriendNickname = (friendUid, liveName = 'Athlete') => {
        if (!currentUserProfile || !auth.currentUser || !friendUid) return;
        const overlay = document.getElementById('nickname-modal-overlay');
        const input = document.getElementById('nickname-modal-input');
        const targetNameElem = document.getElementById('nickname-target-name');
        const countElem = document.getElementById('nickname-char-count');
        const clearBtn = document.getElementById('btn-clear-nickname-input');
        const closeBtn = document.getElementById('btn-close-nickname-modal');
        const cancelBtn = document.getElementById('btn-nickname-cancel');
        const saveBtn = document.getElementById('btn-nickname-save');
        if (!overlay || !input || !saveBtn) return;

        const currentNote = friendNotes[friendUid] || {};
        const currentNick = currentNote.nickname || '';

        if (targetNameElem) targetNameElem.textContent = liveName;
        input.value = currentNick;

        const syncMeta = () => {
            const len = input.value.length;
            if (countElem) countElem.textContent = `${len} / 60`;
            if (clearBtn) clearBtn.classList.toggle('hidden', len === 0);
        };
        syncMeta();

        const cleanupAndClose = () => {
            overlay.classList.add('hidden');
            document.removeEventListener('keydown', onKeyDown);
        };

        const saveNickname = async () => {
            const trimmed = input.value.trim().slice(0, 60);
            const updatedNote = {
                initialName: currentNote.initialName || liveName || 'Athlete',
                nickname: trimmed
            };
            const originalText = saveBtn.textContent;
            saveBtn.disabled = true;
            saveBtn.textContent = 'Saving...';

            try {
                friendNotes[friendUid] = updatedNote;
                await setDoc(
                    doc(db, "users", auth.currentUser.uid, "private", "data"),
                    { friendNotes: { [friendUid]: updatedNote } },
                    { merge: true }
                );
                cleanupAndClose();
                renderCurrentFriends();
                if (typeof renderLeaderboard === 'function') renderLeaderboard();
                showNotification(trimmed ? `Nickname saved as "${trimmed}"` : 'Nickname cleared.', 'info');
            } catch (e) {
                console.error("Error saving nickname:", e);
                showNotification('Failed to save nickname.', 'error');
            } finally {
                saveBtn.disabled = false;
                saveBtn.textContent = originalText;
            }
        };

        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                cleanupAndClose();
            } else if (e.key === 'Enter' && document.activeElement === input) {
                e.preventDefault();
                saveNickname();
            }
        };

        input.oninput = syncMeta;
        if (clearBtn) {
            clearBtn.onclick = () => {
                input.value = '';
                syncMeta();
                input.focus();
            };
        }
        if (closeBtn) closeBtn.onclick = cleanupAndClose;
        if (cancelBtn) cancelBtn.onclick = cleanupAndClose;
        saveBtn.onclick = saveNickname;
        overlay.onclick = (e) => {
            if (e.target === overlay) cleanupAndClose();
        };

        document.addEventListener('keydown', onKeyDown);
        overlay.classList.remove('hidden');
        setTimeout(() => {
            input.focus();
            input.select();
        }, 30);
    };

    window.acceptFriendRequest = async (senderUid) => {
        if (!currentUserProfile || !auth.currentUser) return;
        try {
            const myUid = currentUserProfile.uid;
            const senderRef = doc(db, "users", senderUid);
            const senderSnap = await getDoc(senderRef);
            const reqDoc = Array.isArray(cachedFriendRequests)
                ? cachedFriendRequests.find(r => r.reqUid === senderUid)
                : null;
            const capturedName = (
                (senderSnap.exists() ? senderSnap.data().displayName : null) ||
                reqDoc?.displayName ||
                'Athlete'
            ).trim();

            const initialNote = {
                ...(friendNotes[senderUid] || {}),
                initialName: friendNotes[senderUid]?.initialName || capturedName
            };

            // Commit atomically using arrayUnion so both sides stay in sync and request doc exists during rule check
            const batch = writeBatch(db);
            batch.update(doc(db, "users", myUid), { friends: arrayUnion(senderUid) });
            batch.set(doc(db, "users", myUid, "private", "data"), { friendNotes: { [senderUid]: initialNote } }, { merge: true });

            if (senderSnap.exists()) {
                const senderData = senderSnap.data();
                const existingTheirFriends = Array.isArray(senderData.friends) ? senderData.friends : [];
                if (!existingTheirFriends.includes(myUid)) {
                    batch.update(senderRef, { friends: arrayUnion(myUid) });
                }
            }

            batch.delete(doc(db, "users", myUid, "friendRequests", senderUid));
            batch.delete(doc(db, "users", senderUid, "sentRequests", myUid));
            await batch.commit();

            // Optimistically update local cache; real-time listeners will reconcile automatically
            friendNotes[senderUid] = initialNote;
            currentUserProfile.friends = Array.from(new Set([...(currentUserProfile.friends || []), senderUid]));
            if (Array.isArray(cachedFriendRequests)) {
                cachedFriendRequests = cachedFriendRequests.filter(r => r.reqUid !== senderUid);
                renderFriendRequests(cachedFriendRequests);
            }
            if (senderSnap.exists() && !friendsProfiles.some(f => f.uid === senderUid)) {
                friendsProfiles.push({ ...senderSnap.data(), uid: senderUid });
            }
            renderCurrentFriends();
            populateLeaderboardExercises();
            renderLeaderboard();
            showNotification('Friend request accepted!');
        } catch (e) {
            console.error("Error accepting request:", e);
            showNotification("Failed to accept request.", "error");
        }
    };

    window.declineFriendRequest = async (senderUid) => {
        if (!currentUserProfile || !auth.currentUser) return;
        try {
            const myUid = currentUserProfile.uid;
            const batch = writeBatch(db);
            batch.delete(doc(db, "users", myUid, "friendRequests", senderUid));
            batch.delete(doc(db, "users", senderUid, "sentRequests", myUid));
            await batch.commit();

            if (Array.isArray(cachedFriendRequests)) {
                cachedFriendRequests = cachedFriendRequests.filter(r => r.reqUid !== senderUid);
                renderFriendRequests(cachedFriendRequests);
            }
            showNotification('Friend request declined.');
        } catch (e) {
            console.error("Error declining request:", e);
            showNotification("Failed to decline request.", "error");
        }
    };

    window.removeFriend = async (friendUid, friendName = "this friend") => {
        if (!currentUserProfile || !auth.currentUser) return;

        window.showConfirmDialog("Remove Friend", `Are you sure you wanna remove ${friendName} from the friend list?`, async () => {
            try {
                const myUid = currentUserProfile.uid;
                const friendRef = doc(db, "users", friendUid);
                const friendSnap = await getDoc(friendRef);

                // Commit atomically using arrayRemove so both sides stay in sync without race conditions
                const batch = writeBatch(db);
                batch.update(doc(db, "users", myUid), { friends: arrayRemove(friendUid) });
                batch.set(doc(db, "users", myUid, "private", "data"), { friendNotes: { [friendUid]: deleteField() } }, { merge: true });

                if (friendSnap.exists()) {
                    const friendData = friendSnap.data();
                    const existingTheirFriends = Array.isArray(friendData.friends) ? friendData.friends : [];
                    if (existingTheirFriends.includes(myUid)) {
                        batch.update(friendRef, { friends: arrayRemove(myUid) });
                    }
                }

                await batch.commit();

                // Optimistically update local cache; real-time listener will reconcile automatically
                delete friendNotes[friendUid];
                currentUserProfile.friends = (currentUserProfile.friends || []).filter(uid => uid !== friendUid);
                friendsProfiles = friendsProfiles.filter(f => f.uid !== friendUid);
                renderCurrentFriends();
                populateLeaderboardExercises();
                renderLeaderboard();
                showNotification('Friend removed.');
            } catch (e) {
                console.error("Error removing friend:", e);
                showNotification("Failed to remove friend.", "error");
            }
        });
    };

    const copyBtn = document.getElementById('btn-copy-code');
    let copyIconTimer = null;
    copyBtn?.addEventListener('click', () => {
        const codeElem = document.getElementById('my-friend-code');
        const code = (codeElem?.innerText || '').trim();
        if (!code || !/^[A-Z0-9]{6}$/.test(code)) {
            showNotification('Friend code is still loading. Please try again.', 'info');
            return;
        }
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(code)
                .then(() => {
                    showNotification('Friend Code copied!');
                    copyBtn.innerHTML = '<i class="ri-check-line"></i>';
                    if (copyIconTimer) clearTimeout(copyIconTimer);
                    copyIconTimer = setTimeout(() => {
                        copyBtn.innerHTML = '<i class="ri-file-copy-line"></i>';
                    }, 1800);
                })
                .catch(() => showNotification('Could not copy automatically. Copy the code manually.', 'error'));
        } else {
            showNotification('Clipboard unavailable. Please copy the code manually.', 'error');
        }
    });

    document.getElementById('btn-share-code')?.addEventListener('click', async () => {
        const codeElem = document.getElementById('my-friend-code');
        const code = (codeElem?.innerText || '').trim();
        if (!code || !/^[A-Z0-9]{6}$/.test(code)) {
            showNotification('Friend code is still loading. Please try again.', 'info');
            return;
        }
        const inviteUrl = `${window.location.origin}${window.location.pathname}?addFriend=${encodeURIComponent(code)}`;
        const shareText = `Add me on FitTrack to compare PRs! Code: ${code}`;
        if (navigator.share) {
            try {
                await navigator.share({ title: 'FitTrack Friend Code', text: shareText, url: inviteUrl });
                return;
            } catch (err) {
                if (err?.name === 'AbortError') return;
            }
        }
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(inviteUrl)
                .then(() => showNotification('Invite link copied!'))
                .catch(() => showNotification('Could not share link. Copy your code instead.', 'error'));
        } else {
            showNotification(`Share code: ${code}`, 'info');
        }
    });

    document.getElementById('btn-regen-code')?.addEventListener('click', () => {
        if (!auth.currentUser || !currentUserProfile) {
            showNotification('Please sign in first.', 'error');
            return;
        }
        const regenBtn = document.getElementById('btn-regen-code');
        window.showConfirmDialog(
            'Regenerate Friend Code',
            'Your old friend code will stop working immediately. Generate a new code?',
            async () => {
                if (regenBtn) regenBtn.disabled = true;
                try {
                    const myUid = auth.currentUser.uid;
                    const oldCode = currentUserProfile.friendCode;
                    const displayName = (currentUserProfile.displayName || 'Athlete').slice(0, 200);
                    let newCode = null;
                    for (let attempt = 0; attempt < 5; attempt++) {
                        const candidate = generateFriendCode();
                        if (candidate === oldCode) continue;
                        const snap = await getDoc(doc(db, "friendCodes", candidate));
                        if (!snap.exists()) {
                            newCode = candidate;
                            break;
                        }
                    }
                    if (!newCode) {
                        showNotification('Could not generate a unique code. Try again.', 'error');
                        return;
                    }
                    const batch = writeBatch(db);
                    batch.set(doc(db, "friendCodes", newCode), { uid: myUid, displayName });
                    batch.update(doc(db, "users", myUid), { friendCode: newCode });
                    if (oldCode && /^[A-Z0-9]{6}$/.test(oldCode)) {
                        batch.delete(doc(db, "friendCodes", oldCode));
                    }
                    await batch.commit();
                    currentUserProfile.friendCode = newCode;
                    const codeElem = document.getElementById('my-friend-code');
                    if (codeElem) codeElem.innerText = newCode;
                    showNotification('New friend code generated!');
                } catch (err) {
                    console.error("Error regenerating friend code:", err);
                    showNotification('Failed to regenerate friend code.', 'error');
                } finally {
                    if (regenBtn) regenBtn.disabled = false;
                }
            }
        );
    });

    const addFriendInputElem = document.getElementById('add-friend-input');
    addFriendInputElem?.addEventListener('input', (e) => {
        const cleaned = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
        if (e.target.value !== cleaned) e.target.value = cleaned;
    });
    addFriendInputElem?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            document.getElementById('btn-add-friend')?.click();
        }
    });

    let isSendingFriendRequest = false;
    document.getElementById('btn-add-friend')?.addEventListener('click', async () => {
        if (isSendingFriendRequest) return;
        const codeInput = document.getElementById('add-friend-input');
        const addBtn = document.getElementById('btn-add-friend');
        if (!codeInput) return;
        const code = codeInput.value.trim().toUpperCase();

        if (!code || code.length !== 6) {
            showNotification('Please enter a valid 6-digit code.', 'error');
            return;
        }
        if (!auth.currentUser || !currentUserProfile) {
            showNotification('Please sign in first.', 'error');
            return;
        }
        if (code === currentUserProfile.friendCode) {
            showNotification('You cannot add yourself.', 'error');
            return;
        }

        isSendingFriendRequest = true;
        const originalBtnHtml = addBtn ? addBtn.innerHTML : '';
        if (addBtn) {
            addBtn.disabled = true;
            addBtn.innerHTML = '<i class="ri-loader-4-line"></i> Sending...';
        }

        try {
            // Find user via exact /friendCodes/{code} lookup doc (no global /users list needed)
            const codeSnap = await getDoc(doc(db, "friendCodes", code));

            if (!codeSnap.exists()) {
                showNotification('No user found with that code.', 'error');
                return;
            }

            const codeData = codeSnap.data();
            const targetFriendUid = codeData.uid;
            const targetDisplayName = codeData.displayName || 'Athlete';
            const myUid = auth.currentUser.uid;

            if (!targetFriendUid || targetFriendUid === myUid) {
                showNotification('You cannot add yourself.', 'error');
                return;
            }

            if (currentUserProfile.friends && currentUserProfile.friends.includes(targetFriendUid)) {
                showNotification('You are already friends!', 'info');
                return;
            }

            // Check if I already sent them a request
            try {
                const existingReqSnap = await getDoc(doc(db, "users", targetFriendUid, "friendRequests", myUid));
                if (existingReqSnap.exists()) {
                    showNotification('Friend request already sent!', 'info');
                    return;
                }
            } catch (checkErr) {
                // If deployed rules don't allow sender read yet, proceed to create (rules still prevent overwrites)
                if (checkErr.code !== 'permission-denied') throw checkErr;
                console.warn("[friends] Could not pre-check outgoing friend request (check deployed Firestore rules):", checkErr);
            }

            // Check if they already sent me a request
            const incomingReqSnap = await getDoc(doc(db, "users", myUid, "friendRequests", targetFriendUid));
            if (incomingReqSnap.exists()) {
                showNotification('They already sent you a request! Check your Pending Requests.', 'info');
                return;
            }

            // Send Request directly to their inbox subcollection and track it in my sentRequests atomically
            try {
                const now = Date.now();
                const batch = writeBatch(db);
                batch.set(doc(db, "users", targetFriendUid, "friendRequests", myUid), {
                    fromUid: myUid,
                    displayName: currentUserProfile.displayName || auth.currentUser.displayName || 'Athlete',
                    timestamp: now
                });
                batch.set(doc(db, "users", myUid, "sentRequests", targetFriendUid), {
                    toUid: targetFriendUid,
                    displayName: targetDisplayName,
                    timestamp: now
                });
                await batch.commit();
                codeInput.value = '';
                showNotification(`Friend request sent to ${targetDisplayName}!`);
            } catch (e) {
                console.error("Could not send friend request:", e);
                showNotification("Could not send friend request. Check permissions.", "error");
            }
        } catch (err) {
            console.error("Error adding friend:", err);
            showNotification(`Failed: ${err.message}`, "error");
        } finally {
            isSendingFriendRequest = false;
            if (addBtn) {
                addBtn.disabled = false;
                addBtn.innerHTML = originalBtnHtml;
            }
        }
    });

    const populateLeaderboardExercises = () => {
        const select = document.getElementById('leaderboard-exercise-select');
        if (!select) return;

        const currentSelection = select.value;
        select.innerHTML = '<option value="">Select Exercise</option>';

        const allExercises = new Set();

        // Add all predefined exercises from the main workout logger
        const mainExerciseSelect = document.getElementById('exercise-select');
        if (mainExerciseSelect) {
            Array.from(mainExerciseSelect.options).forEach(opt => {
                if (opt.value && opt.value !== '') {
                    allExercises.add(opt.value);
                }
            });
        }

        // Add any custom exercises the user or friends might have logged
        if (currentUserProfile?.prs) {
            Object.keys(currentUserProfile.prs).forEach(ex => allExercises.add(ex));
        }
        friendsProfiles.forEach(f => {
            if (f.prs) {
                Object.keys(f.prs).forEach(ex => allExercises.add(ex));
            }
        });

        Array.from(allExercises).sort().forEach(ex => {
            const opt = document.createElement('option');
            opt.value = ex;
            opt.textContent = ex;
            select.appendChild(opt);
        });

        if (allExercises.has(currentSelection)) {
            select.value = currentSelection;
        }

        if (typeof applyCustomDropdown === 'function') {
            applyCustomDropdown(select);
        }
    };

    document.getElementById('leaderboard-exercise-select')?.addEventListener('change', () => {
        renderLeaderboard();
    });

    const renderLeaderboard = () => {
        const tbody = document.getElementById('leaderboard-tbody');
        const mobileContainer = document.getElementById('mobile-leaderboard-cards');
        const select = document.getElementById('leaderboard-exercise-select');
        if (!select) return;

        let exercisesToRender = [];
        if (select.value) {
            exercisesToRender = [select.value];
        } else {
            exercisesToRender = [
                'Deadlift (Conventional)',
                'Bench Press (Barbell)',
                'Squat (Barbell Back)',
                'Bicep Curl (Dumbbell)',
                'Lat Pulldown (Wide Grip)'
            ];
        }

        let allRowsHtml = '';
        let mobileCardsHtml = '';
        let hasAnyData = false;

        exercisesToRender.forEach(exercise => {
            const competitors = [];
            if (currentUserProfile?.prs && currentUserProfile.prs[exercise]) {
                competitors.push({ name: currentUserProfile.displayName || 'Athlete', weight: currentUserProfile.prs[exercise], isMe: true, exercise: exercise, avatar: currentUserProfile.avatar, avatarType: currentUserProfile.avatarType });
            }

            friendsProfiles.forEach(f => {
                if (f.prs && f.prs[exercise]) {
                    const { primaryName } = getFriendDisplayInfo(f.uid, f.displayName);
                    competitors.push({ name: primaryName, weight: f.prs[exercise], isMe: false, exercise: exercise, avatar: f.avatar, avatarType: f.avatarType });
                }
            });

            if (competitors.length > 0) {
                if (hasAnyData) {
                    allRowsHtml += `<tr class="exercise-spacer"><td colspan="5"></td></tr>`;
                }
                hasAnyData = true;
                competitors.sort((a, b) => b.weight - a.weight);

                let myPr = 0;
                if (currentUserProfile?.prs && currentUserProfile.prs[exercise]) {
                    myPr = currentUserProfile.prs[exercise];
                }

                // Group competitors by weight to handle ties properly
                const groups = [];
                competitors.forEach(c => {
                    if (groups.length > 0 && groups[groups.length - 1].weight === c.weight) {
                        groups[groups.length - 1].members.push(c);
                    } else {
                        groups.push({ weight: c.weight, members: [c] });
                    }
                });

                let overallIndex = 0;

                allRowsHtml += groups.map((group) => {
                    const groupRankIndex = overallIndex;

                    let rankHtml = `#${groupRankIndex + 1}`;
                    if (groupRankIndex === 0) rankHtml = '🥇 1st';
                    else if (groupRankIndex === 1) rankHtml = '🥈 2nd';
                    else if (groupRankIndex === 2) rankHtml = '🥉 3rd';

                    let diffHtml = '';
                    if (myPr > 0) {
                        if (group.members.some(m => m.isMe)) {
                            // If I am in this tied group, the diff is "Tied" for the whole group.
                            // If I'm the ONLY one in this group, diff should just be '-'
                            if (group.members.length === 1) {
                                diffHtml = '<span style="color: var(--text-light);">-</span>';
                            } else {
                                diffHtml = `<span class="diff-pill diff-tied">Tied</span>`;
                            }
                        } else {
                            const diff = group.weight - myPr;
                            if (diff > 0) diffHtml = `<span class="diff-pill diff-positive">+${diff} kg</span>`;
                            else if (diff < 0) diffHtml = `<span class="diff-pill diff-negative">${diff} kg</span>`;
                        }
                    } else {
                        diffHtml = '<span style="color: var(--text-light);">-</span>';
                    }

                    const displayExercise = group.members[0].exercise.split(' (')[0];
                    const iconHtml = getLeaderboardExerciseIconHtml(displayExercise);

                    const groupRowsHtml = group.members.map((c, mIndex) => {
                        const isFirstInGroup = mIndex === 0;
                        const isFirstOverall = overallIndex === 0 && isFirstInGroup;
                        const rowspanCount = group.members.length;

                        const exerciseTdHtml = isFirstOverall
                            ? `<td rowspan="${competitors.length}" class="leaderboard-exercise-td" style="vertical-align: middle; color: var(--text-color); border-bottom: 1px solid rgba(255,255,255,0.05);"><div class="leaderboard-exercise-cell" style="display: flex; align-items: center; justify-content: center;">${iconHtml} <span class="leaderboard-exercise-name" style="font-weight: 600;">${escapeHtml(displayExercise)}</span></div></td>`
                            : '';

                        const rankTdHtml = isFirstInGroup ? `<td class="leaderboard-rank-td" ${rowspanCount > 1 ? `rowspan="${rowspanCount}" style="vertical-align: middle;"` : ''}>${rankHtml}</td>` : '';
                        const diffTdHtml = isFirstInGroup ? `<td class="leaderboard-diff-td" ${rowspanCount > 1 ? `rowspan="${rowspanCount}" style="vertical-align: middle;"` : ''}>${diffHtml}</td>` : '';

                        return `
                            <tr class="leaderboard-data-row" data-exercise="${escapeHtml(exercise)}" style="cursor: pointer;">
                                ${rankTdHtml}
                                ${exerciseTdHtml}
                                <td class="leaderboard-center-cell leaderboard-name-cell"><span class="athlete-name">${escapeHtml(c.name)}</span></td>
                                <td class="leaderboard-center-cell leaderboard-weight-cell">${c.weight} kg</td>
                                ${diffTdHtml}
                            </tr>
                        `;
                    }).join('');

                    overallIndex += group.members.length;
                    return groupRowsHtml;
                }).join('');

                // Build Mobile Matchup Card for this exercise
                const displayExercise = exercise.split(' (')[0];
                const mIconHtml = getLeaderboardExerciseIconHtml(displayExercise);

                let mRowsHtml = '';
                let mRenderedCount = 0;
                let mOverallIdx = 0;
                for (const group of groups) {
                    if (mRenderedCount >= 3) break;
                    const gRank = mOverallIdx;
                    let mRankBadge = `#${gRank + 1}`;
                    if (gRank === 0) mRankBadge = '🥇 1st';
                    else if (gRank === 1) mRankBadge = '🥈 2nd';
                    else if (gRank === 2) mRankBadge = '🥉 3rd';

                    for (const c of group.members) {
                        if (mRenderedCount >= 3) break;
                        mRowsHtml += `
                            <div class="mobile-lb-row" data-exercise="${escapeHtml(exercise)}">
                                <div class="mobile-lb-left">
                                    <span class="mobile-lb-rank">${mRankBadge}</span>
                                    ${renderSocialAvatarHtml(c.name, c.avatar, c.avatarType, 'mobile-lb-avatar')}
                                    <span class="mobile-lb-name">${escapeHtml(c.name)}</span>
                                </div>
                                <div class="mobile-lb-right">
                                    <span class="mobile-lb-weight">${c.weight} kg</span>
                                </div>
                            </div>
                        `;
                        mRenderedCount++;
                    }
                    mOverallIdx += group.members.length;
                }

                mobileCardsHtml += `
                    <div class="mobile-lb-card" data-exercise="${escapeHtml(exercise)}">
                        <div class="mobile-lb-header">
                            <div class="mobile-lb-title">
                                ${mIconHtml}
                                <span>${escapeHtml(displayExercise)}</span>
                            </div>
                            <div class="mobile-lb-arrow">
                                <i class="ri-arrow-right-s-line"></i>
                            </div>
                        </div>
                        <div class="mobile-lb-competitors">
                            ${mRowsHtml}
                        </div>
                    </div>
                `;
            }
        });

        if (!hasAnyData) {
            if (tbody) tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:2rem 0; color:var(--text-light);">No PRs logged for these exercises yet.</td></tr>';
            if (mobileContainer) mobileContainer.innerHTML = '<div class="social-empty-state"><i class="ri-trophy-line"></i><span>No PRs logged for these exercises yet.</span></div>';
        } else {
            if (tbody) tbody.innerHTML = allRowsHtml;
            if (mobileContainer) mobileContainer.innerHTML = mobileCardsHtml;
        }
    };

    window.updateSocialPR = async (exercise, weight) => {
        if (!currentUserProfile) return;

        const currentPr = currentUserProfile.prs?.[exercise] || 0;
        if (weight > currentPr) {
            if (!currentUserProfile.prs) currentUserProfile.prs = {};
            currentUserProfile.prs[exercise] = weight;
            try {
                const targetUid = currentUserProfile.uid || (auth.currentUser ? auth.currentUser.uid : null);
                if (targetUid) {
                    await setDoc(doc(db, "users", targetUid), { prs: currentUserProfile.prs }, { merge: true });
                }
            } catch (e) {
                console.error("Failed to update Social PR:", e);
            }

            if (typeof populateLeaderboardExercises === 'function') populateLeaderboardExercises();
            const select = document.getElementById('leaderboard-exercise-select');
            if (select && select.value === exercise) {
                if (typeof renderLeaderboard === 'function') renderLeaderboard();
            }
        }
    };

    // ==========================================
    // PODIUM FEATURE
    // ==========================================
    const viewPodium = document.getElementById('view-podium');
    const btnClosePodium = document.getElementById('btn-close-podium');
    const podiumGraphicContainer = document.getElementById('podium-graphic-container');
    const podiumScorersList = document.getElementById('podium-scorers-list');
    const podiumTitle = document.getElementById('podium-title');
    const podiumHeader = document.getElementById('podium-header');

    if (btnClosePodium && viewPodium) {
        btnClosePodium.addEventListener('click', () => {
            viewPodium.classList.remove('active');
            document.body.classList.remove('no-scroll');
            const appHeader = document.querySelector('header');
            if (appHeader) appHeader.style.display = '';
        });
    }

    const getInitials = (name) => {
        if (!name) return '?';
        const parts = name.split(' ');
        if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
        return name.substring(0, 2).toUpperCase();
    };

    window.openPodium = (exercise) => {
        if (!viewPodium) return;

        let displayExercise = exercise;
        if (exercise.includes('(')) {
            displayExercise = exercise.split('(')[0].trim();
        }
        podiumTitle.textContent = displayExercise;

        const competitors = [];
        if (currentUserProfile?.prs && currentUserProfile.prs[exercise]) {
            competitors.push({
                name: currentUserProfile.displayName || 'You',
                weight: currentUserProfile.prs[exercise],
                isMe: true,
                avatar: currentUserProfile.avatar || null,
                avatarType: currentUserProfile.avatarType || null
            });
        }
        friendsProfiles.forEach(f => {
            if (f.prs && f.prs[exercise]) {
                const { primaryName, subLabel } = getFriendDisplayInfo(f.uid, f.displayName);
                competitors.push({
                    name: primaryName,
                    subLabel: subLabel,
                    weight: f.prs[exercise],
                    isMe: false,
                    avatar: f.avatar || null,
                    avatarType: f.avatarType || null
                });
            }
        });

        competitors.sort((a, b) => b.weight - a.weight);

        const groups = [];
        competitors.forEach(c => {
            if (groups.length === 0 || groups[groups.length - 1].weight !== c.weight) {
                groups.push({ weight: c.weight, members: [c] });
            } else {
                groups[groups.length - 1].members.push(c);
            }
        });

        const top3 = [null, null, null];
        if (groups.length > 0) top3[0] = groups[0].members; // 1st
        if (groups.length > 1) top3[1] = groups[1].members; // 2nd
        if (groups.length > 2) top3[2] = groups[2].members; // 3rd

        const renderPodiumPortrait = (avatar, avatarType, name, isMeClass) => {
            const safeInitials = escapeHtml(getInitials(name));
            const isSafeImageUrl = typeof avatar === 'string' && (
                avatar.startsWith('data:image/') ||
                avatar.startsWith('https://') ||
                avatar.startsWith('http://')
            );
            if (avatar && avatarType === 'emoji') {
                return `<div class="podium-avatar-inner is-emoji ${isMeClass}">${escapeHtml(avatar)}</div>`;
            }
            if (avatar && isSafeImageUrl) {
                return `<div class="podium-avatar-inner ${isMeClass}"><img src="${escapeHtml(avatar)}" alt="${safeInitials}" data-initials="${safeInitials}" onerror="this.parentElement.textContent=this.dataset.initials;"></div>`;
            }
            return `<div class="podium-avatar-inner ${isMeClass}">${safeInitials}</div>`;
        };

        const generateAvatarHTML = (members, rankNum) => {
            if (!members || members.length === 0) {
                return `<div class="podium-avatar-wrap"><div class="podium-ring is-empty"><div class="podium-avatar-inner is-empty">-</div></div></div>`;
            }
            const crownSvg = rankNum === '1'
                ? `<svg class="podium-crown" viewBox="0 0 120 76" aria-hidden="true">
                    <defs>
                        <linearGradient id="podium-crown-body" x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0%" stop-color="#8b5e0b"/>
                            <stop offset="22%" stop-color="#d8a637"/>
                            <stop offset="48%" stop-color="#fff1ad"/>
                            <stop offset="72%" stop-color="#e3b13d"/>
                            <stop offset="100%" stop-color="#7c5208"/>
                        </linearGradient>
                        <linearGradient id="podium-crown-back" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stop-color="#c9962b"/>
                            <stop offset="100%" stop-color="#5d3d05"/>
                        </linearGradient>
                        <linearGradient id="podium-crown-rim" x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0%" stop-color="#a87918"/>
                            <stop offset="50%" stop-color="#fff8d4"/>
                            <stop offset="100%" stop-color="#9e7014"/>
                        </linearGradient>
                        <radialGradient id="podium-crown-orb" cx="35%" cy="32%" r="65%">
                            <stop offset="0%" stop-color="#fffbe0"/>
                            <stop offset="42%" stop-color="#f2c44d"/>
                            <stop offset="82%" stop-color="#9f6f10"/>
                            <stop offset="100%" stop-color="#5f3e04"/>
                        </radialGradient>
                        <linearGradient id="podium-crown-shine-grad" x1="0" y1="0" x2="1" y2="0.2">
                            <stop offset="0%" stop-color="rgba(255,255,255,0)"/>
                            <stop offset="45%" stop-color="rgba(255,255,255,0.65)"/>
                            <stop offset="55%" stop-color="rgba(255,255,255,0.65)"/>
                            <stop offset="100%" stop-color="rgba(255,255,255,0)"/>
                        </linearGradient>
                        <clipPath id="podium-crown-clip">
                            <path d="M16 20 Q28 42 36 41 Q48 39 60 12 Q72 39 84 41 Q92 42 104 20 Q100 44 95 62 Q60 67 25 62 Q20 44 16 20 Z"/>
                            <rect x="23" y="59" width="74" height="7" rx="3.5"/>
                        </clipPath>
                    </defs>
                    <!-- Inner back peaks + orbs -->
                    <path d="M24 48 L35 20 L48 45 Z" fill="url(#podium-crown-back)"/>
                    <path d="M72 45 L85 20 L96 48 Z" fill="url(#podium-crown-back)"/>
                    <circle cx="35" cy="19" r="5" fill="url(#podium-crown-orb)"/>
                    <circle cx="85" cy="19" r="5" fill="url(#podium-crown-orb)"/>
                    <!-- Main smooth curved crown body -->
                    <path d="M16 20 Q27 45 38 43 Q50 40 60 12 Q70 40 82 43 Q93 45 104 20 Q101 44 95 62 Q60 67 25 62 Q19 44 16 20 Z" fill="url(#podium-crown-body)" stroke="#684505" stroke-width="1.2" stroke-linejoin="round"/>
                    <!-- Curved metallic arch rim -->
                    <path d="M16 20 Q27 45 38 43 Q50 40 60 12 Q70 40 82 43 Q93 45 104 20" fill="none" stroke="url(#podium-crown-rim)" stroke-width="2.4" stroke-linecap="round"/>
                    <!-- Curved bottom rim band -->
                    <rect x="23" y="59" width="74" height="7" rx="3.5" fill="url(#podium-crown-body)" stroke="#684505" stroke-width="1.1"/>
                    <line x1="27" y1="61.2" x2="93" y2="61.2" stroke="#fff7ca" stroke-width="1.1" stroke-linecap="round" opacity="0.75"/>
                    <!-- Front 3 spherical orbs -->
                    <circle cx="16" cy="20" r="6" fill="url(#podium-crown-orb)"/>
                    <circle cx="60" cy="12" r="6.8" fill="url(#podium-crown-orb)"/>
                    <circle cx="104" cy="20" r="6" fill="url(#podium-crown-orb)"/>
                    <!-- Slow animated gold shine sweep -->
                    <g clip-path="url(#podium-crown-clip)">
                        <rect class="podium-crown-shine" x="-50" y="-10" width="46" height="96" fill="url(#podium-crown-shine-grad)"/>
                    </g>
                </svg>`
                : '';

            if (members.length === 1) {
                const isMeClass = members[0].isMe ? 'is-me' : '';
                return `<div class="podium-avatar-wrap">${crownSvg}<div class="podium-ring">${renderPodiumPortrait(members[0].avatar, members[0].avatarType, members[0].name, isMeClass)}</div></div>`;
            }
            const hasMe = members.some(m => m.isMe);
            const isMeClass = hasMe ? 'is-me' : '';
            return `<div class="podium-avatar-wrap">${crownSvg}<div class="podium-ring"><div class="podium-avatar-inner is-tied ${isMeClass}">+${members.length}</div></div></div>`;
        };

        const generatePillarHTML = (members, rankClass, rankNum) => {
            const hasMembers = members && members.length > 0;
            const stepClass = `s${rankNum}`;
            const placeLabel = rankNum === '1' ? 'FIRST PLACE' : rankNum === '2' ? 'SECOND PLACE' : 'THIRD PLACE';
            const avatarHTML = generateAvatarHTML(members, rankNum);

            let plaqueHTML = `<div class="podium-plaque is-empty"><b>Open</b><i>—</i></div>`;
            if (hasMembers) {
                if (members.length === 1) {
                    plaqueHTML = `<div class="podium-plaque"><b>${escapeHtml(members[0].name)}</b><i>${members[0].weight} kg</i></div>`;
                } else {
                    plaqueHTML = `<div class="podium-plaque"><b>${members.length} Tied</b><i>${members[0].weight} kg</i></div>`;
                }
            }

            return `
                <div class="podium-step ${stepClass} ${rankClass} ${hasMembers ? '' : 'is-empty'}" role="listitem">
                    <div class="podium-face podium-side"></div>
                    <div class="podium-face podium-top"></div>
                    <div class="podium-face podium-front">
                        <span class="podium-lab">${placeLabel}</span>
                        <span class="podium-num">${rankNum}</span>
                        ${plaqueHTML}
                    </div>
                    ${avatarHTML}
                </div>
            `;
        };

        // Find user's own rank
        let myRank = null;
        let rankCounter = 1;
        for (const group of groups) {
            if (group.members.some(m => m.isMe)) {
                myRank = rankCounter;
                break;
            }
            rankCounter += group.members.length;
        }
        const myRankSubtitle = myRank ? `<div style="text-align:center; font-size:0.9rem; color:var(--text-light); margin-bottom:0.5rem;">Your Rank: <strong style="color:var(--text, #F1F5F9)">#${myRank}</strong></div>` : '';

        let graphicHTML = `
            <div class="podium-display-inner">
            ${myRankSubtitle}
            <div class="podium-graphic">
                ${generatePillarHTML(top3[1], 'rank-2', '2')}
                ${generatePillarHTML(top3[0], 'rank-1', '1')}
                ${generatePillarHTML(top3[2], 'rank-3', '3')}
            </div>
            <p class="podium-friendly-note"><i class="ri-heart-pulse-line"></i> Take it as a healthy, friendly battle — push each other to new PRs!</p>
            </div>
        `;

        podiumGraphicContainer.innerHTML = graphicHTML;

        let listHTML = '';
        let currentRank = 1;
        groups.forEach(group => {
            group.members.forEach(m => {
                const isMeStyle = m.isMe ? 'border-color: var(--primary-color);' : '';
                let avatarHTML = '';
                if (m.avatar) {
                    if (m.avatarType === 'emoji') {
                        avatarHTML = `<div class="podium-scorer-avatar" style="background: var(--input-bg);">${m.avatar}</div>`;
                    } else {
                        avatarHTML = `<div class="podium-scorer-avatar" style="background-image: url('${m.avatar}'); background-size: cover; background-position: center; color: transparent;">${getInitials(m.name)}</div>`;
                    }
                } else {
                    avatarHTML = `<div class="podium-scorer-avatar" style="background: ${m.isMe ? 'var(--primary-color)' : 'var(--card-border)'};">${getInitials(m.name)}</div>`;
                }
                const subHtml = m.subLabel ? ` <span style="font-size: 0.78em; font-weight: 500; color: var(--text-light);">(${escapeHtml(m.subLabel)})</span>` : '';
                listHTML += `
                    <div class="podium-scorer-item" style="${isMeStyle}">
                        ${avatarHTML}
                        <div class="podium-scorer-info">
                            <div class="podium-scorer-name">${escapeHtml(m.name)}${subHtml}</div>
                            <div class="podium-scorer-weight">${m.weight} kg</div>
                        </div>
                        <div class="podium-scorer-rank">${currentRank}</div>
                    </div>
                `;
            });
            currentRank += group.members.length;
        });

        podiumScorersList.innerHTML = listHTML;

        // Dynamic gym & kindness quotes
        const LEADERBOARD_QUOTES = [
            { text: "You have no enemies. No one has any enemies. There's no one that it's okay to hurt.", author: "Thors, Vinland Saga" },
            { text: "A true warrior doesn't need a sword.", author: "Thors, Vinland Saga" },
            { text: "To perform better, you have to eat better.", author: "Gym Guide" },
            { text: "Consistency is more important than perfection.", author: "Gym Guide" },
            { text: "The only bad workout is the one that didn't happen.", author: "Fitness Pro" },
            { text: "If you win, you live. If you lose, you die. If you don't fight, you can't win!", author: "Eren Yeager, Attack on Titan" },
            { text: "People who can't abandon anything can't change anything.", author: "Armin Arlert, Attack on Titan" },
            { text: "The only thing we're allowed to do... is to believe that we won't regret the choice we made.", author: "Levi Ackerman, Attack on Titan" },
            { text: "If you want to save someone, you have to become stronger yourself.", author: "Thorfinn, Vinland Saga" },
            { text: "You must build a land where no one is sold as a slave, where there is no war.", author: "Thorfinn, Vinland Saga" },
            { text: "I want to be a kinder, gentler person. I want to be a person who is worthy of this beautiful world.", author: "Thorfinn, Vinland Saga" },
            { text: "Eat for the body you want, not the body you have.", author: "Nutrition Guide" },
            { text: "Your body is a temple, but only if you treat it as one.", author: "Gym Wisdom" },
            { text: "It is a shame for a man to grow old without seeing the beauty and strength of which his body is capable.", author: "Socrates" }
        ];

        const quoteTextEl = document.getElementById('podium-quote-text');
        const quoteAuthorEl = document.getElementById('podium-quote-author');
        if (quoteTextEl && quoteAuthorEl) {
            const randomQuote = LEADERBOARD_QUOTES[Math.floor(Math.random() * LEADERBOARD_QUOTES.length)];
            quoteTextEl.textContent = randomQuote.text;
            quoteAuthorEl.textContent = `— ${randomQuote.author}`;
        }

        const appHeader = document.querySelector('header');
        if (appHeader) appHeader.style.display = 'none';
        viewPodium.classList.add('active');
        document.body.classList.add('no-scroll');
    };

    const leaderboardTbody = document.getElementById('leaderboard-tbody');
    if (leaderboardTbody) {
        leaderboardTbody.addEventListener('click', (e) => {
            const tr = e.target.closest('.leaderboard-data-row');
            if (tr && tr.dataset.exercise) {
                window.openPodium(tr.dataset.exercise);
            }
        });
    }

    const mobileLbCards = document.getElementById('mobile-leaderboard-cards');
    if (mobileLbCards) {
        mobileLbCards.addEventListener('click', (e) => {
            const rowOrCard = e.target.closest('.mobile-lb-row, .mobile-lb-card');
            if (rowOrCard && rowOrCard.dataset.exercise) {
                window.openPodium(rowOrCard.dataset.exercise);
            }
        });
    }

    // =========================================================================
    // WORKOUT ROTATOR WHEEL / RULER INPUT CONTROLLER WITH HAPTIC FEEDBACK
    // =========================================================================
    const TICK_WIDTH = 14; // Width in px for each tick step
    const wheelControllers = {};
    window.wheelControllers = wheelControllers;

    function update1RMDisplay() {
        if (typeof update1RM === 'function') {
            update1RM();
        }
        const rmEl = document.getElementById('rm-display-wheel');
        if (rmEl && elements && elements.form) {
            rmEl.classList.remove('hidden');
            let w = parseFloat(elements.form.weight.value);
            let r = parseInt(elements.form.reps.value);
            if (isNaN(w) && wheelControllers && wheelControllers.weight) {
                w = parseFloat(wheelControllers.weight.value);
            }
            if (isNaN(r) && wheelControllers && wheelControllers.reps) {
                r = parseInt(wheelControllers.reps.value);
            }

            const unit = (userPreferences && userPreferences.units === 'lbs') ? 'lbs' : 'kg';
            const span = rmEl.querySelector('span');
            const unitEl = rmEl.querySelector('.rm-unit');
            if (unitEl) unitEl.textContent = unit;

            if (!isNaN(w) && !isNaN(r) && w > 0 && r > 0 && typeof calculate1RM === 'function') {
                const rm = calculate1RM(w, r);
                if (span) span.textContent = rm;
            } else {
                if (span) span.textContent = '-';
            }
        }
    }

    class RulerController {
        constructor(field, config) {
            this.field = field;
            this.min = config.min;
            this.max = config.max;
            this.step = config.step;
            this.unit = config.unit || '';
            this.value = config.value !== undefined ? config.value : config.min;
            this.decimals = this.step < 1 ? 1 : 0;
            this.totalSteps = Math.round((this.max - this.min) / this.step);

            this.wrapEl = document.querySelector(`#ruler-${field}`)?.closest('.wheel-ruler-wrap');
            this.containerEl = document.getElementById(`ruler-${field}`);
            this.trackEl = this.containerEl ? this.containerEl.querySelector('.wheel-ruler-track') : null;
            this.numEl = document.getElementById(`wheel-${field}-num`);
            this.unitEl = document.getElementById(`wheel-${field}-unit`);
            this.valInputEl = document.getElementById(`wheel-${field}-val`);

            this.currentX = 0;
            this.isDragging = false;
            this.startX = 0;
            this.startTranslateX = 0;
            this.lastPointerX = 0;
            this.lastPointerTime = 0;
            this.velocity = 0;
            this.lastVibratedIndex = -1;

            if (this.containerEl && this.trackEl) {
                this.init();
            }
        }

        init() {
            this.buildTicks();
            this.bindEvents();
            this.setValue(this.value, false, false);
        }

        buildTicks() {
            if (!this.trackEl) return;
            this.trackEl.innerHTML = '';
            const frag = document.createDocumentFragment();

            for (let i = 0; i <= this.totalSteps; i++) {
                const tickVal = this.min + i * this.step;
                const tickDiv = document.createElement('div');
                tickDiv.className = 'ruler-tick';
                tickDiv.style.width = `${TICK_WIDTH}px`;

                const line = document.createElement('div');
                line.className = 'ruler-tick-line';

                let isMajor = false;
                let isMedium = false;

                if (this.field === 'weight') {
                    const isTen = Math.abs(tickVal % 10) < 0.001;
                    const isFive = Math.abs(tickVal % 5) < 0.001;
                    if (isTen) isMajor = true;
                    else if (isFive) isMedium = true;
                } else if (this.field === 'reps') {
                    if (tickVal % 10 === 0) isMajor = true;
                    else if (tickVal % 5 === 0) isMedium = true;
                } else if (this.field === 'sets') {
                    if (tickVal % 5 === 0) isMajor = true;
                    else isMedium = true;
                } else if (this.field === 'duration' || this.field === 'duration-min') {
                    if (tickVal % 15 === 0) isMajor = true;
                    else if (tickVal % 5 === 0) isMedium = true;
                } else if (this.field === 'duration-sec') {
                    if (tickVal % 10 === 0) isMajor = true;
                    else if (tickVal % 5 === 0) isMedium = true;
                }

                if (isMajor) {
                    line.classList.add('major');
                } else if (isMedium) {
                    line.classList.add('medium');
                }
                tickDiv.appendChild(line);

                if (isMajor) {
                    const label = document.createElement('span');
                    label.className = 'ruler-tick-label';
                    label.textContent = this.decimals > 0 ? tickVal.toFixed(this.decimals) : Math.round(tickVal);
                    tickDiv.appendChild(label);
                }

                frag.appendChild(tickDiv);
            }

            this.trackEl.appendChild(frag);
        }

        getWrapCenter() {
            const wrapWidth = this.wrapEl ? this.wrapEl.clientWidth : 320;
            return wrapWidth / 2;
        }

        indexToTranslateX(index) {
            const center = this.getWrapCenter();
            return center - (index * TICK_WIDTH) - (TICK_WIDTH / 2);
        }

        translateXToIndex(translateX) {
            const center = this.getWrapCenter();
            const index = Math.round((center - (TICK_WIDTH / 2) - translateX) / TICK_WIDTH);
            return Math.max(0, Math.min(this.totalSteps, index));
        }

        translateXToContinuousValue(translateX) {
            const center = this.getWrapCenter();
            const rawIndex = (center - (TICK_WIDTH / 2) - translateX) / TICK_WIDTH;
            const clampedIndex = Math.max(0, Math.min(this.totalSteps, rawIndex));
            return this.min + clampedIndex * this.step;
        }

        setValue(val, animate = true, syncForm = true) {
            const numVal = (val === '' || val === null || val === undefined || isNaN(parseFloat(val))) ? this.min : parseFloat(val);
            const clamped = Math.max(this.min, Math.min(this.max, numVal));
            const index = Math.round((clamped - this.min) / this.step);
            this.value = this.min + index * this.step;
            this.currentX = this.indexToTranslateX(index);

            if (this.trackEl) {
                if (animate) {
                    this.trackEl.style.transition = 'transform 0.35s cubic-bezier(0.2, 0.9, 0.3, 1)';
                    setTimeout(() => {
                        if (this.trackEl) this.trackEl.style.transition = 'none';
                    }, 360);
                } else {
                    this.trackEl.style.transition = 'none';
                }
                this.trackEl.style.transform = `translateX(${this.currentX}px)`;
            }

            this.updateDisplay(this.value, false);
            if (syncForm) {
                this.syncWithForm(this.value);
            }
            this.lastVibratedIndex = index;
        }

        updateDisplay(val, vibrate = true) {
            const displayVal = this.decimals > 0 ? val.toFixed(this.decimals) : Math.round(val);
            if (this.numEl) {
                this.numEl.textContent = displayVal;
            }
            if (this.valInputEl) {
                this.valInputEl.value = displayVal;
            }

            if (vibrate) {
                const index = Math.round((val - this.min) / this.step);
                if (index !== this.lastVibratedIndex) {
                    this.lastVibratedIndex = index;
                    // Tactile haptic feedback on mobile devices
                    if (navigator.vibrate) {
                        try {
                            navigator.vibrate(8);
                        } catch (err) { }
                    }
                    if (this.numEl) {
                        this.numEl.classList.remove('tick-bump');
                        void this.numEl.offsetWidth; // Force reflow
                        this.numEl.classList.add('tick-bump');
                    }
                }
            }
        }

        syncWithForm(val) {
            const displayVal = this.decimals > 0 ? val.toFixed(this.decimals) : Math.round(val);
            if (elements && elements.form) {
                if (this.field === 'weight' && elements.form.weight) {
                    elements.form.weight.value = displayVal;
                    update1RMDisplay();
                } else if (this.field === 'reps' && elements.form.reps) {
                    elements.form.reps.value = displayVal;
                    update1RMDisplay();
                } else if (this.field === 'sets' && elements.form.sets) {
                    elements.form.sets.value = displayVal;
                } else if ((this.field === 'duration' || this.field === 'duration-min') && elements.form['duration-minutes']) {
                    elements.form['duration-minutes'].value = displayVal;
                } else if (this.field === 'duration-sec' && elements.form['duration-seconds']) {
                    elements.form['duration-seconds'].value = displayVal;
                }
            }
        }

        realign() {
            if (!this.trackEl) return;
            const index = Math.round((this.value - this.min) / this.step);
            this.currentX = this.indexToTranslateX(index);
            this.trackEl.style.transition = 'none';
            this.trackEl.style.transform = `translateX(${this.currentX}px)`;
        }

        bindEvents() {
            const wrap = this.wrapEl;
            if (!wrap) return;

            wrap.addEventListener('pointerdown', (e) => {
                if (e.button !== undefined && e.button !== 0) return;
                this.isDragging = true;
                this.startX = e.clientX;
                this.startTranslateX = this.currentX;
                this.lastPointerX = e.clientX;
                this.lastPointerTime = performance.now();
                this.velocity = 0;

                if (this.trackEl) this.trackEl.style.transition = 'none';
                try {
                    wrap.setPointerCapture(e.pointerId);
                } catch (err) { }
            });

            wrap.addEventListener('pointermove', (e) => {
                if (!this.isDragging) return;
                const now = performance.now();
                const dt = now - this.lastPointerTime;
                const dx = e.clientX - this.lastPointerX;
                if (dt > 0) {
                    this.velocity = dx / dt;
                }
                this.lastPointerX = e.clientX;
                this.lastPointerTime = now;

                const totalDx = e.clientX - this.startX;
                let newX = this.startTranslateX + totalDx;

                const minX = this.indexToTranslateX(this.totalSteps);
                const maxX = this.indexToTranslateX(0);
                if (newX > maxX) {
                    newX = maxX + (newX - maxX) * 0.3;
                } else if (newX < minX) {
                    newX = minX + (newX - minX) * 0.3;
                }

                this.currentX = newX;
                if (this.trackEl) {
                    this.trackEl.style.transform = `translateX(${this.currentX}px)`;
                }

                const curVal = this.translateXToContinuousValue(this.currentX);
                const stepVal = Math.round((curVal - this.min) / this.step) * this.step + this.min;
                this.value = Math.max(this.min, Math.min(this.max, stepVal));
                this.updateDisplay(this.value, true);
                this.syncWithForm(this.value);
            });

            const onPointerEnd = (e) => {
                if (!this.isDragging) return;
                this.isDragging = false;
                try {
                    wrap.releasePointerCapture(e.pointerId);
                } catch (err) { }

                let targetX = this.currentX;
                if (Math.abs(this.velocity) > 0.3) {
                    targetX += this.velocity * 120;
                }

                const targetIndex = this.translateXToIndex(targetX);
                const snapVal = this.min + targetIndex * this.step;
                this.setValue(snapVal, true);
            };

            wrap.addEventListener('pointerup', onPointerEnd);
            wrap.addEventListener('pointercancel', onPointerEnd);

            wrap.addEventListener('wheel', (e) => {
                e.preventDefault();
                const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
                const direction = delta > 0 ? 1 : -1;
                const nextVal = Math.max(this.min, Math.min(this.max, this.value + direction * this.step));
                this.setValue(nextVal, true);
            }, { passive: false });

            // Quick manual input on number tap
            if (this.numEl) {
                this.numEl.style.cursor = 'pointer';
                this.numEl.title = 'Tap to enter exact value';
                this.numEl.addEventListener('click', () => {
                    const entered = prompt(`Enter ${this.field.toUpperCase()} (${this.min} - ${this.max}):`, this.value);
                    if (entered !== null && !isNaN(parseFloat(entered))) {
                        this.setValue(parseFloat(entered), true);
                    }
                });
            }
        }
    }

    window.applyWorkoutInputStyle = function (style) {
        userPreferences.workoutInputStyle = style;
        const standardContainer = document.getElementById('workout-inputs-standard');
        const wheelContainer = document.getElementById('workout-inputs-wheel');
        const repsInput = document.getElementById('reps');
        const setsInput = document.getElementById('sets');
        const weightInput = document.getElementById('weight');

        document.querySelectorAll('.segment-btn[data-input-style]').forEach(b => {
            b.classList.toggle('active', b.dataset.inputStyle === style);
        });

        if (style === 'wheel') {
            if (standardContainer) standardContainer.classList.add('hidden');
            if (wheelContainer) wheelContainer.classList.remove('hidden');

            if (repsInput) repsInput.removeAttribute('required');
            if (setsInput) setsInput.removeAttribute('required');
            if (weightInput) weightInput.removeAttribute('required');

            if (weightInput && parseFloat(weightInput.value) > 0 && wheelControllers.weight) {
                wheelControllers.weight.setValue(parseFloat(weightInput.value), false, false);
            }
            if (repsInput && parseInt(repsInput.value) > 0 && wheelControllers.reps) {
                wheelControllers.reps.setValue(parseInt(repsInput.value), false, false);
            }
            if (setsInput && parseInt(setsInput.value) > 0 && wheelControllers.sets) {
                wheelControllers.sets.setValue(parseInt(setsInput.value), false, false);
            }

            requestAnimationFrame(() => {
                Object.values(wheelControllers).forEach(ctrl => ctrl.realign());
            });
            update1RMDisplay();
        } else {
            const wasWheelMode = wheelContainer && !wheelContainer.classList.contains('hidden');
            if (wheelContainer) wheelContainer.classList.add('hidden');
            if (standardContainer) standardContainer.classList.remove('hidden');

            if (repsInput) repsInput.setAttribute('required', '');
            if (setsInput) setsInput.setAttribute('required', '');
            if (weightInput) {
                if (currentWeightMode === 'bodyweight') weightInput.removeAttribute('required');
                else weightInput.setAttribute('required', '');
            }

            if (wasWheelMode) {
                if (wheelControllers.weight && weightInput && currentWeightMode !== 'bodyweight') {
                    weightInput.value = wheelControllers.weight.value;
                }
                if (wheelControllers.reps && repsInput) {
                    repsInput.value = wheelControllers.reps.value;
                }
                if (wheelControllers.sets && setsInput) {
                    setsInput.value = wheelControllers.sets.value;
                }
                if (wheelControllers.durationMin && elements && elements.form && elements.form['duration-minutes']) {
                    elements.form['duration-minutes'].value = wheelControllers.durationMin.value;
                }
                if (wheelControllers.durationSec && elements && elements.form && elements.form['duration-seconds']) {
                    elements.form['duration-seconds'].value = wheelControllers.durationSec.value;
                }
            }
            if (typeof update1RM === 'function') update1RM();
            else update1RMDisplay();
        }
    };

    window.updateWheelUnitDisplay = function (unit) {
        const isLbs = unit === 'lbs';
        const weightUnitEl = document.getElementById('wheel-weight-unit');
        if (weightUnitEl) weightUnitEl.textContent = unit;

        if (wheelControllers.weight) {
            const oldVal = wheelControllers.weight.value;
            let newVal;
            if (isLbs) {
                newVal = Math.round(oldVal * 2.20462);
                wheelControllers.weight.min = 0;
                wheelControllers.weight.max = 660;
                wheelControllers.weight.step = 1;
                wheelControllers.weight.decimals = 0;
            } else {
                newVal = parseFloat((oldVal / 2.20462).toFixed(1));
                wheelControllers.weight.min = 0;
                wheelControllers.weight.max = 300;
                wheelControllers.weight.step = 0.5;
                wheelControllers.weight.decimals = 1;
            }
            wheelControllers.weight.totalSteps = Math.round((wheelControllers.weight.max - wheelControllers.weight.min) / wheelControllers.weight.step);
            wheelControllers.weight.buildTicks();
            wheelControllers.weight.setValue(newVal, false, userPreferences.workoutInputStyle === 'wheel');
        }
        update1RMDisplay();
    };

    function initWorkoutWheel() {
        const isLbs = (userPreferences.units || 'kg') === 'lbs';
        const weightUnitEl = document.getElementById('wheel-weight-unit');
        if (weightUnitEl) weightUnitEl.textContent = isLbs ? 'lbs' : 'kg';

        wheelControllers.weight = new RulerController('weight', {
            min: 0,
            max: isLbs ? 660 : 300,
            step: isLbs ? 1 : 0.5,
            value: isLbs ? 135 : 60,
            unit: isLbs ? 'lbs' : 'kg'
        });

        wheelControllers.reps = new RulerController('reps', {
            min: 0,
            max: 100,
            step: 1,
            value: 10,
            unit: 'reps'
        });

        wheelControllers.sets = new RulerController('sets', {
            min: 0,
            max: 20,
            step: 1,
            value: 3,
            unit: 'sets'
        });

        wheelControllers.durationMin = new RulerController('duration-min', {
            min: 0,
            max: 120,
            step: 1,
            value: 0,
            unit: 'min'
        });

        wheelControllers.durationSec = new RulerController('duration-sec', {
            min: 0,
            max: 59,
            step: 1,
            value: 0,
            unit: 'sec'
        });

        window.addEventListener('resize', () => {
            Object.values(wheelControllers).forEach(ctrl => ctrl.realign());
        });

        // Wire up input sync if standard inputs change (never overwrite standard inputs mid-typing)
        ['input', 'change'].forEach(evt => {
            document.getElementById('weight')?.addEventListener(evt, () => {
                if (userPreferences.workoutInputStyle !== 'wheel' && wheelControllers.weight) {
                    const v = parseFloat(document.getElementById('weight').value);
                    if (!isNaN(v)) wheelControllers.weight.setValue(v, false, false);
                    update1RMDisplay();
                }
            });
            document.getElementById('reps')?.addEventListener(evt, () => {
                if (userPreferences.workoutInputStyle !== 'wheel' && wheelControllers.reps) {
                    const v = parseInt(document.getElementById('reps').value);
                    if (!isNaN(v)) wheelControllers.reps.setValue(v, false, false);
                    update1RMDisplay();
                }
            });
            document.getElementById('sets')?.addEventListener(evt, () => {
                if (userPreferences.workoutInputStyle !== 'wheel' && wheelControllers.sets) {
                    const v = parseInt(document.getElementById('sets').value);
                    if (!isNaN(v)) wheelControllers.sets.setValue(v, false, false);
                }
            });
            document.getElementById('duration-minutes')?.addEventListener(evt, () => {
                if (userPreferences.workoutInputStyle !== 'wheel' && wheelControllers.durationMin) {
                    const v = parseInt(document.getElementById('duration-minutes').value);
                    if (!isNaN(v)) wheelControllers.durationMin.setValue(v, false, false);
                }
            });
            document.getElementById('duration-seconds')?.addEventListener(evt, () => {
                if (userPreferences.workoutInputStyle !== 'wheel' && wheelControllers.durationSec) {
                    const v = parseInt(document.getElementById('duration-seconds').value);
                    if (!isNaN(v)) wheelControllers.durationSec.setValue(v, false, false);
                }
            });
        });

        // Wire up Weighted / Bodyweight toggle buttons (both Standard & Wheel)
        document.querySelectorAll('.weight-mode-btn[data-weight-mode]').forEach((btn) => {
            btn.addEventListener('click', () => {
                setWorkoutWeightMode(btn.dataset.weightMode);
            });
        });

        window.applyWorkoutInputStyle(userPreferences.workoutInputStyle || 'standard');
        setWorkoutWeightMode(currentWeightMode);

        // Sync initial values if already populated
        window.syncWheelsFromFormInputs();
    }

    window.syncWheelsFromFormInputs = function () {
        if (!wheelControllers) return;
        const weightInput = document.getElementById('weight');
        const repsInput = document.getElementById('reps');
        const setsInput = document.getElementById('sets');
        const durationMinInput = document.getElementById('duration-minutes');
        const durationSecInput = document.getElementById('duration-seconds');

        if (wheelControllers.weight && weightInput) {
            const wVal = parseFloat(weightInput.value);
            wheelControllers.weight.setValue(!isNaN(wVal) ? wVal : 0, true, false);
        }
        if (wheelControllers.reps && repsInput) {
            const rVal = parseInt(repsInput.value);
            wheelControllers.reps.setValue(!isNaN(rVal) ? rVal : 0, true, false);
        }
        if (wheelControllers.sets && setsInput) {
            const sVal = parseInt(setsInput.value);
            wheelControllers.sets.setValue(!isNaN(sVal) ? sVal : 0, true, false);
        }
        if (wheelControllers.durationMin && durationMinInput) {
            const dVal = parseInt(durationMinInput.value);
            wheelControllers.durationMin.setValue(!isNaN(dVal) ? dVal : 0, true, false);
        }
        if (wheelControllers.durationSec && durationSecInput) {
            const dsVal = parseInt(durationSecInput.value);
            wheelControllers.durationSec.setValue(!isNaN(dsVal) ? dsVal : 0, true, false);
        }
        update1RMDisplay();
    };

    // Initialize the wheel controllers
    initWorkoutWheel();

});