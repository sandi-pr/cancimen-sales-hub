import { redirect } from 'next/navigation';
import { isSupabaseConfigured } from './supabase/config';
import { createClient } from './supabase/server';
import { Profile } from './types';

export async function requireAuth(): Promise<{
  userId: string;
  email: string;
  profile: Profile;
}> {
  if (!isSupabaseConfigured()) {
    redirect('/setup');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { data: profileData } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  const profile: Profile = profileData ?? {
    id: user.id,
    email: user.email ?? null,
    full_name:
      (user.user_metadata?.full_name as string | undefined) ??
      user.email?.split('@')[0] ??
      'User',
    role: user.user_metadata?.role === 'admin_sales' ? 'admin_sales' : 'director',
    created_at: new Date().toISOString(),
  };

  return {
    userId: user.id,
    email: user.email ?? '',
    profile,
  };
}
