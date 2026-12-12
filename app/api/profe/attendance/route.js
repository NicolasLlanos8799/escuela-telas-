// GET ?group_id&date → planilla del grupo · POST → guarda la lista (sólo grupos de la profe).
import { withTeacher } from '@/lib/api';
import { getSheet, postSheet } from '@/lib/attendanceApi';

export const dynamic = 'force-dynamic';
export const GET = withTeacher((request, ctx, teacher) => getSheet(request, teacher));
export const POST = withTeacher((request, ctx, teacher) => postSheet(request, teacher));
