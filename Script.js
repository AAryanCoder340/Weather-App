const WMO = {
  0: ["Clear Sky", "clear"],
  1: ["Mainly Clear", "few-clouds"],
  2: ["Partly Cloudy", "cloudy"],
  3: ["Overcast", "overcast"],
  45: ["Foggy", "fog"],
  48: ["Icy Fog", "fog"],
  51: ["Light Drizzle", "drizzle"],
  53: ["Moderate Drizzle", "drizzle"],
  55: ["Dense Drizzle", "drizzle"],
  61: ["Slight Rain", "rain"],
  63: ["Moderate Rain", "rain"],
  65: ["Heavy Rain", "heavy-rain"],
  71: ["Slight Snow", "snow"],
  73: ["Moderate Snow", "snow"],
  75: ["Heavy Snow", "snow"],
  77: ["Snow Grains", "snow"],
  80: ["Slight Showers", "rain"],
  81: ["Moderate Showers", "heavy-rain"],
  82: ["Violent Showers", "heavy-rain"],
  85: ["Snow Showers", "snow"],
  86: ["Heavy Snow Showers", "snow"],
  95: ["Thunderstorm", "thunder"],
  96: ["Thunderstorm w/ Hail", "thunder"],
  99: ["Thunderstorm w/ Hail", "thunder"],
};

const BG_THEMES = {
  clear: ["#0c1a2e", "#1a2e4a", "#0c1220"],
  "few-clouds": ["#0c1a2e", "#162238", "#0c1428"],
  cloudy: ["#141c2a", "#1e2838", "#101820"],
  overcast: ["#111820", "#1a2230", "#0e151e"],
  fog: ["#151e2a", "#1e2a38", "#111825"],
  drizzle: ["#0e1928", "#162034", "#0a141e"],
  rain: ["#0a1622", "#121e2e", "#08101a"],
  "heavy-rain": ["#080e18", "#101820", "#060c14"],
  snow: ["#141e30", "#1e2c42", "#101825"],
  thunder: ["#0a0e18", "#12162a", "#080c14"],
};

let unit = "C";
let currentWeather = null;
let geoCache = {};
let suggestTimer = null;

const searchInput = document.getElementById("searchInput");
const suggestionsEl = document.getElementById("suggestions");
const statusMsg = document.getElementById("statusMsg");
const btnC = document.getElementById("btnC");
const btnF = document.getElementById("btnF");
const searchBtn = document.getElementById("searchBtn");
const geoBtn = document.getElementById("geoBtn");

btnC.addEventListener("click", () => setUnit("C"));
btnF.addEventListener("click", () => setUnit("F"));
searchBtn.addEventListener("click", doSearch);
geoBtn.addEventListener("click", useGeolocation);

function setUnit(nextUnit) {
  unit = nextUnit;
  btnC.classList.toggle("active", nextUnit === "C");
  btnF.classList.toggle("active", nextUnit === "F");
  if (currentWeather) renderWeather(currentWeather);
}

function toF(celsius) {
  return Math.round((celsius * 9) / 5 + 32);
}

function dispTemp(celsius) {
  return unit === "C" ? Math.round(celsius) : toF(celsius);
}

function unitLabel() {
  return unit === "C" ? "°C" : "°F";
}

function updateClock() {
  const now = new Date();
  document.getElementById("clockBadge").textContent =
    now.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    }) +
    "  " +
    now.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });
}

updateClock();
setInterval(updateClock, 30000);

function showStatus(msg, type = "loading") {
  statusMsg.className = `status-msg ${type}`;
  statusMsg.innerHTML =
    type === "loading" ? `<span class="spinner"></span>${msg}` : msg;
}

function clearStatus() {
  statusMsg.className = "status-msg";
  statusMsg.innerHTML = "";
}

