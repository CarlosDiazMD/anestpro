/**
 * Colombian holidays and rotation utilities for Guardiana.
 *
 * Holidays are fetched from the Nager.Date API (free, no key required):
 *   https://date.nager.at/api/v3/PublicHolidays/{year}/CO
 *
 * - Sunday/Holiday rotation: 3 doctors rotate through the ordered list of 53.
 * - Saturday rotation: 8-week cycle for 13 rooms.
 *
 * ALL date handling uses UTC to avoid timezone drift between server/client.
 * Prisma @db.Date columns return midnight UTC — we always use getUTC*() getters.
 */

import prisma from '@/lib/prisma';

// ─── Holiday API + Cache ────────────────────────────────────────────────────

const holidayCache = {}; // { year: { dateStr: name } }

/**
 * Fetch Colombian holidays for a given year from the Nager.Date API.
 * Results are cached in memory and also stored in the DB.
 * @param {number} year
 * @returns {Promise<Record<string, string>>} Map of 'YYYY-MM-DD' → holiday name
 */
export async function getHolidaysForYear(year) {
  // Check memory cache
  if (holidayCache[year]) return holidayCache[year];

  // Check DB cache
  const dbHolidays = await prisma.colombianHoliday.findMany({
    where: {
      date: {
        gte: new Date(`${year}-01-01T00:00:00Z`),
        lte: new Date(`${year}-12-31T23:59:59Z`),
      },
    },
  });

  if (dbHolidays.length > 0) {
    const map = {};
    dbHolidays.forEach((h) => {
      map[formatDateStr(h.date)] = h.name;
    });
    holidayCache[year] = map;
    return map;
  }

  // Fetch from API
  try {
    const res = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/CO`, {
      next: { revalidate: 86400 }, // Cache for 24h in Next.js
    });

    if (!res.ok) throw new Error(`API returned ${res.status}`);

    const data = await res.json();
    const map = {};

    // Store in DB and build map
    for (const h of data) {
      map[h.date] = h.localName;

      await prisma.colombianHoliday.upsert({
        where: { date: new Date(h.date + 'T00:00:00Z') },
        update: { name: h.localName },
        create: {
          date: new Date(h.date + 'T00:00:00Z'),
          name: h.localName,
        },
      });
    }

    holidayCache[year] = map;
    console.log(`✅ Fetched and cached ${data.length} holidays for ${year}`);
    return map;
  } catch (error) {
    console.error(`Error fetching holidays for ${year}:`, error.message);
    // Return empty if API fails — DB is empty too
    return {};
  }
}

/**
 * Check if a date is a Colombian holiday.
 * @param {Date} date
 * @returns {Promise<{ isHoliday: boolean, name?: string }>}
 */
export async function isColombianHoliday(date) {
  const d = new Date(date);
  const year = d.getUTCFullYear();
  const holidays = await getHolidaysForYear(year);
  const dateStr = formatDateStr(d);
  const name = holidays[dateStr];
  return name ? { isHoliday: true, name } : { isHoliday: false };
}

/**
 * Check if a date is a Sunday or a Colombian holiday.
 * Uses UTC day-of-week to avoid timezone drift.
 */
export async function isSundayOrHoliday(date) {
  const d = new Date(date);
  if (d.getUTCDay() === 0) return true;
  const result = await isColombianHoliday(d);
  return result.isHoliday;
}

/**
 * Get all holidays for display purposes (for a given year).
 * Returns array of { date: 'YYYY-MM-DD', name: string }.
 */
export async function getHolidayList(year) {
  const holidays = await getHolidaysForYear(year);
  return Object.entries(holidays).map(([date, name]) => ({ date, name }));
}

// ─── Sunday/Holiday Rotation ────────────────────────────────────────────────
//
// 53 doctors rotate in groups of 3. The anchor point is:
//   March 22, 2026 (Sunday) → doctors at rotation positions 49, 50, 51
//     (MORENO RAMIRO, VELEZ PAOLA, VIDAL CARLOS A)
//   March 23, 2026 (Monday holiday) → positions 52, 53, 1
//     (YORY GUILLERMO, ZUÑIGA EDUARDO, SILVA GLORIA)
//
// We count the number of Sundays + holidays from the anchor to the target,
// and advance the rotation by 3 for each.

const ROTATION_ANCHOR_DATE = '2026-03-22'; // Sunday
const ROTATION_ANCHOR_START_INDEX = 48;     // 0-based index (position 49 = index 48)
const TOTAL_DOCTORS = 53;

/**
 * Get all Sundays and holidays between two dates (inclusive), sorted.
 * This version uses the DB-cached holidays.
 * All dates parsed as UTC to avoid timezone issues.
 */
async function getSundaysAndHolidays(startStr, endStr) {
  const start = new Date(startStr + 'T00:00:00Z');
  const end = new Date(endStr + 'T00:00:00Z');

  // Collect holiday dates for all years in range
  const years = new Set();
  for (let y = start.getUTCFullYear(); y <= end.getUTCFullYear(); y++) years.add(y);

  const holidaySets = {};
  for (const y of years) {
    const holidays = await getHolidaysForYear(y);
    Object.assign(holidaySets, holidays);
  }
  const holidayDateSet = new Set(Object.keys(holidaySets));

  const dates = [];
  const current = new Date(start);
  while (current <= end) {
    const ds = formatDateStr(current);
    if (current.getUTCDay() === 0 || holidayDateSet.has(ds)) {
      dates.push(ds);
    }
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return dates;
}

/**
 * Calculate the 3 rotation positions for a given Sunday/holiday date.
 * Returns array of 3 rotation orders (1-based).
 *
 * @param {Date|string} targetDate
 * @returns {Promise<number[]>} Array of 3 rotation positions (1-based)
 */
export async function getHolidayRotationPositions(targetDate) {
  const targetStr = typeof targetDate === 'string'
    ? targetDate.split('T')[0]
    : formatDateStr(targetDate);

  const isForward = targetStr >= ROTATION_ANCHOR_DATE;

  let sundayHolidayList;
  if (isForward) {
    sundayHolidayList = await getSundaysAndHolidays(ROTATION_ANCHOR_DATE, targetStr);
  } else {
    sundayHolidayList = await getSundaysAndHolidays(targetStr, ROTATION_ANCHOR_DATE);
  }

  const anchorIdx = sundayHolidayList.indexOf(ROTATION_ANCHOR_DATE);
  const targetIdx = sundayHolidayList.indexOf(targetStr);

  let stepsFromAnchor;
  if (isForward) {
    stepsFromAnchor = targetIdx - anchorIdx;
  } else {
    stepsFromAnchor = -(anchorIdx - targetIdx);
  }

  let startIdx = (ROTATION_ANCHOR_START_INDEX + stepsFromAnchor * 3) % TOTAL_DOCTORS;
  if (startIdx < 0) startIdx += TOTAL_DOCTORS;

  return [
    (startIdx % TOTAL_DOCTORS) + 1,
    ((startIdx + 1) % TOTAL_DOCTORS) + 1,
    ((startIdx + 2) % TOTAL_DOCTORS) + 1,
  ];
}

// ─── Saturday Rotation ──────────────────────────────────────────────────────
//
// 8-week cycle. Anchor: March 21, 2026 = Week 6

const SATURDAY_ANCHOR_DATE = '2026-03-21';
const SATURDAY_ANCHOR_WEEK = 6;

/**
 * Calculate the Saturday rotation week number (1-8) for a given Saturday date.
 * Uses UTC to avoid timezone drift.
 * @param {Date|string} saturdayDate
 * @returns {number} Week number 1-8
 */
export function getSaturdayWeekNumber(saturdayDate) {
  const target = typeof saturdayDate === 'string'
    ? new Date(saturdayDate + 'T00:00:00Z')
    : new Date(saturdayDate);
  const anchor = new Date(SATURDAY_ANCHOR_DATE + 'T00:00:00Z');

  const diffMs = target.getTime() - anchor.getTime();
  const diffWeeks = Math.round(diffMs / (7 * 24 * 60 * 60 * 1000));

  let weekNum = ((diffWeeks % 8) + (SATURDAY_ANCHOR_WEEK - 1)) % 8;
  if (weekNum < 0) weekNum += 8;
  return weekNum + 1;
}

// ─── Utility ────────────────────────────────────────────────────────────────

/**
 * Format a Date object to 'YYYY-MM-DD' using UTC getters.
 * This avoids timezone drift when the Date is midnight UTC but
 * the local timezone is behind (e.g. UTC-5 → previous day in local time).
 */
function formatDateStr(date) {
  const d = new Date(date);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
