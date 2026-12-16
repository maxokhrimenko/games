// One app, one page per game: load only the code of the page that is open.
// The styles are imported here so the build links them in <head> for the first paint.
import "./style.css";

document.documentElement.classList.add("intro");
// Long enough for a slow first load to finish its entrance; swaps after that do not replay it.
setTimeout(() => document.documentElement.classList.remove("intro"), 2500);

const page = location.pathname.replace(/\/+$/, "") || "/";
if (page === "/bridge") {
  document.title = "Бридж · Игры";
  import("./main.tsx");
} else if (page === "/domino") {
  document.title = "Домино · Игры";
  import("./domino/app.tsx");
} else import("./home.tsx");

// Moving between games reloads the page: let the current one fade out first.
addEventListener("click", (e) => {
  const link = (e.target as Element).closest?.("a");
  if (
    !link ||
    e.defaultPrevented ||
    e.button ||
    e.metaKey ||
    e.ctrlKey ||
    e.shiftKey ||
    link.origin !== location.origin
  )
    return;
  e.preventDefault();
  if (link.pathname === location.pathname) return;
  document.documentElement.classList.add("leaving");
  setTimeout(() => location.assign(link.href), 160);
});
// Back/forward may restore this page from cache mid-fade.
addEventListener("pageshow", () =>
  document.documentElement.classList.remove("leaving"),
);
