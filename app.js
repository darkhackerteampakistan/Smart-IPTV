const CHANNELS_URL = "https://raw.githubusercontent.com/foridul422/IPTV-/main/channels.json";

const state = {
  channels: [],
  filtered: [],
  currentSide: "all",
  hls: null,
  heroIndex: 0,
  favorites: JSON.parse(localStorage.getItem("foridul_favorites") || "[]"),
  recent: JSON.parse(localStorage.getItem("foridul_recent") || "[]")
};

const $ = (id) => document.getElementById(id);

const els = {
  loading: $("loadingScreen"),
  search: $("searchInput"),
  category: $("categoryFilter"),
  country: $("countryFilter"),
  liveCount: $("liveCount"),
  statTotal: $("statTotal"),
  statCategories: $("statCategories"),
  statCountries: $("statCountries"),
  statFavorites: $("statFavorites"),
  resultCount: $("resultCount"),
  sectionTitle: $("sectionTitle"),
  grid: $("channelsGrid"),
  skeleton: $("skeletonGrid"),
  empty: $("emptyState"),
  clock: $("clock"),
  playerModal: $("playerModal"),
  player: $("videoPlayer"),
  playerTitle: $("playerTitle"),
  playerInfo: $("playerInfo"),
  playerLoader: $("playerLoader"),
  qualitySelect: $("qualitySelect"),
  recentSection: $("recentSection"),
  recentGrid: $("recentGrid"),
  heroTitle: $("heroTitle"),
  heroMeta: $("heroMeta"),
  heroWatchBtn: $("heroWatchBtn")
};

document.addEventListener("DOMContentLoaded", init);

async function init() {
  bindEvents();
  startClock();
  showSkeletons();

  try {
    const res = await fetch(CHANNELS_URL, { cache: "no-store" });
    if (!res.ok) throw new Error("Could not load channels.json");

    const data = await res.json();
    state.channels = normalizeChannels(Array.isArray(data) ? data : data.channels || []);
    hydrateFilters();
    applyFilters();
    startHeroSlider();
  } catch (error) {
    console.error(error);
    els.grid.innerHTML = errorCard("Channels could not be loaded. Check channels.json URL or CORS.");
  } finally {
    els.skeleton.innerHTML = "";
    setTimeout(() => els.loading?.classList.add("hidden"), 450);
  }
}

function normalizeChannels(items) {
  return items.map((item, index) => {
    const name = item.name || item.title || item.channel_name || `Channel ${index + 1}`;
    return {
      id: item.id || slug(name) || `ch-${index}`,
      name,
      logo: item.logo || item.image || item.tvg_logo || item.thumbnail || "",
      category: item.category || item.group || item.group_title || "General",
      country: item.country || item.language || "Unknown",
      url: item.url || item.stream || item.link || item.m3u8 || "",
      featured: item.featured || index < 5
    };
  }).filter(ch => ch.url);
}

function hydrateFilters() {
  const categories = unique(state.channels.map(c => c.category));
  const countries = unique(state.channels.map(c => c.country));

  categories.forEach(cat => els.category.append(new Option(cat, cat)));
  countries.forEach(country => els.country.append(new Option(country, country)));

  els.statTotal.textContent = state.channels.length;
  els.statCategories.textContent = categories.length;
  els.statCountries.textContent = countries.length;
  els.liveCount.textContent = state.channels.length;
  updateFavoriteStat();
}

function bindEvents() {
  els.search.addEventListener("input", applyFilters);
  els.category.addEventListener("change", applyFilters);
  els.country.addEventListener("change", applyFilters);

  document.querySelectorAll(".side-link, .mobile-link").forEach(btn => {
    btn.addEventListener("click", () => {
      state.currentSide = btn.dataset.side;
      document.querySelectorAll(".side-link, .mobile-link").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(`[data-side="${state.currentSide}"]`).forEach(b => b.classList.add("active"));
      els.category.value = "all";
      applyFilters();
    });
  });

  $("closePlayer").addEventListener("click", closePlayer);
  $("fullscreenBtn").addEventListener("click", () => {
    const wrap = els.player.closest(".relative");
    if (wrap.requestFullscreen) wrap.requestFullscreen();
  });

  $("clearRecentBtn").addEventListener("click", () => {
    state.recent = [];
    saveRecent();
    renderRecent();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closePlayer();
  });
}

