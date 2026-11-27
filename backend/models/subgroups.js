import mongoose from 'mongoose';

const subgroupSchema = new mongoose.Schema(
  {
    classId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SchoolClass',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    studentIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
  },
  {
    timestamps: true,
    collection: 'subgroups',
  }
);

subgroupSchema.index({ classId: 1, title: 1 }, { unique: true });

export const Subgroup = mongoose.model('Subgroup', subgroupSchema);