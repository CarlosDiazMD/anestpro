import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { generateWeekAssignments, getWeekAssignments } from '@/lib/assignments';
import { startOfWeek, startOfMonth, endOfMonth, eachDayOfInterval } from 'date-fns';

export async function GET(request) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const weekStart = searchParams.get('weekStart');
  const endDate = searchParams.get('endDate');

  try {
    // If endDate is provided, fetch a date range (for monthly views)
    if (weekStart && endDate) {
      const start = new Date(weekStart);
      const end = new Date(endDate);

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

    // Week view
    if (weekStart) {
      const week = await getWeekAssignments(weekStart);
      return NextResponse.json(week || { assignments: [] });
    }

    // Default: current week
    const monday = startOfWeek(new Date(), { weekStartsOn: 1 });
    const week = await getWeekAssignments(monday);
    return NextResponse.json(week || { assignments: [] });
  } catch (error) {
    console.error('Error fetching assignments:', error);
    return NextResponse.json({ error: 'Error al obtener asignaciones' }, { status: 500 });
  }
}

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

    const week = await generateWeekAssignments(new Date(weekStart));
    return NextResponse.json(week);
  } catch (error) {
    console.error('Error generating assignments:', error);
    return NextResponse.json({ error: 'Error al generar asignaciones' }, { status: 500 });
  }
}
