import mongoose from 'mongoose';

const tableContentSchema = new mongoose.Schema(
  {
    headers: {
      type: [String],
      default: [],
    },
    rows: {
      type: [[String]],
      default: [],
    },
  },
  { _id: false }
);

const contentBlockSchema = new mongoose.Schema(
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
        'note',
        'code',
        'image',
        'video',
        'document',
        'presentation',
        'link',
        'table',
        'divider',
      ],
      required: true,
    },
    title: {
      type: String,
      trim: true,
      default: '',
    },
    content: {
      type: String,
      default: '',
    },
    variant: {
      type: String,
      trim: true,
      default: '',
    },
    source: {
      type: String,
      enum: ['none', 'youtube', 'gdrive', 'direct'],
      default: 'none',
    },
    url: {
      type: String,
      trim: true,
      default: '',
    },
    embedUrl: {
      type: String,
      trim: true,
      default: '',
    },
    table: {
      type: tableContentSchema,
      default: () => ({ headers: [], rows: [] }),
    },
  },
  { _id: true }
);

// Одне підзавдання всередині практичної роботи
const practiceTaskSchema = new mongoose.Schema(
  {
    order: {
      type: Number,
      required: true,
      default: 0,
    },
    // Заголовок / опис конкретного підзавдання
    prompt: {
      type: String,
      required: true,
      trim: true,
    },
    // Підказка або додаткові вимоги (необов'язково)
    hint: {
      type: String,
      trim: true,
      default: '',
    },
    // Очікуваний формат відповіді учня: 'text' або 'url'
    answerType: {
      type: String,
      enum: ['text', 'url'],
      default: 'text',
    },
    placeholder: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: true }
);

const courseExerciseSchema = new mongoose.Schema(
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
    // Короткий опис, який бачить учень до натискання «Розпочати»
    summary: {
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
    // Формальний термін закінчення (здати можна буде і після нього)
    dueDate: {
      type: Date,
      default: null,
    },
    // Кількість дозволених спроб (0 або null = без обмежень, наприклад за замовчуванням 1 або 3)
    maxAttempts: {
      type: Number,
      min: 0,
      default: 1,
    },
    // Обмеження на час виконання у хвилинах (0 = без обмеження часу)
    timeLimitMinutes: {
      type: Number,
      min: 0,
      default: 0,
    },
    // Додаткові пояснювальні блоки (ті ж 10 типів, що й у лекції)
    blocks: {
      type: [contentBlockSchema],
      default: [],
    },
    // Обов'язковий список підзавдань практичної роботи
    tasks: {
      type: [practiceTaskSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'Практичне завдання має містити хоча б одне підзавдання',
      },
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
    collection: 'courseExercises',
  }
);

courseExerciseSchema.index({ courseId: 1, sectionId: 1, order: 1 });

courseExerciseSchema.pre('save', function normalizeExerciseOrders() {
  if (Array.isArray(this.blocks)) {
    this.blocks.forEach((blk, idx) => {
      blk.order = idx;
    });
  }
  if (Array.isArray(this.tasks)) {
    this.tasks.forEach((tsk, idx) => {
      tsk.order = idx;
    });
  }
});

export const CourseExercise = mongoose.model('CourseExercise', courseExerciseSchema);