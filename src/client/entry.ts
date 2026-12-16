// One app, one page per game: load only the code of the page that is open.
const page = location.pathname.replace(/\/+$/, "") || "/";
if (page === "/bridge") {
  document.title = "Бридж · Игры";
  import("./main.tsx");
} else import("./home.tsx");

// Moving between games reloads the page: cover it with the loader at once.
const leaving = document.createElement("div");
leaving.className = "boot leaving";
leaving.innerHTML =
  '<div class="boot-deck"><i></i><i></i><i></i></div><span>Раскладываем стол…</span>';
addEventListener("click", (e) => {
  const link = (e.target as Element).closest?.("a");
  if (
    !link ||
    e.defaultPrevented ||
    e.button ||
    e.metaKey ||
    e.ctrlKey ||
    e.shiftKey ||
    link.origin !== location.origin ||
    link.pathname === location.pathname
  )
    return;
  e.preventDefault();
  document.body.append(leaving);
  setTimeout(() => location.assign(link.href), 180);
});
// Back/forward may restore this page from cache with the loader still on.
addEventListener("pageshow", () => leaving.remove());
