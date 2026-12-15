Attendance 2.2.18

HR & Pay opens a full page. Refresh keeps the selected employee, year, month
and section for the signed-in user. On small screens swipe the section bar
to reach more tabs. Administrators can also open payroll settings from Settings.

The WordPress plugin runs the files in assets directly. The old Vite source does not build them.

Upgrade on staging first. Back up the database and current plugin folder. Keep the
same plugin directory and the main file cool-zone-attendance.php. Include both
payroll-api.php and payroll-engine.php alongside it and the complete assets folder.
The plugin adds a prefixed bizskill_attendance_payroll table. Row zero holds policy,
and each employee has one ledger row. No existing attendance data is imported or
replaced. Existing blank leave types are treated as casual leave.

Build an uploadable archive from the Plugin branch using the installed folder name
in place of attendance/ if different.
git archive --format=zip --prefix=attendance/ -o attendance.zip HEAD -- cool-zone-attendance.php payroll-api.php payroll-engine.php readme.txt assets

Before running payroll
- Set company name, address and logo. Review expense categories and access.
- Add a salary revision per employee, effective on the first day of a month.
  Basic + DA and allowances determine gross. The original user salary provides
  an estimate only until a structure exists. A same-month edit keeps its history.
- Check shift times, joining date and weekly offs. Same-day shifts only.
  Attendance takes priority over holidays, weekly offs and approved leave.
  No calendar date earns more than one day. Unrecorded workdays count as absent.
- CL uses existing schedules for approved casual leave. PL is separate, defaults
  to zero credit, and carries forward from the previous approved month. Excess
  PL and CL count as UL. Admin approves on-demand encashment on the dashboard.
- Calendar days and gross with eight hours per day are defaults. Fixed 26
  subtracts 1/26 of gross per unpaid calendar day, floored at zero. The selected
  rate basis applies to OT, fines and leave encashment.
- OT and fines require both policy and individual activation. Review legality
  first. Early OT counts all worked minutes before shift. Default post-shift
  OT deducts grace then uses the slab reached by actual post-shift work.
  Breaks are excluded. The higher of late and early-exit deductions applies
  once, capped at a day. Short and excess minutes do not trigger deductions.
- Statutory rules start disabled. Verify PF and ESIC eligibility, employee
  rates, bases and limits, and enter applicable PT thresholds in ascending
  order. PT uses earned wages and the highest qualifying threshold. These
  settings are for one organisation and one PT schedule, with individual
  eligibility flags. They do not calculate employer contributions or file returns.
- HR can prepare payroll and review attendance exceptions. Admin controls
  optional HR claim processing and payroll visibility. Existing HR access to
  user salary and monthly attendance reporting continues. Only admin approves
  payroll, records payment, sets policy and revises structures.
- Mark advances paid only after disbursal. Selected month starts recovery.
  Record separate expense reimbursements or allocate to payroll once. Payroll
  approval posts recoveries and reserves expenses. Recording payment completes
  reimbursement. The plugin records payments and does not transfer funds.
- Review a draft per employee. Regenerate after input changes. Approve after
  month end in order. First approval closes earlier source periods too. There
  is no reopening workflow. Review the first period carefully. Paid and
  approved slips are available to the employee. PDF files use a rendered image.
- Run php tests/payroll.php for isolated regression checks. On staging verify
  WordPress role mapping, REST nonce handling, database locks, concurrent
  updates, existing reports, PDF and Excel downloads and mobile punching.
  Reconcile a sample period with approved business figures. Test storage
  limits for bills and logos since attachments are stored in the ledger.

Earlier releases

Today Summary: live elapsed, break and working hours; final values after punch out.

2.1.16: IST attendance clock and Indian date/time display.

2.1.17: loading indicators for attendance, server actions, leave submission and report exports.

2.1.18: Leave Records document link column.

2.1.19: Remove redundant admin leave document panel; retain record links.

2.1.20: Visible horizontal and vertical cell borders on application data tables.

2.1.21: Hide Office Location settings panel without changing stored settings.

2.1.22: Daily attendance date range, date column and range exports; compact responsive toolbar.

2.1.23: Compact daily attendance table and hidden record count.

2.1.24: Remove outer daily attendance filter card border and background.

2.1.25: Compact Users table and borderless single-row toolbar.

2.1.30: Mandatory leave reason in employee and admin forms and server validation.

2.1.31: Lavender default and reset theme; existing saved preferences preserved.

2.1.33: Compact leave toolbar with status counts and filters; remove both leave headings.

2.1.35: Time In reason icon when a saved late reason exists; hover or tap to read.

2.1.36: Palette-aware hover/tap remarks for Time In and Break; optional remarks at Break Out, automatic schema upgrade.

2.1.37: Break icon displays only Break Out and Break In times; removes break remarks prompt and display; preserves existing stored remarks.

2.1.38: Render hover/tap tooltips in document body to avoid table clipping; retain break timestamps and Time In remarks.

2.1.44: Reduce employee dashboard top spacing to 24px.
2.1.45: Effective-date employee weekly off history and holiday calculation.

2.1.54: Global Sunday Off setting with effective-date history.

2.1.55: Monthly sheet shows CL opening balance, approved usage and pending CL days; no changes to payable salary calculations.

2.1.56: Show a CL opening balance whose effective date is the first day of the selected month.

2.1.57: Monthly attendance sheet shows the effective monthly CL credit from Settings.

2.1.58: Monthly payable days use CL-covered approved leave and absence, capped by the Settings limit and available balance.

2.1.59: Remove the CL calculation note from the Monthly Attendance Sheet.

2.1.61: Keep Monthly Attendance Sheet columns readable with a wider horizontally scrollable table.

= 2.1.61 =
* Keep monthly sheet headers and values on one line and size the table to its content so columns remain readable while horizontally scrolling.

= 2.1.62 =
* Remove Leave Type from employee requests, admin management, leave calculations, and API validation.

= 2.1.64 =
* Restrict HR attendance to own current-day punches and breaks, hide attendance edit/delete, limit HR leave changes to status, and expose General settings read-only.

= 2.1.64 =
* Removed duplicate HR navigation and added Punch Attendance and Leave buttons.

= 2.1.65 =
* HR Settings now shows Users, Designations and Festivals; General is hidden.

= 2.1.66 =
* HR can punch current-day attendance for non-Admin users; addresses show HR Punch.

= 2.1.67 =
* Removed Google Login Settings panel from the app Settings view.

2.1.68: Lock finalized HR leave decisions; require rejection remarks and display them in leave records.

2.1.69: Repair missing rejection_remarks database column during upgrade.

2.1.70: Hide festival type in add/edit forms; retain existing stored types.

2.1.71: Searchable application dropdowns, preserving disabled states.

2.1.83: Remove arrow from searchable dropdowns.

2.1.83: Fix Excel download and remove Monthly Sheet PDF button.

2.1.83: Direct HTTP attachment download for Excel exports.

2.1.83: Require remarks for late and early punches in Users view.

2.1.83: Show punch-out remarks and label both remarks in daily Excel and PDF exports.

2.1.83: Fix searchable dropdown overlay and viewport positioning.

2.1.83: Right-align and style Add CL Schedule button.

2.1.83: Calculate Pending CL as Opening plus Credit minus Used.

2.1.83: Correct dropdown positioning inside modal dialogs.

2.1.83: Hide status on new leave form and enforce pending status on creation.

2.1.83: Improve date field visibility and right-align calendar icons.

2.1.83: Display user roles as plain colored text.
