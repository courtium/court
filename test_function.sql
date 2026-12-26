-- Test the function with sample data
SELECT * FROM public.process_date_action_with_times(
  'create',
  '8def8c61-aadb-4b22-9221-b56c0ba48fb8',  -- example UUID
  '52e1db4c-b93f-4a51-9e95-0e34b0c58bb8',  -- example UUID  
  NULL,
  ARRAY['2026-12-15'::date, '2026-12-20'::date],
  'c360fef0-9d53-494f-8abf-8f098c3e4855',  -- venue ID
  NULL,
  ARRAY['14:30'::time, '16:00'::time]
);
