/**
 * Resolves the post-authentication dashboard path for a user based on their profile role.
 */
export async function getDashboardPathForUser(supabase, userId) {
  if (!userId) return '/seeker';

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', userId)
    .maybeSingle();

  if (error || !profile) {
    return '/seeker';
  }

  return getDashboardPathForRole(profile.role);
}

/**
 * Maps a profile role string to its default dashboard path.
 */
export function getDashboardPathForRole(role) {
  if (role === 'admin') return '/admin/dashboard';
  if (role === 'helper') return '/helper';
  return '/seeker';
}
