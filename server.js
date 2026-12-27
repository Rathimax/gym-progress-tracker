import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import compression from 'compression';
import path from 'path';
import { fileURLToPath } from 'url';

// All route handlers live in their canonical api/ files
import chatHandler           from './api/chat.js';
import dietCoachHandler      from './api/diet-coach.js';
import analyzeFoodHandler    from './api/analyze-food.js';
import refineFoodHandler     from './api/refine-food.js';
import generateDietPlanHandler from './api/generate-diet-plan.js';
import generateTrainingPlanHandler from './api/generate-training-plan.js';
import listModelsHandler     from './api/list-models.js';
import searchFoodHandler     from './api/search-food.js';
import reportBugHandler      from './api/report-bug.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);

const app = express();

// Trust reverse proxy (Vercel, Cloudflare, load balancers)
app.set('trust proxy', 1);

// Security Headers (disabling policies that break third-party auth popups & CDNs)
app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: false,
    crossOriginResourcePolicy: false
}));

app.use(express.json({ limit: '10mb' }));
app.use(compression());
app.use(express.static(__dirname, {
    setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html') || filePath.endsWith('.js') || filePath.endsWith('.css')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
        }
    }
}));

// ==========================================
// AI & FOOD API ROUTES
// ==========================================
app.post('/api/chat',               chatHandler);
app.post('/api/diet-coach',         dietCoachHandler);
app.post('/api/analyze-food',       analyzeFoodHandler);
app.post('/api/refine-food',        refineFoodHandler);
app.post('/api/generate-diet-plan', generateDietPlanHandler);
app.post('/api/generate-training-plan', generateTrainingPlanHandler);
app.get( '/api/list-models',        listModelsHandler);
app.get( '/api/search-food',        searchFoodHandler);
app.post('/api/search-food',        searchFoodHandler);
app.post('/api/report-bug',         reportBugHandler);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
