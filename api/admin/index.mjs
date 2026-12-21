import {
  adminUpdateUser,
  deleteUserAccount,
  getSystemConfig,
  listAllUsers,
  requireAdmin,
  updateSystemConfig,
} from '../_lib/firebaseAdmin.mjs';
import { jsonResponse, optionsResponse } from '../_lib/prompts.mjs';

export function OPTIONS() {
  return optionsResponse();
}

function getResource(request) {
  const url = new URL(request.url);
  return (url.searchParams.get('resource') || 'users').trim().toLowerCase();
}

export async function GET(request) {
  try {
    await requireAdmin(request);
    const resource = getResource(request);
    if (resource === 'config') {
      const config = await getSystemConfig();
      return jsonResponse({ ok: true, config });
    }
    const users = await listAllUsers();
    return jsonResponse({ ok: true, users });
  } catch (err) {
    const status = err && typeof err.status === 'number' ? err.status : 500;
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Admin request failed.' },
      status
    );
  }
}

export async function PUT(request) {
  try {
    await requireAdmin(request);
    const resource = getResource(request);
    const body = await request.json();

    if (resource === 'config') {
      const updated = await updateSystemConfig(body?.config || body);
      return jsonResponse({ ok: true, config: updated });
    }

    const uid = String(body?.uid || '').trim();
    if (!uid) {
      return jsonResponse({ error: 'User uid is required.' }, 400);
    }
    const updated = await adminUpdateUser(uid, body);
    return jsonResponse({ ok: true, user: updated });
  } catch (err) {
    const status = err && typeof err.status === 'number' ? err.status : 500;
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Admin update failed.' },
      status
    );
  }
}

export async function DELETE(request) {
  try {
    await requireAdmin(request);
    const body = await request.json();
    const uid = String(body?.uid || '').trim();
    if (!uid) {
      return jsonResponse({ error: 'User uid is required.' }, 400);
    }
    await deleteUserAccount(uid);
    return jsonResponse({ ok: true, deleted: uid });
  } catch (err) {
    const status = err && typeof err.status === 'number' ? err.status : 500;
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unable to delete user.' },
      status
    );
  }
}
