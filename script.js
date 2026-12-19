const STORAGE_KEY = "class207-guestbook";
const avatarChoices = ["🔥", "🌆", "🐱", "😶‍🌫️", "👺", "👾", "👻", "🐵"];
const form = document.querySelector("#guestbook-form");
const messagesElement = document.querySelector("#messages");
const statusElement = document.querySelector("#form-status");

// 從瀏覽器讀取留言；若尚無資料，顯示空白留言板。
function loadMessages() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return [];
  const messages = JSON.parse(saved);
  return Array.isArray(messages) ? messages : [];
}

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
    avatar.textContent = message.avatar;

    const content = document.createElement("div");
    const meta = document.createElement("div");
    meta.className = "message-meta";
    const name = document.createElement("span");
    name.className = "message-name";
    name.textContent = message.name;
    const time = document.createElement("time");
    time.className = "message-time";
    time.dateTime = message.createdAt;
    time.textContent = new Date(message.createdAt).toLocaleString("zh-TW");
    const text = document.createElement("p");
    text.className = "message-text";
    text.textContent = message.text;

    meta.append(name, time);
    content.append(meta, text);
    card.append(avatar, content);
    messagesElement.append(card);
  });
}

// 未來若要讓不同電腦的訪客共用留言，請在這裡將 localStorage 讀取改接 Firebase/Supabase。
let messages = loadMessages();
renderMessages(messages);

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = form.elements.name.value.trim();
  const text = form.elements.message.value.trim();
  if (!name || !text) {
    statusElement.textContent = "暱稱和留言內容都要填寫喔！";
    return;
  }

  const newMessage = {
    name,
    text,
    avatar: avatarChoices[Math.floor(Math.random() * avatarChoices.length)],
    createdAt: new Date().toISOString()
  };
  messages = [newMessage, ...messages];

  // 雲端資料庫串接位置：在此將新留言寫入 Firebase/Supabase，並以雲端資料取代下方的 localStorage。
  localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
  renderMessages(messages);
  form.reset();
  statusElement.textContent = "留言送出成功，謝謝你的祝福！";
});

// 【在這裡替換自己照片路徑】燈箱直接讀取相簿按鈕上的 data-full，不需另外維護圖片陣列。
const lightbox = document.querySelector("#lightbox");
const lightboxImage = document.querySelector("#lightbox-image");
const lightboxCaption = document.querySelector("#lightbox-caption");
document.querySelectorAll(".photo-card").forEach((photo) => {
  photo.addEventListener("click", () => {
    lightboxImage.src = photo.dataset.full;
    lightboxImage.alt = photo.querySelector("img").alt;
    lightboxCaption.textContent = photo.dataset.caption;
    lightbox.showModal();
  });
});
document.querySelector(".lightbox-close").addEventListener("click", () => lightbox.close());
lightbox.addEventListener("click", (event) => {
  if (event.target === lightbox) lightbox.close();
});