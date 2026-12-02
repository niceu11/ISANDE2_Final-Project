import mongoose from 'mongoose';

const noteSchema = new mongoose.Schema({
  date: { type: Date, required: true },
  author: { type: String, required: true },
  text: { type: String, required: true },
}, { _id: false });

const alternateSupplierSchema = new mongoose.Schema({
  name: { type: String, required: true },
  contact: { type: String, required: true },
});

const supplierSchema = new mongoose.Schema({
  role: { type: String, required: true },
  company: { type: String, required: true },
  contact: { type: String, required: true },
  status: { type: String, enum: ['confirmed', 'pending', 'no-response'], default: 'pending' },
  alternates: [alternateSupplierSchema],
  // Event-day arrival, tapped in by on-site staff.
  checkedInAt: { type: Date },
  checkedInBy: { type: String, default: '' },
});

const incidentSchema = new mongoose.Schema({
  date: { type: Date, required: true },
  text: { type: String, required: true },
  reportedBy: { type: String, default: '' },
  reportedByRole: { type: String, default: '' },
});

const addOnSchema = new mongoose.Schema({
  name: { type: String, required: true },
  amount: { type: Number, required: true, min: 0 },
  addedAt: { type: Date, default: Date.now },
  addedBy: { type: String, default: '' },
});

const eventSchema = new mongoose.Schema({
  clientName: { type: String, required: true },
  contact: { type: String, default: '' },
  email: { type: String, default: '' },
  eventType: { type: String, default: '' },
  venue: { type: String, default: '' },
  eventDate: { type: Date },
  time: { type: String, default: '' },
  guestCount: { type: Number, default: 0 },
  coordinator: { type: String, default: '' },
  status: { type: String, enum: ['hot', 'warm', 'cold', 'pencil', 'confirmed'], default: 'warm' },
  contractStatus: { type: String, enum: ['signed', 'pending'], default: 'pending' },
  followupsCompleted: { type: Number, default: 0 },
  followupsTotal: { type: Number, default: 3 },
  lastActivityAt: { type: Date, default: Date.now },
  notes: [noteSchema],
  quickNote: { type: String, default: '' },
  suppliers: [supplierSchema],
  incidents: [incidentSchema],
  addOns: [addOnSchema],
  instructions: [String],
  featured: { type: Boolean, default: false },
  packageSent: { type: Boolean, default: false },
  // Pencil-booking hold: set when the status becomes 'pencil', released automatically
  // once pencilExpiresAt passes without the booking being confirmed (housekeeping.js).
  pencilSetAt: { type: Date },
  pencilExpiresAt: { type: Date },
  pencilExtensions: { type: Number, default: 0 },
  pencilReleasedAt: { type: Date },
}, { timestamps: true });

export default mongoose.model('Event', eventSchema);
