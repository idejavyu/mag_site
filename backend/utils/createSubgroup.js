import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { Subgroup } from '../models/subgroups.js';

dotenv.config({ path: '../.env' });

async function createManualSubgroup() {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    const subgroup = await Subgroup.create({
      classId: '6b04608dbe6cd77f256e4fa8', // підстав реальний _id класу з колекції classes
      title: 'Підгрупа 2',
      studentIds: [],
    });

    console.log('Підгрупу створено:', {
      id: subgroup._id,
      classId: subgroup.classId,
      title: subgroup.title,
    });
  } catch (error) {
    console.error('Помилка створення підгрупи:', error.message);
  } finally {
    await mongoose.disconnect();
  }
}

createManualSubgroup();