async function geocode(query) {
  if (geoCache[query]) return geoCache[query];

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=5&language=en&format=json`;
  const res = await fetch(url);
  const data = await res.json();
  geoCache[query] = data.results || [];
  return geoCache[query];
}

searchInput.addEventListener("input", () => {
  clearTimeout(suggestTimer);
  const q = searchInput.value.trim();

  if (q.length < 2) {
    suggestionsEl.classList.remove("active");
    return;
  }

  suggestTimer = setTimeout(async () => {
    try {
      const results = await geocode(q);
      if (!results.length) {
        suggestionsEl.classList.remove("active");
        return;
      }

      suggestionsEl.innerHTML = results
        .slice(0, 5)
        .map((r) => {
          const display = `${r.name}${r.admin1 ? ", " + r.admin1 : ""}${r.country ? ", " + r.country : ""}`;
          const safeDisplay = display.replace(/</g, "&lt;").replace(/>/g, "&gt;");
          return `
            <div class="suggestion-item" data-lat="${r.latitude}" data-lon="${r.longitude}" data-city="${encodeURIComponent(r.name)}" data-country="${encodeURIComponent(r.country || "")}" data-admin="${encodeURIComponent(r.admin1 || "")}">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7z"></path>
              </svg>
              <div><strong>${safeDisplay.split(",")[0]}</strong>${safeDisplay.includes(",") ? safeDisplay.substring(safeDisplay.indexOf(",")) : ""}</div>
            </div>
          `;
        })
        .join("");

      suggestionsEl.classList.add("active");
    } catch (error) {
      suggestionsEl.classList.remove("active");
    }
  }, 300);
});

suggestionsEl.addEventListener("click", async (event) => {
  const item = event.target.closest(".suggestion-item");
  if (!item) return;

  const city = decodeURIComponent(item.dataset.city);
  const country = decodeURIComponent(item.dataset.country);
  const admin = decodeURIComponent(item.dataset.admin);
  const label = `${city}${admin ? ", " + admin : ""}`;

  suggestionsEl.classList.remove("active");
  searchInput.value = city;
  await fetchWeather(Number(item.dataset.lat), Number(item.dataset.lon), label, country);
});

searchInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") doSearch();
  if (e.key === "Escape") suggestionsEl.classList.remove("active");
});

document.addEventListener("click", (e) => {
  if (!e.target.closest(".search-wrap")) {
    suggestionsEl.classList.remove("active");
  }
});

async function doSearch() {
  const q = searchInput.value.trim();
  if (!q) return;

  suggestionsEl.classList.remove("active");
  showStatus("Searching…");

  try {
    const results = await geocode(q);
    if (!results.length) {
      showStatus("City not found. Try a different name.", "error");
      return;
    }

    const r = results[0];
    const cityLabel = `${r.name}${r.admin1 ? ", " + r.admin1 : ""}`;
    await fetchWeather(r.latitude, r.longitude, cityLabel, r.country || "");
  } catch (error) {
    showStatus("Network error. Please try again.", "error");
  }
}

function useGeolocation() {
  if (!navigator.geolocation) {
    showStatus("Geolocation not supported.", "error");
    return;
  }

  showStatus("Detecting your location…");

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const { latitude: lat, longitude: lon } = pos.coords;
      try {
        const res = await fetch(`https://geocoding-api.open-meteo.com/v1/reverse?latitude=${lat}&longitude=${lon}&language=en`);
        const data = await res.json();
        const city = data?.results?.[0]?.name || "Your Location";
        const country = data?.results?.[0]?.country || "";
        await fetchWeather(lat, lon, city, country);
      } catch (error) {
        await fetchWeather(lat, lon, "Your Location", "");
      }
    },
    () => showStatus("Location access denied.", "error")
  );
}

async function fetchWeather(lat, lon, city, country) {
  showStatus("Loading weather data…");

  try {
    const params = new URLSearchParams({
      latitude: lat,
      longitude: lon,
      current: "temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,surface_pressure,visibility",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max",
      timezone: "auto",
      forecast_days: 7,
      wind_speed_unit: "kmh",
    });

    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
    const data = await res.json();

    clearStatus();
    currentWeather = { data, city, country, lat, lon };
    renderWeather(currentWeather);
  } catch (error) {
    showStatus("Failed to load weather. Check your connection.", "error");
  }
}