function applyFilters() {
  const q = els.search.value.trim().toLowerCase();
  const cat = els.category.value;
  const country = els.country.value;

  let list = [...state.channels];

  if (state.currentSide === "favorites") {
    list = list.filter(ch => state.favorites.includes(ch.id));
    els.sectionTitle.textContent = "Favorite Channels";
  } else if (state.currentSide !== "all") {
    const side = state.currentSide.toLowerCase();
    list = list.filter(ch => ch.category.toLowerCase().includes(side));
    els.sectionTitle.textContent = capitalize(state.currentSide);
  } else {
    els.sectionTitle.textContent = "All Channels";
  }

  if (q) list = list.filter(ch => `${ch.name} ${ch.category} ${ch.country}`.toLowerCase().includes(q));
  if (cat !== "all") list = list.filter(ch => ch.category === cat);
  if (country !== "all") list = list.filter(ch => ch.country === country);

  state.filtered = list;
  renderChannels(list);
}

function renderChannels(list) {
  els.resultCount.textContent = `${list.length} results`;
  els.empty.classList.toggle("hidden", list.length > 0);
  els.grid.innerHTML = list.map(channelCard).join("");

  document.querySelectorAll("[data-watch]").forEach(btn => {
    btn.addEventListener("click", () => {
      const channel = state.channels.find(ch => ch.id === btn.dataset.watch);
      if (channel) openPlayer(channel);
    });
  });

  document.querySelectorAll("[data-fav]").forEach(btn => {
    btn.addEventListener("click", () => toggleFavorite(btn.dataset.fav));
  });
}

function channelCard(ch) {
  const isFav = state.favorites.includes(ch.id);
  const logo = ch.logo || "https://placehold.co/400x240/0f172a/ffffff?text=FORIDUL+IPTV";
  return `
    <article class="channel-card fade-in">
      <span class="live-badge">LIVE</span>
      <button class="fav-btn ${isFav ? "active" : ""}" data-fav="${ch.id}" title="Favorite">★</button>
      <img class="channel-logo" loading="lazy" src="${escapeHtml(logo)}" alt="${escapeHtml(ch.name)} logo"
           onerror="this.src='https://placehold.co/400x240/0f172a/ffffff?text=FORIDUL+IPTV'">
      <div class="p-4">
        <h4 class="line-clamp-1 text-lg font-black">${escapeHtml(ch.name)}</h4>
        <div class="mt-2 flex flex-wrap gap-2 text-xs text-slate-300">
          <span class="rounded-full bg-white/10 px-2 py-1">${escapeHtml(ch.category)}</span>
          <span class="rounded-full bg-white/10 px-2 py-1">${escapeHtml(ch.country)}</span>
        </div>
        <button class="watch-btn mt-4" data-watch="${ch.id}">▶ Watch Now</button>
      </div>
    </article>
  `;
}

function openPlayer(channel) {
  els.playerModal.classList.remove("hidden");
  els.playerTitle.textContent = channel.name;
  els.playerInfo.textContent = `${channel.category} • ${channel.country}`;
  els.playerLoader.classList.remove("hidden");
  els.qualitySelect.innerHTML = `<option value="-1">Auto Quality</option>`;

  addRecent(channel);

  if (state.hls) {
    state.hls.destroy();
    state.hls = null;
  }

  els.player.pause();
  els.player.removeAttribute("src");
  els.player.load();

  if (Hls.isSupported()) {
    const hls = new Hls({
      enableWorker: true,
      lowLatencyMode: true,
      backBufferLength: 60
    });
    state.hls = hls;
    hls.loadSource(channel.url);
    hls.attachMedia(els.player);

    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      buildQualitySelector(hls);
      els.playerLoader.classList.add("hidden");
      els.player.play().catch(() => {});
    });

    hls.on(Hls.Events.ERROR, (_, data) => {
      if (data.fatal) {
        els.playerLoader.classList.add("hidden");
        alert("Stream failed to load. Please try another channel.");
      }
    });
  } else if (els.player.canPlayType("application/vnd.apple.mpegurl")) {
    els.player.src = channel.url;
    els.player.addEventListener("loadedmetadata", () => {
      els.playerLoader.classList.add("hidden");
      els.player.play().catch(() => {});
    }, { once: true });
  } else {
    els.playerLoader.classList.add("hidden");
    alert("Your browser does not support HLS playback.");
  }
}

