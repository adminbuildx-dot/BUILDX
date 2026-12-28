-- Submitting a guidance request takes the next number from this sequence. Signed-in students may
-- already insert their own requests, but could not use the sequence, so every request failed.
grant usage on sequence public.guidance_requests_number_seq to authenticated;
