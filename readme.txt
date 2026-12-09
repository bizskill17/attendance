# Attendance 2.1.5 — Employee leave requests

Install the ZIP through WordPress Plugins and replace the installed version. It creates seven plugin-owned SQL tables using WordPress's existing database connection. No separate database credentials are needed. Existing external data is not imported and existing site content is not migrated.

Open Attendance in WordPress. The signed-in WordPress administrator can open the app immediately; an administrator profile is created on first access. Attendance, leave, department, designation and holiday tables start empty. Add departments, designations and employees in the app.

Employees sign in using WordPress accounts. Adding an employee links an existing account by email or creates a subscriber account with a random password. Set an optional password in Add User or Edit User (minimum 8 characters). Blank preserves an existing password; new accounts receive a random password if blank. Privileged WordPress accounts require WordPress authorization. No invitation email is sent automatically. Deleting an Attendance profile does not delete the WordPress account.

The Attendance page opens the full-screen app directly, without the theme or an extra Open Attendance link. If this page is selected as the WordPress static homepage, the homepage also opens the app directly. Other pages and Reading settings are unchanged. Existing query-parameter app links remain supported. The plugin uses authenticated same-origin REST requests and WordPress nonces. Employees can read their own records and punch attendance; administration is restricted to Attendance administrators.

Location coordinates remain supported. Automatic street-address lookup is removed, so no location data is sent to an external geocoding service.

Build: `cd app-source && npm ci && npm run build`, then `python3 build-zip.py` from Plugin. The original plugin directory is retained for upgrade compatibility. Deactivation does not erase SQL records.

Validation: production frontend build, PHP syntax parsing and archive checks. A live WordPress/MySQL installation test is still required before operational use.
