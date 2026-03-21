import prisma from '@/lib/prisma';
import { startOfWeek, endOfWeek, eachDayOfInterval, format } from 'date-fns';
import { isSundayOrHoliday, isColombianHoliday, getHolidayRotationPositions, getSaturdayWeekNumber } from '@/lib/holidays';

const DAY_MAP = {
  1: 'MONDAY',
  2: 'TUESDAY',
  3: 'WEDNESDAY',
  4: 'THURSDAY',
  5: 'FRIDAY',
  6: 'SATURDAY',
  0: 'SUNDAY',
};

/**
 * Get UTC day-of-week, safe for @db.Date columns (midnight UTC).
 * Avoids timezone drift from using date-fns getDay() or native .getDay().
 */
function getUTCDay(date) {
  return new Date(date).getUTCDay();
}

// Emergency rotation anchor: Week 1 = Monday March 2, 2026
const EMERGENCY_ANCHOR_DATE = '2026-03-02';

/**
 * Calculate emergency rotation week number (1-4) for a given date.
 */
function getEmergencyWeekNumber(date) {
  const target = new Date(date);
  const anchor = new Date(EMERGENCY_ANCHOR_DATE + 'T00:00:00Z');

  // Get Monday of target's week (using UTC to avoid timezone drift)
  const targetDay = target.getUTCDay();
  const daysToMonday = targetDay === 0 ? 6 : targetDay - 1;
  const targetMonday = new Date(target);
  targetMonday.setUTCDate(target.getUTCDate() - daysToMonday);
  targetMonday.setUTCHours(0, 0, 0, 0);

  const diffMs = targetMonday.getTime() - anchor.getTime();
  const diffWeeks = Math.round(diffMs / (7 * 24 * 60 * 60 * 1000));

  let weekNum = (diffWeeks % 4);
  if (weekNum < 0) weekNum += 4;
  return weekNum + 1; // 1-based
}

/**
 * Generate assignments for a given week.
 */
export async function generateWeekAssignments(weekStartDate) {
  const monday = startOfWeek(weekStartDate, { weekStartsOn: 1 });
  const sunday = endOfWeek(weekStartDate, { weekStartsOn: 1 });

  // Check if week already exists with assignments
  const existingWeek = await prisma.week.findUnique({
    where: { startDate: monday },
    include: { assignments: true },
  });

  if (existingWeek && existingWeek.assignments.length > 0) {
    return getWeekAssignments(monday);
  }

  // Create or get the week
  const week = existingWeek || await prisma.week.create({
    data: {
      startDate: monday,
      endDate: sunday,
      status: 'DRAFT',
    },
  });

  const days = eachDayOfInterval({ start: monday, end: sunday });
  const assignmentData = [];

  // Get all active doctors with their availability
  const doctors = await prisma.user.findMany({
    where: { active: true, role: 'DOCTOR' },
    include: { availability: true },
  });

  for (const day of days) {
    const jsDay = getUTCDay(day); // 0=Sunday, 1=Monday...6=Saturday (UTC)
    const dayEnum = DAY_MAP[jsDay];
    const emergencyWeek = getEmergencyWeekNumber(day);

    // ── Saturday ──
    if (jsDay === 6) {
      // Saturday programming (room rotation)
      const satAssignments = await generateSaturdayAssignments(day, week.id);
      assignmentData.push(...satAssignments);

      // Saturday emergency shifts from rotation
      const satEmergency = await generateEmergencyFromRotation(day, week.id, emergencyWeek, 'SATURDAY');
      assignmentData.push(...satEmergency);
      continue;
    }

    // ── Sunday ──
    if (jsDay === 0) {
      // Sunday programming (3-doctor rotation)
      const holAssignments = await generateSundayHolidayAssignments(day, week.id, doctors);
      assignmentData.push(...holAssignments);

      // Sunday emergency shifts from rotation
      const sunEmergency = await generateEmergencyFromRotation(day, week.id, emergencyWeek, 'SUNDAY');
      assignmentData.push(...sunEmergency);
      continue;
    }

    // ── Weekday holiday (Mon-Fri) ──
    const holidayCheck = await isColombianHoliday(day);
    if (holidayCheck.isHoliday) {
      // Holiday programming (3-doctor rotation)
      const holAssignments = await generateSundayHolidayAssignments(day, week.id, doctors);
      assignmentData.push(...holAssignments);

      // Holiday emergency: use the weekday rotation but only AM, PM (no CENIZO, no NOCHE)
      const holEmergency = await generateEmergencyFromRotation(day, week.id, emergencyWeek, dayEnum, true);
      assignmentData.push(...holEmergency);
      continue;
    }

    // ── Regular weekday (Mon-Fri, non-holiday) ──

    // 1. Programming from availability
    for (const doctor of doctors) {
      const doctorAvails = doctor.availability.filter((a) => a.dayOfWeek === dayEnum);
      for (const avail of doctorAvails) {
        assignmentData.push({
          userId: doctor.id,
          weekId: week.id,
          date: day,
          shift: avail.shift,
          category: 'PROGRAMMING',
          status: 'ACTIVE',
        });
      }
    }

    // 2. Emergency from rotation table
    const weekdayEmergency = await generateEmergencyFromRotation(day, week.id, emergencyWeek, dayEnum);
    assignmentData.push(...weekdayEmergency);
  }

  // Batch create assignments
  if (assignmentData.length > 0) {
    await prisma.assignment.createMany({
      data: assignmentData,
      skipDuplicates: true,
    });
  }

  return getWeekAssignments(week.id, true);
}

