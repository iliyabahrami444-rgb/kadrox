(() => {
  "use strict";

  // ۱) این دو مقدار را از Project Settings > API در Supabase بردار و جایگزین کن.
const SUPABASE_URL = "https://pntyikfqkgxqdottdakr.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_W62ECHwNW3ypEBZ6tIgk6Q_WnTLzl3g";
  const PRICE_PER_GB = 7800;

  const $ = (id) => document.getElementById(id);
  const configured = SUPABASE_URL.startsWith("https://") &&
    !SUPABASE_URL.includes("YOUR_") && !SUPABASE_ANON_KEY.includes("YOUR_");
  const db = configured && window.supabase
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

  let toastTimer;
  let latestOrderNumber = "";
  const fa = (n) => new Intl.NumberFormat("fa-IR").format(n);
  const notify = (message) => {
    $("toast").textContent = message;
    $("toast").classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $("toast").classList.remove("show"), 3000);
  };
  const cleanVolume = () => {
    let n = Number.parseInt($("volume").value, 10);
    if (!Number.isFinite(n)) n = 1;
    n = Math.min(10000, Math.max(1, n));
    $("volume").value = n;
    return n;
  };
  const updatePrice = () => {
    const n = cleanVolume();
    $("total").innerHTML = `${fa(n * PRICE_PER_GB)} <small>تومان</small>`;
    document.querySelectorAll("[data-gb]").forEach(b =>
      b.classList.toggle("active", Number(b.dataset.gb) === n));
  };
  $("volume").addEventListener("input", updatePrice);
  $("volume").addEventListener("change", updatePrice);
  $("minus").addEventListener("click", () => { $("volume").value = cleanVolume() - 1; updatePrice(); });
  $("plus").addEventListener("click", () => { $("volume").value = cleanVolume() + 1; updatePrice(); });
  document.querySelectorAll("[data-gb]").forEach(b => b.addEventListener("click", () => {
    $("volume").value = b.dataset.gb; updatePrice();
  }));

  async function copyText(value, success) {
    try { await navigator.clipboard.writeText(value); }
    catch {
      const t = document.createElement("textarea"); t.value = value;
      document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove();
    }
    notify(success);
  }
  $("copyCard").addEventListener("click", () => copyText("6219861950186808", "شماره کارت کپی شد."));
  $("copyOrder").addEventListener("click", () => copyText(latestOrderNumber, "کد سفارش کپی شد."));

  if (!configured) $("setupAlert").hidden = false;

  $("orderForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!db) return notify("اتصال دیتابیس هنوز تنظیم نشده است.");
    const volume = cleanVolume();
    const name = $("customerName").value.trim();
    const telegram = $("telegram").value.trim().replace(/^@+/, "");
    const note = $("note").value.trim();
    if (name.length < 3) return notify("نام و نام خانوادگی را کامل وارد کن.");
    if (!/^[A-Za-z0-9_]{5,32}$/.test(telegram)) return notify("آیدی تلگرام معتبر وارد کن (۵ تا ۳۲ کاراکتر).");
    if (!$("paid").checked) return notify("ابتدا واریز مبلغ را تأیید کن.");

    const orderNumber = `NC-${new Date().toISOString().slice(0,10).replaceAll("-","")}-${Math.random().toString(36).slice(2,7).toUpperCase()}`;
    const payload = {
      order_number: orderNumber,
      customer_name: name,
      telegram_id: `@${telegram}`,
      volume_gb: volume,
      amount_toman: volume * PRICE_PER_GB,
      note: note || null,
      payment_confirmed: true,
      status: "payment_submitted"
    };
    const button = $("submitOrder");
    button.disabled = true;
    button.querySelector("span").textContent = "در حال ثبت سفارش...";
    try {
      const { error } = await db.from("orders").insert(payload);
      if (error) throw error;
      latestOrderNumber = orderNumber;
      $("newOrderNumber").textContent = orderNumber;
      $("orderForm").hidden = true;
      $("successBox").hidden = false;
      notify("سفارش با موفقیت ثبت شد.");
    } catch (error) {
      console.error(error);
      notify("ثبت سفارش انجام نشد. اتصال و تنظیمات دیتابیس را بررسی کن.");
    } finally {
      button.disabled = false;
      button.querySelector("span").textContent = "ثبت سفارش و دریافت کد پیگیری";
    }
  });

  $("newOrder").addEventListener("click", () => {
    $("orderForm").reset();
    $("volume").value = 10;
    updatePrice();
    $("successBox").hidden = true;
    $("orderForm").hidden = false;
  });

  // پنل مدیر فقط با Supabase Auth و مجوز ثبت‌شده در جدول admin_users باز می‌شود.
  const openModal = () => {
    $("adminModal").classList.add("open");
    $("adminModal").setAttribute("aria-hidden", "false");
  };
  const closeModal = () => {
    $("adminModal").classList.remove("open");
    $("adminModal").setAttribute("aria-hidden", "true");
  };
  $("adminOpen").addEventListener("click", openModal);
  $("adminClose").addEventListener("click", closeModal);
  $("adminModal").addEventListener("click", e => { if (e.target === $("adminModal")) closeModal(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });

  async function verifyAdmin() {
    if (!db) return false;
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError || !user) return false;
    const { data, error } = await db.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
    if (error || !data) return false;
    return true;
  }
  async function login() {
    if (!db) return notify("ابتدا تنظیمات Supabase را در app.js وارد کن.");
    const email = $("adminEmail").value.trim();
    const password = $("adminPassword").value;
    if (!email || !password) return notify("ایمیل و رمز عبور را وارد کن.");
    $("loginBtn").disabled = true;
    try {
      const { error } = await db.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (!(await verifyAdmin())) {
        await db.auth.signOut();
        throw new Error("این حساب دسترسی مدیر ندارد.");
      }
      $("adminLogin").hidden = true;
      $("adminDashboard").hidden = false;
      await loadOrders();
    } catch (error) {
      notify(error.message || "ورود ناموفق بود.");
    } finally { $("loginBtn").disabled = false; }
  }
  $("loginBtn").addEventListener("click", login);
  $("adminPassword").addEventListener("keydown", e => { if (e.key === "Enter") login(); });
  $("logoutBtn").addEventListener("click", async () => {
    if (db) await db.auth.signOut();
    $("adminDashboard").hidden = true;
    $("adminLogin").hidden = false;
    closeModal();
  });
  $("refreshOrders").addEventListener("click", loadOrders);

  const statusLabels = {
    payment_submitted: "پرداخت اعلام‌شده / بررسی نشده",
    payment_approved: "پرداخت تأیید شد",
    payment_rejected: "پرداخت تأیید نشد",
    config_sent: "کانفیگ ارسال شد"
  };
  function addText(parent, tag, className, value) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    el.textContent = value == null ? "" : String(value);
    parent.appendChild(el);
    return el;
  }
  async function loadOrders() {
    if (!db || !(await verifyAdmin())) return notify("نشست مدیر معتبر نیست؛ دوباره وارد شو.");
    $("ordersList").innerHTML = '<p class="empty">در حال دریافت سفارش‌ها...</p>';
    const { data, error } = await db.from("orders").select("*").order("created_at", { ascending: false });
    if (error) {
      console.error(error);
      $("ordersList").innerHTML = '<p class="empty">دریافت سفارش‌ها ناموفق بود. دسترسی دیتابیس را بررسی کن.</p>';
      return;
    }
    $("orderCount").textContent = fa(data.length);
    $("volumeCount").textContent = `${fa(data.reduce((s, o) => s + Number(o.volume_gb), 0))} GB`;
    const list = $("ordersList");
    list.replaceChildren();
    if (!data.length) return addText(list, "p", "empty", "هنوز سفارشی ثبت نشده است.");
    data.forEach(order => {
      const card = addText(list, "article", "order-card", "");
      const head = addText(card, "div", "order-card-head", "");
      addText(head, "b", "", order.customer_name);
      addText(head, "code", "", order.order_number);
      const grid = addText(card, "div", "order-grid", "");
      [
        ["حجم", `${fa(order.volume_gb)} گیگابایت`],
        ["مبلغ", `${fa(order.amount_toman)} تومان`],
        ["آیدی تلگرام", order.telegram_id],
        ["وضعیت", statusLabels[order.status] || order.status],
        ["زمان ثبت", new Date(order.created_at).toLocaleString("fa-IR")]
      ].forEach(([label, value]) => {
        const cell = addText(grid, "div", "", "");
        addText(cell, "span", "", label);
        addText(cell, "b", "", value);
      });
      if (order.note) addText(card, "div", "order-note", `توضیحات مشتری: ${order.note}`);
      const actions = addText(card, "div", "order-actions", "");
      const select = document.createElement("select");
      [["payment_submitted","در انتظار بررسی پرداخت"],["payment_approved","پرداخت تأیید شد"],["payment_rejected","پرداخت تأیید نشد"],["config_sent","کانفیگ ارسال شد"]].forEach(([v,l]) => {
        const option = document.createElement("option"); option.value = v; option.textContent = l;
        select.appendChild(option);
      });
      select.value = order.status;
      actions.appendChild(select);
      const config = document.createElement("textarea");
      config.placeholder = "متن کانفیگ یا توضیح ارسال (اختیاری؛ برای ثبت داخلی)";
      config.value = order.admin_note || "";
      actions.appendChild(config);
      const save = addText(actions, "button", "", "ذخیره وضعیت");
      save.addEventListener("click", async () => {
        save.disabled = true;
        const { error: updateError } = await db.from("orders").update({
          status: select.value, admin_note: config.value.trim() || null
        }).eq("id", order.id);
        save.disabled = false;
        if (updateError) return notify("ذخیره تغییرات ناموفق بود.");
        notify("وضعیت سفارش به‌روزرسانی شد.");
        await loadOrders();
      });
      const copyTelegram = addText(actions, "button", "", "کپی آیدی تلگرام");
      copyTelegram.addEventListener("click", () => copyText(order.telegram_id, "آیدی تلگرام کپی شد."));
    });
  }

  // اگر مدیر از قبل وارد شده باشد، فقط پس از بررسی مجوز، داشبورد نشان داده می‌شود.
  if (db) db.auth.getSession().then(async ({ data }) => {
    if (data.session && await verifyAdmin()) {
      $("adminLogin").hidden = true;
      $("adminDashboard").hidden = false;
    }
  });
  updatePrice();
})();
