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

const lessonBlockSchema = new mongoose.Schema(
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
    // Необов'язковий заголовок (для text, note, code, image, video, document, presentation, link тощо)
    title: {
      type: String,
      trim: true,
      default: '',
    },
    // Основний текст, опис, текст примітки або фрагмент коду
    content: {
      type: String,
      default: '',
    },
    // Мова коду або варіант примітки (наприклад 'info' | 'warning' | 'tip', 'python' | 'js')
    variant: {
      type: String,
      trim: true,
      default: '',
    },
    // Джерело медіа/посилання
    source: {
      type: String,
      enum: ['none', 'youtube', 'gdrive', 'direct'],
      default: 'none',
    },
    // Оригінальне посилання, вставлене викладачем
    url: {
      type: String,
      trim: true,
      default: '',
    },
    // Підготовлене посилання для <iframe> або <img> (YouTube embed / Google Drive preview / thumbnail)
    embedUrl: {
      type: String,
      trim: true,
      default: '',
    },
    // Дані для блоку типу 'table'
    table: {
      type: tableContentSchema,
      default: () => ({ headers: [], rows: [] }),
    },
  },
  { _id: true }
);

const lessonSchema = new mongoose.Schema(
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
    order: {
      type: Number,
      required: true,
      default: 1,
    },
    isPublished: {
      type: Boolean,
      default: true,
    },
    blocks: {
      type: [lessonBlockSchema],
      default: [],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
    collection: 'lessons',
  }
);

lessonSchema.index({ courseId: 1, sectionId: 1, order: 1 });

lessonSchema.pre('save', function normalizeBlockOrder() {
  if (Array.isArray(this.blocks)) {
    this.blocks.forEach((block, index) => {
      block.order = index;
    });
  }
});

export const Lesson = mongoose.model('Lesson', lessonSchema);