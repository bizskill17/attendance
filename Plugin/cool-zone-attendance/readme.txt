=== Cool Zone Attendance ===
Contributors: bizskill
Requires at least: 6.2
Requires PHP: 7.4
Stable tag: 1.0.0
License: GPLv2 or later

WordPress package of the Cool Zone React attendance app. Uses Supabase and Google login, not WordPress users or WordPress data tables.

== Installation ==
Upload this ZIP via WordPress Plugins, activate, then open Cool Zone Attendance in the admin sidebar. Save your Supabase URL and PUBLIC anon/publishable key. Add the exact callback URL shown there to Supabase Authentication Redirect URLs without replacing existing URLs. Visit the automatically created Cool Zone Attendance page. Shortcode: [cool_zone_attendance].

== Data ==
Activation does not contact or modify Supabase. Automatic sample records are disabled. Existing app permissions and Supabase RLS still apply. If connected to the existing project, actions after login update that shared data. Use a separate Supabase project for isolated data testing. Never enter service-role/secret keys. Deactivation preserves data.

== Changelog ==
= 1.0.0 =
Initial isolated WordPress package with existing dashboard, user management, attendance, leave, reports and settings.
