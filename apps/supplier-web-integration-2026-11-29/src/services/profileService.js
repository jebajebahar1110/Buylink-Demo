import { apiRequest, ApiError } from './apiClient.js';

const path = '/supplier/profile';

export async function readSupplierProfile(options) {
  const result = await apiRequest(path, options);
  if (!result?.user || typeof result.user.full_name !== 'string' || !result?.organization) {
    throw new ApiError('Invalid profile response.');
  }
  return result;
}

export function saveSupplierProfile(body, options) {
  return apiRequest(path, { ...options, method: 'PATCH', body });
}

export async function confirmSupplierProfileUpdate(body, baseline, options) {
  const sameAccount = result => result?.user?.id != null && result?.organization?.id != null &&
    String(result.user.id) === String(baseline.user.id) &&
    String(result.organization.id) === String(baseline.organization.id);
  const matches = result => Object.entries(body).every(([key,value]) => result.user[key] === value);
  try {
    const profile = await saveSupplierProfile(body, options);
    if (sameAccount(profile) && typeof profile.user.full_name === 'string' && matches(profile)) {
      return { profile, confirmed:true };
    }
  } catch (error) {
    if (options.signal?.aborted || [400,401,403].includes(error.status)) throw error;
  }
  if (options.signal?.aborted) throw new ApiError('Profile request cancelled.');
  try {
    const profile = await readSupplierProfile(options);
    if (!sameAccount(profile)) throw new ApiError('Unexpected profile identity.');
    return { profile, confirmed:matches(profile) };
  } catch (error) {
    if ([401,403].includes(error.status)) throw error;
    throw Object.assign(new ApiError('Profile update could not be verified.'), { refreshRequired:true });
  }
}

export function prepareProfilePatch(draft, user) {
  const full_name = draft.full_name.trim();
  const phone = draft.phone.trim() || null;
  if (!full_name || [...full_name].length > 150) return { error: 'invalidName' };
  if (phone && [...phone].length > 20) return { error: 'invalidPhone' };
  const body = {};
  if (full_name !== user.full_name) body.full_name = full_name;
  if (phone !== (user.phone ?? null)) body.phone = phone;
  return { body };
}
