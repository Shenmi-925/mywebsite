const form = document.querySelector("#guestbook-form");
const messagesElement = document.querySelector("#messages");
const messagesStatusElement = document.querySelector("#messages-status");
const statusElement = document.querySelector("#form-status");
const photoUploadForm = document.querySelector("#photo-upload-form");
const photoUploadStatus = document.querySelector("#photo-upload-status");
const photoUploadButton = document.querySelector("#photo-upload-button");
const photoFileInput = document.querySelector("#photo-file");
const photoCaptionInput = document.querySelector("#photo-caption-input");
const photoUploaderInput = document.querySelector("#photo-uploader");
const galleryLoginNotice = document.querySelector("#gallery-login-notice");
const galleryStatus = document.querySelector("#gallery-status");
const galleryGrid = document.querySelector("#gallery-grid");
let supabaseClient = null;
let currentSession = null;
let commentsRequestId = 0;
let photosRequestId = 0;
const authForm = document.querySelector("#auth-form");
const authUser = document.querySelector("#auth-user");
const authUserEmail = document.querySelector("#auth-user-email");
const authStatus = document.querySelector("#auth-status");
const authToggle = document.querySelector("#auth-toggle");
const authPanel = document.querySelector("#auth-panel");
const guestbookLoginNotice = document.querySelector("#guestbook-login-notice");
const calendarLoginNotice = document.querySelector("#calendar-login-notice");
const calendarContent = document.querySelector("#calendar-content");
const calendarStatus = document.querySelector("#calendar-status");
const calendarElement = document.querySelector("#class-calendar");
const upcomingEventsElement = document.querySelector("#upcoming-events");
const eventForm = document.querySelector("#event-form");
const eventFormStatus = document.querySelector("#event-form-status");
const eventSubmitButton = document.querySelector("#event-submit-button");
let calendarInstance = null;
let eventsRequestId = 0;

function updateAuthUI(session) {
  const user = session?.user ?? null;
  currentSession = session;
  form.hidden = !session;
  guestbookLoginNotice.hidden = Boolean(session);
  photoUploadForm.hidden = !session;
  galleryLoginNotice.hidden = Boolean(session);
  calendarLoginNotice.hidden = Boolean(session);
  calendarContent.hidden = !session;
  if (!session) clearCalendarData();
  authForm.hidden = Boolean(session);
  authUser.hidden = !session;
  authUserEmail.textContent = user?.email ?? "";
  authToggle.textContent = session ? "帳戶" : "會員";
  authStatus.textContent = session ? "已登入" : "未登入";
  authStatus.classList.toggle("is-signed-in", Boolean(session));
}

function setAuthPanelOpen(isOpen) {
  authPanel.hidden = !isOpen;
  authToggle.setAttribute("aria-expanded", String(isOpen));
}

authToggle.addEventListener("click", () => {
  setAuthPanelOpen(authPanel.hidden);
});

document.addEventListener("click", (event) => {
  if (!authPanel.contains(event.target) && !authToggle.contains(event.target)) {
    setAuthPanelOpen(false);
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !authPanel.hidden) {
    setAuthPanelOpen(false);
    authToggle.focus();
  }
});

async function initializeAuth() {
  let sessionCheckTimeout;
  try {
    if (!window.supabase?.createClient) {
      throw new Error("Supabase SDK 載入失敗，請檢查網路連線或 CDN。");
    }

    supabaseClient = window.supabase.createClient(
      "https://eyjugbftpaspbeeyjxqb.supabase.co",
      "sb_publishable_MuS4fqRxWAsRKkV8b1C71Q_G3_k0vJZ"
    );
    supabaseClient.auth.onAuthStateChange((event, session) => {
      updateAuthUI(session);
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
        window.setTimeout(() => {
          void loadComments();
          void loadPhotos();
          if (event === "SIGNED_IN") void loadEvents();
        }, 0);
      }
    });
    void loadComments();
    void loadPhotos();

    const { data, error } = await Promise.race([
      supabaseClient.auth.getSession(),
      new Promise((_, reject) => {
        sessionCheckTimeout = window.setTimeout(
          () => reject(new Error("檢查登入狀態逾時，請重新整理後再試。")),
          15000
        );
      })
    ]);
    if (error) throw error;
    updateAuthUI(data.session);
    await Promise.all([
      loadComments(),
      loadPhotos(),
      ...(data.session ? [loadEvents()] : [])
    ]);
  } catch (error) {
    updateAuthUI(null);
    const message = error instanceof Error ? error.message : String(error);
    authStatus.textContent = `登入狀態載入失敗：${message}`;
    if (!supabaseClient) {
      messagesStatusElement.textContent = `留言載入失敗：${message}`;
      galleryStatus.textContent = `相簿載入失敗：${message}`;
    }
  } finally {
    window.clearTimeout(sessionCheckTimeout);
    if (authStatus.textContent === "檢查登入狀態中…") {
      updateAuthUI(null);
    }
  }
}

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const action = event.submitter.dataset.authAction;
  const email = authForm.elements.email.value.trim();
  const password = authForm.elements.password.value;

  if (password.length < 6) {
    alert("密碼至少需要 6 碼。");
    return;
  }

  if (!supabaseClient) {
    alert("登入服務目前無法使用，請稍後重試。");
    return;
  }

  try {
    const { data, error } = action === "signup"
      ? await supabaseClient.auth.signUp({ email, password })
      : await supabaseClient.auth.signInWithPassword({ email, password });

    if (error) {
      alert(error.message);
      return;
    }

    if (!data.session && action === "signup") {
      alert("註冊成功！請至信箱完成驗證後再登入。");
    }
  } catch (error) {
    alert(error.message);
  }
});

