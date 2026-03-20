import prisma from '@/lib/prisma';
import { startOfWeek, endOfWeek, eachDayOfInterval, format, getDay } from 'date-fns';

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
 * Generate assignments for a given week based on doctor availability templates.
 * @param {Date} weekStartDate - The Monday of the target week
 * @returns {Object} - The created week with assignments
 */
export async function generateWeekAssignments(weekStartDate) {
  const monday = startOfWeek(weekStartDate, { weekStartsOn: 1 });
  const sunday = endOfWeek(weekStartDate, { weekStartsOn: 1 });

  // Check if week already exists
  const existingWeek = await prisma.week.findUnique({
    where: { startDate: monday },
    include: { assignments: true },
  });

  if (existingWeek && existingWeek.assignments.length > 0) {
    return existingWeek;
  }

  // Create or get the week
  const week = existingWeek || await prisma.week.create({
    data: {
      startDate: monday,
      endDate: sunday,
      status: 'DRAFT',
    },
  });

  // Get all active doctors with their availability
  const doctors = await prisma.user.findMany({
    where: { active: true },
    include: { availability: true },
  });

  // Generate assignments for each day
  const days = eachDayOfInterval({ start: monday, end: sunday });
  const assignmentData = [];

  for (const day of days) {
    const jsDay = getDay(day); // 0=Sunday, 1=Monday...
    const dayEnum = DAY_MAP[jsDay];

    for (const doctor of doctors) {
      const avail = doctor.availability.find((a) => a.dayOfWeek === dayEnum);
      if (!avail) continue;

      if (avail.shift === 'AM' || avail.shift === 'BOTH') {
        assignmentData.push({
          userId: doctor.id,
          weekId: week.id,
          date: day,
          shift: 'AM',
          status: 'ACTIVE',
        });
      }

      if (avail.shift === 'PM' || avail.shift === 'BOTH') {
        assignmentData.push({
          userId: doctor.id,
          weekId: week.id,
          date: day,
          shift: 'PM',
          status: 'ACTIVE',
        });
      }
    }
  }

  // Batch create assignments
  if (assignmentData.length > 0) {
    await prisma.assignment.createMany({
      data: assignmentData,
      skipDuplicates: true,
    });
  }

  // Return week with assignments
  return prisma.week.findUnique({
    where: { id: week.id },
    include: {
      assignments: {
        include: { user: { select: { id: true, name: true, email: true } } },
        orderBy: [{ date: 'asc' }, { shift: 'asc' }],
      },
    },
  });
}

/**
 * Get assignments for a specific week
 */
export async function getWeekAssignments(weekStartDate) {
  const monday = startOfWeek(new Date(weekStartDate), { weekStartsOn: 1 });

  return prisma.week.findUnique({
    where: { startDate: monday },
    include: {
      assignments: {
        where: { status: 'ACTIVE' },
        include: { user: { select: { id: true, name: true, email: true } } },
        orderBy: [{ date: 'asc' }, { shift: 'asc' }],
      },
    },
  });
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
    orderBy: [{ shift: 'asc' }, { user: { name: 'asc' } }],
  });
}
