// Panel de la dueña: ve y corrige la asistencia de cualquier grupo.
import { withAdmin } from '@/lib/api';
import { getSheet, postSheet } from '@/lib/attendanceApi';

export const dynamic = 'force-dynamic';
export const GET = withAdmin((request) => getSheet(request, null));
export const POST = withAdmin((request) => postSheet(request, null));
