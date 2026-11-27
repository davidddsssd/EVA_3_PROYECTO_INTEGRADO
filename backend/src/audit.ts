import { createHash } from 'node:crypto';
import mongoose, { Schema } from 'mongoose';

interface AuditEvent {
  timestamp: Date;
  event_type: string;
  actor: { rut: string; nombre: string; rol: string; ip_address: string };
  entity: { collection: string; relational_id: number; codigo_ot: string };
  changes: { previous_state: unknown; new_state: unknown };
  context: { linea_trabajo: string; materials_deducted: boolean };
  integrity_hash: string;
}

const auditSchema = new Schema<AuditEvent>({
  timestamp: { type: Date, required: true },
  event_type: { type: String, required: true },
  actor: {
    rut: { type: String, required: true },
    nombre: { type: String, required: true },
    rol: { type: String, required: true },
    ip_address: { type: String, required: true }
  },
  entity: {
    collection: { type: String, required: true },
    relational_id: { type: Number, required: true },
    codigo_ot: { type: String, required: true }
  },
  changes: { previous_state: Schema.Types.Mixed, new_state: Schema.Types.Mixed },
  context: {
    linea_trabajo: { type: String, required: true },
    materials_deducted: { type: Boolean, required: true }
  },
  integrity_hash: { type: String, required: true, unique: true }
}, { versionKey: false, collection: 'audit_logs' });

auditSchema.pre('findOneAndUpdate', function rejectAuditMutation() {
  throw new Error('Audit events are append-only');
});
auditSchema.pre('updateOne', function rejectAuditUpdate() {
  throw new Error('Audit events are append-only');
});
auditSchema.pre('updateMany', function rejectAuditUpdateMany() {
  throw new Error('Audit events are append-only');
});
auditSchema.pre('replaceOne', function rejectAuditReplace() {
  throw new Error('Audit events are append-only');
});
auditSchema.pre('findOneAndReplace', function rejectAuditFindAndReplace() {
  throw new Error('Audit events are append-only');
});
auditSchema.pre('deleteOne', function rejectAuditDelete() {
  throw new Error('Audit events are append-only');
});
auditSchema.pre('deleteMany', function rejectAuditDeleteMany() {
  throw new Error('Audit events are append-only');
});
auditSchema.pre('findOneAndDelete', function rejectAuditFindAndDelete() {
  throw new Error('Audit events are append-only');
});

export const AuditLog = mongoose.models.AuditLog
  ?? mongoose.model<AuditEvent>('AuditLog', auditSchema);

export async function appendAuditEvent(
  event: Omit<AuditEvent, 'integrity_hash' | 'timestamp'>
): Promise<AuditEvent> {
  const previous = await AuditLog.findOne().sort({ timestamp: -1, _id: -1 }).select('integrity_hash').exec();
  const timestamp = new Date();
  const payload = {
    timestamp: timestamp.toISOString(),
    ...event,
    previous_hash: previous?.integrity_hash ?? 'GENESIS'
  };
  const integrity_hash = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  return AuditLog.create({ ...event, timestamp, integrity_hash });
}
