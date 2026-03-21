import prisma from '@/lib/prisma';
import { startOfWeek, endOfWeek, eachDayOfInterval, format, getDay } from 'date-fns';
import { isSundayOrHoliday, getHolidayRotationPositions, getSaturdayWeekNumber } from '@/lib/holidays';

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
 * Generate assignments for a given week based on the new shift structure:
 *   1. Weekday programming (Mon-Fri): from doctor availability
 *   2. Weekday emergencies (Mon-Fri): placeholder slots for coordinator to fill
 *   3. Saturday: from the 8-week rotation table
 *   4. Sunday/Holiday: 3 doctors from the rotation list
 *
 * @param {Date} weekStartDate - The Monday of the target week
 * @returns {Object} - The created week with assignments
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
    const jsDay = getDay(day); // 0=Sunday, 1=Monday...6=Saturday
    const dayEnum = DAY_MAP[jsDay];
    const dateStr = format(day, 'yyyy-MM-dd');
    const isHolidayOrSunday = await isSundayOrHoliday(day);

    // ── Saturday ──
    if (jsDay === 6) {
      const satAssignments = await generateSaturdayAssignments(day, week.id);
      assignmentData.push(...satAssignments);
      continue;
    }

    // ── Sunday or Holiday ──
    if (isHolidayOrSunday) {
      const holAssignments = await generateSundayHolidayAssignments(day, week.id, doctors);
      assignmentData.push(...holAssignments);
      continue;
    }

    // ── Weekday (Mon-Fri, non-holiday) ──

    // 1. Programming assignments from availability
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

    // 2. Emergency placeholder slots (coordinator fills manually)
    // We create empty emergency shift slots — no doctor assigned yet
    // The coordinator will assign doctors via the UI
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
 * Generate Saturday assignments from the 8-week rotation table.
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
    shift: 'AM', // Saturday is a single-shift day
    category: 'SATURDAY',
    roomNumber: rot.roomNumber,
    status: 'ACTIVE',
  }));
}

/**
 * Generate Sunday/Holiday assignments: 3 doctors from the rotation list.
 * Each doctor covers both AM and PM.
 */
async function generateSundayHolidayAssignments(date, weekId, allDoctors) {
  const positions = getHolidayRotationPositions(date);
  const assignments = [];

  for (const rotOrder of positions) {
    const doctor = allDoctors.find((d) => d.rotationOrder === rotOrder);
    if (!doctor) continue;

    // Each doctor covers AM and PM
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
      date: {
        gte: startDate,
        lte: endDate,
      },
    },
    include: {
      week: true,
    },
    orderBy: { date: 'asc' },
  });
}

/**
 * Get tomorrow's assignments for alerts
 */
export async function getTomorrowAssignments() {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(0, 0, 0, 0);

  const endOfTomorrow = new Date(tomorrow);
  endOfTomorrow.setHours(23, 59, 59, 999);

  return prisma.assignment.findMany({
    where: {
      status: 'ACTIVE',
      date: {
        gte: tomorrow,
        lte: endOfTomorrow,
      },
    },
    include: {
      user: true,
    },
    orderBy: [{ category: 'asc' }, { shift: 'asc' }, { user: { name: 'asc' } }],
  });
}
