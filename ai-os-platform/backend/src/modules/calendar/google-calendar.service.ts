/**
 * Google Calendar Integration Service
 * 
 * Handles Google Calendar API operations including event sync,
 * creation, and NLP-based event parsing.
 */

import { google, calendar_v3 } from 'googleapis';
import { addMinutes, parseISO, formatISO, startOfDay, endOfDay, addDays } from 'date-fns';
import { config } from '@config/index';
import { logger } from '@shared/logger';
import { withRetry, ExternalServiceError } from '@shared/errors';
import { generateResponse } from '@modules/ai/llm.service';
import type { CalendarAccount, CalendarEvent, EventAttendee } from '@types/index';

// OAuth2 client (shared with Gmail)
const oauth2Client = new google.auth.OAuth2(
  config.googleClientId,
  config.googleClientSecret,
  config.googleRedirectUri
);

/**
 * Get Calendar API client for user
 */
export const getCalendarClient = (accessToken: string, refreshToken?: string) => {
  oauth2Client.setCredentials({
    access_token: accessToken,
    refresh_token: refreshToken,
  });

  return google.calendar({ version: 'v3', auth: oauth2Client });
};

// ============================================
// EVENT OPERATIONS
// ============================================

/**
 * List calendar events
 */
export const listEvents = async (
  account: CalendarAccount,
  options?: {
    timeMin?: Date;
    timeMax?: Date;
    maxResults?: number;
    query?: string;
  }
): Promise<Partial<CalendarEvent>[]> => {
  return withRetry(async () => {
    const calendar = getCalendarClient(account.accessToken, account.refreshToken);

    const timeMin = options?.timeMin || new Date();
    const timeMax = options?.timeMax || addDays(timeMin, 7);

    const response = await calendar.events.list({
      calendarId: account.providerCalendarId,
      timeMin: formatISO(timeMin),
      timeMax: formatISO(timeMax),
      maxResults: options?.maxResults || 50,
      q: options?.query,
      singleEvents: true,
      orderBy: 'startTime',
    });

    const events = response.data.items || [];

    return events.map((event) => parseCalendarEvent(event, account.id));
  }, {
    maxAttempts: 3,
    retryableErrors: ['ECONNRESET', 'ETIMEDOUT'],
  });
};

/**
 * Get single event
 */
export const getEvent = async (
  account: CalendarAccount,
  eventId: string
): Promise<Partial<CalendarEvent>> => {
  const calendar = getCalendarClient(account.accessToken, account.refreshToken);

  const response = await calendar.events.get({
    calendarId: account.providerCalendarId,
    eventId,
  });

  return parseCalendarEvent(response.data, account.id);
};

/**
 * Create calendar event
 */
export const createEvent = async (
  account: CalendarAccount,
  event: {
    title: string;
    description?: string;
    location?: string;
    startTime: Date;
    endTime: Date;
    attendees?: string[];
    reminders?: Array<{ method: string; minutes: number }>;
  }
): Promise<{ eventId: string; htmlLink: string }> => {
  return withRetry(async () => {
    const calendar = getCalendarClient(account.accessToken, account.refreshToken);

    const attendees: calendar_v3.Schema$EventAttendee[] =
      event.attendees?.map((email) => ({ email })) || [];

    const reminders: calendar_v3.Schema$EventReminders = event.reminders
      ? {
          useDefault: false,
          overrides: event.reminders.map((r) => ({
            method: r.method as 'email' | 'popup',
            minutes: r.minutes,
          })),
        }
      : { useDefault: true };

    const response = await calendar.events.insert({
      calendarId: account.providerCalendarId,
      requestBody: {
        summary: event.title,
        description: event.description,
        location: event.location,
        start: {
          dateTime: formatISO(event.startTime),
          timeZone: account.timezone,
        },
        end: {
          dateTime: formatISO(event.endTime),
          timeZone: account.timezone,
        },
        attendees,
        reminders,
      },
    });

    logger.info(`Calendar event created`, {
      title: event.title,
      eventId: response.data.id,
    });

    return {
      eventId: response.data.id || '',
      htmlLink: response.data.htmlLink || '',
    };
  });
};

/**
 * Update calendar event
 */
export const updateEvent = async (
  account: CalendarAccount,
  eventId: string,
  updates: Partial<{
    title: string;
    description: string;
    location: string;
    startTime: Date;
    endTime: Date;
  }>
): Promise<void> => {
  const calendar = getCalendarClient(account.accessToken, account.refreshToken);

  const requestBody: calendar_v3.Schema$Event = {};

  if (updates.title) requestBody.summary = updates.title;
  if (updates.description) requestBody.description = updates.description;
  if (updates.location) requestBody.location = updates.location;
  if (updates.startTime) {
    requestBody.start = {
      dateTime: formatISO(updates.startTime),
      timeZone: account.timezone,
    };
  }
  if (updates.endTime) {
    requestBody.end = {
      dateTime: formatISO(updates.endTime),
      timeZone: account.timezone,
    };
  }

  await calendar.events.patch({
    calendarId: account.providerCalendarId,
    eventId,
    requestBody,
  });

  logger.info(`Calendar event updated`, { eventId });
};

/**
 * Delete calendar event
 */
export const deleteEvent = async (
  account: CalendarAccount,
  eventId: string
): Promise<void> => {
  const calendar = getCalendarClient(account.accessToken, account.refreshToken);

  await calendar.events.delete({
    calendarId: account.providerCalendarId,
    eventId,
  });

  logger.info(`Calendar event deleted`, { eventId });
};

