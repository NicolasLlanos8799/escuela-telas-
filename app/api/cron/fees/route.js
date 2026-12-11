// GET → tarea diaria de cuotas (ver lib/feeJobs.js). La dispara Vercel Cron
// (vercel.json) con `Authorization: Bearer $CRON_SECRET`.
import { runDailyFeeJob } from '@/lib/feeJobs';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request) {
  if (!process.env.CRON_SECRET || request.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ success: false, error: 'No autorizado' }, { status: 401 });
  }
  try {
    const stats = await runDailyFeeJob();
    return Response.json({ success: true, ...stats });
  } catch (err) {
    console.error('[cron/fees] error:', err);
    return Response.json({ success: false, error: 'Error interno' }, { status: 500 });
  }
}
