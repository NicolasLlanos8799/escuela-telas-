import { withTeacher, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';
export const GET = withTeacher(async (request, ctx, teacher) => ok({ teacher }));
