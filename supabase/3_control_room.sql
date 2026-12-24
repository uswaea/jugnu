-- Let a login into the control room. Without this, a login works but sees nothing.
-- 1. In Supabase, open Authentication > Users > Add user, and make the login.
-- 2. Put its email below and press Run. You should see the email in the result.
-- 3. If that person was already logged in, they log out and in again.
-- Also turn off Authentication > Sign In / Providers > "Allow new users to sign up".
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"control_room": true}'::jsonb
where email in ('ayesha@example.com')
returning email;
