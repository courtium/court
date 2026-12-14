# Date Booking Fix: Relax Profile Completion Validation

## Problem
Female users were getting the error "FunctionsHttpError: Edge Function returned a non-2xx status code" when trying to submit date selections (choosing 2 dates and times). The underlying cause was "A completed profile is required" validation failure in the `process_date_action` SQL function.

## Root Cause
The `process_date_action` function requires users to have `questionnaire_complete = true` to book dates. However, some users who had already accepted invites had `questionnaire_complete = false`, likely because they started but didn't complete/lock their questionnaires.

## Solution
Modified the `process_date_action` function to validate that users have basic profile data (gender and location_state) rather than strictly requiring the `questionnaire_complete` flag.

### Changes Made
- Removed `and questionnaire_complete is true` from the profile queries
- Changed validation from `if v_actor_gender is null` to `if v_actor_gender is null or v_actor_state is null`
- Applied the same relaxation for both actor (female user) and other_user (male user) validations

## Migration Files
The fix is in these migration files:
1. `supabase/migrations/20261214030000_relax_date_booking_profile_requirement.sql`
2. `supabase/migrations/20261214040000_fix_process_date_action_validation.sql`

## How to Apply

### Option 1: Via Supabase CLI (Recommended)
```bash
cd courtium-2
npx supabase db push --remote --yes
```

Note: Due to schema drift in the production database, you may need to handle existing migrations manually. If you get errors about policies already existing, it means those migrations have already been applied to the database but not recorded in the migration history.

### Option 2: Via Supabase Dashboard
1. Go to https://app.supabase.com/project/bfjbjfrchoqmluqubdil/sql/new
2. Copy the SQL from `supabase/migrations/20261214040000_fix_process_date_action_validation.sql`
3. Paste and execute the SQL

### Option 3: Verify Migration Status
```bash
npx supabase migration list --remote
```

This shows which migrations have been applied. If `20261214030000` and `20261214040000` show empty "remote" values, they haven't been applied yet.

## Testing
After applying the migration:
1. Have a female user log in
2. Have them accept a date invite from a male user
3. Have them select dates and times
4. Try to submit - should succeed now

## Fallback
If the migration cannot be applied or needs to be reverted, the original function uses strict `questionnaire_complete = true` validation, which is safer but may block users with incomplete questionnaire flags.
