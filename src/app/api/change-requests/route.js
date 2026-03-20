import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { notifyCoordinatorChangeRequest, notifyChangeResolution } from '@/lib/telegram';

export async function GET(request) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get('status');

  try {
    const where = {};

    // Doctors only see their own requests
    if (session.user.role !== 'COORDINATOR') {
      where.requesterId = session.user.id;
    }

    if (status) {
      where.status = status;
    }

    const requests = await prisma.changeRequest.findMany({
      where,
      include: {
        requester: { select: { id: true, name: true, email: true } },
        assignment: {
          include: { user: { select: { name: true } } },
        },
        approver: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json(requests);
  } catch (error) {
    console.error('Error fetching change requests:', error);
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}

export async function POST(request) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { assignmentId, type, reason, swapWithUserId } = body;

    if (!assignmentId || !type) {
      return NextResponse.json({ error: 'Datos incompletos' }, { status: 400 });
    }

    // Verify assignment belongs to user (unless coordinator)
    const assignment = await prisma.assignment.findUnique({
      where: { id: assignmentId },
      include: { user: true },
    });

    if (!assignment) {
      return NextResponse.json({ error: 'Asignación no encontrada' }, { status: 404 });
    }

    if (session.user.role !== 'COORDINATOR' && assignment.userId !== session.user.id) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
    }

    const changeRequest = await prisma.changeRequest.create({
      data: {
        requesterId: session.user.id,
        assignmentId,
        type,
        reason: reason || '',
        swapWithUserId: swapWithUserId || null,
      },
      include: {
        requester: { select: { name: true } },
        assignment: true,
      },
    });

    // Log audit
    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: 'CHANGE_REQUEST_CREATED',
        details: `Tipo: ${type}, Asignación: ${assignmentId}`,
      },
    });

    // Notify coordinator via Telegram
    const coordinator = await prisma.user.findFirst({
      where: { role: 'COORDINATOR', active: true },
    });
    if (coordinator?.telegramChatId) {
      await notifyCoordinatorChangeRequest(
        coordinator.telegramChatId,
        changeRequest.requester.name,
        type,
        assignment.date
      );
    }

    return NextResponse.json(changeRequest, { status: 201 });
  } catch (error) {
    console.error('Error creating change request:', error);
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}

export async function PATCH(request) {
  const session = await auth();
  if (!session || session.user.role !== 'COORDINATOR') {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { id, status, coordinatorNotes } = body;

    if (!id || !status) {
      return NextResponse.json({ error: 'ID y status requeridos' }, { status: 400 });
    }

    const changeRequest = await prisma.changeRequest.findUnique({
      where: { id },
      include: {
        assignment: true,
        requester: true,
      },
    });

    if (!changeRequest) {
      return NextResponse.json({ error: 'Solicitud no encontrada' }, { status: 404 });
    }

    // Update change request
    const updated = await prisma.changeRequest.update({
      where: { id },
      data: {
        status,
        coordinatorNotes: coordinatorNotes || null,
        approverId: session.user.id,
        resolvedAt: new Date(),
      },
      include: {
        requester: true,
        assignment: true,
      },
    });

    // If approved, update the assignment
    if (status === 'APPROVED') {
      if (changeRequest.type === 'DAY_OFF') {
        await prisma.assignment.update({
          where: { id: changeRequest.assignmentId },
          data: { status: 'CANCELLED' },
        });
      } else if (changeRequest.type === 'SWAP' && changeRequest.swapWithUserId) {
        // Cancel original
        await prisma.assignment.update({
          where: { id: changeRequest.assignmentId },
          data: { status: 'SWAPPED' },
        });
        // Create new assignment for swap partner
        await prisma.assignment.create({
          data: {
            userId: changeRequest.swapWithUserId,
            weekId: changeRequest.assignment.weekId,
            date: changeRequest.assignment.date,
            shift: changeRequest.assignment.shift,
            status: 'ACTIVE',
          },
        });
      }
    }

    // Log audit
    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: `CHANGE_REQUEST_${status}`,
        details: `Solicitud ${id} - ${coordinatorNotes || ''}`,
      },
    });

    // Notify requester via Telegram
    if (updated.requester?.telegramChatId) {
      await notifyChangeResolution(
        updated.requester.telegramChatId,
        updated.requester.name,
        status === 'APPROVED',
        changeRequest.assignment.date,
        coordinatorNotes
      );
    }

    return NextResponse.json(updated);
  } catch (error) {
    console.error('Error updating change request:', error);
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}
