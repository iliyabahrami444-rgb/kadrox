(() => {
  "use strict";
  const PRICE_PER_GB = 5600;
  const STORAGE_KEY = "neonConfigOrders_v1";
  // نسخه نمایشی: این رمز را حتماً در پروژه واقعی با احراز هویت سمت سرور جایگزین کنید.
  const ADMIN_PIN = "2468";
  const $ = (id) => document.getElementById(id);
  const volumeInput = $("volume");
  let toastTimer;

  const fa = (value) => new Intl.NumberFormat("fa-IR").format(value);
  const money = (value) => `${fa(value)} تومان`;
  const getOrders = () => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); }
    catch { return []; }
  };
  const saveOrders = (orders) => localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
  const showToast = (message) => {
    const toast = $("toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
  };
  const cleanVolume = () => {
    let value = Number.parseInt(volumeInput.value, 10);
    if (!Number.isFinite(value)) value = 1;
    value = Math.min(10000, Math.max(1, value));
    volumeInput.value = value;
    return value;
  };
  const updatePrice = () => {
    const volume = cleanVolume();
    $("totalPrice").innerHTML = `${fa(volume * PRICE_PER_GB)} <small>تومان</small>`;
    document.querySelectorAll("[data-volume]").forEach(btn =>
      btn.classList.toggle("selected", Number(btn.dataset.volume) === volume));
  };
  volumeInput.addEventListener("input", updatePrice);
  volumeInput.addEventListener("change", updatePrice);
  $("minusVolume").addEventListener("click", () => { volumeInput.value = cleanVolume() - 1; updatePrice(); });
  $("plusVolume").addEventListener("click", () => { volumeInput.value = cleanVolume() + 1; updatePrice(); });
  document.querySelectorAll("[data-volume]").forEach(btn => btn.addEventListener("click", () => {
    volumeInput.value = btn.dataset.volume; updatePrice();
  }));

  $("copyCard").addEventListener("click", async () => {
    const card = "6219861950186808";
    try {
      await navigator.clipboard.writeText(card);
      showToast("شماره کارت کپی شد.");
    } catch {
      const field = document.createElement("textarea");
      field.value = card; document.body.appendChild(field); field.select();
      document.execCommand("copy"); field.remove(); showToast("شماره کارت کپی شد.");
    }
  });

  $("orderForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const volume = cleanVolume();
    const name = $("fullName").value.trim();
    const telegram = $("telegram").value.trim().replace(/^@+/, "");
    const note = $("note").value.trim();
    if (name.length < 3) return showToast("لطفاً نام و نام خانوادگی را کامل وارد کن.");
    if (!/^[a-zA-Z0-9_]{5,32}$/.test(telegram)) return showToast("آیدی تلگرام معتبر وارد کن (حداقل ۵ کاراکتر).");
    if (!$("paidCheck").checked) return showToast("ابتدا واریز مبلغ را تأیید کن.");
    const order = {
      id: `NC-${Date.now().toString().slice(-8)}`,
      createdAt: new Date().toISOString(),
      name, telegram: `@${telegram}`, volume,
      amount: volume * PRICE_PER_GB, note,
      status: "در انتظار بررسی"
    };
    const orders = getOrders();
    orders.unshift(order);
    saveOrders(orders);
    $("orderForm").reset();
    volumeInput.value = 10;
    updatePrice();
    showToast(`سفارش ${order.id} ثبت شد. شماره سفارش را نگه دار.`);
    if (!$("adminDashboard").hidden) renderOrders();
  });

  const openAdmin = () => {
    $("adminModal").classList.add("open");
    $("adminModal").setAttribute("aria-hidden", "false");
    if ($("adminDashboard").hidden) setTimeout(() => $("adminPassword").focus(), 50);
  };
  const closeAdmin = () => {
    $("adminModal").classList.remove("open");
    $("adminModal").setAttribute("aria-hidden", "true");
  };
  $("adminOpen").addEventListener("click", openAdmin);
  $("adminClose").addEventListener("click", closeAdmin);
  $("adminModal").addEventListener("click", (event) => { if (event.target === $("adminModal")) closeAdmin(); });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeAdmin(); });

  const login = () => {
    if ($("adminPassword").value !== ADMIN_PIN) {
      showToast("رمز عبور مدیر صحیح نیست.");
      $("adminPassword").select();
      return;
    }
    $("adminLogin").hidden = true;
    $("adminDashboard").hidden = false;
    $("adminPassword").value = "";
    renderOrders();
  };
  $("adminLoginBtn").addEventListener("click", login);
  $("adminPassword").addEventListener("keydown", (event) => { if (event.key === "Enter") login(); });
  $("adminLogout").addEventListener("click", () => {
    $("adminDashboard").hidden = true;
    $("adminLogin").hidden = false;
    closeAdmin();
  });

  function renderOrders() {
    const orders = getOrders();
    $("orderCount").textContent = fa(orders.length);
    $("volumeCount").textContent = `${fa(orders.reduce((sum, order) => sum + Number(order.volume || 0), 0))} GB`;
    const list = $("ordersList");
    list.replaceChildren();
    if (!orders.length) {
      const empty = document.createElement("div");
      empty.className = "empty-orders";
      empty.textContent = "هنوز سفارشی ثبت نشده است.";
      list.appendChild(empty);
      return;
    }
    orders.forEach(order => {
      const card = document.createElement("article");
      card.className = "order-item";
      const head = document.createElement("div"); head.className = "order-item-head";
      const customer = document.createElement("b"); customer.textContent = order.name;
      const id = document.createElement("span"); id.className = "order-id"; id.textContent = order.id;
      head.append(customer, id);
      const details = document.createElement("div"); details.className = "order-details";
      const fields = [
        ["حجم کانفیگ", `${fa(order.volume)} گیگابایت`],
        ["مبلغ سفارش", money(order.amount)],
        ["آیدی تلگرام", order.telegram],
        ["تاریخ ثبت", new Date(order.createdAt).toLocaleString("fa-IR")]
      ];
      fields.forEach(([label, value]) => {
        const cell = document.createElement("div");
        const l = document.createElement("span"); l.textContent = label;
        const v = document.createElement("b"); v.textContent = value;
        cell.append(l, v); details.appendChild(cell);
      });
      card.append(head, details);
      if (order.note) {
        const note = document.createElement("div"); note.className = "order-note";
        note.textContent = `توضیحات: ${order.note}`; card.appendChild(note);
      }
      list.appendChild(card);
    });
  }

  $("exportOrders").addEventListener("click", () => {
    const orders = getOrders();
    if (!orders.length) return showToast("سفارشی برای دریافت وجود ندارد.");
    const columns = ["شماره سفارش", "نام", "آیدی تلگرام", "حجم (GB)", "مبلغ (تومان)", "تاریخ", "توضیحات"];
    const rows = orders.map(o => [o.id, o.name, o.telegram, o.volume, o.amount, o.createdAt, o.note]);
    const csv = "\uFEFF" + [columns, ...rows].map(row => row.map(value =>
      `"${String(value ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = "neon-config-orders.csv";
    a.click(); URL.revokeObjectURL(url);
    showToast("فایل سفارش‌ها آماده شد.");
  });

  $("clearOrders").addEventListener("click", () => {
    if (!getOrders().length) return showToast("لیست سفارش‌ها خالی است.");
    if (!confirm("همه سفارش‌های ذخیره‌شده در این مرورگر پاک شوند؟ این کار برگشت‌پذیر نیست.")) return;
    saveOrders([]); renderOrders(); showToast("سفارش‌ها پاک شدند.");
  });

  updatePrice();
})();