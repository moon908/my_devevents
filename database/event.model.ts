import { Schema, model, models, Document, Model, CallbackError } from 'mongoose';

/**
 * Event attributes used when creating a new Event document.
 */
export interface EventAttrs {
    title: string;
    slug?: string; // generated automatically from title
    description: string;
    overview: string;
    image: string;
    venue: string;
    location: string;
    date: string; // stored as ISO date string (YYYY-MM-DD)
    time: string; // stored as 24h time string (HH:mm)
    mode: string;
    audience: string;
    agenda: string[];
    organizer: string;
    tags: string[];
}

/**
 * Event document type including Mongoose timestamps.
 */
export interface EventDoc extends EventAttrs, Document {
    createdAt: Date;
    updatedAt: Date;
}

export interface EventModel extends Model<EventDoc> { }

const eventSchema = new Schema<EventDoc, EventModel>(
    {
        title: { type: String, required: true, trim: true },
        slug: { type: String, unique: true, index: true },
        description: { type: String, required: true, trim: true },
        overview: { type: String, required: true, trim: true },
        image: { type: String, required: true, trim: true },
        venue: { type: String, required: true, trim: true },
        location: { type: String, required: true, trim: true },
        date: { type: String, required: true },
        time: { type: String, required: true },
        mode: { type: String, required: true, trim: true },
        audience: { type: String, required: true, trim: true },
        agenda: { type: [String], required: true },
        organizer: { type: String, required: true, trim: true },
        tags: { type: [String], required: true },
    },
    {
        timestamps: true, // automatically manages createdAt and updatedAt
        strict: 'throw', // fail fast on unknown fields
    },
);

// Ensure a unique index on slug for fast lookups and uniqueness.
eventSchema.index({ slug: 1 }, { unique: true });

/**
 * Normalize a string: trim and collapse internal whitespace.
 */
function normalizeText(value: string): string {
    return value.trim().replace(/\s+/g, ' ');
}

/**
 * Generate a URL-friendly slug from the event title.
 */
function generateSlug(title: string): string {
    return normalizeText(title)
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '') // remove non-alphanumeric characters
        .replace(/\s+/g, '-') // spaces to dashes
        .replace(/-+/g, '-') // collapse multiple dashes
        .replace(/^-|-$/g, ''); // trim leading/trailing dashes
}

/**
 * Normalize date to ISO (YYYY-MM-DD) and time to HH:mm (24h) formats.
 */
function normalizeDateAndTime(dateStr: string, timeStr: string): { date: string; time: string } {
    const normalizedDate = normalizeText(dateStr);
    const normalizedTime = normalizeText(timeStr);

    const date = new Date(normalizedDate);
    if (Number.isNaN(date.getTime())) {
        throw new Error('Invalid event date. Please provide a valid date value.');
    }

    const isoDate = date.toISOString().slice(0, 10); // YYYY-MM-DD

    // Accept formats like HH:mm, HHmm, H:mm and normalize to HH:mm
    const timeMatch = normalizedTime.match(/^(\d{1,2})(?::?(\d{2}))?$/);
    if (!timeMatch) {
        throw new Error('Invalid event time. Expected formats like "HH:mm" or "HHmm".');
    }

    const hours = Number.parseInt(timeMatch[1] ?? '0', 10);
    const minutes = Number.parseInt(timeMatch[2] ?? '0', 10);

    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
        throw new Error('Invalid event time. Hours must be 0-23 and minutes 0-59.');
    }

    const hh = hours.toString().padStart(2, '0');
    const mm = minutes.toString().padStart(2, '0');

    return { date: isoDate, time: `${hh}:${mm}` };
}

/**
 * Pre-save hook:
 * - Validates required fields are non-empty.
 * - Normalizes date and time formats.
 * - Generates or regenerates a slug when the title changes.
 */
eventSchema.pre('save', function preSave(this: EventDoc, next: any) {
    const doc = this;

    // Basic non-empty validation for required string fields beyond Mongoose's presence checks.
    const requiredStringFields: Array<keyof EventAttrs> = [
        'title',
        'description',
        'overview',
        'image',
        'venue',
        'location',
        'date',
        'time',
        'mode',
        'audience',
        'organizer',
    ];

    for (const field of requiredStringFields) {
        const value = doc[field];
        if (typeof value !== 'string' || value.trim().length === 0) {
            return next(new Error(`Field "${field}" is required and must be a non-empty string.`));
        }
    }

    if (!Array.isArray(doc.agenda) || doc.agenda.length === 0) {
        return next(new Error('Field "agenda" is required and must contain at least one entry.'));
    }

    if (!Array.isArray(doc.tags) || doc.tags.length === 0) {
        return next(new Error('Field "tags" is required and must contain at least one tag.'));
    }

    try {
        const { date, time } = normalizeDateAndTime(doc.date, doc.time);
        doc.date = date;
        doc.time = time;
    } catch (err) {
        return next(err instanceof Error ? err : new Error('Invalid date or time value.'));
    }

    // Only generate / regenerate slug if title is modified.
    if (doc.isModified('title') || !doc.slug) {
        const slug = generateSlug(doc.title);
        if (!slug) {
            return next(new Error('Unable to generate slug from title. Please provide a valid title.'));
        }
        doc.slug = slug;
    }

    return next();
});

export const Event: EventModel = (models.Event as EventModel) || model<EventDoc, EventModel>('Event', eventSchema);
