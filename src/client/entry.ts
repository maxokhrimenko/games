// One app, one page per game: load only the code of the page that is open.
const page = location.pathname.replace(/\/+$/, "") || "/";
if (page === "/bridge") {
  document.title = "Бридж · Игры";
  import("./main.tsx");
} else import("./home.tsx");
