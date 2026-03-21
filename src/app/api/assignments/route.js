import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { generateWeekAssignments, getWeekAssignments } from '@/lib/assignments';
import { startOfWeek, endOfWeek, eachWeekOfInterval } from 'date-fns';

/**
 * GET /api/assignments
 * Auto-generates assignments for any week that hasn't been generated yet.
 * This means the calendar is always populated based on the rotation schema.
 */
export async function GET(request) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const weekStart = searchParams.get('weekStart');
  const endDate = searchParams.get('endDate');

  try {
    // Date range query (monthly views) — auto-generate all weeks in range
    if (weekStart && endDate) {
      const start = new Date(weekStart);
      const end = new Date(endDate);

      // Get all Monday starts within the range
      const weeks = eachWeekOfInterval({ start, end }, { weekStartsOn: 1 });

      // Auto-generate each week that doesn't exist yet
      for (const monday of weeks) {
        const existing = await prisma.week.findUnique({
          where: { startDate: monday },
          include: { assignments: { take: 1 } },
        });
        if (!existing || existing.assignments.length === 0) {
          await generateWeekAssignments(monday);
        }
      }

      // Now fetch the full range
      const assignments = await prisma.assignment.findMany({
        where: {
          status: 'ACTIVE',
          date: { gte: start, lte: end },
        },
        include: {
          user: { select: { id: true, name: true, email: true } },
        },
        orderBy: [{ date: 'asc' }, { category: 'asc' }, { shift: 'asc' }],
      });

      return NextResponse.json({ assignments });
    }

    // Single week view — auto-generate if needed
    const targetDate = weekStart ? new Date(weekStart) : new Date();
    const monday = startOfWeek(targetDate, { weekStartsOn: 1 });

    // Check if this week has assignments
    let week = await getWeekAssignments(monday);
    if (!week || !week.assignments || week.assignments.length === 0) {
      // Auto-generate assignments for this week
      week = await generateWeekAssignments(monday);
    }

    return NextResponse.json(week || { assignments: [] });
  } catch (error) {
    console.error('Error fetching assignments:', error);
    return NextResponse.json({ error: 'Error al obtener asignaciones' }, { status: 500 });
  }
}

/**
 * POST /api/assignments — Force re-generate a week (coordinator only).
 * Deletes existing assignments and regenerates from scratch.
 */
export async function POST(request) {
  const session = await auth();
  if (!session || session.user.role !== 'COORDINATOR') {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { weekStart } = body;

    if (!weekStart) {
      return NextResponse.json({ error: 'weekStart requerido' }, { status: 400 });
    }

    const monday = startOfWeek(new Date(weekStart), { weekStartsOn: 1 });

    // Delete existing assignments for this week to force regeneration
    const existingWeek = await prisma.week.findUnique({
      where: { startDate: monday },
    });

    if (existingWeek) {
      await prisma.assignment.deleteMany({
        where: { weekId: existingWeek.id },
      });
    }

    const week = await generateWeekAssignments(monday);
    return NextResponse.json(week);
  } catch (error) {
    console.error('Error generating assignments:', error);
    return NextResponse.json({ error: 'Error al generar asignaciones' }, { status: 500 });
  }
}