function renderWeather({ data, city, country }) {
  const c = data.current;
  const d = data.daily;
  const code = c.weather_code;
  const [desc, type] = WMO[code] || ["Unknown", "clear"];

  const theme = BG_THEMES[type] || BG_THEMES.clear;
  const bg = document.getElementById("bg");
  bg.style.background = `linear-gradient(135deg, ${theme[0]} 0%, ${theme[1]} 50%, ${theme[2]} 100%)`;

  document.getElementById("cityName").textContent = city;
  document.getElementById("countryTag").textContent = country;
  document.getElementById("tempValue").textContent = dispTemp(c.temperature_2m);
  document.getElementById("tempUnit").textContent = unitLabel();
  document.getElementById("conditionText").textContent = desc;
  document.getElementById("feelsLike").textContent = `${dispTemp(c.apparent_temperature)}${unitLabel()}`;
  document.getElementById("statHumidity").textContent = `${c.relative_humidity_2m}%`;
  document.getElementById("statWind").textContent = `${Math.round(c.wind_speed_10m)} km/h`;
  document.getElementById("statVis").textContent = c.visibility != null
    ? c.visibility >= 1000
      ? `${Math.round(c.visibility / 1000)} km`
      : `${c.visibility} m`
    : "N/A";
  document.getElementById("statPressure").textContent = `${Math.round(c.surface_pressure)} hPa`;

  renderIcon(document.getElementById("mainIcon"), type, 100);
  document.getElementById("mainCard").classList.add("visible");

  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const row = document.getElementById("forecastRow");
  row.innerHTML = d.time
    .map((t, i) => {
      const date = new Date(t);
      const dayName = i === 0 ? "Today" : days[date.getDay()];
      return `
        <div class="forecast-day">
          <div class="fc-day-name">${dayName}</div>
          <svg class="fc-icon" viewBox="0 0 60 60" id="fc${i}"></svg>
          <div class="fc-high">${dispTemp(d.temperature_2m_max[i])}°</div>
          <div class="fc-low">${dispTemp(d.temperature_2m_min[i])}°</div>
        </div>
      `;
    })
    .join("");

  document.getElementById("forecastSection").classList.add("visible");

  d.time.forEach((_, i) => {
    const [, fType] = WMO[d.weather_code[i]] || ["", "clear"];
    renderIcon(document.getElementById(`fc${i}`), fType, 60);
  });

  const uv = d.uv_index_max[0] ?? 0;
  document.getElementById("uvValue").textContent = Math.round(uv);
  document.getElementById("uvLabel").textContent = uvCategory(uv);
  document.getElementById("uvIndicator").style.left = `${Math.min((uv / 11) * 100, 100)}%`;

  document.getElementById("sunriseTime").textContent = formatTime(d.sunrise[0]);
  document.getElementById("sunsetTime").textContent = formatTime(d.sunset[0]);

  const now = new Date();
  const sr = new Date(d.sunrise[0]);
  const ss = new Date(d.sunset[0]);
  const progress = Math.min(Math.max((now - sr) / (ss - sr), 0), 1);
  const angle = Math.PI * progress;
  const sx = 5 + progress * 90;
  const sy = 45 - Math.sin(angle) * 50;
  const sunCircle = document.getElementById("sunPos");
  sunCircle.setAttribute("cx", sx.toFixed(1));
  sunCircle.setAttribute("cy", sy.toFixed(1));

  document.getElementById("extraRow").classList.add("visible");
}

function uvCategory(value) {
  if (value < 3) return "Low";
  if (value < 6) return "Moderate";
  if (value < 8) return "High";
  if (value < 11) return "Very High";
  return "Extreme";
}

