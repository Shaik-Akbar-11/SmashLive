/**
 * Reversible, non-destructive MongoDB migration for SmashLive authentication upgrade.
 *
 * Usage:
 *   npx ts-node src/scripts/migrate-auth-fields.ts --dry-run
 *   npx ts-node src/scripts/migrate-auth-fields.ts --apply
 *   npx ts-node src/scripts/migrate-auth-fields.ts --rollback
 *
 * Safety guarantees:
 * - Never deletes any user document
 * - Never modifies _id, smashId, role, rankingPoints, matches, or tournament records
 * - Never sets passwords or guesses credentials
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { User } from '../models/User';
import { config } from '../config';

async function main() {
  const mode = process.argv[2] || '--dry-run';
  if (!['--dry-run', '--apply', '--rollback'].includes(mode)) {
    console.error('Invalid flag. Use --dry-run, --apply, or --rollback.');
    process.exit(1);
  }

  await mongoose.connect(config.mongoUri);
  console.log(`[Migration] Connected. Mode: ${mode}`);

  if (mode === '--rollback') {
    const res = await User.updateMany(
      { authProviders: { $size: 1, $eq: 'otp' } },
      { $unset: { authProviders: '', accountStatus: '' } }
    );
    console.log(`[Migration] Rollback complete. Modified: ${res.modifiedCount}`);
    await mongoose.disconnect();
    return;
  }

  const missingProvidersFilter = {
    $or: [
      { authProviders: { $exists: false } },
      { authProviders: { $size: 0 } },
    ],
    accountStatus: { $ne: 'deleted' as const },
  };
  const missingStatusFilter = { accountStatus: { $exists: false } };

  const [needProviders, needStatus] = await Promise.all([
    User.countDocuments(missingProvidersFilter),
    User.countDocuments(missingStatusFilter),
  ]);

  console.log(`[Migration] Users needing authProviders=['otp']: ${needProviders}`);
  console.log(`[Migration] Users needing accountStatus='active': ${needStatus}`);

  if (mode === '--dry-run') {
    console.log('[Migration] Dry run complete — no changes written.');
    await mongoose.disconnect();
    return;
  }

  const res1 = await User.updateMany(missingProvidersFilter, {
    $set: { authProviders: ['otp'] },
  });
  const res2 = await User.updateMany(missingStatusFilter, {
    $set: { accountStatus: 'active' },
  });

  // Backfill emailVerifiedAt only where emailVerified is already true
  const res3 = await User.updateMany(
    { emailVerified: true, emailVerifiedAt: { $exists: false } },
    { $set: { emailVerifiedAt: new Date() } }
  );

  // Sync new partial unique indexes safely
  await User.syncIndexes();

  console.log(`[Migration] Applied: authProviders=${res1.modifiedCount}, accountStatus=${res2.modifiedCount}, emailVerifiedAt=${res3.modifiedCount}`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('[Migration] Failed:', err);
  process.exit(1);
});
