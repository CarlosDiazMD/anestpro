import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { getHolidayList } from '@/lib/holidays';

/**
 * GET /api/holidays?year=2026
 * Returns Colombian holidays for the given year (fetched from Nager.Date API).
 */
export async function GET(request) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const year = parseInt(searchParams.get('year') || new Date().getFullYear());

  try {
    const holidays = await getHolidayList(year);
    return NextResponse.json(holidays);
  } catch (error) {
    console.error('Error fetching holidays:', error);
    return NextResponse.json({ error: 'Error al obtener festivos' }, { status: 500 });
  }
}