function buildQualitySelector(hls) {
  hls.levels.forEach((level, index) => {
    const label = level.height ? `${level.height}p` : `${Math.round(level.bitrate / 1000)}kbps`;
    els.qualitySelect.append(new Option(label, index));
  });

  els.qualitySelect.onchange = () => {
    hls.currentLevel = Number(els.qualitySelect.value);
  };
}

function closePlayer() {
  els.playerModal.classList.add("hidden");
  els.player.pause();
  if (state.hls) {
    state.hls.destroy();
    state.hls = null;
  }
}

function toggleFavorite(id) {
  if (state.favorites.includes(id)) {
    state.favorites = state.favorites.filter(x => x !== id);
  } else {
    state.favorites.push(id);
  }
  localStorage.setItem("foridul_favorites", JSON.stringify(state.favorites));
  updateFavoriteStat();
  applyFilters();
}

function updateFavoriteStat() {
  els.statFavorites.textContent = state.favorites.length;
}

function addRecent(channel) {
  state.recent = [channel.id, ...state.recent.filter(id => id !== channel.id)].slice(0, 8);
  saveRecent();
  renderRecent();
}

function saveRecent() {
  localStorage.setItem("foridul_recent", JSON.stringify(state.recent));
}

function renderRecent() {
  const channels = state.recent.map(id => state.channels.find(ch => ch.id === id)).filter(Boolean);
  els.recentSection.classList.toggle("hidden", channels.length === 0);
  els.recentGrid.innerHTML = channels.slice(0, 4).map(channelCard).join("");

  els.recentGrid.querySelectorAll("[data-watch]").forEach(btn => {
    btn.addEventListener("click", () => {
      const channel = state.channels.find(ch => ch.id === btn.dataset.watch);
      if (channel) openPlayer(channel);
    });
  });

  els.recentGrid.querySelectorAll("[data-fav]").forEach(btn => {
    btn.addEventListener("click", () => toggleFavorite(btn.dataset.fav));
  });
}

function startHeroSlider() {
  const featured = state.channels.filter(c => c.featured).slice(0, 8);
  if (!featured.length) return;

  const update = () => {
    const ch = featured[state.heroIndex % featured.length];
    els.heroTitle.textContent = ch.name;
    els.heroMeta.textContent = `${ch.category} • ${ch.country} • Premium Live IPTV Channel`;
    els.heroWatchBtn.onclick = () => openPlayer(ch);
    state.heroIndex++;
  };

  update();
  setInterval(update, 5000);
}

function startClock() {
  const tick = () => {
    els.clock.textContent = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
  };
  tick();
  setInterval(tick, 1000);
}

function showSkeletons() {
  els.skeleton.innerHTML = Array.from({ length: 8 }).map(() => `<div class="skeleton"></div>`).join("");
}

function errorCard(message) {
  return `
    <div class="col-span-full rounded-3xl border border-red-500/25 bg-red-500/10 p-6 text-red-100">
      <h3 class="text-xl font-black">Loading Error</h3>
      <p class="mt-2">${message}</p>
      <p class="mt-3 text-sm text-red-200">Tip: GitHub blob links are automatically converted to raw links in this project.</p>
    </div>
  `;
}

function unique(arr) {
  return [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function slug(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (m) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[m]));
}
