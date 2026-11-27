import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { Class } from '../models/classes.js';

dotenv.config({ path: '../.env' });

async function createManualClass() {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    const schoolClass = await Class.create({
      name: '11-В',
      grade: 11,
      studentIds: [],
    });

    console.log('Клас створено:', {
      id: schoolClass._id,
      name: schoolClass.name,
      grade: schoolClass.grade,
    });
  } catch (error) {
    console.error('Помилка створення класу:', error.message);
  } finally {
    await mongoose.disconnect();
  }
}

createManualClass();