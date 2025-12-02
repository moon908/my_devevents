import { Schema, model, models, Document, Model, Types, CallbackError } from 'mongoose';
import { Event } from './event.model';

/**
 * Booking attributes used when creating a new Booking document.
 */
export interface BookingAttrs {
    eventId: Types.ObjectId;
    email: string;
}

/**
 * Booking document type including timestamps.
 */
export interface BookingDoc extends BookingAttrs, Document {
    createdAt: Date;
    updatedAt: Date;
}

export interface BookingModel extends Model<BookingDoc> { }

const bookingSchema = new Schema<BookingDoc, BookingModel>(
    {
        eventId: {
            type: Schema.Types.ObjectId,
            ref: 'Event',
            required: true,
            index: true, // index for faster queries by event
        },
        email: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
        },
    },
    {
        timestamps: true,
        strict: 'throw',
    },
);

// Simple, robust email validation regex suitable for most cases.
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Pre-save hook:
 * - Validates email format.
 * - Ensures the referenced event exists before creating a booking.
 */
bookingSchema.pre('save', async function preSave(this: BookingDoc, next: any) {
    const doc = this;

    if (typeof doc.email !== 'string' || doc.email.trim().length === 0) {
        return next(new Error('Email is required and must be a non-empty string.'));
    }

    if (!EMAIL_REGEX.test(doc.email)) {
        return next(new Error('Email is not valid.'));
    }

    try {
        const eventExists = await Event.exists({ _id: doc.eventId }).lean();
        if (!eventExists) {
            return next(new Error('Cannot create booking: referenced event does not exist.'));
        }
    } catch (err) {
        return next(err instanceof Error ? err : new Error('Failed to validate referenced event.'));
    }

    return next();
});

export const Booking: BookingModel =
    (models.Booking as BookingModel) || model<BookingDoc, BookingModel>('Booking', bookingSchema);
