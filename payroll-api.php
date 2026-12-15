<?php
defined("ABSPATH") || exit();
require_once __DIR__ . "/payroll-engine.php";

trait BSA_Payroll_API
{
    private static $payLock;
    private static function book($uid)
    {
        global $wpdb;
        $json = $wpdb->get_var(
            $wpdb->prepare(
                "SELECT ledger FROM " .
                    self::table("payroll") .
                    " WHERE user_id=%d",
                $uid,
            ),
        );
        if ($wpdb->last_error) {
            throw new RuntimeException("Payroll storage unavailable.");
        }
        return $json === null
            ? []
            : json_decode($json, true, 512, JSON_THROW_ON_ERROR);
    }
    private static function storeBook($uid, $book)
    {
        global $wpdb;
        $json = json_encode($book, JSON_THROW_ON_ERROR);
        if (
            false ===
            $wpdb->replace(self::table("payroll"), [
                "user_id" => $uid,
                "ledger" => $json,
            ])
        ) {
            throw new RuntimeException("Save failed.");
        }
    }
    private static function closedThrough($book)
    {
        $last = "";
        foreach ($book["runs"] ?? [] as $m => $r) {
            if (in_array($r["status"], ["Approved", "Paid"])) {
                $last = max($last, $m);
            }
        }
        return $last;
    }
    // Serialize approvals with existing REST writes so a stale draft cannot race an edit.
    public static function payroll_guard($response, $handler, $request)
    {
        global $wpdb;
        $route = $request->get_route();
        if (
            $response !== null ||
            strpos($route, "/" . self::API_NAMESPACE . "/") !== 0 ||
            in_array($request->get_method(), ["GET", "OPTIONS", "HEAD"])
        ) {
            return $response;
        }
        $part = explode("/", trim($route, "/"))[2] ?? "";
        if (
            !in_array($part, [
                "records",
                "punch",
                "break-correction",
                "leave-requests",
                "payroll",
            ])
        ) {
            return $response;
        }
        if (!is_user_logged_in()) {
            return new WP_Error("login", "Sign in first.", ["status" => 401]);
        }
        $key = "bsa_pay_" . md5($wpdb->prefix);
        if (
            (int) $wpdb->get_var(
                $wpdb->prepare("SELECT GET_LOCK(%s,10)", $key),
            ) !== 1
        ) {
            return self::punch_error("Busy. Retry shortly.");
        }
        self::$payLock = $key;
        try {
            if ($part === "payroll") {
                return $response;
            }
            $resource = $part === "records" ? $request["table"] ?? "" : "";
            $input = $request->get_json_params() ?: [];
            if (
                $part === "records" &&
                !in_array($resource, [
                    "attendance",
                    "leaves",
                    "users",
                    "festivals",
                ])
            ) {
                return $response;
            }
            $old = [];
            if ($part === "records" && !empty($request["id"])) {
                $old =
                    $wpdb->get_row(
                        $wpdb->prepare(
                            "SELECT * FROM " .
                                self::table($resource) .
                                " WHERE id=%d",
                            $request["id"],
                        ),
                        ARRAY_A,
                    ) ?:
                    [];
            }
            if ($wpdb->last_error) {
                throw new RuntimeException();
            }
            if ($resource === "users") {
                if (
                    $old &&
                    $request->get_method() === "DELETE" &&
                    self::book($old["id"])
                ) {
                    return self::punch_error(
                        "Deactivate employees with payroll history.",
                    );
                }
                return $response;
            }
            if (
                $resource === "leaves" &&
                isset($input["startDate"]) &&
                isset($input["endDate"]) &&
                $input["endDate"] < $input["startDate"]
            ) {
                return self::punch_error("Invalid leave period.");
            }
            $checks = [];
            if ($old) {
                $checks[] = [
                    $old["user_id"] ?? 0,
                    $old["date"] ?? ($old["start_date"] ?? ""),
                ];
            }
            if ($part === "punch" || $part === "leave-requests") {
                $me = self::current_app_user();
                if (is_wp_error($me)) {
                    return $me;
                }
                $checks[] = [
                    $part === "punch"
                        ? $request["target_user_id"] ?? $me["id"]
                        : $me["id"],
                    $part === "punch"
                        ? self::ist_now()->format("Y-m-d")
                        : $input["startDate"] ?? "",
                ];
            } elseif ($part === "break-correction") {
                $b = $wpdb->get_row(
                    $wpdb->prepare(
                        "SELECT * FROM " .
                            self::table("breaks") .
                            " WHERE id=%d",
                        $request["id"],
                    ),
                    ARRAY_A,
                );
                if ($b) {
                    $checks[] = [$b["user_id"], $b["break_out"]];
                }
            } elseif ($request->get_method() !== "DELETE") {
                $checks[] = [
                    $input["user_id"] ?? ($old["user_id"] ?? 0),
                    $input["date"] ??
                    ($input["startDate"] ??
                        ($old["date"] ?? ($old["start_date"] ?? ""))),
                ];
            }
            foreach ($checks as [$id, $date]) {
                $last =
                    $resource === "festivals"
                        ? ""
                        : self::closedThrough(self::book((int) $id));
                if ($resource === "festivals") {
                    foreach (
                        $wpdb->get_col(
                            "SELECT ledger FROM " . self::table("payroll"),
                        )
                        as $json
                    ) {
                        $last = max(
                            $last,
                            self::closedThrough(json_decode($json, true)),
                        );
                    };
                }
                if (
                    !preg_match(
                        '/^(\d{4})-(\d{2})-(\d{2})(?: |$)/',
                        $date,
                        $match,
                    ) ||
                    !checkdate($match[2], $match[3], $match[1])
                ) {
                    return self::punch_error("Invalid record date.");
                }
                if ($last && substr($date, 0, 7) <= $last) {
                    return self::punch_error("Payroll closed through " . $last);
                }
            }
            return $response;
        } catch (Throwable $e) {
            return self::punch_error("Unable to verify payroll locks.");
        }
    }
    public static function payroll_unlock($response, $handler, $request)
    {
        global $wpdb;
        if (self::$payLock) {
            $wpdb->get_var(
                $wpdb->prepare("SELECT RELEASE_LOCK(%s)", self::$payLock),
            );
            self::$payLock = null;
        }
        return $response;
    }
    private static function payImage($value, $pdf = false)
    {
        if (!$value) {
            return "";
        }
        BSA_Payroll::check(
            is_string($value) &&
                strlen($value) < 2800000 &&
                preg_match(
                    '#^data:(image/(?:png|jpeg)|application/pdf);base64,([a-zA-Z0-9+/=]+)$#D',
                    $value,
                    $m,
                ),
            "Use a JPG, PNG or permitted PDF under 2 MB.",
        );
        $raw = base64_decode($m[2], true);
        BSA_Payroll::check(
            $raw &&
                strlen($raw) <= 2097152 &&
                ($m[1] === "application/pdf"
                    ? $pdf && substr($raw, 0, 5) === "%PDF-"
                    : (@getimagesizefromstring($raw)["mime"] ?? "") === $m[1]),
            "Invalid file.",
        );
        return $value;
    }
    private static function payPolicy($input)
    {
        $p = BSA_Payroll::POLICY;
        foreach ($p as $k => $default) {
            $v = $input[$k] ?? $default;
            if (is_bool($default)) {
                $p[$k] = $v === true;
            } elseif (is_string($default)) {
                $p[$k] =
                    $k === "logo"
                        ? self::payImage($v)
                        : sanitize_text_field($v);
            } else {
                BSA_Payroll::check(
                    is_numeric($v) && $v >= 0 && $v <= 100000000,
                    "Check " . $k,
                );
                $p[$k] = (float) $v;
            }
        }
        foreach (["basis", "pfBase", "esicBase"] as $key) {
            BSA_Payroll::check(in_array($p[$key], ["Basic", "Gross"], true));
        }
        BSA_Payroll::check(
            in_array($p["divisor"], ["26", "Calendar"], true) &&
                $p["hours"] > 0 &&
                $p["hours"] <= 24 &&
                $p["grace"] <= $p["first"] &&
                $p["first"] <= $p["second"] &&
                $p["lateDays"] <= 1 &&
                $p["pfRate"] <= 100 &&
                $p["esicRate"] <= 100 &&
                $p["credit"] <= 31 &&
                floor($p["credit"]) == $p["credit"],
            "Check hours, credit, thresholds and rates.",
        );
        $last = -1;
        if ($p["ptSlabs"] !== "") {
            foreach (explode(",", $p["ptSlabs"]) as $s) {
                BSA_Payroll::check(
                    preg_match('/^(\d+)=(\d+(?:\.\d{1,2})?)$/D', $s, $m) &&
                        $m[1] > $last,
                    "PT requires ascending thresholds, e.g. 0=0,15000=200",
                );
                $last = $m[1];
            };
        }
        return $p;
    }
    private static function payCalculate($uid, $month, $p, $book, $asOf = null)
    {
        global $wpdb;
        $read = function ($sql, ...$params) use ($wpdb) {
            $rows = $wpdb->get_results(
                $wpdb->prepare($sql, ...$params),
                ARRAY_A,
            );
            if ($wpdb->last_error) {
                throw new RuntimeException("Read failed");
            }
            return $rows;
        };
        $u =
            $read(
                "SELECT u.*,d.name AS designation FROM " .
                    self::table("users") .
                    " u LEFT JOIN " .
                    self::table("designations") .
                    " d ON u.designation_id=d.id WHERE u.id=%d",
                $uid,
            )[0] ?? null;
        BSA_Payroll::check($u, "Unknown employee.");
        $from = $month . "-01";
        $to = gmdate("Y-m-t", strtotime($from . " UTC"));
        $a = array_column(
            $read(
                "SELECT * FROM " .
                    self::table("attendance") .
                    " WHERE user_id=%d AND date BETWEEN %s AND %s",
                $uid,
                $from,
                $to,
            ),
            null,
            "date",
        );
        foreach (
            $read(
                "SELECT * FROM " .
                    self::table("breaks") .
                    " WHERE user_id=%d AND break_out BETWEEN %s AND %s ORDER BY break_out,id",
                $uid,
                $from,
                $to . " 23:59:59",
            )
            as $b
        ) {
            $d = substr($b["break_out"], 0, 10);
            if (isset($a[$d]) && $a[$d]["id"] == $b["attendance_id"]) {
                $a[$d]["breaks"][] = $b;
            }
        }
        $holidays = array_column(
            $read(
                "SELECT date FROM " .
                    self::table("festivals") .
                    " WHERE date BETWEEN %s AND %s",
                $from,
                $to,
            ),
            "date",
        );
        $leaves = $read(
            "SELECT start_date,end_date,type FROM " .
                self::table("leaves") .
                " WHERE user_id=%d AND status='approved' AND start_date<=%s AND end_date>=%s",
            $uid,
            $to,
            $from,
        );
        $policy = $wpdb->get_var(
            "SELECT setting_value FROM " .
                self::table("settings") .
                " WHERE setting_key='cl_policy'",
        );
        $u["clPolicy"] = json_decode($policy ?? "{}", true)["history"] ?? [];
        $history = json_decode($u["cl_history"] ?? "[]", true) ?: [];
        if ($history) {
            $first = $history[0]["date"];
            $u["priorLeaves"] = $read(
                "SELECT start_date,end_date,type FROM " .
                    self::table("leaves") .
                    " WHERE user_id=%d AND status='approved' AND start_date<%s AND end_date>=%s",
                $uid,
                $from,
                $first,
            );
            $u["priorHolidays"] = array_column(
                $read(
                    "SELECT date FROM " .
                        self::table("festivals") .
                        " WHERE date BETWEEN %s AND %s",
                    $first,
                    $from,
                ),
                "date",
            );
        }
        return BSA_Payroll::calculate(
            $month,
            $u,
            $p,
            $book,
            $a,
            $holidays,
            $leaves,
            $asOf,
        );
    }
    public static function payroll_sheet($request)
    {
        global $wpdb;
        $u = self::current_app_user();
        $ok = self::require_admin($u);
        if (is_wp_error($ok)) {
            return $ok;
        }
        $month = $request["month"];
        if (!preg_match('/^20\d\d-(0[1-9]|1[0-2])$/D', $month)) {
            return self::punch_error("Invalid month.");
        }
        $rows = [];
        $today = self::ist_now()->format("Y-m-d");
        try {
            $p = self::book(0) + BSA_Payroll::POLICY;
            foreach (
                $wpdb->get_col("SELECT id FROM " . self::table("users"))
                as $id
            ) {
                $b = self::book($id);
                $r = $b["runs"][$month] ?? [];
                if (!in_array($r["status"] ?? "", ["Approved", "Paid"])) {
                    $r = self::payCalculate($id, $month, $p, $b, $today);
                }
                $rows[$id] = $r["sheet"] + [
                    "dates" => $r["dates"],
                    "detail" => $r["detail"],
                    "net" => $u["userType"] !== "HR" || $p["hrFinance"] ? $r["net"] : null,
                    "finalized" => in_array($r["status"] ?? "", ["Approved", "Paid"], true),
                    "asOf" => $today,
                ];
            }
            return rest_ensure_response($rows);
        } catch (Throwable $e) {
            return self::punch_error("Monthly payroll unavailable.");
        }
    }
    public static function payroll($request)
    {
        global $wpdb;
        $me = self::current_app_user();
        if (is_wp_error($me)) {
            return $me;
        }
        try {
            $x = $request->get_json_params() ?: [];
            $action = $x["action"] ?? "view";
            $today = self::ist_now()->format("Y-m-d");
            $month = $x["month"] ?? substr($today, 0, 7);
            BSA_Payroll::check(
                preg_match('/^20\d\d-(0[1-9]|1[0-2])$/D', $month),
                "Select a valid month.",
            );
            $admin = $me["userType"] !== "HR" && self::is_app_admin($me);
            $staff = $admin || $me["userType"] === "HR";
            $actor = (int) $me["id"];
            $uid = (int) ($x["uid"] ?? $actor);
            $own = $uid === $actor;
            $policy = self::book(0) + BSA_Payroll::POLICY;
            $finance = $admin || ($staff && $policy["hrFinance"]);
            $claims = $admin || ($staff && $policy["hrClaims"]);
            $allow = function ($ok) {
                if (!$ok) {
                    throw new UnexpectedValueException();
                }
            };
            $allow($uid > 0 && ($staff || $own));
            BSA_Payroll::check(
                $wpdb->get_var(
                    $wpdb->prepare(
                        "SELECT id FROM " .
                            self::table("users") .
                            " WHERE id=%d",
                        $uid,
                    ),
                ),
                "Unknown employee.",
            );
            $b = self::book($uid);
            $last = self::closedThrough($b);
            $run = $b["runs"][$month] ?? [];
            $open = $month > $last;
            $amount = function ($key) use ($x) {
                $v = $x[$key] ?? null;
                BSA_Payroll::check(
                    is_numeric($v) &&
                        $v >= 0 &&
                        $v <= 999999999 &&
                        round($v, 2) == $v,
                    "Check " . $key,
                );
                return round($v, 2);
            };
            $text = fn($key) => sanitize_text_field($x[$key] ?? "");
            $remarks = $text("remarks");
            $audit = [
                "by" => $actor,
                "at" => self::ist_now()->format("c"),
                "remarks" => $remarks,
            ];
            $id = $text("id");
            $calc = fn() => self::payCalculate($uid, $month, $policy, $b);
            switch ($action) {
                case "view":
                    break;
                case "policy":
                    $allow($admin);
                    $policy = self::payPolicy($x["policy"]);
                    self::storeBook(0, $policy);
                    break;
                case "revision":
                    $allow($admin && $open);
                    $dob = $text("dob");
                    BSA_Payroll::check(
                        !$dob ||
                            (strtotime($dob . " UTC") &&
                                gmdate("Y-m-d", strtotime($dob . " UTC")) ===
                                    $dob &&
                                $dob <= $today),
                        "Invalid birthday.",
                    );
                    $b["dob"] = $dob;
                    $r = [
                        "basic" => $amount("basic"),
                        "allowances" => $amount("allowances"),
                        "credit" =>
                            ($x["credit"] ?? "") === ""
                                ? null
                                : $amount("credit"),
                    ];
                    BSA_Payroll::check(
                        $r["credit"] === null ||
                            ($r["credit"] <= 31 &&
                                floor($r["credit"]) == $r["credit"]),
                        "Use whole leave days.",
                    );
                    foreach (["ot", "fines", "pf", "esic", "pt"] as $k) {
                        $r[$k] = ($x[$k] ?? false) === true;
                    }
                    $b["revisions"][$month] = $r;
                    $b["history"][] = $audit + [
                        "month" => $month,
                        "structure" => $r,
                    ];
                    break;
                case "apply":
                    $allow($own || $claims);
                    $kind = $text("kind");
                    $reason = $text("reason");
                    $value = $amount("amount");
                    BSA_Payroll::check(
                        $reason !== "" &&
                            $value > 0 &&
                            in_array($kind, ["Advance", "Expense"]),
                        "Enter a positive amount and reason.",
                    );
                    $c = [
                        "kind" => $kind,
                        "reason" => $reason,
                        "amount" => $value,
                        "date" => $today,
                        "status" => "Pending",
                        "application" => $audit,
                    ];
                    if ($kind === "Expense") {
                        $date = $text("date");
                        $cat = $text("category");
                        BSA_Payroll::check(
                            $date <= $today &&
                                gmdate("Y-m-d", strtotime($date . " UTC")) ===
                                    $date &&
                                in_array(
                                    $cat,
                                    array_map(
                                        "trim",
                                        explode(",", $policy["categories"]),
                                    ),
                                    true,
                                ) &&
                                $cat !== "",
                            "Check expense date and category.",
                        );
                        $c["date"] = $date;
                        $c["category"] = $cat;
                        $c["bill"] = self::payImage($x["bill"] ?? "", true);
                    }
                    $b["claims"][wp_generate_uuid4()] = $c;
                    break;
                case "claim":
                    $allow($claims);
                    BSA_Payroll::check(isset($b["claims"][$id]));
                    $c = &$b["claims"][$id];
                    $next = $text("next");
                    $advance = $c["kind"] === "Advance";
                    $allowed = [
                        "Pending" => ["Approved", "Rejected"],
                        "Approved" => $advance
                            ? ["Paid"]
                            : ["Payroll", "Reimbursed"],
                    ];
                    BSA_Payroll::check(
                        in_array($next, $allowed[$c["status"]] ?? [], true),
                        "Claim already processed.",
                    );
                    if (in_array($next, ["Paid", "Payroll"])) {
                        BSA_Payroll::check(
                            $open && $month >= substr($today, 0, 7),
                            "Choose an open current or future month.",
                        );
                        $c["from"] = $month;
                        if ($advance) {
                            $c["balance"] = $c["amount"];
                            $c["instalment"] = $amount("instalment");
                            BSA_Payroll::check(
                                $c["instalment"] > 0 &&
                                    $c["instalment"] <= $c["amount"],
                                "Invalid instalment.",
                            );
                        }
                    }
                    $c["status"] = $next;
                    $c["events"][$next] = $audit;
                    unset($c);
                    break;
                case "cash":
                    $allow($admin && $open);
                    $days = $amount("days");
                    $sheet = $calc()["sheet"];
                    BSA_Payroll::check(
                        floor($days) == $days &&
                            $days <= $sheet["remaining"] + $sheet["cash"],
                        "Check remaining leave.",
                    );
                    $b["cash"][$month] = $audit + ["days" => $days];
                    break;
                case "decision":
                    $allow($staff && $open);
                    $item = $calc()["items"][$id] ?? null;
                    $status = $text("next");
                    BSA_Payroll::check(
                        $item &&
                            $item["token"] === ($x["token"] ?? "") &&
                            $remarks !== "" &&
                            in_array($status, [
                                "Approved",
                                $item["kind"] === "Fine"
                                    ? "Waived"
                                    : "Rejected",
                            ]),
                        "Refresh figures and enter remarks.",
                    );
                    $b["decisions"][$id] = $audit + [
                        "token" => $item["token"],
                        "status" => $status,
                    ];
                    break;
                case "discard":
                    $allow(
                        $admin &&
                            $open &&
                            in_array(
                                $run["status"] ?? "",
                                ["Draft", "Pending"],
                                true,
                            ),
                    );
                    unset($b["runs"][$month]);
                    break;
                case "draft":
                    $allow($staff && $open);
                    BSA_Payroll::check(
                        $month <= substr($today, 0, 7),
                        "Choose a current or completed payroll month.",
                    );
                    $data = $calc();
                    BSA_Payroll::check(
                        !$data["issues"],
                        implode(", ", $data["issues"]),
                    );
                    $b["runs"][$month] = $data + [
                        "status" => "Draft",
                        "draft" => $audit,
                    ];
                    break;
                case "submit":
                case "approve":
                    $allow($open && ($action === "approve" ? $admin : $staff));
                    BSA_Payroll::check(
                        ($run["status"] ?? "") ===
                            ($action === "approve" ? "Pending" : "Draft"),
                        "Check payroll status.",
                    );
                    $fresh = $calc();
                    BSA_Payroll::check(
                        json_encode($fresh) ===
                            json_encode(array_intersect_key($run, $fresh)),
                        "Inputs changed. Generate a fresh draft.",
                    );
                    if ($action === "approve") {
                        BSA_Payroll::check(
                            $month < substr($today, 0, 7),
                            "Approve after month end.",
                        );
                        BSA_Payroll::check(
                            !$last ||
                                gmdate(
                                    "Y-m",
                                    strtotime($last . "-01 UTC +1 month"),
                                ) === $month,
                            "Approve months in order.",
                        );
                        foreach ($b["runs"] as $m => $row) {
                            BSA_Payroll::check(
                                $m >= $month ||
                                    in_array($row["status"], [
                                        "Approved",
                                        "Paid",
                                    ]),
                                "Review earlier drafts first.",
                            );
                        }
                        foreach ($run["items"] as $row) {
                            BSA_Payroll::check(
                                $row["status"] !== "Pending",
                                "Resolve outstanding OT and fines.",
                            );
                        }
                        foreach ($run["recoveries"] as $key => $value) {
                            $c = &$b["claims"][$key];
                            $c["balance"] = round($c["balance"] - $value, 2);
                            $c["recovered"][$month] = $value;
                            if (!$c["balance"]) {
                                $c["status"] = "Recovered";
                            }
                            unset($c);
                        }
                        foreach ($run["expenses"] as $key => $value) {
                            $b["claims"][$key]["status"] = "Allocated";
                            $b["claims"][$key]["month"] = $month;
                        }
                    }
                    $b["runs"][$month]["status"] =
                        $action === "approve" ? "Approved" : "Pending";
                    $b["runs"][$month][$action] = $audit;
                    break;
                case "pay":
                    $allow($admin);
                    $date = $text("date");
                    BSA_Payroll::check(
                        ($run["status"] ?? "") === "Approved" &&
                            $remarks !== "" &&
                            $date <= $today &&
                            $date >= substr($run["approve"]["at"], 0, 10) &&
                            gmdate("Y-m-d", strtotime($date . " UTC")) ===
                                $date,
                        "Check payment date, approval and reference.",
                    );
                    foreach ($run["expenses"] as $key => $value) {
                        $b["claims"][$key]["status"] = "Reimbursed";
                    }
                    $b["runs"][$month]["status"] = "Paid";
                    $b["runs"][$month]["payment"] = $audit + ["date" => $date];
                    break;
                default:
                    throw new DomainException("Unknown action.");
            }
            if (!in_array($action, ["policy", "view"])) {
                self::storeBook($uid, $b);
            }
            $run = $b["runs"][$month] ?? [];
            $locked = in_array($run["status"] ?? "", ["Approved", "Paid"]);
            $data = $locked
                ? $run
                : self::payCalculate($uid, $month, $policy, $b);
            $users = $staff
                ? $wpdb->get_results(
                    "SELECT id,name FROM " .
                        self::table("users") .
                        " ORDER BY name",
                    ARRAY_A,
                )
                : [["id" => $actor, "name" => $me["name"]]];
            $birthdays = [];
            if ($staff) {
                foreach ($users as $person) {
                    $dob = self::book($person["id"])["dob"] ?? "";
                    if ($dob) {
                        for ($i = 0; $i <= 7; $i++) {
                            if (
                                substr($dob, 5) ===
                                self::ist_now()
                                    ->modify("+$i days")
                                    ->format("m-d")
                            ) {
                                $birthdays[] =
                                    $person["name"] .
                                    " · " .
                                    ($i ? "in $i days" : "today");
                            }
                        };
                    }
                };
            }
            $slips = [];
            if ($own || $finance) {
                foreach ($b["runs"] ?? [] as $m => $r) {
                    if (in_array($r["status"], ["Approved", "Paid"])) {
                        $slips[] = $m;
                    }
                };
            }
            $out = compact(
                "actor",
                "uid",
                "today",
                "month",
                "admin",
                "staff",
                "finance",
                "claims",
                "own",
                "users",
                "birthdays",
                "slips",
                "last",
            );
            $out["categories"] = array_map(
                "trim",
                explode(",", $policy["categories"]),
            );
            $out["sheet"] = $data["sheet"];
            if (!$finance) {
                unset($out["sheet"]["gross"]);
            }
            $out["detail"] = $data["detail"];
            $out["dates"] = $data["dates"];
            $out["requests"] = $own || $claims ? $b["claims"] ?? [] : [];
            $out["holidays"] = $wpdb->get_results(
                $wpdb->prepare(
                    "SELECT date,name FROM " .
                        self::table("festivals") .
                        " WHERE date LIKE %s ORDER BY date",
                    $month . "-%",
                ),
                ARRAY_A,
            );
            if ($staff) {
                $out["items"] = $data["items"];
                $out["issues"] = $data["issues"];
                $out["status"] = $run["status"] ?? "";
            }
            if ($finance || ($own && $locked)) {
                $out["run"] = array_intersect_key(
                    $run,
                    array_flip([
                        "company",
                        "name",
                        "designation",
                        "month",
                        "sheet",
                        "earnings",
                        "deductions",
                        "net",
                        "total",
                        "withheld",
                        "status",
                        "payment",
                    ]),
                );
            }
            if ($finance || ($own && $policy["ownStructure"])) {
                $out["history"] = $b["history"] ?? [];
                $out["structure"] = $data["structure"];
            }
            if ($admin) {
                $out["policy"] = $policy;
                $out["dob"] = $b["dob"] ?? "";
            }
            return rest_ensure_response($out);
        } catch (UnexpectedValueException $e) {
            return new WP_Error("access", "Not permitted or period closed.", [
                "status" => 403,
            ]);
        } catch (DomainException $e) {
            return self::punch_error($e->getMessage());
        } catch (Throwable $e) {
            return self::punch_error(
                "Could not process payroll. Refresh before retrying.",
            );
        }
    }
}
