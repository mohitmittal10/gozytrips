import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { Database } from '@/types/supabase';
import { BackupService } from '@/services/backup';
import { authorizeCron } from '@/lib/security/cron-auth';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const BACKUP_CONCURRENCY_LIMIT = Number(process.env.BACKUP_CRON_CONCURRENCY || 5);
const BACKUP_CRON_BATCH_SIZE = Number(process.env.BACKUP_CRON_BATCH_SIZE || 100);

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) {
    logger.error('backup_cron.missing_secret');
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!authorizeCron(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json({ error: 'Server misconfigured' }, { status: 500 });
  }

  const supabaseAdmin = createClient<Database>(supabaseUrl, serviceKey);

  try {
    const batchLimit = Number.isFinite(BACKUP_CRON_BATCH_SIZE) && BACKUP_CRON_BATCH_SIZE > 0
      ? Math.min(BACKUP_CRON_BATCH_SIZE, 500)
      : 100;

    const { data: users, error: fetchError } = await supabaseAdmin
      .from('user_profiles')
      .select('id, backup_frequency, last_backup_date, google_refresh_token')
      .neq('backup_frequency', 'none')
      .not('google_refresh_token', 'is', null)
      .order('last_backup_date', { ascending: true, nullsFirst: true })
      .limit(batchLimit);

    if (fetchError) throw fetchError;

    const results = {
      processed: 0,
      successful: 0,
      failed: 0,
      skipped: 0,
      errors: [] as { userId: string; error: string }[],
    };

    const usersToProcess = users || [];
    const concurrencyLimit = Number.isFinite(BACKUP_CONCURRENCY_LIMIT) && BACKUP_CONCURRENCY_LIMIT > 0
      ? BACKUP_CONCURRENCY_LIMIT
      : 5;
    let i = 0;

    const processUser = async (user: (typeof usersToProcess)[number]) => {
      results.processed++;

      if (BackupService.shouldRunBackup(user as any)) {
        try {
          logger.info('backup_cron.user_start', { userId: user.id });
          await BackupService.performBackup(supabaseAdmin, user.id, {
            googleRefreshToken: user.google_refresh_token,
          });
          results.successful++;
        } catch (err: unknown) {
          logger.error('backup_cron.user_failed', { userId: user.id, error: err });
          results.failed++;
          results.errors.push({ userId: user.id, error: 'Backup failed' });
        }
      } else {
        results.skipped++;
      }
    };

    const execWorker = async (): Promise<void> => {
      while (i < usersToProcess.length) {
        const index = i++;
        await processUser(usersToProcess[index]);
      }
    };

    const workers = Array.from({
      length: Math.min(concurrencyLimit, usersToProcess.length),
    }).map(execWorker);
    await Promise.all(workers);

    logger.info('backup_cron.completed', {
      processed: results.processed,
      successful: results.successful,
      failed: results.failed,
      skipped: results.skipped,
    });
    return NextResponse.json(results);
  } catch (error: unknown) {
    logger.error('backup_cron.critical_error', { error });
    return NextResponse.json({ error: 'Backup cron failed' }, { status: 500 });
  }
}
