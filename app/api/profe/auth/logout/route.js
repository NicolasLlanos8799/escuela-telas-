import { query } from '@/lib/db';
import { tokenFromRequest, hashToken, clearCookie } from '@/lib/teacherAuth';
import { handle, ok } from '@/lib/api';

export const POST = handle(async (request) => {
  const token = tokenFromRequest(request);
  if (token) await query('DELETE FROM teacher_sessions WHERE token_hash = $1', [hashToken(token)]);
  const res = ok();
  res.headers.append('Set-Cookie', clearCookie());
  return res;
});