document.querySelector("#auth-signout").addEventListener("click", async () => {
  if (!supabaseClient) {
    alert("登入服務目前無法使用，請稍後重試。");
    return;
  }

  try {
    const { error } = await supabaseClient.auth.signOut();
    if (error) {
      alert(error.message);
      return;
    }
    updateAuthUI(null);
  } catch (error) {
    alert(error.message);
  }
});

// 建立留言卡片時使用 textContent，避免把訪客輸入當成 HTML 執行。
function renderMessages(messages) {
  messagesElement.replaceChildren();
  if (messages.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "還沒有留言，來當第一位留言的朋友吧！";
    messagesElement.append(empty);
    return;
  }

  messages.forEach((message) => {
    const card = document.createElement("article");
    card.className = "message-card";

    const avatar = document.createElement("span");
    avatar.className = "avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = "💬";

    const content = document.createElement("div");
    const meta = document.createElement("div");
    meta.className = "message-meta";
    const name = document.createElement("span");
    name.className = "message-name";
    name.textContent = message.nickname;
    const time = document.createElement("time");
    time.className = "message-time";
    time.dateTime = message.created_at;
    time.textContent = new Date(message.created_at).toLocaleString("zh-TW");
    const text = document.createElement("p");
    text.className = "message-text";
    text.textContent = message.content;

    meta.append(name, time);
    content.append(meta, text);
    card.append(avatar, content);
    messagesElement.append(card);
  });
}

async function loadComments() {
  const requestId = ++commentsRequestId;
  if (!supabaseClient) {
    messagesStatusElement.textContent = "留言載入失敗：Supabase 連線尚未建立。";
    return;
  }

  messagesStatusElement.textContent = "正在載入留言…";
  try {
    const { data, error } = await supabaseClient
      .from("comments")
      .select("id, created_at, nickname, content")
      .order("created_at", { ascending: false });

    if (requestId !== commentsRequestId) return;
    if (error) {
      messagesStatusElement.textContent = `留言載入失敗：${error.message}`;
      return;
    }

    renderMessages(data ?? []);
    messagesStatusElement.textContent = "";
  } catch (error) {
    if (requestId === commentsRequestId) {
      messagesStatusElement.textContent = `留言載入失敗：${error.message}`;
    }
  }
}

async function compressPhoto(file) {
  const imageBitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1920 / Math.max(imageBitmap.width, imageBitmap.height));
    const canvas = document.createElement("canvas");
    const width = Math.max(1, Math.round(imageBitmap.width * scale));
    const height = Math.max(1, Math.round(imageBitmap.height * scale));
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");
    if (!context) throw new Error("無法建立圖片壓縮畫布。");
    context.imageSmoothingQuality = "high";
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.drawImage(imageBitmap, 0, 0, width, height);

    const compressedBlob = await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("圖片轉換 JPEG 失敗。"));
      }, "image/jpeg", 0.85);
    });
    if (compressedBlob.type !== "image/jpeg") {
      throw new Error("瀏覽器無法將圖片轉換為 JPEG。");
    }
    return compressedBlob;
  } finally {
    imageBitmap.close();
  }
}

