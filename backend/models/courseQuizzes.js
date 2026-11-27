import mongoose from 'mongoose';

const matchingPairSchema = new mongoose.Schema(
  {
    left: {
      type: String,
      required: true,
      trim: true,
    },
    right: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { _id: false }
);

const quizQuestionSchema = new mongoose.Schema(
  {
    order: {
      type: Number,
      required: true,
      default: 0,
    },
    type: {
      type: String,
      enum: [
        'text',
        'single',
        'multiple',
        'matching',
        'true_false',
        'ordering',
        'fill_blank',
        'numeric',
      ],
      required: true,
    },
    prompt: {
      type: String,
      required: true,
      trim: true,
    },
    points: {
      type: Number,
      min: 0.5,
      default: 1,
    },
    // Для single, multiple та fill_blank (режим вибору зі списку)
    options: {
      type: [String],
      default: [],
    },
    // Для single та fill_blank (коли перевіряється по варіанту або рядку)
    correctOptionIndex: {
      type: Number,
      default: 0,
    },
    // Для multiple (індекси правильних варіантів)
    correctOptionIndices: {
      type: [Number],
      default: [],
    },
    // Для true_false
    correctBoolean: {
      type: Boolean,
      default: true,
    },
    // Для matching
    matchingPairs: {
      type: [matchingPairSchema],
      default: [],
    },
    // Для ordering (правильна послідовність елементів)
    orderedItems: {
      type: [String],
      default: [],
    },
    // Для fill_blank (текст із '___' та режим 'input' | 'select', плюс еталонна відповідь для 'input')
    blankText: {
      type: String,
      trim: true,
      default: '',
    },
    blankMode: {
      type: String,
      enum: ['input', 'select'],
      default: 'input',
    },
    correctBlankAnswer: {
      type: String,
      trim: true,
      default: '',
    },
    // Для numeric
    correctNumber: {
      type: Number,
      default: null,
    },
    numericTolerance: {
      type: Number,
      min: 0,
      default: 0,
    },
  },
  { _id: true }
);

const courseQuizSchema = new mongoose.Schema(
  {
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: true,
      index: true,
    },
    sectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CourseSection',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    order: {
      type: Number,
      required: true,
      default: 1,
    },
    isPublished: {
      type: Boolean,
      default: true,
    },
    dueDate: {
      type: Date,
      default: null,
    },
    maxAttempts: {
      type: Number,
      min: 0,
      default: 1,
    },
    timeLimitMinutes: {
      type: Number,
      min: 0,
      default: 0,
    },
    shuffleOptions: {
      type: Boolean,
      default: false,
    },
    questions: {
      type: [quizQuestionSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'Тест має містити хоча б одне питання',
      },
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
    collection: 'courseQuizzes',
  }
);

courseQuizSchema.index({ courseId: 1, sectionId: 1, order: 1 });

courseQuizSchema.pre('save', function normalizeQuizOrder() {
  if (Array.isArray(this.questions)) {
    this.questions.forEach((q, idx) => {
      q.order = idx;
    });
  }
});

export const CourseQuiz = mongoose.model('CourseQuiz', courseQuizSchema);