/**
 * Generate emergency assignments from the EmergencyRotation table.
 * @param {Date} date
 * @param {string} weekId
 * @param {number} emergencyWeek - 1-4
 * @param {string} dayOfWeek - 'MONDAY', 'TUESDAY', etc.
 * @param {boolean} isHoliday - If true, only include AM and PM (no CENIZO/NOCHE)
 */
async function generateEmergencyFromRotation(date, weekId, emergencyWeek, dayOfWeek, isHoliday = false) {
  const rotations = await prisma.emergencyRotation.findMany({
    where: {
      weekNumber: emergencyWeek,
      dayOfWeek: dayOfWeek,
    },
    include: { user: true },
    orderBy: [{ shift: 'asc' }, { position: 'asc' }],
  });

  const assignments = [];
  for (const rot of rotations) {
    // On holidays: skip only CENIZO (NOCHE is still covered)
    if (isHoliday && rot.shift === 'CENIZO') continue;

    assignments.push({
      userId: rot.userId,
      weekId,
      date,
      shift: rot.shift,
      category: 'EMERGENCY',
      status: 'ACTIVE',
    });
  }

  return assignments;
}

/**
 * Generate Saturday programming assignments from the 8-week rotation table.
 */
async function generateSaturdayAssignments(saturdayDate, weekId) {
  const weekNumber = getSaturdayWeekNumber(saturdayDate);

  const rotations = await prisma.saturdayRotation.findMany({
    where: { weekNumber },
    include: { user: true },
    orderBy: { roomNumber: 'asc' },
  });

  return rotations.map((rot) => ({
    userId: rot.userId,
    weekId,
    date: saturdayDate,
    shift: 'AM',
    category: 'SATURDAY',
    roomNumber: rot.roomNumber,
    status: 'ACTIVE',
  }));
}

/**
 * Generate Sunday/Holiday programming assignments: 3 doctors from the rotation list.
 * Each doctor covers both AM and PM.
 */
async function generateSundayHolidayAssignments(date, weekId, allDoctors) {
  const positions = await getHolidayRotationPositions(date);
  const assignments = [];

  for (const rotOrder of positions) {
    const doctor = allDoctors.find((d) => d.rotationOrder === rotOrder);
    if (!doctor) continue;

    for (const shift of ['AM', 'PM']) {
      assignments.push({
        userId: doctor.id,
        weekId,
        date,
        shift,
        category: 'SUNDAY_HOLIDAY',
        status: 'ACTIVE',
      });
    }
  }

  return assignments;
}

/**
 * Get assignments for a specific week
 */
export async function getWeekAssignments(weekIdOrDate, isId = false) {
  let week;

  if (isId) {
    week = await prisma.week.findUnique({
      where: { id: weekIdOrDate },
      include: {
        assignments: {
          where: { status: 'ACTIVE' },
          include: { user: { select: { id: true, name: true, email: true } } },
          orderBy: [{ date: 'asc' }, { category: 'asc' }, { shift: 'asc' }, { roomNumber: 'asc' }],
        },
      },
    });
  } else {
    const monday = startOfWeek(new Date(weekIdOrDate), { weekStartsOn: 1 });
    week = await prisma.week.findUnique({
      where: { startDate: monday },
      include: {
        assignments: {
          where: { status: 'ACTIVE' },
          include: { user: { select: { id: true, name: true, email: true } } },
          orderBy: [{ date: 'asc' }, { category: 'asc' }, { shift: 'asc' }, { roomNumber: 'asc' }],
        },
      },
    });
  }

  return week;
}

/**
 * Get assignments for a specific user
 */
export async function getUserAssignments(userId, startDate, endDate) {
  return prisma.assignment.findMany({
    where: {
      userId,
      status: 'ACTIVE',
      date: { gte: startDate, lte: endDate },
    },
    include: { week: true },
    orderBy: { date: 'asc' },
  });
}

/**
 * Get tomorrow's assignments for alerts
 */
export async function getTomorrowAssignments() {
  const tomorrow = new Date();
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  tomorrow.setUTCHours(0, 0, 0, 0);

  const endOfTomorrow = new Date(tomorrow);
  endOfTomorrow.setUTCHours(23, 59, 59, 999);

  return prisma.assignment.findMany({
    where: {
      status: 'ACTIVE',
      date: { gte: tomorrow, lte: endOfTomorrow },
    },
    include: { user: true },
    orderBy: [{ category: 'asc' }, { shift: 'asc' }, { user: { name: 'asc' } }],
  });
}
