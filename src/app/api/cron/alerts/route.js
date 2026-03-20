import { NextResponse } from 'next/server';
import { getTomorrowAssignments } from '@/lib/assignments';
import { sendAssignmentAlert } from '@/lib/telegram';

export async function GET(request) {
  // Verify cron secret
  const { searchParams } = new URL(request.url);
  const secret = searchParams.get('secret');

  if (secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  try {
    const assignments = await getTomorrowAssignments();

    if (assignments.length === 0) {
      return NextResponse.json({ message: 'No hay asignaciones para mañana', sent: 0 });
    }

    // Group by user
    const byUser = {};
    assignments.forEach((a) => {
      if (!byUser[a.userId]) {
        byUser[a.userId] = {
          user: a.user,
          assignments: [],
        };
      }
      byUser[a.userId].assignments.push(a);
    });

    let sent = 0;

    for (const data of Object.values(byUser)) {
      if (data.user.telegramChatId) {
        const success = await sendAssignmentAlert(
          data.user.telegramChatId,
          data.user.name,
          data.assignments
        );
        if (success) sent++;
      }
    }

    return NextResponse.json({
      message: `Alertas enviadas: ${sent}/${Object.keys(byUser).length}`,
      sent,
      total: Object.keys(byUser).length,
    });
  } catch (error) {
    console.error('Error sending alerts:', error);
    return NextResponse.json({ error: 'Error enviando alertas' }, { status: 500 });
  }
}
