try {
  const root = document.documentElement;
  root.classList.toggle("reduce", localStorage.getItem("reduce") === "1");
  root.classList.toggle(
    "rail",
    innerWidth < 1200 || localStorage.getItem("fold") === "1",
  );
} catch {}
