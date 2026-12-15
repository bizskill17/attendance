<?php
defined("ABSPATH") || exit();

final class BSA_Payroll
{
    const POLICY = [
        "company" => "",
        "address" => "",
        "logo" => "",
        "categories" => "Travel, Meals, Supplies",
        "divisor" => "Calendar",
        "basis" => "Gross",
        "hours" => 8,
        "credit" => 0,
        "carry" => true,
        "ot" => false,
        "early" => 2,
        "grace" => 30,
        "first" => 60,
        "second" => 120,
        "low" => 1.25,
        "middle" => 1.5,
        "high" => 2,
        "deductGrace" => true,
        "progressive" => false,
        "fines" => false,
        "late10" => 20,
        "late11" => 15,
        "lateOther" => 20,
        "lateDays" => 0.5,
        "shortGrace" => 30,
        "verified" => false,
        "pfBase" => "Basic",
        "pfRate" => 0,
        "pfCap" => 0,
        "esicBase" => "Gross",
        "esicRate" => 0,
        "esicLimit" => 0,
        "ptSlabs" => "",
        "hrFinance" => false,
        "hrClaims" => false,
        "ownStructure" => false,
    ];
    static function check($ok, $msg = "Invalid input")
    {
        if (!$ok) {
            throw new DomainException($msg);
        }
    }
    static function minutes($time)
    {
        return (int) substr($time, 0, 2) * 60 + (int) substr($time, 3, 2);
    }
    static function overtime($early, $post, $p)
    {
        $g = $p["grace"];
        $a = $p["first"];
        $b = $p["second"];
        $m = $early * $p["early"];
        if ($post <= $g) {
            return $m;
        }
        $offset = $p["deductGrace"] ? $g : 0;
        if (!$p["progressive"]) {
            return $m +
                ($post - $offset) *
                    ($post <= $a
                        ? $p["low"]
                        : ($post <= $b
                            ? $p["middle"]
                            : $p["high"]));
        }
        return $m +
            (min($post, $a) - $offset) * $p["low"] +
            max(0, min($post, $b) - $a) * $p["middle"] +
            max(0, $post - $b) * $p["high"];
    }
    static function calculate(
        $month,
        $u,
        $p,
        $book,
        $attendance,
        $holidays,
        $leaves,
        $asOf = null
    ) {
        $days = (int) gmdate("t", strtotime($month . "-01 UTC"));
        // Only the live sheet supplies a cutoff. Keep the full calendar divisor.
        $elapsed = $days;
        if ($asOf !== null && $month >= substr($asOf, 0, 7)) {
            $elapsed = $month === substr($asOf, 0, 7) ? (int) substr($asOf, 8, 2) : 0;
        }
        $start = self::minutes($u["in_time"]);
        $end = self::minutes($u["out_time"]);
        $history = json_decode($u["weekly_off_history"] ?? "[]", true) ?: [];
        usort($history, fn($a, $b) => strcmp($a["date"], $b["date"]));
        $revisions = $book["revisions"] ?? [];
        ksort($revisions);
        $previous = gmdate("Y-m", strtotime($month . "-01 UTC -1 month"));
        $prior = $book["runs"][$previous] ?? [];
        $opening =
            $p["carry"] &&
            in_array($prior["status"] ?? "", ["Approved", "Paid"])
                ? $prior["sheet"]["remaining"]
                : 0;

        $structure = null;
        foreach ($revisions as $date => $r) {
            if ($date <= $month) {
                $structure = $r;
            }
        }
        $credit = $structure["credit"] ?? $p["credit"];
        if (($u["joining_date"] ?? "") > $month . "-" . $days) {
            $credit = 0;
        }
        $available = $opening + $credit;
        $clHistory = json_decode($u["cl_history"] ?? "[]", true) ?: [];
        $clBalance = $clUsed = $clLimit = 0;
        if ($clHistory && $clHistory[0]["date"] <= $month . "-" . $days) {
            $clBalance = $clHistory[0]["opening"];
            $priorMonth = "";
            for (
                $ts = strtotime($clHistory[0]["date"] . " UTC");
                $ts <= strtotime($month . "-" . $days . " UTC");
                $ts += 86400
            ) {
                $date = gmdate("Y-m-d", $ts);
                $m = substr($date, 0, 7);
                $rule = $clHistory[0];
                foreach (array_merge($clHistory, $u["clPolicy"] ?? []) as $h) {
                    if ($h["date"] <= $date) {
                        $rule = $h;
                    }
                }
                if ($m !== $priorMonth) {
                    $clBalance += $rule["credit"];
                    $clUsed = 0;
                    $priorMonth = $m;
                }
                $clLimit = $rule["limit"];
                if ($m === $month) {
                    break;
                }
                $week = [0];
                foreach ($history as $h) {
                    if ($h["date"] <= $date) {
                        $week = $h["days"];
                    }
                }
                if (
                    in_array($date, $u["priorHolidays"] ?? []) ||
                    in_array((int) gmdate("w", $ts), $week)
                ) {
                    continue;
                }
                foreach ($u["priorLeaves"] ?? [] as $l) {
                    if (
                        !in_array($l["type"], ["PL", "UL"]) &&
                        $date >= $l["start_date"] &&
                        $date <= $l["end_date"] &&
                        $clBalance > 0 &&
                        $clUsed < $clLimit
                    ) {
                        $clUsed++;
                        $clBalance--;
                        break;
                    }
                }
            }
        }
        $gross = $structure
            ? $structure["basic"] + $structure["allowances"]
            : (float) $u["salary"];
        $basic = $structure["basic"] ?? 0;
        $div = $p["divisor"] === "26" ? 26 : $days;
        $daily = ($p["basis"] === "Basic" ? $basic : $gross) / $div;
        $hourly = $daily / $p["hours"];
        $clOpening =
            $clBalance -
            ($clHistory && $clHistory[0]["date"] <= $month . "-" . $days
                ? $rule["credit"]
                : 0);
        $clCredit = $clBalance - $clOpening;
        $holidaysCount = $weeklyOff = $lateCount = $absent = $breakMinutes = $workingMinutes = 0;
        $detail = [];
        $present = $paid = $unpaid = $payable = $off = $short = $excess = $ot = $fine = $otMinutes = 0;
        $items = $issues = $dates = [];
        if (!$structure) {
            $issues[] = "Add a salary structure effective by this month.";
        }
        if ($end <= $start) {
            $issues[] = "Set a valid same-day shift.";
        }
        for ($n = 1; $n <= $elapsed; $n++) {
            $d = sprintf("%s-%02d", $month, $n);
            if ($d < ($u["joining_date"] ?? "")) {
                continue;
            }
            $week = [0];
            foreach ($history as $h) {
                if ($h["date"] <= $d) {
                    $week = $h["days"];
                }
            }
            $holiday =
                in_array($d, $holidays) ||
                in_array((int) gmdate("w", strtotime($d . " UTC")), $week);
            $a = $attendance[$d] ?? null;
            if (!$a || !in_array($a["status"], ["present", "late"])) {
                if ($holiday) {
                    if (in_array($d, $holidays)) {
                        $holidaysCount++;
                    } else {
                        $weeklyOff++;
                    }
                    $off++;
                    $payable++;
                    $dates[$d] = "Off";
                    continue;
                }
                foreach ($leaves as $l) {
                    if ($d >= $l["start_date"] && $d <= $l["end_date"]) {
                        if (
                            $l["type"] === "UL" ||
                            ($l["type"] === "PL" && $available <= 0)
                        ) {
                            $unpaid++;
                            $dates[$d] = "UL";
                        } elseif ($l["type"] === "PL") {
                            $paid++;
                            $available--;
                            $payable++;
                            $dates[$d] = "PL";
                        } elseif (
                            $clBalance > 0 &&
                            $clUsed < $clLimit &&
                            $d >= $clHistory[0]["date"]
                        ) {
                            $payable++;
                            $clBalance--;
                            $clUsed++;
                            $dates[$d] = "CL";
                        } else {
                            $unpaid++;
                            $dates[$d] = "UL";
                        }
                        break;
                    }
                }
                if (!isset($dates[$d])) {
                    $absent++;
                    $dates[$d] = "Absent";
                }
                continue;
            }
            if ($a["status"] === "late") {
                $lateCount++;
            }
            $present++;
            $payable++;
            $dates[$d] = "Present";
            $i = self::minutes($a["time_in"]);
            $o = self::minutes($a["time_out"]);
            if (!$a["time_in"] || $o <= $i) {
                $issues[] = "$d incomplete shift";
                continue;
            }
            $work = $o - $i;
            $early = max(0, min($start, $o) - $i);
            $post = max(0, $o - max($end, $i));
            $last = $i;
            foreach ($a["breaks"] ?? [] as $b) {
                $x = self::minutes(substr($b["break_out"], 11));
                $y = self::minutes(substr($b["break_in"] ?? "", 11));
                if ($x < $last || $y < $x || $y > $o || !$b["break_in"]) {
                    $issues[] = "$d invalid break";
                    continue;
                }
                $last = $y;
                $work -= $y - $x;
                $early -= max(0, min($y, $start) - $x);
                $post -= max(0, $y - max($x, $end));
            }
            $short += max(0, $end - $start - $work);
            $excess += max(0, $work - $end + $start);
            $breakMinutes += $o - $i - $work;
            $workingMinutes += $work;
            $detail[$d] = [
                "in" => $a["time_in"],
                "out" => $a["time_out"],
                "break" => $o - $i - $work,
                "work" => $work,
            ];
            $amounts = [];
            if ($p["ot"] && !empty($structure["ot"])) {
                $amounts["Overtime"] = [
                    (self::overtime($early, $post, $p) * $hourly) / 60,
                    "Early $early min, post $post min",
                ];
            }
            if ($p["fines"] && !empty($structure["fines"])) {
                $grace =
                    $start === 600
                        ? $p["late10"]
                        : ($start === 660
                            ? $p["late11"]
                            : $p["lateOther"]);
                $late = $i > $start + $grace ? $daily * $p["lateDays"] : 0;
                $loss = (max(0, $end - $p["shortGrace"] - $o) * $hourly) / 60;
                $amounts["Fine"] = [
                    min($daily, max($late, $loss)),
                    $late >= $loss ? "Late arrival" : "Early departure",
                ];
            }
            foreach ($amounts as $kind => [$value, $reason]) {
                $amount = round($value, 2);
                if (!$amount) {
                    continue;
                }
                $key = $d . "-" . $kind;
                $token = hash(
                    "sha256",
                    json_encode([
                        $a,
                        $amount,
                        $reason,
                        $start,
                        $end,
                        $early,
                        $post,
                        $structure,
                    ]),
                );
                $decision = $book["decisions"][$key] ?? [];
                if (($decision["token"] ?? "") !== $token) {
                    $decision = [];
                }
                $status = $decision["status"] ?? "Pending";
                $items[$key] = compact(
                    "kind",
                    "amount",
                    "reason",
                    "status",
                    "token",
                ) + ["remarks" => $decision["remarks"] ?? ""];
                if ($status === "Approved") {
                    if ($kind === "Fine") {
                        $fine += $amount;
                    } else {
                        $ot += $amount;
                        $otMinutes +=
                            $early +
                            ($post > $p["grace"]
                                ? $post - ($p["deductGrace"] ? $p["grace"] : 0)
                                : 0);
                    }
                }
            }
        }
        $cash = $elapsed ? ($book["cash"][$month]["days"] ?? 0) : 0;
        if ($cash > $available) {
            $issues[] = "Encashment exceeds PL balance.";
        }
        $remaining = $available - $cash;
        $sheet = compact(
            "gross",
            "clOpening",
            "clCredit",
            "holidaysCount",
            "weeklyOff",
            "lateCount",
            "absent",
            "breakMinutes",
            "workingMinutes",
            "days",
            "clUsed",
            "clBalance",
            "present",
            "off",
            "opening",
            "credit",
            "paid",
            "unpaid",
            "cash",
            "remaining",
            "payable",
            "short",
            "excess",
            "otMinutes",
            "ot",
            "fine",
        );
        $factor =
            $p["divisor"] === "26"
                ? max(0, $elapsed / $days - ($elapsed - $payable) / 26)
                : $payable / $days;
        $earned = round($gross * $factor, 2);
        $base = round($basic * $factor, 2);
        $earnings = [
            "Basic + DA" => $base,
            "Allowances" => round($earned - $base, 2),
            "Overtime" => round($ot, 2),
            "Encashment" => round($cash * $daily, 2),
            "Expenses" => 0,
        ];
        $deductions = [
            "Fine" => round($fine, 2),
            "Advance" => 0,
            "PF" => 0,
            "ESIC" => 0,
            "PT" => 0,
        ];
        if ($elapsed && $p["verified"]) {
            if (!empty($structure["pf"])) {
                $deductions["PF"] = round(
                    (min(
                        $p["pfBase"] === "Basic" ? $base : $earned,
                        $p["pfCap"] ?: INF,
                    ) *
                        $p["pfRate"]) /
                        100,
                    2,
                );
            }
            if (
                !empty($structure["esic"]) &&
                (!$p["esicLimit"] || $gross <= $p["esicLimit"])
            ) {
                $deductions["ESIC"] = round(
                    (($p["esicBase"] === "Basic" ? $base : $earned) *
                        $p["esicRate"]) /
                        100,
                    2,
                );
            }
            if (!empty($structure["pt"])) {
                foreach (explode(",", $p["ptSlabs"]) as $slab) {
                    if ($slab !== "") {
                        [$threshold, $tax] = explode("=", $slab);
                        if ($earned >= $threshold) {
                            $deductions["PT"] = round((float) $tax, 2);
                        }
                    }
                };
            }
        }
        $recoveries = $expenses = [];
        foreach ($book["claims"] ?? [] as $id => $c) {
            if (!$elapsed || ($c["from"] ?? "9999-12") > $month) {
                continue;
            }
            if ($c["status"] === "Paid" && $c["kind"] === "Advance") {
                $recoveries[$id] = min($c["balance"], $c["instalment"]);
                $deductions["Advance"] += $recoveries[$id];
            }
            if ($c["status"] === "Payroll" && $c["kind"] === "Expense") {
                $expenses[$id] = $c["amount"];
                $earnings["Expenses"] += $c["amount"];
            }
        }
        $total = round(array_sum($earnings), 2);
        $withheld = round(array_sum($deductions), 2);
        $net = round($total - $withheld, 2);
        if ($net < 0) {
            $issues[] = "Negative net pay. Review deductions.";
        }
        $company = array_intersect_key(
            $p,
            array_flip(["company", "address", "logo"]),
        );
        $name = $u["name"];
        $designation = $u["designation"] ?? "";
        return compact(
            "month",
            "detail",
            "name",
            "designation",
            "company",
            "sheet",
            "dates",
            "items",
            "earnings",
            "deductions",
            "total",
            "withheld",
            "net",
            "recoveries",
            "expenses",
            "issues",
            "structure",
        );
    }
}