function renderPhotos(photos) {
  galleryGrid.replaceChildren();
  if (photos.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "相簿目前還沒有照片，登入後上傳第一張吧！";
    galleryGrid.append(empty);
    return;
  }

  photos.forEach((photo) => {
    const card = document.createElement("article");
    card.className = "photo-card";
    card.dataset.full = photo.image_url;
    card.dataset.caption = photo.caption ?? "";

    const preview = document.createElement("button");
    preview.className = "photo-preview";
    preview.type = "button";
    preview.setAttribute("aria-label", `放大預覽：${photo.caption || "班級照片"}`);

    const image = document.createElement("img");
    image.src = photo.image_url;
    image.alt = photo.caption || "班級相簿照片";
    image.loading = "lazy";

    const caption = document.createElement("span");
    caption.className = "photo-caption";
    caption.textContent = photo.caption || "未命名照片";
    preview.append(image, caption);

    const uploader = document.createElement("span");
    uploader.className = "photo-uploader";
    uploader.textContent = `上傳者：${photo.uploader || "未提供"}`;

    const downloadButton = document.createElement("button");
    downloadButton.className = "download-button";
    downloadButton.type = "button";
    downloadButton.textContent = "下載照片";
    downloadButton.addEventListener("click", () => {
      void downloadPhoto(photo);
    });

    const actions = document.createElement("div");
    actions.className = "photo-actions";
    actions.append(downloadButton);
    card.append(preview, uploader, actions);
    galleryGrid.append(card);
  });
}

async function loadPhotos() {
  const requestId = ++photosRequestId;
  if (!supabaseClient) {
    galleryStatus.textContent = "相簿載入失敗：Supabase 連線尚未建立。";
    return;
  }

  galleryStatus.textContent = "正在載入相簿…";
  try {
    const { data, error } = await supabaseClient
      .from("photos")
      .select("id, created_at, image_url, caption, uploader")
      .order("created_at", { ascending: false });

    if (requestId !== photosRequestId) return;
    if (error) {
      galleryStatus.textContent = `相簿載入失敗：${error.message}`;
      return;
    }

    renderPhotos(data ?? []);
    galleryStatus.textContent = "";
  } catch (error) {
    if (requestId === photosRequestId) {
      galleryStatus.textContent = `相簿載入失敗：${error.message}`;
    }
  }
}

function clearCalendarData() {
  eventsRequestId += 1;
  upcomingEventsElement.replaceChildren();
  calendarStatus.textContent = "";
  eventForm.reset();
  eventFormStatus.textContent = "";
  if (calendarInstance) {
    calendarInstance.destroy();
    calendarInstance = null;
  }
  calendarElement.replaceChildren();
}

