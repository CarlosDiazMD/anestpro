import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import prisma from '@/lib/prisma';

export async function GET(request) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const userId = searchParams.get('userId');

  try {
    const targetId = session.user.role === 'COORDINATOR' && userId ? userId : session.user.id;

    const availability = await prisma.availability.findMany({
      where: { userId: targetId },
      orderBy: { dayOfWeek: 'asc' },
    });

    return NextResponse.json(availability);
  } catch (error) {
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}

export async function PUT(request) {
  const session = await auth();
  if (!session || session.user.role !== 'COORDINATOR') {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { userId, availability } = body;

    if (!userId || !availability) {
      return NextResponse.json({ error: 'Datos incompletos' }, { status: 400 });
    }

    // Upsert all availability entries
    const results = [];
    for (const item of availability) {
      const result = await prisma.availability.upsert({
        where: {
          userId_dayOfWeek: {
            userId,
            dayOfWeek: item.dayOfWeek,
          },
        },
        update: { shift: item.shift },
        create: {
          userId,
          dayOfWeek: item.dayOfWeek,
          shift: item.shift,
        },
      });
      results.push(result);
    }

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: 'AVAILABILITY_UPDATED',
        details: `Doctor ID: ${userId}`,
      },
    });

    return NextResponse.json(results);
  } catch (error) {
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}
