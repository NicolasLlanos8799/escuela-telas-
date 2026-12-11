import { googleConfigured } from '@/lib/google';

export const dynamic = 'force-dynamic';
export const GET = () => Response.json({ success: true, google: googleConfigured() });