function formatEventDate(value) {
  return new Intl.DateTimeFormat("zh-TW", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}

function renderUpcomingEvents(events) {
  const now = new Date();
  const upcoming = events
    .filter((event) => {
      const eventDate = new Date(event.event_date);
      return Number.isFinite(eventDate.getTime()) && eventDate >= now;
    })
    .sort((a, b) => new Date(a.event_date) - new Date(b.event_date))
    .slice(0, 3);

  upcomingEventsElement.replaceChildren();
  if (upcoming.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "目前沒有即將到來的活動。";
    upcomingEventsElement.append(empty);
    return;
  }

  const today = new Date();
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  upcoming.forEach((event) => {
    const eventDate = new Date(event.event_date);
    const eventDayUtc = Date.UTC(eventDate.getFullYear(), eventDate.getMonth(), eventDate.getDate());
    const daysRemaining = Math.round((eventDayUtc - todayUtc) / 86400000);
    const card = document.createElement("article");
    card.className = "upcoming-card";

    const title = document.createElement("h4");
    title.textContent = event.title;
    const time = document.createElement("time");
    time.dateTime = event.event_date;
    time.textContent = formatEventDate(event.event_date);
    const description = document.createElement("p");
    description.className = "upcoming-description";
    description.textContent = event.description || "沒有備註";
    const countdown = document.createElement("span");
    countdown.className = "countdown-badge";
    countdown.textContent = daysRemaining === 0 ? "今天" : `還有 ${daysRemaining} 天`;

    card.append(title, time, description, countdown);
    upcomingEventsElement.append(card);
  });
}

function renderCalendar(events) {
  if (!window.FullCalendar?.Calendar) {
    calendarStatus.textContent = "行事曆載入失敗：FullCalendar 套件無法載入。";
    return;
  }

  const calendarEvents = events
    .filter((event) => Number.isFinite(new Date(event.event_date).getTime()))
    .map((event) => ({
      id: String(event.id),
      title: event.title,
      start: event.event_date,
      extendedProps: { description: event.description ?? "" }
    }));

  if (!calendarInstance) {
    const baseLocale = window.FullCalendar.Shared.F.find((locale) => locale.code === "zh-tw");
    if (!baseLocale) {
      calendarStatus.textContent = "行事曆載入失敗：繁體中文語系無法載入。";
      return;
    }
    const zhTwLocale = {
      ...baseLocale,
      prevText: "上個月",
      nextText: "下個月",
      todayText: "今天",
      monthText: "月檢視",
      listText: "列表檢視"
    };

    calendarInstance = new window.FullCalendar.Calendar(calendarElement, {
      initialView: "dayGridMonth",
      locale: "zh-tw",
      locales: [zhTwLocale],
      headerToolbar: {
        left: "prev,next today",
        center: "title",
        right: "dayGridMonth,listMonth"
      },
      height: "auto",
      dayMaxEvents: true,
      events: calendarEvents,
      eventClick(info) {
        const eventTime = info.event.start
          ? info.event.start.toLocaleString("zh-TW")
          : "未提供時間";
        const description = info.event.extendedProps.description || "無備註";
        alert(`活動：${info.event.title}\n時間：${eventTime}\n備註：${description}`);
      }
    });
    calendarInstance.render();
    return;
  }

  calendarInstance.removeAllEventSources();
  calendarInstance.addEventSource(calendarEvents);
}

async function loadEvents() {
  const requestId = ++eventsRequestId;
  if (!supabaseClient || !currentSession) return;
  if (!window.FullCalendar?.Calendar) {
    calendarStatus.textContent = "行事曆載入失敗：FullCalendar 套件無法載入。";
    return;
  }

  calendarStatus.textContent = "正在載入活動…";
  try {
    const { data, error } = await supabaseClient
      .from("events")
      .select("id, created_at, title, event_date, description")
      .order("event_date", { ascending: true });

    if (requestId !== eventsRequestId || !currentSession) return;
    if (error) {
      calendarStatus.textContent = `活動載入失敗：${error.message}`;
      return;
    }

    const events = data ?? [];
    renderUpcomingEvents(events);
    renderCalendar(events);
    if (!calendarStatus.textContent.startsWith("行事曆載入失敗")) {
      calendarStatus.textContent = "";
    }
  } catch (error) {
    if (requestId === eventsRequestId) {
      calendarStatus.textContent = `活動載入失敗：${error.message}`;
    }
  }
}

async function downloadPhoto(photo) {
  try {
    const response = await fetch(photo.image_url);
    if (!response.ok) throw new Error(`下載失敗（HTTP ${response.status}）。`);

    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const downloadLink = document.createElement("a");
    const safeId = String(photo.id ?? "photo").replace(/[^a-zA-Z0-9_-]/g, "");
    const extension = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "image/gif": "gif",
      "image/avif": "avif"
    }[blob.type] || "jpg";
    downloadLink.href = objectUrl;
    downloadLink.download = `class207-${safeId || "photo"}.${extension}`;
    document.body.append(downloadLink);
    downloadLink.click();
    downloadLink.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    galleryStatus.textContent = "";
  } catch (error) {
    galleryStatus.textContent = `照片下載失敗：${error.message}`;
  }
}

photoUploadForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const file = photoFileInput.files?.[0];
  const caption = photoCaptionInput.value.trim();
  const uploader = photoUploaderInput.value.trim();

  if (!file) {
    photoUploadStatus.textContent = "請先選擇一張照片。";
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    photoUploadStatus.textContent = "照片大小不可超過 5 MB。";
    return;
  }
  if (!file.type.startsWith("image/")) {
    photoUploadStatus.textContent = "請選擇有效的圖片檔案。";
    return;
  }
  if (!caption || !uploader) {
    photoUploadStatus.textContent = "請填寫照片說明與上傳者名字。";
    return;
  }
  if (!currentSession || !supabaseClient) {
    photoUploadStatus.textContent = "請先登入後再上傳照片。";
    return;
  }

  const originalButtonText = photoUploadButton.textContent;
  photoUploadButton.disabled = true;
  photoUploadButton.textContent = "壓縮並上傳中...";
  photoUploadStatus.textContent = "正在壓縮照片並上傳…";
  try {
    const compressedFile = await compressPhoto(file);
    console.info("相簿圖片壓縮完成", {
      beforeKB: Number((file.size / 1024).toFixed(1)),
      afterKB: Number((compressedFile.size / 1024).toFixed(1))
    });
    const fileName = `${Date.now()}_${Math.random().toString(36).slice(2)}.jpg`;
    const { error: uploadError } = await supabaseClient.storage
      .from("album")
      .upload(fileName, compressedFile, { contentType: "image/jpeg" });
    if (uploadError) throw uploadError;

    const { data: publicUrlData } = supabaseClient.storage
      .from("album")
      .getPublicUrl(fileName);
    if (!publicUrlData?.publicUrl) {
      throw new Error("無法取得照片公開網址。");
    }

    const { error: insertError } = await supabaseClient
      .from("photos")
      .insert({ image_url: publicUrlData.publicUrl, caption, uploader });
    if (insertError) {
      throw new Error(`圖片已上傳，但相簿資料儲存失敗：${insertError.message}`);
    }

    photoUploadForm.reset();
    photoUploadStatus.textContent = "照片上傳成功！";
    await loadPhotos();
  } catch (error) {
    photoUploadStatus.textContent = `照片上傳失敗：${error.message}`;
  } finally {
    photoUploadButton.disabled = false;
    photoUploadButton.textContent = originalButtonText;
  }
});

eventForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const title = eventForm.elements.title.value.trim();
  const eventDate = new Date(eventForm.elements.event_date.value);
  const description = eventForm.elements.description.value.trim();

  if (!title || !Number.isFinite(eventDate.getTime())) {
    eventFormStatus.textContent = "請填寫活動名稱與有效的日期時間。";
    return;
  }
  if (!supabaseClient || !currentSession) {
    eventFormStatus.textContent = "請先登入後再新增活動。";
    return;
  }

  const originalButtonText = eventSubmitButton.textContent;
  eventSubmitButton.disabled = true;
  eventSubmitButton.textContent = "新增中...";
  eventFormStatus.textContent = "";
  try {
    const { error } = await supabaseClient
      .from("events")
      .insert({
        title,
        event_date: eventDate.toISOString(),
        description
      });

    if (error) {
      eventFormStatus.textContent = `活動新增失敗：${error.message}`;
      return;
    }

    eventForm.reset();
    eventFormStatus.textContent = "活動新增成功！";
    await loadEvents();
  } catch (error) {
    eventFormStatus.textContent = `活動新增失敗：${error.message}`;
  } finally {
    eventSubmitButton.disabled = false;
    eventSubmitButton.textContent = originalButtonText;
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = form.elements.name.value.trim();
  const text = form.elements.message.value.trim();
  if (!name || !text) {
    statusElement.textContent = "暱稱和留言內容都要填寫喔！";
    return;
  }

  if (!currentSession) {
    statusElement.textContent = "※ 請先登入帳號後再發表留言";
    return;
  }
  if (!supabaseClient) {
    statusElement.textContent = "留言服務目前無法使用，請稍後再試。";
    return;
  }

  try {
    const { error } = await supabaseClient
      .from("comments")
      .insert({ nickname: name, content: text });

    if (error) {
      statusElement.textContent = `留言送出失敗：${error.message}`;
      return;
    }

    form.reset();
    statusElement.textContent = "留言送出成功，謝謝你的祝福！";
    await loadComments();
  } catch (error) {
    statusElement.textContent = `留言送出失敗：${error.message}`;
  }
});

initializeAuth();

// 【在這裡替換自己照片路徑】燈箱直接讀取相簿按鈕上的 data-full，不需另外維護圖片陣列。
const lightbox = document.querySelector("#lightbox");
const lightboxImage = document.querySelector("#lightbox-image");
const lightboxCaption = document.querySelector("#lightbox-caption");
galleryGrid.addEventListener("click", (event) => {
  if (event.target.closest(".download-button")) return;
  const photo = event.target.closest(".photo-card");
  if (!photo || !galleryGrid.contains(photo)) return;
  lightboxImage.src = photo.dataset.full;
  lightboxImage.alt = photo.querySelector("img").alt;
  lightboxCaption.textContent = photo.dataset.caption;
  lightbox.showModal();
});
document.querySelector(".lightbox-close").addEventListener("click", () => lightbox.close());
lightbox.addEventListener("click", (event) => {
  if (event.target === lightbox) lightbox.close();
});