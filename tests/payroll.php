<?php
// Standalone PHP test harness. No WordPress installation or production data required.
if (PHP_SAPI !== "cli" && PHP_SAPI !== "wasm" && !defined("BSA_TEST")) {
    exit();
}
if (!defined("ABSPATH")) {
    define("ABSPATH", __DIR__);
}
define("ARRAY_A", "ARRAY_A");
require_once is_file(__DIR__ . "/../payroll-api.php")
    ? __DIR__ . "/../payroll-api.php"
    : "/payroll-api.php";
function verify($ok, $name)
{
    if (!$ok) {
        throw new Exception("Failed " . $name);
    }
}
function wp_generate_uuid4()
{
    static $i = 0;
    return "test" . ++$i;
}
function sanitize_text_field($s)
{
    return trim($s);
}
function rest_ensure_response($v)
{
    return $v;
}
function is_wp_error($x)
{
    return $x instanceof WP_Error;
}
class WP_Error
{
    public $message;
    function __construct($code, $message, $data = [])
    {
        $this->message = $message;
    }
}
class Req
{
    private $x;
    function __construct($x)
    {
        $this->x = $x;
    }
    function get_json_params()
    {
        return $this->x;
    }
}
class FakeDB
{
    public $prefix = "wp_",
        $last_error = "",
        $ledgers = [],
        $attendance = [],
        $u;
    function prepare($sql, ...$args)
    {
        return [$sql, $args];
    }
    function get_col($query) { return [1]; }
    function get_var($query)
    {
        if (
            is_array($query) &&
            strpos($query[0], "SELECT id FROM users") === 0
        ) {
            return 1;
        }
        if (is_array($query) && strpos($query[0], "_LOCK(") !== false) {
            return 1;
        }
        return is_array($query) ? $this->ledgers[$query[1][0]] ?? null : null;
    }
    function replace($table, $row)
    {
        $this->ledgers[$row["user_id"]] = $row["ledger"];
        return 1;
    }
    function get_results($q, $type)
    {
        $sql = is_array($q) ? $q[0] : $q;
        if (strpos($sql, "SELECT u.*") === 0) {
            return [$this->u];
        }
        if (strpos($sql, "SELECT id,name") === 0) {
            return [["name" => "A", "id" => 1]];
        }
        if (strpos($sql, "FROM attendance ") !== false) {
            return $this->attendance;
        }
        return [];
    }
}
class PayrollTest
{
    use BSA_Payroll_API;
    const API_NAMESPACE = "bizskill-attendance/v1";
    static $clock = "2027-01-01";
    static $role = "Admin";
    static function current_app_user()
    {
        return ["id" => 1, "name" => "A", "userType" => self::$role];
    }
    static function require_admin($u) { return true; }
    static function is_app_admin($u)
    {
        return self::$role === "Admin";
    }
    static function table($key)
    {
        return $key;
    }
    static function ist_now()
    {
        return new DateTimeImmutable(self::$clock);
    }
    static function punch_error($m)
    {
        return new WP_Error("invalid", $m);
    }
}
function callPay($a, $x = [], $fail = false)
{
    $result = PayrollTest::payroll(
        new Req(["action" => $a] + $x + ["month" => "2026-12"]),
    );
    verify(is_wp_error($result) === $fail, $a . " " . ($result->message ?? ""));
    return $result;
}
$wpdb = new FakeDB();
$u = $wpdb->u = [
    "name" => "A",
    "weekly_off_history" => '[{"date":"2020-01-01","days":[]}]',
    "in_time" => "10:00:00",
    "out_time" => "18:30:00",
    "salary" => 24800,
];
$p = BSA_Payroll::POLICY;
verify(BSA_Payroll::overtime(30, 90, $p) == 150, "grace subtracted");
$p["deductGrace"] = false;
verify(BSA_Payroll::overtime(30, 90, $p) == 195, "whole slab");
$p["progressive"] = true;
$p["deductGrace"] = true;
verify(BSA_Payroll::overtime(0, 90, $p) == 82.5, "progressive");
$p["progressive"] = false;
$p["ot"] = true;
$p["fines"] = true;
$p["verified"] = true;
$p["pfRate"] = 12;
$p["ptSlabs"] = "0=0,15000=200";
$r = [
    "basic" => 15000,
    "allowances" => 9800,
    "credit" => 2,
    "ot" => true,
    "pf" => true,
    "pt" => true,
    "fines" => true,
];
$b = [
    "revisions" => [
        "2026-12" => $r,
        "2027-01" => ["basic" => 30000, "allowances" => 5000],
    ],
];
$a = [
    "date" => "2026-12-01",
    "time_in" => "09:20:00",
    "time_out" => "20:00:00",
    "status" => "present",
    "breaks" => [
        [
            "break_out" => "2026-12-01 09:30:00",
            "break_in" => "2026-12-01 09:40:00",
        ],
    ],
];
$calc = fn($a, $b) => BSA_Payroll::calculate(
    "2026-12",
    $u,
    $p,
    $b,
    [$a["date"] => $a],
    ["2026-12-02"],
    [
        [
            "type" => "PL",
            "start_date" => "2026-12-02",
            "end_date" => "2026-12-05",
        ],
    ],
);
$t = $calc($a, $b);
$key = "2026-12-01-Overtime";
verify(
    $t["items"][$key]["amount"] == 250 && $t["sheet"]["ot"] == 0,
    "breaks and unapproved OT",
);
verify(
    $t["sheet"]["paid"] == 2 &&
        $t["sheet"]["unpaid"] == 1 &&
        $t["sheet"]["payable"] == 4,
    "PL holiday and UL",
);
$b["decisions"][$key] = [
    "token" => $t["items"][$key]["token"],
    "status" => "Approved",
];
verify($calc($a, $b)["sheet"]["ot"] == 250, "approved OT");
$a["time_in"] = "10:21:00";
$a["time_out"] = "17:00:00";
$a["breaks"] = [];
verify(
    $calc($a, $b)["items"]["2026-12-01-Fine"]["amount"] == 400,
    "single fine",
);
for ($i = 1; $i <= 31; $i++) {
    $wpdb->attendance[] = [
        "date" => sprintf("2026-12-%02d", $i),
        "status" => "present",
        "time_in" => "10:00:00",
        "time_out" => "18:30:00",
    ];
}
callPay("policy", ["policy" => $p]);
callPay("revision", $r);
PayrollTest::$role = "Employee";
callPay("view", ["uid" => 2], true);
callPay("draft", [], true);
callPay("policy", [], true);
callPay("apply", [
    "kind" => "Expense",
    "reason" => "Bus",
    "amount" => 1200,
    "category" => "Travel",
    "date" => "2026-12-15",
]);
callPay("apply", ["kind" => "Advance", "reason" => "Rent", "amount" => 10000]);
callPay("claim", ["id" => "test1", "next" => "Approved"], true);
PayrollTest::$role = "Admin";
foreach (["test1", "test2"] as $id) {
    callPay("claim", compact("id") + ["next" => "Approved"]);
}
callPay("claim", ["id" => "test1", "next" => "Payroll", "month" => "2027-01"]);
callPay("claim", ["id" => "test1", "next" => "Reimbursed"], true);
callPay("claim", [
    "id" => "test2",
    "next" => "Paid",
    "instalment" => 2000,
    "month" => "2027-01",
]);
PayrollTest::$role = "HR";
$hr = callPay("draft");
verify(!isset($hr["run"]), "HR restricted");
callPay("submit");
callPay("approve", [], true);
PayrollTest::$role = "Admin";
callPay("cash", ["days" => 1]);
callPay("approve", [], true);
callPay("draft");
callPay("submit");
$s = callPay("approve");
verify($s["run"]["net"] == 23600, "full salary 24800 + 800 - 1800 - 200");
callPay("revision", $r, true);
callPay("approve", [], true);
callPay("pay", ["date" => "2027-01-01", "remarks" => "TX123"]);
PayrollTest::$role = "Employee";
$s = callPay("view");
verify($s["run"]["status"] === "Paid", "employee slip");
PayrollTest::$role = "Admin";
$sample = callPay("view");
$book = json_decode($wpdb->ledgers[1], true);
$j = BSA_Payroll::calculate("2027-01", $u, $p, $book, [], [], []);
verify(
    $j["sheet"]["opening"] == 1 &&
        $j["deductions"]["Advance"] == 2000 &&
        $j["earnings"]["Expenses"] == 1200,
    "carry and allocation",
);
function is_user_logged_in()
{
    return true;
}
class GuardReq extends ArrayObject
{
    function get_route()
    {
        return "/bizskill-attendance/v1/records/attendance";
    }
    function get_method()
    {
        return "POST";
    }
    function get_json_params()
    {
        return $this->getArrayCopy();
    }
}
foreach (["2026-12-03" => true, "2027-01-01" => false] as $date => $locked) {
    $req = new GuardReq([
        "table" => "attendance",
        "user_id" => 1,
        "date" => $date,
    ]);
    verify(
        is_wp_error(PayrollTest::payroll_guard(null, null, $req)) === $locked,
        "source lock",
    );
    PayrollTest::payroll_unlock(null, null, $req);
}
for ($month = 1; $month <= 5; $month++) {
    $period = sprintf("2027-%02d", $month);
    PayrollTest::$clock = sprintf("2027-%02d-01", $month + 1);
    $wpdb->attendance = [];
    for ($n = 1; $n <= gmdate("t", strtotime($period . "-01 UTC")); $n++) {
        $wpdb->attendance[] = [
            "date" => sprintf("%s-%02d", $period, $n),
            "status" => "present",
            "time_in" => "10:00:00",
            "time_out" => "18:30:00",
        ];
    }
    $arg = ["month" => $period];
    callPay("draft", $arg);
    callPay("submit", $arg);
    $out = callPay("approve", $arg);
    verify(
        $out["requests"]["test2"]["balance"] == 10000 - $month * 2000,
        "advance balance",
    );
    verify(
        $out["run"]["earnings"]["Expenses"] == ($month === 1 ? 1200 : 0),
        "expense once",
    );
    $out = callPay(
        "pay",
        $arg + ["date" => PayrollTest::$clock, "remarks" => "TX"],
    );
    verify(
        $out["requests"]["test1"]["status"] === "Reimbursed",
        "expense settled",
    );
}
verify($out["requests"]["test2"]["status"] === "Recovered", "fully recovered");
$sheet = PayrollTest::payroll_sheet(["month"=>"2026-12"])[1];
verify($sheet["finalized"] && $sheet["net"]==23600, "approved net with encashment and taxes");
PayrollTest::$role = "HR";
verify(PayrollTest::payroll_sheet(["month"=>"2026-12"])[1]["net"]===null, "restricted net");
PayrollTest::$role = "Admin";
PayrollTest::$clock = "2026-12-15";
$wpdb->ledgers = [];
$wpdb->attendance = [];
$wpdb->u["weekly_off_history"] = "[]";
$sheet = PayrollTest::payroll_sheet(["month"=>"2026-12"])[1];
verify($sheet["weeklyOff"]===2 && $sheet["absent"]===13 && $sheet["days"]===31 && $sheet["net"]==1600, "December 15 cutoff");
$sheet = PayrollTest::payroll_sheet(["month"=>"2027-01"])[1];
verify(!$sheet["payable"] && !$sheet["absent"] && !$sheet["weeklyOff"] && !$sheet["net"], "future month");
echo "Payroll checks passed\n";
if (defined("BSA_TEST")) {
    echo json_encode($sample);
}
