# Cool Zone Attendance — WordPress plugin 1.0.0

This branch adds `Plugin/` only. The existing site, root application and `main` remain untouched.

## Install
1. Download `cool-zone-attendance-1.0.0.zip`, then WordPress → Plugins → Add New → Upload Plugin → Activate. Use a separate WordPress installation or staging site first.
2. Open **Cool Zone Attendance** in WordPress admin. Enter the existing Supabase project URL and its public anon/publishable key (from Supabase project settings). Do not use a service-role/secret key.
3. Add the exact callback URL shown in that screen to Supabase Authentication → URL Configuration → Redirect URLs. **Add** it; do not replace existing redirects or change the existing Site URL. Existing Google provider configuration stays in Supabase.
4. Open the automatically created **Cool Zone Attendance** page, or place `[cool_zone_attendance]` on another page. Its link opens the full-screen app. Google sign-in runs at top level, not in an iframe.
5. Log in with an email already authorized in `coolzone_users`. Admin/Employee access stays the same. WordPress admin access alone does not grant app Admin access.

## Included
Dashboard, Users/Employees, attendance entry and employee punch interface, attendance sheet/report, leaves, departments, designations, festivals and settings. Existing PDF/Excel exports are bundled from the original app. No external build tools are needed to install the ZIP.

## Data behavior
This is a WordPress-packaged React app using the existing Supabase backend, **not a migration to WordPress database tables**. Activation does not contact or modify Supabase; sample-data seeding is removed. Connecting the same project shares its live data: actions taken after login can update that shared data. To test independently, use a separate Supabase project with the same schema, auth and RLS policies. Deactivation does not delete data or the launcher page. Do not disable RLS to connect this plugin.

## Build
From `Plugin/app-source`: `npm ci --ignore-scripts` then `npm run build`.
From `Plugin`: `python3 build-zip.py`.
The source snapshot comes from main commit dd6dd39b03f40f6db13aa76efc27ddda83c64dd9. Plugin changes use memory routing, a WordPress callback URL, a separate auth-storage key, no data fetching before app authorization, and no automatic sample records.

## Verification limits
Production build, PHP 7.4 syntax and package checks passed. Browser checks passed at 390px and 1280px: login rendering, no pre-authorization backend calls, no horizontal overflow and correct Google callback URL. End-to-end Google authentication and live data writes require installing on the target WordPress site and adding the redirect URL. No production data was accessed or changed during development.
