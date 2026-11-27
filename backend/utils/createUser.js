import dotenv from 'dotenv';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from '../models/Users.js';

dotenv.config({path: '../.env'});

async function createManualUser() {
    try {
        await mongoose.connect(process.env.MONGO_URI);

        const plainPassword = '12341234';
        const passwordHash = await bcrypt.hash(plainPassword, 10);

        const user = await User.create({
            email: 'student5@test.com',
            login: 'student5',
            passwordHash,
            role: 'student',
            firstName: 'Василь',
            middleName: 'Омелянович',
            lastName: 'Попович',
        });

        console.log('Користувача створено:', {
            id: user._id,
            email: user.email,
            role: user.role,
        });
    } catch (error) {
        console.error('Помилка створення користувача:', error.message);
    } finally {
        await mongoose.disconnect();
    }
}

createManualUser();