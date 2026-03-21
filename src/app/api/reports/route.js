import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import prisma from '@/lib/prisma';

export async function GET(request) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const month = parseInt(searchParams.get('month') || new Date().getMonth() + 1);
  const year = parseInt(searchParams.get('year') || new Date().getFullYear());

  try {
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0, 23, 59, 59);

    // Assignments summary per doctor
    const assignments = await prisma.assignment.findMany({
      where: {
        date: { gte: startDate, lte: endDate },
        status: 'ACTIVE',
      },
      include: {
        user: { select: { id: true, name: true } },
      },
    });

    // Group by doctor
    const doctorStats = {};
    assignments.forEach((a) => {
      if (!doctorStats[a.userId]) {
        doctorStats[a.userId] = {
          name: a.user.name,
          amShifts: 0,
          pmShifts: 0,
          nocheShifts: 0,
          cenizoShifts: 0,
          totalShifts: 0,
          programmingShifts: 0,
          emergencyShifts: 0,
          saturdayShifts: 0,
          sundayHolidayShifts: 0,
        };
      }
      const stats = doctorStats[a.userId];

      // Count by shift type
      if (a.shift === 'AM') stats.amShifts++;
      if (a.shift === 'PM') stats.pmShifts++;
      if (a.shift === 'NOCHE') stats.nocheShifts++;
      if (a.shift === 'CENIZO') stats.cenizoShifts++;

      // Count by category
      if (a.category === 'PROGRAMMING') stats.programmingShifts++;
      if (a.category === 'EMERGENCY') stats.emergencyShifts++;
      if (a.category === 'SATURDAY') stats.saturdayShifts++;
      if (a.category === 'SUNDAY_HOLIDAY') stats.sundayHolidayShifts++;

      stats.totalShifts++;
    });

    // Change requests summary
    const changeRequests = await prisma.changeRequest.findMany({
      where: {
        createdAt: { gte: startDate, lte: endDate },
      },
      include: {
        requester: { select: { name: true } },
        approver: { select: { name: true } },
      },
    });

    const changeSummary = {
      total: changeRequests.length,
      approved: changeRequests.filter((c) => c.status === 'APPROVED').length,
      rejected: changeRequests.filter((c) => c.status === 'REJECTED').length,
      pending: changeRequests.filter((c) => c.status === 'PENDING').length,
      byType: {
        DAY_OFF: changeRequests.filter((c) => c.type === 'DAY_OFF').length,
        SWAP: changeRequests.filter((c) => c.type === 'SWAP').length,
        MANUAL_CHANGE: changeRequests.filter((c) => c.type === 'MANUAL_CHANGE').length,
      },
    };

    return NextResponse.json({
      month,
      year,
      doctorStats: Object.values(doctorStats).sort((a, b) =>
        a.name.localeCompare(b.name)
      ),
      changeSummary,
      changeRequests,
    });
  } catch (error) {
    console.error('Error generating report:', error);
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}
