import { getFirestore, collection, addDoc, getDocs, doc, query, orderBy, where, documentId, serverTimestamp, setDoc, getDoc, increment, onSnapshot, deleteDoc, updateDoc } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-firestore.js";

/**
 * Ensures date is strictly formatted as YYYY-MM-DD in local time
 * @param {string|Date} rawDate 
 * @returns {string} Formatted date string
 */
const formatDate = (rawDate) => {
    if (!rawDate) return '';
    if (typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
        return rawDate;
    }
    if (rawDate instanceof Date) {
        return `${rawDate.getFullYear()}-${String(rawDate.getMonth() + 1).padStart(2, '0')}-${String(rawDate.getDate()).padStart(2, '0')}`;
    }
    const d = new Date(rawDate);
    if (!isNaN(d)) {
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
    return String(rawDate);
};

// ==========================================
// 1. MEAL TRACKING 
// Path: users/{uid}/meals/{date}/items/{mealId} 
// ========================================== 

export const addMeal = async (db, uid, date, mealData) => {
    if (!uid) throw new Error("Authentication required: uid is missing.");
    if (!date) throw new Error("Date is required.");

    try {
        const formattedDate = formatDate(date);
        // Correct nested path: users/{uid}/meals/{date}/items
        const itemsRef = collection(db, "users", uid, "meals", formattedDate, "items");

        // Ensure strictly structured input data
        const payload = {
            foodName: mealData.foodName || "Unknown Item",
            calories: Number(mealData.calories) || 0,
            protein: Number(mealData.protein) || 0,
            carbs: Number(mealData.carbs) || 0,
            fat: Number(mealData.fat) || 0,
            mealType: mealData.mealType || "Snack",
            quantity: Number(mealData.quantity) || 1,
            clientTimestamp: Date.now(),
            timestamp: serverTimestamp() // Let Firebase handle exact server time
        };

        const docRef = await addDoc(itemsRef, payload);
        return { success: true, id: docRef.id, data: payload };
    } catch (error) {
        console.error("Error adding meal:", error);
        return { success: false, error: error.message };
    }
};

export const getMealsByDate = async (db, uid, date) => {
    if (!uid) throw new Error("Authentication required: uid is missing.");
    if (!date) throw new Error("Date is required.");

    try {
        const formattedDate = formatDate(date);
        const itemsRef = collection(db, "users", uid, "meals", formattedDate, "items");
        const snapshot = await getDocs(itemsRef);

        const meals = [];
        snapshot.forEach((doc) => {
            meals.push({ id: doc.id, ...doc.data() });
        });

        meals.sort((a, b) => {
            const timeA = a.timestamp?.toMillis ? a.timestamp.toMillis() : (a.timestamp || a.clientTimestamp || 0);
            const timeB = b.timestamp?.toMillis ? b.timestamp.toMillis() : (b.timestamp || b.clientTimestamp || 0);
            return timeA - timeB;
        });

        return { success: true, meals };
    } catch (error) {
        console.error("Error fetching meals:", error);
        return { success: false, error: error.message, meals: [] };
    }
};

// ==========================================
// 2. WATER TRACKING 
// Path: users/{uid}/waterLogs/{date}
// ==========================================

export const addWater = async (db, uid, date, amountMl) => {
    if (!uid) throw new Error("Authentication required: uid is missing.");
    if (!date) throw new Error("Date is required.");
    if (!amountMl || isNaN(amountMl)) throw new Error("Valid water amount (ml) is required.");

    try {
        const formattedDate = formatDate(date);
        const waterLogRef = doc(db, "users", uid, "waterLogs", formattedDate);

        // Use setDoc with merge to either create or incrementally update the document without wiping existing fields.
        await setDoc(waterLogRef, {
            totalMl: increment(Number(amountMl)),
            lastUpdated: serverTimestamp()
        }, { merge: true });

        // Fetch the newly updated data to return it
        const updatedDoc = await getDoc(waterLogRef);
        return { success: true, data: updatedDoc.data() };
    } catch (error) {
        console.error("Error adding water:", error);
        return { success: false, error: error.message };
    }
};

export const getWaterByDate = async (db, uid, date) => {
    if (!uid) throw new Error("Authentication required: uid is missing.");
    if (!date) throw new Error("Date is required.");

    try {
        const formattedDate = formatDate(date);
        const waterLogRef = doc(db, "users", uid, "waterLogs", formattedDate);
        const waterDoc = await getDoc(waterLogRef);

        if (waterDoc.exists()) {
            return { success: true, totalMl: waterDoc.data().totalMl || 0 };
        } else {
            // Handle day without water log gracefully
            return { success: true, totalMl: 0 };
        }
    } catch (error) {
        console.error("Error fetching water log:", error);
        return { success: false, error: error.message, totalMl: 0 };
    }
};

export const getWaterHistory = async (db, uid, numDays = 7) => {
    if (!uid) throw new Error("Authentication required: uid is missing.");

    const safeDays = Math.max(1, Math.min(90, Math.round(Number(numDays) || 7)));
    const dates = [];
    const today = new Date();
    for (let i = safeDays - 1; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        dates.push(formatDate(d));
    }

    const startDate = dates[0];
    const endDate = dates[dates.length - 1];

    try {
        const waterLogsRef = collection(db, "users", uid, "waterLogs");
        const q = query(
            waterLogsRef,
            where(documentId(), ">=", startDate),
            where(documentId(), "<=", endDate)
        );
        const snapshot = await getDocs(q);
        const totalsByDate = new Map();
        snapshot.forEach((docSnap) => {
            const val = Number(docSnap.data()?.totalMl) || 0;
            totalsByDate.set(docSnap.id, Math.max(0, Math.round(val)));
        });

        const data = dates.map((dateStr) => ({
            date: dateStr,
            totalMl: totalsByDate.get(dateStr) || 0
        }));

        return { success: true, data };
    } catch (queryError) {
        console.warn("Range query for water history failed, falling back to per-day reads:", queryError);
        try {
            const data = await Promise.all(dates.map(async (dateStr) => {
                const res = await getWaterByDate(db, uid, dateStr);
                return {
                    date: dateStr,
                    totalMl: res.success ? Math.max(0, Math.round(Number(res.totalMl) || 0)) : 0
                };
            }));
            return { success: true, data };
        } catch (error) {
            console.error("Error fetching water history:", error);
            return { success: false, error: error.message, data: [] };
        }
    }
};

// ==========================================
// 3. REAL-TIME OBSERVERS
// ==========================================

export const observeMealsByDate = (db, uid, date, callback) => {
    if (!uid || !date || !callback) return () => { };

    const formattedDate = formatDate(date);
    const itemsRef = collection(db, "users", uid, "meals", formattedDate, "items");

    const unsubscribe = onSnapshot(itemsRef, (snapshot) => {
        const meals = [];
        snapshot.forEach((doc) => {
            meals.push({ id: doc.id, ...doc.data() });
        });
        meals.sort((a, b) => {
            const timeA = a.timestamp?.toMillis ? a.timestamp.toMillis() : (a.timestamp || a.clientTimestamp || 0);
            const timeB = b.timestamp?.toMillis ? b.timestamp.toMillis() : (b.timestamp || b.clientTimestamp || 0);
            return timeA - timeB;
        });
        callback({ success: true, meals });
    }, (error) => {
        console.error("Error observing meals:", error);
        callback({ success: false, error: error.message, meals: [] });
    });

    return unsubscribe; // Returns function to stop listening
};

export const observeWaterByDate = (db, uid, date, callback) => {
    if (!uid || !date || !callback) return () => { };

    const formattedDate = formatDate(date);
    const waterLogRef = doc(db, "users", uid, "waterLogs", formattedDate);

    const unsubscribe = onSnapshot(waterLogRef, (docSnap) => {
        if (docSnap.exists()) {
            callback({ success: true, totalMl: docSnap.data().totalMl || 0 });
        } else {
            callback({ success: true, totalMl: 0 });
        }
    }, (error) => {
        console.error("Error observing water:", error);
        callback({ success: false, error: error.message, totalMl: 0 });
    });

    return unsubscribe;
};

// ==========================================
// 4. HISTORY WEEKLY ANALYTICS & MANAGEMENT
// ==========================================

export const deleteMeal = async (db, uid, date, mealId) => {
    if (!uid || !date || !mealId) throw new Error("Missing required parameters for meal deletion.");
    try {
        const formattedDate = formatDate(date);
        const mealRef = doc(db, "users", uid, "meals", formattedDate, "items", mealId);
        await deleteDoc(mealRef);
        return { success: true };
    } catch (error) {
        console.error("Error deleting meal:", error);
        return { success: false, error: error.message };
    }
};

export const getWeeklyDietData = async (db, uid, numDays = 7) => {
    if (!uid) throw new Error("Authentication required: uid is missing.");

    // Generate dates for the last N days (including today) in chronological order
    const dates = [];
    const today = new Date();
    for (let i = numDays - 1; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        dates.push(formatDate(d));
    }

    try {
        // Fetch daily aggregates for the week in parallel
        const weeklyData = await Promise.all(dates.map(async (dateStr) => {
            const [mealsRes, waterRes] = await Promise.all([
                getMealsByDate(db, uid, dateStr),
                getWaterByDate(db, uid, dateStr) // Fix: was missing db arg in thought
            ]);

            let cals = 0, pro = 0, car = 0, fat = 0;
            if (mealsRes.success && mealsRes.meals) {
                mealsRes.meals.forEach(m => {
                    cals += Number(m.calories) || 0;
                    pro += Number(m.protein) || 0;
                    car += Number(m.carbs) || 0;
                    fat += Number(m.fat) || 0;
                });
            }

            return {
                date: dateStr,
                calories: cals,
                protein: pro,
                carbs: car,
                fat: fat,
                waterMl: waterRes.success ? waterRes.totalMl : 0
            };
        }));

        return { success: true, sequence: dates, data: weeklyData };
    } catch (error) {
        console.error("Error fetching weekly data:", error);
        return { success: false, error: error.message };
    }
};

// ==========================================
// 5. RECIPE BUILDER
// Path: users/{uid}/recipes/{recipeId}
// ==========================================

export const saveRecipe = async (db, uid, recipeData) => {
    if (!uid) throw new Error("Authentication required: uid is missing.");
    try {
        const recipesRef = collection(db, "users", uid, "recipes");
        const payload = {
            recipeName: recipeData.recipeName || "Unnamed Recipe",
            calories: Number(recipeData.calories) || 0,
            protein: Number(recipeData.protein) || 0,
            carbs: Number(recipeData.carbs) || 0,
            fat: Number(recipeData.fat) || 0,
            mealType: recipeData.mealType || "Snack",
            weight: Number(recipeData.weight) || 0,
            weightUnit: recipeData.weightUnit || "g",
            createdAt: serverTimestamp()
        };
        const docRef = await addDoc(recipesRef, payload);
        return { success: true, id: docRef.id, data: payload };
    } catch (error) {
        console.error("Error saving recipe:", error);
        return { success: false, error: error.message };
    }
};

export const updateRecipe = async (db, uid, recipeId, recipeData) => {
    if (!uid || !recipeId) throw new Error("Authentication required: uid or recipeId is missing.");
    try {
        const recipeRef = doc(db, "users", uid, "recipes", recipeId);
        const payload = {
            recipeName: recipeData.recipeName || "Unnamed Recipe",
            calories: Number(recipeData.calories) || 0,
            protein: Number(recipeData.protein) || 0,
            carbs: Number(recipeData.carbs) || 0,
            fat: Number(recipeData.fat) || 0,
            mealType: recipeData.mealType || "Snack",
            weight: Number(recipeData.weight) || 0,
            weightUnit: recipeData.weightUnit || "g",
            updatedAt: serverTimestamp()
        };
        await updateDoc(recipeRef, payload);
        return { success: true, id: recipeId, data: payload };
    } catch (error) {
        console.error("Error updating recipe:", error);
        return { success: false, error: error.message };
    }
};

export const getRecipes = async (db, uid) => {
    if (!uid) throw new Error("Authentication required: uid is missing.");
    try {
        const recipesRef = collection(db, "users", uid, "recipes");
        const q = query(recipesRef, orderBy("createdAt", "desc"));
        const snapshot = await getDocs(q);
        const recipes = [];
        snapshot.forEach((doc) => {
            recipes.push({ id: doc.id, ...doc.data() });
        });
        return { success: true, recipes };
    } catch (error) {
        console.error("Error fetching recipes:", error);
        return { success: false, error: error.message, recipes: [] };
    }
};

export const deleteRecipe = async (db, uid, recipeId) => {
    if (!uid || !recipeId) throw new Error("Missing required parameters for recipe deletion.");
    try {
        const recipeRef = doc(db, "users", uid, "recipes", recipeId);
        await deleteDoc(recipeRef);
        return { success: true };
    } catch (error) {
        console.error("Error deleting recipe:", error);
        return { success: false, error: error.message };
    }
};

