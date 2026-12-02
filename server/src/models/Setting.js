import mongoose from 'mongoose';

// Single document holding system-wide settings the Operations Manager can change.
const settingSchema = new mongoose.Schema({
  key: { type: String, default: 'global', unique: true },
  paymentReminderDays: { type: Number, default: 7, min: 1, max: 60 },
}, { timestamps: true });

settingSchema.statics.getGlobal = async function getGlobal() {
  return (await this.findOne({ key: 'global' })) ?? this.create({ key: 'global' });
};

export default mongoose.model('Setting', settingSchema);
