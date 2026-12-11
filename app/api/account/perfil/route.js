import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { hashPassword, verifyPassword, requireClientId } from '@/lib/clientAuth';

export async function GET(request) {
  const clientId = await requireClientId(request);
  if (!clientId) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });

  try {
    const { rows } = await query(
      `SELECT id, name, email, phone, created_at FROM clients WHERE id = $1`,
      [clientId]
    );
    if (!rows.length) return NextResponse.json({ success: false, error: 'Cliente no encontrado' }, { status: 404 });
    const { id, name, email, phone, created_at } = rows[0];
    return NextResponse.json({ success: true, user: { id, name, email, phone, created_at, clientId: id } });
  } catch (err) {
    console.error('GET /api/account/perfil error:', err);
    return NextResponse.json({ success: false, error: 'Error interno' }, { status: 500 });
  }
}

export async function PATCH(request) {
  const clientId = await requireClientId(request);
  if (!clientId) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });

  let body;
  try { body = await request.json(); } catch { return NextResponse.json({ success: false, error: 'JSON inválido' }, { status: 400 }); }

  const { name, phone, currentPassword, newPassword } = body;

  try {
    if (newPassword) {
      if (newPassword.length < 8) return NextResponse.json({ success: false, error: 'Mínimo 8 caracteres' }, { status: 400 });
      const { rows } = await query('SELECT password_hash FROM clients WHERE id = $1', [clientId]);
      if (!rows.length) return NextResponse.json({ success: false, error: 'Cliente no encontrado' }, { status: 404 });
      const ok = await verifyPassword(currentPassword || '', rows[0].password_hash);
      if (!ok) return NextResponse.json({ success: false, error: 'Contraseña actual incorrecta' }, { status: 400 });
      const newHash = await hashPassword(newPassword);
      await query('UPDATE clients SET password_hash = $1, updated_at = NOW() WHERE id = $2', [newHash, clientId]);
    }

    const updates = [];
    const vals = [];
    if (name !== undefined) {
      if (!name.trim()) return NextResponse.json({ success: false, error: 'El nombre no puede estar vacío' }, { status: 400 });
      updates.push(`name = $${vals.length + 1}`); vals.push(name.trim());
    }
    if (phone !== undefined) { updates.push(`phone = $${vals.length + 1}`); vals.push(phone.trim() || null); }

    if (updates.length) {
      updates.push('updated_at = NOW()');
      vals.push(clientId);
      await query(`UPDATE clients SET ${updates.join(', ')} WHERE id = $${vals.length}`, vals);
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('PATCH /api/account/perfil error:', err);
    return NextResponse.json({ success: false, error: 'Error interno' }, { status: 500 });
  }
}
