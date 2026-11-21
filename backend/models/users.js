import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
    {
        email: {
            type: String,
            required: [true],
            unique: true,
            trim: true,
            lowercase: true,
        },
        login:
        {
            type: String,
            required: [true],
            unique: true,
            trim: true,
            lowercase: true,
        },
        passwordHash: {
            type: String,
            required: [true],
            select: false,
        },
        role: {
            type: String,
            enum: ['student', "parent", 'teacher', 'admin'],
            default: 'student',
        },
        firstName: {
            type: String,
            required: [true],
            default: '',
        },
        middleName: {
            type: String,
            required: [true],
            default: '',
        },
        lastName: {
            type: String,
            required: [true],
            default: '',
        },
        avatarUrl: {
            type: String,
            trim: true,
        },
        phone: {
            type: String,
            trim: true,
        },
        classId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'classes',
            default: null,
        },
        subjectIds: [{
            type: mongoose.Schema.Types.ObjectId,
            ref: 'subjects',
            default: [],
        }],
        childrenIds: [{
            type: mongoose.Schema.Types.ObjectId,
            ref: 'users',
            default: [],
        }],
        permissions: {
            type: [String],
            default: [],
        },
        isActive: {
            type: Boolean,
            default: true,
        },
        lastLoginAt: {
            type: Date,
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

export const User = mongoose.model('User', userSchema);