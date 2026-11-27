import mongoose from 'mongoose';

const courseSectionSchema = new mongoose.Schema(
  {
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: true,
      index: true,
    },
    order: {
      type: Number,
      required: true,
      default: 1,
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
  },
  {
    timestamps: true,
    collection: 'courseSections',
  }
);

courseSectionSchema.index({ courseId: 1, order: 1 });

export const CourseSection = mongoose.model('CourseSection', courseSectionSchema);