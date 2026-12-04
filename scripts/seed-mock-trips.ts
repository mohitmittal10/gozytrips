import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { buildBackupJsonPayload, generateE2EMockDataset } from './mock-data/generate-e2e-mock';

function parseArgs(argv: string[]) {
  const args: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      args[key] = next;
      i++;
    } else {
      args[key] = true;
    }
  }
  return args;
}

function getAdminSupabase(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment (.env).');
  }
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function resolveTargetUser(supabase: SupabaseClient, emailArg?: string, userIdArg?: string) {
  const { data, error } = await supabase.auth.admin.listUsers({ perPage: 200 });
  if (error) throw new Error(`Failed to list auth users: ${error.message}`);

  if (userIdArg) {
    const found = data.users.find((u) => u.id === userIdArg);
    if (!found) throw new Error(`No user found with id: ${userIdArg}`);
    return found;
  }

  if (emailArg) {
    const found = data.users.find((u) => u.email?.toLowerCase() === emailArg.toLowerCase());
    if (!found) throw new Error(`No user found with email: ${emailArg}`);
    return found;
  }

  throw new Error('Specify --email <user@example.com> or --user-id <uuid> (or run with --list-users).');
}

async function upsertTable(
  supabase: SupabaseClient,
  table: string,
  rows: any[],
  onConflict = 'id',
) {
  if (!rows.length) return;
  const chunkSize = 200;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const { error } = await supabase.from(table).upsert(chunk, { onConflict });
    if (error) {
      throw new Error(`Failed upserting into "${table}": ${error.message}`);
    }
  }
}

async function resetMockRows(supabase: SupabaseClient, dataset: ReturnType<typeof generateE2EMockDataset>) {
  const deleteByIds = async (table: string, ids: string[]) => {
    if (!ids.length) return;
    const { error } = await supabase.from(table).delete().in('id', ids);
    if (error) throw new Error(`Failed deleting mock rows from "${table}": ${error.message}`);
  };

  await deleteByIds('client_messages', dataset.client_messages.map((r) => r.id));
  await deleteByIds('client_enquiry_responses', dataset.client_enquiry_responses.map((r) => r.id));
  await deleteByIds('client_enquiry_forms', dataset.client_enquiry_forms.map((r) => r.id));
  await deleteByIds('vendor_enquiries', dataset.vendor_enquiries.map((r) => r.id));
  await deleteByIds('itinerary_status_events', dataset.itinerary_status_events.map((r) => r.id));
  await deleteByIds('trip_expenses', dataset.trip_expenses.map((r) => r.id));
  await deleteByIds('trip_payments', dataset.trip_payments.map((r) => r.id));
  await deleteByIds('trip_line_items', dataset.trip_line_items.map((r) => r.id));
  await deleteByIds('standalone_bookings', dataset.standalone_bookings.map((r) => r.id));
  await deleteByIds('audit_logs', dataset.audit_logs.map((r) => r.id));
  await deleteByIds('itineraries', dataset.itineraries.map((r) => r.id));
  await deleteByIds('clients', dataset.clients.map((r) => r.id));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args['export-json']) {
    const backupPayload = buildBackupJsonPayload();
    const outPath = typeof args['export-json'] === 'string'
      ? path.resolve(process.cwd(), args['export-json'])
      : path.resolve(process.cwd(), 'WanderLabs_Mock_Backup.json');
    fs.writeFileSync(outPath, JSON.stringify(backupPayload, null, 2), 'utf8');

    const fullSnapshot = generateE2EMockDataset({
      userId: '00000000-0000-4000-a000-000000000000',
      includeShareTokens: true,
    });
    const fullPath = path.resolve(process.cwd(), 'data', 'mock-trips-e2e.json');
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, JSON.stringify(fullSnapshot, null, 2), 'utf8');

    console.log(`Exported Backup JSON -> ${outPath}`);
    console.log(`Exported Full E2E Snapshot -> ${fullPath}`);
    console.log('Summary:', fullSnapshot.summary);
    if (!args.email && !args['user-id'] && !args['list-users']) return;
  }

  const supabase = getAdminSupabase();

  if (args['list-users']) {
    const { data, error } = await supabase.auth.admin.listUsers({ perPage: 200 });
    if (error) throw new Error(error.message);
    console.log(`Found ${data.users.length} users:`);
    data.users.forEach((u) => console.log(`  - ${u.email ?? '(no email)'}  [${u.id}]`));
    return;
  }

  const user = await resolveTargetUser(
    supabase,
    typeof args.email === 'string' ? args.email : undefined,
    typeof args['user-id'] === 'string' ? args['user-id'] : undefined,
  );

  const dataset = generateE2EMockDataset({ userId: user.id, includeShareTokens: true });

  if (args.reset) {
    console.log(`Resetting previous mock records for ${user.email} (${user.id})...`);
    await resetMockRows(supabase, dataset);
  }

  console.log(`Seeding end-to-end mock data for ${user.email} (${user.id})...`);

  await upsertTable(supabase, 'clients', dataset.clients);
  await upsertTable(supabase, 'itineraries', dataset.itineraries);
  await upsertTable(supabase, 'trip_line_items', dataset.trip_line_items);
  await upsertTable(supabase, 'trip_payments', dataset.trip_payments);
  await upsertTable(supabase, 'trip_expenses', dataset.trip_expenses);
  await upsertTable(supabase, 'itinerary_status_events', dataset.itinerary_status_events);
  await upsertTable(supabase, 'standalone_bookings', dataset.standalone_bookings);
  await upsertTable(supabase, 'vendor_enquiries', dataset.vendor_enquiries);
  await upsertTable(supabase, 'client_enquiry_forms', dataset.client_enquiry_forms);
  await upsertTable(supabase, 'client_enquiry_responses', dataset.client_enquiry_responses);
  await upsertTable(supabase, 'client_messages', dataset.client_messages);
  await upsertTable(supabase, 'audit_logs', dataset.audit_logs);

  const { data: existingSettings } = await supabase
    .from('agency_settings')
    .select('id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!existingSettings || args['overwrite-settings']) {
    await upsertTable(supabase, 'agency_settings', [dataset.agency_settings], 'user_id');
  }

  console.log('Seed complete! Summary:', dataset.summary);
  console.log('\nQuick test URLs (relative to your app origin):');
  dataset.itineraries
    .filter((i) => i.share_enabled && i.share_token)
    .slice(0, 3)
    .forEach((i) => console.log(`  - Trip Invoice (${i.status}): /invoice/${i.share_token}  [${i.title}]`));
  dataset.standalone_bookings
    .filter((b) => b.share_enabled && b.share_token)
    .slice(0, 2)
    .forEach((b) => console.log(`  - Booking Invoice (${b.service_type}): /invoice/booking/${b.share_token}`));
  dataset.client_enquiry_forms
    .filter((f) => f.status === 'active')
    .forEach((f) => console.log(`  - Client Portal Form: /client-portal/${f.share_token}  [${f.title}]`));
}

main().catch((err) => {
  console.error('Seed error:', err.message || err);
  process.exit(1);
});