// ============================================
// AVAILABILITY CHECKING
// ============================================

/**
 * Check availability for time range
 */
export const checkAvailability = async (
  account: CalendarAccount,
  timeMin: Date,
  timeMax: Date
): Promise<
  Array<{
    start: Date;
    end: Date;
    busy: boolean;
    event?: string;
  }>
> => {
  const calendar = getCalendarClient(account.accessToken, account.refreshToken);

  const response = await calendar.freebusy.query({
    requestBody: {
      timeMin: formatISO(timeMin),
      timeMax: formatISO(timeMax),
      timeZone: account.timezone,
      items: [{ id: account.providerCalendarId }],
    },
  });

  const busySlots = response.data.calendars?.[account.providerCalendarId]?.busy || [];

  return busySlots.map((slot) => ({
    start: parseISO(slot.start || ''),
    end: parseISO(slot.end || ''),
    busy: true,
  }));
};

/**
 * Find available time slots
 */
export const findAvailableSlots = async (
  account: CalendarAccount,
  options: {
    date: Date;
    durationMinutes: number;
    startHour?: number;
    endHour?: number;
  }
): Promise<Array<{ start: Date; end: Date }>> => {
  const { date, durationMinutes, startHour = 9, endHour = 17 } = options;

  const dayStart = new Date(date);
  dayStart.setHours(startHour, 0, 0, 0);

  const dayEnd = new Date(date);
  dayEnd.setHours(endHour, 0, 0, 0);

  // Get busy slots
  const busySlots = await checkAvailability(account, dayStart, dayEnd);

  // Find available slots
  const availableSlots: Array<{ start: Date; end: Date }> = [];
  let currentTime = dayStart;

  while (currentTime < dayEnd) {
    const slotEnd = addMinutes(currentTime, durationMinutes);

    // Check if slot overlaps with any busy period
    const isBusy = busySlots.some(
      (busy) =>
        currentTime < busy.end && slotEnd > busy.start
    );

    if (!isBusy && slotEnd <= dayEnd) {
      availableSlots.push({
        start: new Date(currentTime),
        end: slotEnd,
      });
    }

    // Move to next slot (30-minute increments)
    currentTime = addMinutes(currentTime, 30);
  }

  return availableSlots;
};

// ============================================
// NLP EVENT PARSING
// ============================================

/**
 * Parse natural language to event details
 */
export const parseEventFromNLP = async (
  text: string,
  context?: { timezone: string }
): Promise<{
  title: string;
  date?: string;
  time?: string;
  duration?: number;
  attendees?: string[];
  location?: string;
  confidence: number;
}> => {
  const prompt = `Parse the following text into calendar event details.
Extract: title, date (YYYY-MM-DD), time (HH:MM), duration (minutes), attendees (email list), location.
If information is missing, indicate it.

Text: "${text}"

Respond with JSON in this format:
{
  "title": "event title",
  "date": "2024-01-15",
  "time": "14:00",
  "duration": 60,
  "attendees": ["email@example.com"],
  "location": "meeting room",
  "confidence": 0.9
}`;

  const response = await generateResponse({
    messages: [
      { role: 'system', content: 'You are a calendar event parser.' },
      { role: 'user', content: prompt },
    ],
    temperature: 0.1,
    responseFormat: 'json',
  });

  try {
    const parsed = JSON.parse(response.content);
    return {
      title: parsed.title || 'New Event',
      date: parsed.date,
      time: parsed.time,
      duration: parsed.duration || 60,
      attendees: parsed.attendees || [],
      location: parsed.location,
      confidence: parsed.confidence || 0.5,
    };
  } catch {
    return {
      title: text,
      confidence: 0.3,
    };
  }
};

// ============================================
// HELPER FUNCTIONS
// ============================================

/**
 * Parse Google Calendar event to our format
 */
const parseCalendarEvent = (
  event: calendar_v3.Schema$Event,
  accountId: string
): Partial<CalendarEvent> => {
  const attendees: EventAttendee[] =
    event.attendees?.map((a) => ({
      email: a.email || '',
      name: a.displayName,
      responseStatus: a.responseStatus as EventAttendee['responseStatus'],
      optional: a.optional || false,
    })) || [];

  const reminders =
    event.reminders?.overrides?.map((r) => ({
      method: r.method as 'email' | 'popup',
      minutes: r.minutes || 10,
    })) || [];

  return {
    providerEventId: event.id || '',
    title: event.summary || '',
    description: event.description,
    location: event.location,
    startTime: event.start?.dateTime
      ? parseISO(event.start.dateTime)
      : event.start?.date
      ? parseISO(event.start.date)
      : new Date(),
    endTime: event.end?.dateTime
      ? parseISO(event.end.dateTime)
      : event.end?.date
      ? parseISO(event.end.date)
      : new Date(),
    isAllDay: !!event.start?.date,
    attendees,
    reminders,
    status: (event.status as CalendarEvent['status']) || 'confirmed',
  };
};

/**
 * Get calendar list
 */
export const getCalendarList = async (
  accessToken: string
): Promise<Array<{ id: string; name: string; primary: boolean }>> => {
  const calendar = getCalendarClient(accessToken);

  const response = await calendar.calendarList.list();

  return (
    response.data.items?.map((cal) => ({
      id: cal.id || '',
      name: cal.summary || '',
      primary: cal.primary || false,
    })) || []
  );
};
