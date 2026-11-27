import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { Subject } from '../models/subjects.js';

dotenv.config({ path: '../.env' });

async function createManualSubject() {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    const subject = await Subject.create({
      code: 'chemistry',
      title: 'Хімія',
      icon: 'chemistry.png',
    });

    console.log('Дисципліну створено:', {
      id: subject._id,
      code: subject.code,
      title: subject.title,
      icon: subject.icon,
    });
  } catch (error) {
    console.error('Помилка створення дисципліни:', error.message);
  } finally {
    await mongoose.disconnect();
  }
}

createManualSubject();