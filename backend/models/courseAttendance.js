import mongoose from 'mongoose';

const attendanceStudentRecordSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    present: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

const courseAttendanceSchema = new mongoose.Schema(
  {
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: true,
      index: true,
    },
    // Ключ дати у форматі YYYY-MM-DD для зручного пошуку та редагування
    dateKey: {
      type: String,
      required: true,
      trim: true,
    },
    recordedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    records: {
      type: [attendanceStudentRecordSchema],
      default: [],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'courseAttendance',
  }
);

courseAttendanceSchema.index({ courseId: 1, dateKey: 1 }, { unique: true });

export const CourseAttendance = mongoose.model('CourseAttendance', courseAttendanceSchema);