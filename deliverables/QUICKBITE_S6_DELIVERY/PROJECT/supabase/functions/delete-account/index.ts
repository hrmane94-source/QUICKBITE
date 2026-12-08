import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return Response.json(
      { error: 'Method not allowed' },
      { status: 405, headers: CORS_HEADERS }
    );
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const authHeader = req.headers.get('Authorization');

  if (!supabaseUrl || !serviceRoleKey || !anonKey) {
    return Response.json(
      { error: 'Server environment is missing required Supabase configuration.' },
      { status: 500, headers: CORS_HEADERS }
    );
  }

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return Response.json(
      { error: 'Missing Authorization bearer token.' },
      { status: 401, headers: CORS_HEADERS }
    );
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const {
    data: { user },
    error: userError,
  } = await userClient.auth.getUser();

  if (userError || !user) {
    return Response.json(
      { error: 'Invalid or expired authentication session.' },
      { status: 401, headers: CORS_HEADERS }
    );
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Block deletion if active open orders are still in progress
  const { data: activeOrders, error: activeErr } = await adminClient
    .from('orders')
    .select('id, status')
    .eq('student_id', user.id)
    .in('status', ['PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'])
    .limit(1);

  if (activeErr) {
    return Response.json(
      { error: 'Could not verify active order state before deletion.' },
      { status: 500, headers: CORS_HEADERS }
    );
  }

  if (activeOrders && activeOrders.length > 0) {
    return Response.json(
      {
        error:
          'Active orders must be completed or cancelled before deleting your account.',
      },
      { status: 409, headers: CORS_HEADERS }
    );
  }

  // Retain financial/accounting order rows while stripping personal identifying metadata
  const { error: anonymizeOrdersErr } = await adminClient
    .from('orders')
    .update({
      student_id: null,
      customer_display_name: 'Deleted Student',
    })
    .eq('student_id', user.id);

  if (anonymizeOrdersErr) {
    return Response.json(
      { error: 'Failed to anonymize retained order records.' },
      { status: 500, headers: CORS_HEADERS }
    );
  }

  // Record audit event before removing auth user
  await adminClient.from('audit_logs').insert({
    actor_id: user.id,
    actor_role: 'student',
    action: 'ACCOUNT_DELETED',
    entity_type: 'profile',
    entity_id: user.id,
    metadata: {
      retained_historical_orders_anonymized: true,
    },
  });

  // Delete notifications, preferences, push tokens, and profile via cascade on auth.users deletion
  const { error: deleteUserErr } = await adminClient.auth.admin.deleteUser(
    user.id,
    false
  );

  if (deleteUserErr) {
    return Response.json(
      { error: deleteUserErr.message || 'Account deletion failed.' },
      { status: 500, headers: CORS_HEADERS }
    );
  }

  return Response.json(
    {
      ok: true,
      message:
        'Your QuickBite account and personal profile data have been permanently deleted. Historical accounting order rows remain anonymized.',
    },
    { status: 200, headers: CORS_HEADERS }
  );
});
