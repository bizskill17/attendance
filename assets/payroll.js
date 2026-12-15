window.bsaMountPayroll = (root, initial, navigate) => {
  const cfg = window.CZ_ATTENDANCE_CONFIG;
  const controller = new AbortController();
  const disposed = () => controller.signal.aborted;
  function rememberPayroll(payroll) {
    try {
      const state = history.state || {};
      history.replaceState(
        { ...state, bsaPage: { ...state.bsaPage, payroll } },
        "",
      );
    } catch {}
  }

  let state,
    tab = initial.tab || "Dashboard",
    busy = false;
  const el = (tag, parent, text, cls) => {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (cls) node.className = cls;
    parent.append(node);
    return node;
  };
  function btn(p, t, click, cls) {
    const b = el("button", p, t, cls);
    b.type = "button";
    b.onclick = click;
    return b;
  }
  function notice(t) {
    root.querySelector("[role=alert]")?.remove();
    let error = el("p", root, t, "error");
    error.role = "alert";
    root.prepend(error);
    root.scrollIntoView({ block: "start" });
  }
  async function api(action = "view", args = {}) {
    if (busy || disposed()) return;
    busy = true;
    root.setAttribute("aria-busy", "true");
    try {
      const r = await fetch(cfg.restUrl + "payroll", {
        signal: action === "view" ? controller.signal : undefined,
        method: "POST",
        headers: {
          "X-WP-Nonce": cfg.nonce,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          month: state?.month,
          uid: state?.uid,
          action,
          ...args,
        }),
      });
      const x = await r.json();
      if (disposed()) return;
      if (!r.ok) throw Error(x.message || "Request failed");
      state = x;
      render();
      if (action !== "view") window.dispatchEvent(new Event("bsa-pay"));
    } catch (e) {
      if (disposed()) return;
      if (state) render();
      notice(e.message);
      if (!state)
        btn(root, "Retry", () => {
          root.replaceChildren();
          api();
        });
    } finally {
      busy = false;
      if (!disposed()) root.removeAttribute("aria-busy");
    }
  }
  function field(p, k, label, value = "", type = "text", required = false) {
    const l = el("label", p, label),
      n = el(Array.isArray(type) ? "select" : "input", l);
    n.name = k;
    if (Array.isArray(type)) type.forEach((t) => n.add(new Option(t, t)));
    else n.type = type;
    if (type === "checkbox") n.checked = !!value;
    else if (type === "file")
      n.accept =
        "image/png,image/jpeg" + (k === "bill" ? ",application/pdf" : "");
    else n.value = value ?? "";
    if (type === "number") {
      n.step = "0.01";
      n.min = 0;
    }
    n.required = required;
    return n;
  }
  function form(p, action, title, extra = {}) {
    const f = el("form", p),
      g = el("div", f, null, "fields");
    el("button", f, title, "primary");
    f.onsubmit = async (e) => {
      e.preventDefault();
      const data = { ...extra };
      try {
        for (const n of f.elements) {
          if (!n.name) continue;
          if (n.type === "file") {
            const file = n.files[0];
            if (!file) continue;
            if (file.size > 2097152) throw Error("File exceeds 2 MB");
            data[n.name] = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result);
              reader.onerror = reject;
              reader.readAsDataURL(file);
            });
          } else data[n.name] = n.type === "checkbox" ? n.checked : n.value;
        }
        await api(
          action,
          action === "policy" ? { policy: { ...state.policy, ...data } } : data,
        );
      } catch (e) {
        notice(e.message);
      }
    };
    return g;
  }
  function grid(p, values) {
    const g = el("div", p, null, "metrics");
    for (const [title, v] of Object.entries(values)) {
      const cell = el("div", g, title);
      el(
        "strong",
        cell,
        typeof v === "number"
          ? v.toLocaleString("en-IN", { maximumFractionDigits: 2 })
          : v,
      );
    }
  }
  function settings(p) {
    el(
      "p",
      p,
      "Verify applicable law, employee eligibility and rates before enabling deductions or overtime. Changes apply to open months.",
    );
    const f = form(p, "policy", "Save payroll settings");
    const groups = {
      "Daily and hourly rates": {
        divisor: "Days",
        basis: "Hourly and fine basis",
        hours: "Hours per day",
      },
      "Leave policy": {
        credit: "PL per month",
        carry: "Carry PL from prior approval",
      },
      "Overtime policy": {
        ot: "Enable reviewed OT policy",
        early: "Early multiplier",
        grace: "Grace (min)",
        first: "First end (min)",
        second: "Second end (min)",
        low: "First multiplier",
        middle: "Second multiplier",
        high: "Final multiplier",
        deductGrace: "Subtract grace",
        progressive: "Progressive slabs",
      },
      "Attendance policy": {
        fines: "Enable reviewed fine rules",
        late10: "10 am grace (min)",
        late11: "11 am grace (min)",
        lateOther: "Other grace (min)",
        lateDays: "Late deduction (days)",
        shortGrace: "Early exit grace (min)",
      },
      "Statutory deductions": {
        verified: "Activate verified statutory rules",
        pfBase: "PF base",
        pfRate: "PF %",
        pfCap: "PF ceiling (0 = none)",
        esicBase: "ESIC base",
        esicRate: "ESIC %",
        esicLimit: "Gross eligibility cap (0 = none)",
        ptSlabs: "PT thresholds e.g. 0=0,15000=200",
      },
      "Expense categories": { categories: "Comma-separated categories" },
      "Approval and visibility": {
        hrClaims: "HR can process claims",
        hrFinance: "HR can see payroll and slips",
        ownStructure: "Show own structure",
      },
      "Salary slip": {
        company: "Company",
        address: "Address",
        logo: "Logo (PNG or JPG)",
      },
    };
    for (const [group, keys] of Object.entries(groups)) {
      el("h3", f, group);
      for (const [k, label] of Object.entries(keys)) {
        const v = state.policy[k];
        field(
          f,
          k,
          label,
          v,
          {
            divisor: ["Calendar", "26"],
            basis: ["Gross", "Basic"],
            pfBase: ["Gross", "Basic"],
            esicBase: ["Gross", "Basic"],
            logo: "file",
          }[k] ||
            { boolean: "checkbox", number: "number" }[typeof v] ||
            "text",
        );
      }
    }
  }
  function applications(p, kind) {
    const s = state,
      expense = kind === "Expense";
    if (s.own || s.claims) {
      const g = form(p, "apply", "Apply for " + kind.toLowerCase(), { kind });
      if (expense) {
        field(g, "date", "Expense date", s.today, "date", true).max = s.today;
        field(
          g,
          "category",
          "Search categories",
          "",
          "text",
          true,
        ).setAttribute("list", "bsa-cats");
        const list = el("datalist", g);
        list.id = "bsa-cats";
        s.categories.forEach((t) => list.append(new Option(t, t)));
        field(g, "bill", "Bill or photo (2 MB)", "", "file");
      }
      field(g, "amount", "Amount (INR)", "", "number", true);
      field(g, "reason", expense ? "Description" : "Reason", "", "text", true);
      field(g, "remarks", "Remarks");
    }
    const filter = field(
      p,
      "filter",
      "Status",
      "All",
      expense
        ? [
            "All",
            "Pending",
            "Approved",
            "Rejected",
            "Pending reimbursement",
            "Reimbursed",
          ]
        : ["All", "Pending", "Approved", "Rejected", "Paid", "Recovered"],
    );
    const list = el("div", p);
    filter.onchange = () => {
      list.replaceChildren();
      for (const [id, c] of Object.entries(s.requests).reverse()) {
        if (
          c.kind !== kind ||
          !(
            filter.value === "All" ||
            filter.value === c.status ||
            (filter.value === "Pending reimbursement" &&
              ["Approved", "Allocated", "Payroll"].includes(c.status))
          )
        )
          continue;
        const row = el("article", list);
        el(
          "h3",
          row,
          [c.date, c.category, "INR " + c.amount, c.status]
            .filter(Boolean)
            .join(" · "),
        );
        el("p", row, c.reason + " " + c.application.remarks);
        for (const [key, v] of Object.entries(c.events || {}))
          el("small", row, key + " " + v.at.slice(0, 10) + " " + v.remarks);
        if (c.bill) {
          const a = el("a", row, "Download bill");
          a.download =
            "bill." +
            (c.bill.startsWith("data:application/pdf")
              ? "pdf"
              : c.bill.startsWith("data:image/png")
                ? "png"
                : "jpg");
          a.href = c.bill;
        }
        if (c.balance != null)
          grid(row, {
            Outstanding: c.balance,
            Instalment: c.instalment,
            ...c.recovered,
          });
        if (s.claims) {
          const choices =
            c.status === "Pending"
              ? ["Approved", "Rejected"]
              : c.status === "Approved"
                ? expense
                  ? ["Payroll", "Reimbursed"]
                  : ["Paid"]
                : [];
          if (choices.length) {
            const g = form(row, "claim", "Record decision", { id });
            field(g, "next", "Set status", choices[0], choices);
            field(g, "remarks", "Remarks / payment reference");
            if (c.status === "Approved") {
              el(
                "small",
                row,
                "Selected month sets the first recovery or payroll reimbursement month. Record payment only after funds have been sent.",
              );
              if (!expense)
                field(
                  g,
                  "instalment",
                  "Monthly recovery",
                  c.amount,
                  "number",
                  true,
                );
            }
          }
        }
      }
      if (!list.children.length) el("p", list, "No matching requests.");
    };
    filter.onchange();
  }
  function render() {
    const s = state,
      h = s.sheet,
      r = s.run,
      open = s.month > s.last;
    root.replaceChildren();
    const head = el("header", root);
    el("h1", head, "HR & Payroll", "text-3xl font-bold gradient-text");
    const controls = el("div", root, null, "controls");
    const who = field(controls, "uid", "Employee", "", []);
    s.users.forEach((u) => who.add(new Option(u.name, u.id)));
    who.value = s.uid;
    who.disabled = !s.staff;
    const [year, month] = s.month.split("-");
    const years = Array.from({ length: 100 }, (_, i) => String(2099 - i));
    const y = field(controls, "year", "Year", year, years);
    const m = field(controls, "month", "Month", "", []);
    for (let i = 0; i < 12; i++) {
      m.add(
        new Option(
          new Date(2020, i, 1).toLocaleString("en-IN", { month: "long" }),
          String(i + 1).padStart(2, "0"),
        ),
      );
    }
    m.value = month;
    who.onchange =
      y.onchange =
      m.onchange =
        () => api("view", { uid: who.value, month: y.value + "-" + m.value });
    const tabs = ["Dashboard", "Holiday Calendar"];
    if (s.finance || s.history) tabs.push("Salary Structure");
    if (s.staff) tabs.push("Overtime", "Fine");
    if (s.own || s.claims) tabs.push("Salary Advance", "Expenses");
    if (s.staff) tabs.push("Payroll");
    if (s.own || s.finance) tabs.push("Salary Slips");
    if (s.admin) tabs.push("Settings");
    if (!tabs.includes(tab)) tab = "Dashboard";
    rememberPayroll({ tab, uid: s.uid, month: s.month });
    const nav = el("div", root, null, "tabs");
    nav.setAttribute("role", "group");
    nav.setAttribute("aria-label", "Payroll sections");
    const icons = {
      Dashboard: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
      "Holiday Calendar": "M3 5h18v16H3z M7 3v4m10-4v4M3 10h18M8 15l3 3 5-5",
      "Salary Structure": "M4 4h16M4 9h16M7 4h3a5 5 0 1 1 0 10H6l8 7",
      Overtime: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l4 2",
      Fine: "M12 3 2 21h20L12 3z M12 10v4m0 3v.1",
      "Salary Advance": "M2 6h20v12H2z M9 12h6m-3-3v6 M5 9h.1M19 15h.1",
      Expenses: "M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2z M9 10h6m-6 4h4",
      Payroll:
        "M5 2h14v20H5z M8 6h8v3H8z M9 13h.1m3 0h.1m3 0h.1M9 17h.1m3 0h.1m3 0h.1",
      "Salary Slips": "M5 2h9l5 5v15H5z M14 2v6h5 M9 12h6m-6 4h6",
      Settings: "M3 6h4m4 0h10M3 18h10m4 0h4M7 4h4v4H7z M13 16h4v4h-4z",
    };
    for (const t of tabs) {
      const b = btn(
        nav,
        t,
        () => {
          tab = t;
          render();
          root.querySelector(".tabs .primary").focus({ preventScroll: true });
        },
        t === tab ? "primary" : "",
      );
      b.setAttribute("aria-pressed", String(t === tab));
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("aria-hidden", "true");
      const path = document.createElementNS(svg.namespaceURI, "path");
      path.setAttribute("d", icons[t]);
      svg.append(path);
      b.prepend(svg);
    }
    const active = nav.querySelector(".primary");
    nav.scrollLeft =
      active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
    const p = el("section", root);
    el("h2", p, tab);
    if (tab === "Settings") settings(p);
    if (tab === "Dashboard") {
      const requests = Object.values(s.requests);
      grid(p, {
        "Present days": h.present,
        "PL remaining": h.remaining,
        "Approved OT (min)": h.otMinutes,
        "OT (INR)": h.ot,
        ...(s.claims || s.own
          ? {
              "Advance balance": requests.reduce(
                (sum, c) => sum + (c.balance || 0),
                0,
              ),
            }
          : {}),
      });
      btn(p, "Attendance", () =>
        navigate(s.staff ? "/attendance/report" : "/"),
      );
      if (s.own && !s.staff)
        btn(p, "Apply Leave", () => {
          const observer = new MutationObserver(() => {
            const button = document.querySelector(".bsa-request-button");
            if (button) {
              observer.disconnect();
              button.click();
            }
          });
          observer.observe(document.getElementById("root"), {
            childList: true,
            subtree: true,
          });
          setTimeout(() => observer.disconnect(), 10000);
          navigate("/");
        });
      const dates = el("details", p);
      el("summary", dates, "Daily attendance · " + s.month);
      for (const [d, status] of Object.entries(s.dates)) {
        const v = s.detail[d];
        el(
          "p",
          dates,
          d +
            " · " +
            status +
            (v
              ? " · " +
                v.in +
                " – " +
                v.out +
                " · Break " +
                v.break +
                " min · Work " +
                v.work +
                " min"
              : ""),
        );
      }
      if (s.staff) {
        el("h3", p, "Birthdays this week");
        el(
          "p",
          p,
          s.birthdays.join(" • ") || "No birthdays in the next seven days.",
        );
      }
      el("h3", p, "Recent requests");
      for (const c of requests.slice(-6).reverse())
        el("p", p, [c.date, c.kind, c.amount, c.status].join(" · "));
      el("h3", p, "Paid leave");
      grid(p, {
        Opening: h.opening,
        Credit: h.credit,
        Used: h.paid,
        Encashed: h.cash,
        Unpaid: h.unpaid,
      });
      if (s.admin && open) {
        const g = form(p, "cash", "Approve encashment");
        field(g, "days", "Total PL days to encash", h.cash, "number", true);
        field(g, "remarks", "Remarks");
      }
    }
    if (tab === "Holiday Calendar") {
      for (const f of s.holidays) el("p", p, f.date + " · " + f.name);
      if (!s.holidays.length) el("p", p, "No holidays this month.");
    }
    if (tab === "Salary Structure") {
      if (s.admin && open) {
        el(
          "p",
          p,
          "Effective from " +
            s.month +
            "-01. Existing user salary remains available as a fallback until the first revision.",
        );
        const g = form(p, "revision", "Save revision");
        field(g, "dob", "Date of birth", s.dob, "date");
        for (const [k, l] of Object.entries({
          basic: "Basic + DA",
          allowances: "Other allowances",
          credit: "Monthly PL (blank uses policy)",
        }))
          field(g, k, l, s.structure?.[k], "number", k !== "credit");
        for (const k of ["ot", "fines", "pf", "esic", "pt"])
          field(g, k, k.toUpperCase(), s.structure?.[k], "checkbox");
      }
      for (const row of [...s.history].reverse()) {
        const t = row.structure;
        el(
          "h3",
          p,
          "Effective " + row.month + " · saved " + row.at.slice(0, 10),
        );
        grid(p, {
          "Basic + DA": t.basic,
          Allowances: t.allowances,
          Gross: t.basic + t.allowances,
          PL: t.credit ?? "Policy",
          Enabled:
            ["ot", "fines", "pf", "esic", "pt"]
              .filter((k) => t[k])
              .join(", ") || "None",
        });
      }
    }
    if (tab === "Salary Advance" || tab === "Expenses")
      applications(p, tab === "Expenses" ? "Expense" : "Advance");
    if (["Overtime", "Fine"].includes(tab)) {
      const entries = Object.entries(s.items).filter(([, x]) => x.kind === tab);
      if (!entries.length)
        el(
          "p",
          p,
          "No eligible entries. Check the employee’s effective structure and policy settings.",
        );
      for (const [id, x] of entries) {
        const row = el("article", p);
        el(
          "h3",
          row,
          id.slice(0, 10) + " · INR " + x.amount + " · " + x.status,
        );
        el("p", row, x.reason + " " + x.remarks);
        if (open) {
          const g = form(row, "decision", "Save decision", {
            id,
            token: x.token,
          });
          field(g, "next", "Decision", "Approved", [
            "Approved",
            tab === "Fine" ? "Waived" : "Rejected",
          ]);
          field(g, "remarks", "Remarks", x.remarks, "text", true);
        }
      }
    }
    if (tab === "Payroll") {
      el("h3", p, s.status || "Preview");
      const v = r?.sheet || h;
      grid(p, {
        Days: v.days,
        Payable: v.payable,
        PL: v.paid,
        UL: v.unpaid,
        "Short min": v.short,
        "Excess min": v.excess,
        "OT INR": v.ot,
        "Fine INR": v.fine,
      });
      if (r?.net != null) totals(p, r);
      if (r?.payment)
        el("p", p, "Paid " + r.payment.date + " · " + r.payment.remarks);
      if (open) {
        for (const issue of s.issues) el("p", p, issue, "error");
        btn(p, s.status ? "Regenerate draft" : "Generate draft", () =>
          api("draft"),
        );
        if (s.admin && s.status)
          btn(p, "Discard draft", () => {
            if (confirm("Discard this unapproved payroll?")) api("discard");
          });
        if (s.status === "Draft")
          btn(p, "Submit for approval", () => api("submit"), "primary");
        if (s.admin && s.status === "Pending")
          btn(
            p,
            "Approve and lock",
            () => {
              if (confirm("Lock this month and post recoveries?"))
                api("approve");
            },
            "primary",
          );
      }
      if (s.admin && s.status === "Approved") {
        const g = form(p, "pay", "Mark paid");
        field(g, "date", "Payment date", s.today, "date", true);
        field(g, "remarks", "Payment reference", "", "text", true);
      }
    }
    if (tab === "Salary Slips") {
      for (const month of s.slips) btn(p, month, () => api("view", { month }));
      if (s.slips.includes(s.month) && r) {
        totals(p, r);
        btn(
          p,
          "Download PDF",
          () => slip(r).catch((e) => notice(e.message)),
          "primary",
        );
      } else el("p", p, "No approved slip for this period.");
    }
  }
  function totals(p, r) {
    el("h3", p, "Earnings · INR");
    grid(p, { ...r.earnings, Total: r.total });
    el("h3", p, "Deductions · INR");
    grid(p, { ...r.deductions, Total: r.withheld });
    el("h3", p, "Net payable · INR " + r.net.toFixed(2));
  }
  function words(n) {
    const units =
      "Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen".split(
        " ",
      );
    if (n < 20) return units[n];
    if (n < 100)
      return (
        "  Twenty Thirty Forty Fifty Sixty Seventy Eighty Ninety".split(" ")[
          Math.floor(n / 10)
        ] + (n % 10 ? " " + words(n % 10) : "")
      );
    for (const [base, name] of [
      [10000000, "Crore"],
      [100000, "Lakh"],
      [1000, "Thousand"],
      [100, "Hundred"],
    ])
      if (n >= base)
        return (
          words(Math.floor(n / base)) +
          " " +
          name +
          (n % base ? " " + words(n % base) : "")
        );
  }
  async function slip(r) {
    const doc = new window.BsaPDF(),
      c = document.createElement("canvas");
    c.width = 1240;
    c.height = 1754;
    const g = c.getContext("2d");
    g.fillStyle = "white";
    g.fillRect(0, 0, c.width, c.height);
    function line(t, y, size = 31, x = 80, w = 1070) {
      g.fillStyle = "#172944";
      g.font = size + "px sans-serif";
      g.fillText(t, x, y, w);
    }
    if (r.company.logo) {
      const image = new Image();
      image.src = r.company.logo;
      await image.decode();
      g.drawImage(image, 1020, 50, 130, 130);
    }
    line(r.company.company || "Payroll", 105, 47, 80, 915);
    line(r.company.address, 165, 27, 80, 915);
    line("Salary slip   /   " + r.month, 280, 45);
    line(r.name + (r.designation ? "   ·   " + r.designation : ""), 360);
    line(
      "Month days   " +
        r.sheet.days +
        "       Payable days   " +
        r.sheet.payable,
      425,
    );
    let y = 535;
    for (const [label, values, total] of [
      ["Earnings", r.earnings, r.total],
      ["Deductions", r.deductions, r.withheld],
    ]) {
      line(label + "   /   INR", y, 36);
      y += 55;
      for (const [key, v] of Object.entries({ ...values, Total: total })) {
        line(key, y);
        line(v.toFixed(2), y, 30, 840, 315);
        y += 53;
      }
      y += 40;
    }
    line("Net payable      INR " + r.net.toFixed(2), 1500, 40);
    const cents = Math.round(r.net * 100) % 100;
    line(
      words(Math.floor(r.net)) +
        " Rupees" +
        (cents ? " and " + words(cents) + " Paise" : "") +
        " Only",
      1580,
      29,
    );
    doc.addImage(c.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, 210, 297);
    doc.save("Salary-" + state.uid + "-" + r.month + ".pdf");
  }
  api("view", { uid: initial.uid, month: initial.month });
  return () => {
    controller.abort();
    root.replaceChildren();
  };
};
window.dispatchEvent(new Event("bsa-payroll-ready"));
