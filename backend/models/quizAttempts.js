import mongoose from 'mongoose';

const quizAnswerSchema = new mongoose.Schema(
  {
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    type: {
      type: String,
      required: true,
    },
    textAnswer: {
      type: String,
      default: '',
    },
    selectedOptionIndex: {
      type: Number,
      default: null,
    },
    selectedOptionIndices: {
      type: [Number],
      default: [],
    },
    booleanAnswer: {
      type: Boolean,
      default: null,
    },
    matchingAnswers: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    orderedAnswers: {
      type: [String],
      default: [],
    },
    blankAnswer: {
      type: String,
      default: '',
    },
    numericAnswer: {
      type: Number,
      default: null,
    },
    earnedPoints: {
      type: Number,
      default: 0,
    },
    maxPoints: {
      type: Number,
      default: 1,
    },
    needsManualReview: {
      type: Boolean,
      default: false,
    },
    timeSpentSeconds: {
      type: Number,
      min: 0,
      default: 0,
    },
    answerChangesCount: {
      type: Number,
      min: 0,
      default: 0,
    },
  },
  { _id: false }
);

const attemptEventLogSchema = new mongoose.Schema(
  {
    timestamp: {
      type: Date,
      default: Date.now,
    },
    eventType: {
      type: String,
      enum: [
        'start',
        'nav_next',
        'nav_prev',
        'answer_changed',
        'tab_blur',
        'tab_focus',
        'submit',
      ],
      required: true,
    },
    questionIndex: {
      type: Number,
      default: 0,
    },
    details: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: false }
);

const quizAttemptSchema = new mongoose.Schema(
  {
    quizId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CourseQuiz',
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
      enum: ['in_progress', 'pending_review', 'graded'],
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
      type: [quizAnswerSchema],
      default: [],
    },
    earnedPoints: {
      type: Number,
      default: 0,
    },
    totalPoints: {
      type: Number,
      default: 0,
    },
    // Звичайна оцінка (1..12, округлена за математичними правилами)
    grade: {
      type: Number,
      default: null,
    },
    // Форматована оцінка (напр. "10 / 12 (83%)")
    formattedGrade: {
      type: String,
      trim: true,
      default: '',
    },
    teacherComment: {
      type: String,
      trim: true,
      default: '',
    },
    logs: {
      type: [attemptEventLogSchema],
      default: [],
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
    collection: 'quizAttempts',
  }
);

quizAttemptSchema.index(
  { quizId: 1, studentId: 1, attemptNumber: 1 },
  { unique: true }
);

export const QuizAttempt = mongoose.model('QuizAttempt', quizAttemptSchema);