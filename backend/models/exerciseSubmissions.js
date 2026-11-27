import mongoose from 'mongoose';

const taskAnswerSchema = new mongoose.Schema(
  {
    taskId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    answerType: {
      type: String,
      enum: ['text', 'url'],
      required: true,
    },
    textAnswer: {
      type: String,
      default: '',
    },
    urlAnswer: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: false }
);

const exerciseSubmissionSchema = new mongoose.Schema(
  {
    exerciseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CourseExercise',
      required: true,
      index: true,
    },
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: true,
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    attemptNumber: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    status: {
      type: String,
      enum: ['in_progress', 'submitted', 'graded'],
      default: 'in_progress',
    },
    startedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    submittedAt: {
      type: Date,
      default: null,
    },

    durationSeconds: {
      type: Number,
      min: 0,
      default: 0,
    },
    answers: {
      type: [taskAnswerSchema],
      default: [],
    },
    grade: {
      type: Number,
      default: null,
    },
    teacherComment: {
      type: String,
      trim: true,
      default: '',
    },
    gradedAt: {
      type: Date,
      default: null,
    },
    gradedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'exerciseSubmissions',
  }
);

exerciseSubmissionSchema.index(
  { exerciseId: 1, studentId: 1, attemptNumber: 1 },
  { unique: true }
);

export const ExerciseSubmission = mongoose.model(
  'ExerciseSubmission',
  exerciseSubmissionSchema
);