function formatTime(iso) {
  const d = new Date(iso);
  return d.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function renderIcon(svgEl, type, size) {
  const s = size;
  const cx = s / 2;
  const cy = s / 2;
  const r = s * 0.13;

  svgEl.setAttribute("viewBox", `0 0 ${s} ${s}`);
  svgEl.innerHTML = "";

  const mk = (tag, attrs) => {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    return el;
  };

  const add = (el) => svgEl.appendChild(el);
  const style = (el, cssText) => {
    el.setAttribute("style", cssText);
    return el;
  };

  const sun = (x, y, rad, rays = true) => {
    add(mk("circle", { cx: x, cy: y, r: rad, fill: "#FFD166", opacity: "0.95" }));
    if (rays) {
      const rLen = rad * 0.55;
      for (let i = 0; i < 8; i++) {
        const a = (i * 45 * Math.PI) / 180;
        const x1 = x + Math.cos(a) * (rad + 3);
        const y1 = y + Math.sin(a) * (rad + 3);
        const x2 = x + Math.cos(a) * (rad + 3 + rLen);
        const y2 = y + Math.sin(a) * (rad + 3 + rLen);
        const line = mk("line", {
          x1,
          y1,
          x2,
          y2,
          stroke: "#FFD166",
          "stroke-width": rad * 0.18,
          "stroke-linecap": "round",
          opacity: "0.75",
        });
        style(line, `animation: iconSpin ${1.5 + i * 0.05}s linear infinite`);
        add(line);
      }
    }
  };

  const cloud = (x, y, w, opacity = 1) => {
    const h = w * 0.42;
    const g = mk("g", { opacity });
    const blob = (bx, by, br) => g.appendChild(mk("circle", { cx: bx, cy: by, r: br, fill: "rgba(200,215,230,0.9)" }));
    blob(x + w * 0.22, y + h * 0.4, w * 0.28);
    blob(x + w * 0.5, y + h * 0.2, w * 0.25);
    blob(x + w * 0.72, y + h * 0.4, w * 0.22);
    g.appendChild(
      mk("rect", {
        x: x + w * 0.04,
        y: y + h * 0.35,
        width: w * 0.92,
        height: h * 0.45,
        rx: w * 0.15,
        fill: "rgba(200,215,230,0.9)",
      })
    );
    add(g);
  };

  const rain = (bx, by, count, color = "rgba(120,170,220,0.85)") => {
    for (let i = 0; i < count; i++) {
      const rx = bx + (i - (count - 1) / 2) * (size * 0.08);
      const line = mk("line", {
        x1: rx,
        y1: by,
        x2: rx - size * 0.025,
        y2: by + size * 0.1,
        stroke: color,
        "stroke-width": size * 0.025,
        "stroke-linecap": "round",
        opacity: "0.9",
      });
      style(line, `animation: fall 0.9s ${i * 0.15}s linear infinite`);
      add(line);
    }
  };

  const snow = (bx, by, count) => {
    for (let i = 0; i < count; i++) {
      const sx = bx + (i - (count - 1) / 2) * (size * 0.08);
      const flake = mk("circle", {
        cx: sx,
        cy: by + size * 0.04,
        r: size * 0.028,
        fill: "rgba(200,230,255,0.9)",
      });
      style(flake, `animation: fall ${0.8 + i * 0.1}s ${i * 0.2}s ease-in infinite`);
      add(flake);
    }
  };

  switch (type) {
    case "clear":
      sun(cx, cy, r * 1.35);
      break;

    case "few-clouds":
      sun(cx - s * 0.1, cy - s * 0.05, r * 0.95);
      cloud(cx - s * 0.05, cy, s * 0.65, 1);
      break;

    case "cloudy":
      cloud(cx - s * 0.04, cy - s * 0.07, s * 0.55, 0.5);
      cloud(cx - s * 0.08, cy + s * 0.04, s * 0.72, 1);
      break;

    case "overcast":
      cloud(cx - s * 0.08, cy - s * 0.05, s * 0.75, 0.45);
      cloud(cx - s * 0.1, cy + s * 0.05, s * 0.78, 0.9);
      break;

    case "fog":
      for (let i = 0; i < 4; i++) {
        const y = cy - s * 0.1 + i * s * 0.08;
        const w = s * (0.55 + (i % 2) * 0.1);
        add(
          mk("line", {
            x1: cx - w / 2,
            y1: y,
            x2: cx + w / 2,
            y2: y,
            stroke: "rgba(180,195,210,0.6)",
            "stroke-width": s * 0.04,
            "stroke-linecap": "round",
          })
        );
      }
      break;

    case "drizzle":
      cloud(cx - s * 0.08, cy - s * 0.1, s * 0.72);
      rain(cx, cy + s * 0.22, 3, "rgba(140,180,220,0.7)");
      break;

    case "rain":
      cloud(cx - s * 0.08, cy - s * 0.12, s * 0.72);
      rain(cx, cy + s * 0.22, 4);
      break;

    case "heavy-rain":
      cloud(cx - s * 0.08, cy - s * 0.12, s * 0.72);
      rain(cx - s * 0.02, cy + s * 0.22, 5);
      break;

    case "snow":
      cloud(cx - s * 0.08, cy - s * 0.12, s * 0.72);
      snow(cx, cy + s * 0.24, 4);
      break;

    case "thunder": {
      cloud(cx - s * 0.08, cy - s * 0.12, s * 0.72);
      rain(cx + s * 0.04, cy + s * 0.18, 3, "rgba(100,140,200,0.7)");
      add(
        mk("path", {
          d: `M${cx - s * 0.04} ${cy + s * 0.18} L${cx - s * 0.1} ${cy + s * 0.36} L${cx} ${cy + s * 0.3} L${cx - s * 0.04} ${cy + s * 0.46} L${cx + s * 0.1} ${cy + s * 0.28} L${cx + s * 0.02} ${cy + s * 0.28} Z`,
          fill: "#FFD700",
          opacity: "0.9",
        })
      );
      break;
    }

    default:
      sun(cx, cy, r * 1.35);
  }
}

window.addEventListener("load", () => {
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lon } = pos.coords;
        try {
          const res = await fetch(`https://geocoding-api.open-meteo.com/v1/reverse?latitude=${lat}&longitude=${lon}&language=en`);
          const data = await res.json();
          const city = data?.results?.[0]?.name || "Your Location";
          const country = data?.results?.[0]?.country || "";
          await fetchWeather(lat, lon, city, country);
        } catch (error) {
          await fetchWeather(lat, lon, "Your Location", "");
        }
      },
      () => {
        fetchWeather(28.6139, 77.209, "New Delhi", "India");
      }
    );
  } else {
    fetchWeather(28.6139, 77.209, "New Delhi", "India");
  }
});
