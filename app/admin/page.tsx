import AdminPanel from '@/components/admin/AdminPanel';

// Auth is enforced by proxy.ts (Next.js 16's renamed middleware convention)
// for everything under /admin — by the time this renders, the session
// cookie has already been verified.
export default function AdminPage() {
  return <AdminPanel />;
}
