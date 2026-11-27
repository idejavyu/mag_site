import mongoose from 'mongoose';

export const ACTIVITY_TYPES = ['course', 'olympiad', 'event', 'club', 'other'];

export const DEFAULT_ICON_BY_TYPE = {
  olympiad: 'olympiad.png',
  event: 'event.png',
  club: 'workshop.png',
  other: 'another.png',
};

const courseSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ACTIVITY_TYPES,
      required: true,
      default: 'course',
    },
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      default: null,
    },
    title: {
      type: String,
      trim: true,
      default: '',
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    icon: {
      type: String,
      trim: true,
      default: 'another.png',
    },
    theme: {
      type: String,
      trim: true,
      default: 'blue',
    },
    classId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SchoolClass',
      default: null,
    },
    subgroupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subgroup',
      default: null,
    },
    teacherIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    memberIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    startDate: {
      type: Date,
      default: null,
    },
    isPublished: {
      type: Boolean,
      default: false,
    },
    data: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    collection: 'courses',
  }
);

export const Course = mongoose.model('Course', courseSchema);