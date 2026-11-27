import 'dotenv/config';

import express from 'express';
import cors from 'cors';

import cookieParser from 'cookie-parser';

import authRoutes from './routes/auth.js';
import healthRoutes from './routes/health.js';
import userRoutes from './routes/userRoutes.js';
import academicMetaRoutes from './routes/academicMeta.js';
import courseRoutes from './routes/courses.js'
import lessonRoutes from './routes/lessons.js';
import exerciseRoutes from './routes/exercises.js';
import quizRoutes from './routes/quizzes.js';
import adminClassesRoutes from './routes/adminClasses.js';
import journalRoutes from './routes/journal.js';

import { connectDB } from './config/db.js';

const app = express();
const PORT = process.env.PORT || 5000;
const FRONT_API = process.env.FRONT_API;

app.use(
  cors({
    origin: FRONT_API,
    credentials: true,
  })
);
app.use(express.json());
app.use(cookieParser());

app.use('/api/auth', authRoutes);
app.use('/api/health', healthRoutes);
app.use('/api/users', userRoutes);
app.use('/api/meta', academicMetaRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/lessons', lessonRoutes);
app.use('/api/exercises', exerciseRoutes);
app.use('/api/quizzes', quizRoutes);
app.use('/api/admin/classes', adminClassesRoutes);
app.use('/api/journal', journalRoutes);

async function startServer() {
  await connectDB();
  app.listen(PORT, () => {
    console.log(`Server running on port: ${PORT}`);
  });
}

startServer();