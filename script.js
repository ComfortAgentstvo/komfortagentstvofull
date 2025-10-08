document.addEventListener("DOMContentLoaded", () => {
  const addBtn = document.getElementById("addBtn");
  const modal = document.getElementById("modal");
  const cancelBtn = document.getElementById("cancelBtn");
  const form = document.getElementById("houseForm");
  const houseList = document.getElementById("houseList");
  const soldList = document.getElementById("soldList");
  const detailModal = document.getElementById("detailModal");
  const detailContent = document.getElementById("detailContent");
  const closeDetail = document.getElementById("closeDetail");
  const trashBtn = document.getElementById("trashBtn");
  const soldModal = document.getElementById("soldModal");
  const closeSold = document.getElementById("closeSold");
  const searchInput = document.getElementById("searchInput");

  let db;
  let editId = null;
  let allHouses = [];
  let allSoldHouses = [];
  let editImages = [];

  // Yangi IndexedDB nomi (eskisidan farqli)
  const DB_NAME = "RealEstateDB_New";
  const DB_VERSION = 1;

  const request = indexedDB.open(DB_NAME, DB_VERSION);

  request.onupgradeneeded = (event) => {
    db = event.target.result;
    const tx = event.target.transaction;

    // Uylar uchun yangi nom bilan store
    let housesStore;
    if (!db.objectStoreNames.contains("newHouses")) {
      housesStore = db.createObjectStore("newHouses", { keyPath: "id", autoIncrement: true });
      housesStore.createIndex("price_idx", "price", { unique: false });
    } else {
      housesStore = tx.objectStore("newHouses");
      if (!housesStore.indexNames.contains("price_idx")) {
        housesStore.createIndex("price_idx", "price", { unique: false });
      }
    }

    if (!db.objectStoreNames.contains("newSoldHouses")) {
      db.createObjectStore("newSoldHouses", { keyPath: "id", autoIncrement: true });
    }

    if (!db.objectStoreNames.contains("autosaveNew")) {
      db.createObjectStore("autosaveNew");
    }
  };

  request.onsuccess = (event) => {
    db = event.target.result;
    render();
  };

  request.onerror = (e) => console.error("DB xato:", e);

  addBtn.onclick = () => {
    modal.style.display = "flex";
    loadDraft();
  };

  cancelBtn.onclick = () => {
    modal.style.display = "none";
    form.reset();
    editId = null;
    editImages = [];
    clearDraft();
  };

  closeDetail.onclick = () => {
    detailModal.style.display = "none";
  };

  trashBtn.onclick = () => {
    soldModal.style.display = "flex";
    renderSold();
  };

  closeSold.onclick = () => {
    soldModal.style.display = "none";
  };

  form.onsubmit = (e) => {
    e.preventDefault();
    const data = {
      address: document.getElementById("houseAddress").value.trim(),
      price: parseInt(document.getElementById("housePrice").value) || 0,
      rooms: document.getElementById("houseRooms").value.trim(),
      size: document.getElementById("houseSize").value.trim(),
      owner: document.getElementById("houseOwner").value.trim(),
      phone: document.getElementById("housePhone").value.trim(),
      location: document.getElementById("houseLocation").value.trim() || "",
      desc: document.getElementById("houseDesc").value.trim(),
      images: []
    };

    const files = document.getElementById("houseImages").files;

    if (files.length === 0 && editImages.length > 0) {
      data.images = editImages.slice();
      saveHouse(data);
    } else if (files.length > 0) {
      let loaded = 0;
      for (let f of files) {
        const reader = new FileReader();
        reader.onload = (ev) => {
          data.images.push(ev.target.result);
          loaded++;
          if (loaded === files.length) {
            saveHouse(data);
          }
        };
        reader.readAsDataURL(f);
      }
    } else {
      saveHouse(data);
    }
  };

  function saveHouse(data) {
    const tx = db.transaction("newHouses", "readwrite");
    const store = tx.objectStore("newHouses");
    if (editId !== null) {
      data.id = editId;
      store.put(data);
      editId = null;
    } else {
      store.add(data);
    }
    tx.oncomplete = () => {
      render();
      modal.style.display = "none";
      form.reset();
      editImages = [];
      clearDraft();
    };
  }

  function debounce(func, wait) {
    let timeout;
    return function (...args) {
      clearTimeout(timeout);
      timeout = setTimeout(() => func.apply(this, args), wait);
    };
  }

  function render(filter = "") {
    houseList.innerHTML = "";
    const tx = db.transaction("newHouses", "readonly");
    const store = tx.objectStore("newHouses");

    try {
      if (filter === "") {
        store.getAll().onsuccess = (event) => {
          allHouses = event.target.result;
          renderHouses(allHouses);
        };
      } else {
        const priceIndex = store.index("price_idx");
        const numFilter = Number(filter);

        if (isNaN(numFilter)) {
          store.getAll().onsuccess = (event) => {
            allHouses = event.target.result.filter(h => h.price.toString().includes(filter));
            renderHouses(allHouses);
          };
          return;
        }

        const strLen = filter.length;
        const power = Math.max(0, 3 - strLen);
        const minRange = numFilter * Math.pow(10, power);
        const maxRange = minRange + Math.pow(10, power) - 1;
        const range = IDBKeyRange.bound(minRange, maxRange);

        const result = [];
        priceIndex.openCursor(range).onsuccess = (event) => {
          const cursor = event.target.result;
          if (cursor) {
            result.push(cursor.value);
            cursor.continue();
          } else {
            allHouses = result;
            renderHouses(allHouses);
          }
        };
      }
    } catch (err) {
      store.getAll().onsuccess = (event) => {
        allHouses = event.target.result.filter(h => h.price.toString().includes(filter));
        renderHouses(allHouses);
      };
    }
  }

  function renderHouses(houses) {
    houseList.innerHTML = "";
    if (houses.length === 0) {
      houseList.innerHTML = "<p>Uy topilmadi.</p>";
      return;
    }
    houses.forEach((h) => {
      const card = document.createElement("div");
      card.className = "card";
      card.innerHTML = `
        <h3>${h.rooms} xonali uy</h3>
        <div class="info">📞 ${h.phone}</div>
        <div class="info">📍 ${h.address}</div>
        <div class="actions">
          <button onclick="showDetail(${h.id}, false)">Ko‘rish</button>
          <button class="btn-secondary" onclick="editHouse(${h.id})">✏️</button>
          <button class="btn-danger" onclick="deleteHouse(${h.id})">🗑️</button>
          <button class="btn-secondary" onclick="sellHouse(${h.id})">Sotildi</button>
        </div>
      `;
      houseList.appendChild(card);
    });
  }

  function renderSold() {
    soldList.innerHTML = "";
    const tx = db.transaction("newSoldHouses", "readonly");
    const store = tx.objectStore("newSoldHouses");
    store.getAll().onsuccess = (event) => {
      allSoldHouses = event.target.result;
      if (allSoldHouses.length === 0) {
        soldList.innerHTML = "<p>Sotilgan uylar mavjud emas.</p>";
        return;
      }

      allSoldHouses.forEach((h) => {
        const card = document.createElement("div");
        card.className = "card";
        card.innerHTML = `
          <h3>${h.rooms} xonali uy</h3>
          <div class="info">📞 ${h.phone}</div>
          <div class="info">📍 ${h.address}</div>
          <div class="actions">
            <button onclick="showDetail(${h.id}, true)">Ko‘rish</button>
            <button class="btn-danger" onclick="deleteSoldHouse(${h.id})">🗑️</button>
          </div>
        `;
        soldList.appendChild(card);
      });
    };
  }

  const debouncedRender = debounce((e) => {
    render(e.target.value.trim());
  }, 300);

  searchInput.addEventListener("input", debouncedRender);

  window.showDetail = function (id, isSold = false) {
    const house = isSold
      ? allSoldHouses.find((x) => x.id === id)
      : allHouses.find((x) => x.id === id);
    if (!house) return;

    detailContent.innerHTML = `
      <h2>${house.rooms} xonali uy</h2>
      <p><b>Manzil:</b> ${house.address}</p>
      <p><b>Narxi:</b> $${house.price}</p>
      <p><b>Maydon:</b> ${house.size} m²</p>
      <p><b>Egasining ismi:</b> ${house.owner}</p>
      <p><b>Telefon:</b> ${house.phone}</p>
      ${house.location ? `<p><a href="${house.location}" target="_blank">📍 Lokatsiya</a></p>` : ""}
      <p><b>Tavsif:</b> ${house.desc}</p>
      <div class="detail-images">
        ${house.images?.length
          ? house.images.map(img => `<img src="${img}" alt="Uy rasmi" style="max-width:100px; margin: 5px;">`).join("")
          : "<p>Rasm mavjud emas</p>"}
      </div>
    `;
    detailModal.style.display = "flex";
  };

  window.editHouse = function (id) {
    const h = allHouses.find((x) => x.id === id);
    if (!h) return;
    document.getElementById("houseAddress").value = h.address;
    document.getElementById("housePrice").value = h.price;
    document.getElementById("houseRooms").value = h.rooms;
    document.getElementById("houseSize").value = h.size;
    document.getElementById("houseOwner").value = h.owner;
    document.getElementById("housePhone").value = h.phone;
    document.getElementById("houseLocation").value = h.location;
    document.getElementById("houseDesc").value = h.desc;
    editId = h.id;
    editImages = h.images || [];
    modal.style.display = "flex";
  };

  window.deleteHouse = function (id) {
    if (!confirm("Rostdan ham o‘chirmoqchimisiz?")) return;
    const tx = db.transaction("newHouses", "readwrite");
    const store = tx.objectStore("newHouses");
    store.delete(id);
    tx.oncomplete = () => render();
  };

  window.sellHouse = function (id) {
    if (!confirm("Uy sotildi deb belgilaysizmi?")) return;

    const tx = db.transaction(["newHouses", "newSoldHouses"], "readwrite");
    const housesStore = tx.objectStore("newHouses");
    const soldStore = tx.objectStore("newSoldHouses");

    housesStore.get(id).onsuccess = (e) => {
      const house = e.target.result;
      if (!house) return alert("Uy topilmadi!");
      soldStore.add(house);
      housesStore.delete(id);
    };

    tx.oncomplete = () => {
      render();
      alert("Uy sotildi sifatida belgilandi!");
    };
  };

  window.deleteSoldHouse = function (id) {
    if (!confirm("Sotilgan uyni o‘chirishni tasdiqlaysizmi?")) return;
    const tx = db.transaction("newSoldHouses", "readwrite");
    const store = tx.objectStore("newSoldHouses");
    store.delete(id);
    tx.oncomplete = () => renderSold();
  };

  // Avtomatik draft saqlash
  const AUTO_SAVE_STORE = "autosaveNew";

  function saveDraft() {
    const draft = {
      address: document.getElementById("houseAddress").value.trim(),
      price: document.getElementById("housePrice").value.trim(),
      rooms: document.getElementById("houseRooms").value.trim(),
      size: document.getElementById("houseSize").value.trim(),
      owner: document.getElementById("houseOwner").value.trim(),
      phone: document.getElementById("housePhone").value.trim(),
      location: document.getElementById("houseLocation").value.trim(),
      desc: document.getElementById("houseDesc").value.trim(),
      images: editImages.slice()
    };

    const tx = db.transaction(AUTO_SAVE_STORE, "readwrite");
    const store = tx.objectStore(AUTO_SAVE_STORE);
    store.put(draft, "draft");
  }

  function loadDraft() {
    const tx = db.transaction(AUTO_SAVE_STORE, "readonly");
    const store = tx.objectStore(AUTO_SAVE_STORE);
    store.get("draft").onsuccess = (e) => {
      const draft = e.target.result;
      if (!draft) return;

      document.getElementById("houseAddress").value = draft.address || "";
      document.getElementById("housePrice").value = draft.price || "";
      document.getElementById("houseRooms").value = draft.rooms || "";
      document.getElementById("houseSize").value = draft.size || "";
      document.getElementById("houseOwner").value = draft.owner || "";
      document.getElementById("housePhone").value = draft.phone || "";
      document.getElementById("houseLocation").value = draft.location || "";
      document.getElementById("houseDesc").value = draft.desc || "";
      editImages = draft.images || [];
    };
  }

  function clearDraft() {
    const tx = db.transaction(AUTO_SAVE_STORE, "readwrite");
    const store = tx.objectStore(AUTO_SAVE_STORE);
    store.delete("draft");
  }

  // Draftni har 5 soniyada saqlaymiz
  setInterval(() => {
    if (modal.style.display === "flex") saveDraft();
  }, 5000);
});
