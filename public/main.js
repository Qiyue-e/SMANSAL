(() => {
  const $ = (q) => document.querySelector(q),
    root = document.documentElement,
    side = $("#side"),
    menu = $("#menu"),
    shade = $("#shade"),
    panel = $("#panel"),
    reduce = $("#reduce"),
    pref = matchMedia("(prefers-reduced-motion: reduce)");
  const motion = () => !(pref.matches || root.classList.contains("reduce"));
  const save = (k, v) => {
    try {
      localStorage.setItem(k, v ? "1" : "0");
    } catch {}
  };
  const measure = (n) =>
    navigator.sendBeacon(
      "/interaksi",
      new URLSearchParams({
        event: n,
        _token: document.querySelector('meta[name="csrf-token"]').content,
      }),
    );
  if (location.pathname === "/penerimaan") measure("visit");
  document
    .querySelectorAll(".register")
    .forEach((a) => a.addEventListener("click", () => measure("apply")));
  if ($("#empty")) measure("empty");
  window.addEventListener("tour-event", (ev) => measure(ev.detail));
  $(".find").setAttribute("aria-label", "Cari informasi");
  $(".staff").setAttribute("title", "Ruang Staf");
  function switchState() {
    reduce.setAttribute("aria-checked", String(!motion()));
    if (!motion())
      document.getAnimations().forEach((a) => {
        try {
          a.finish();
        } catch {}
      });
  }
  switchState();
  pref.addEventListener("change", switchState);
  reduce.onclick = () => {
    save("reduce", root.classList.toggle("reduce"));
    switchState();
    parallax();
  };
  const fold = $("#fold");
  const syncFold = () =>
    fold.setAttribute(
      "aria-label",
      root.classList.contains("rail") ? "Buka menu" : "Lipat menu",
    );
  fold.onclick = () => {
    save("fold", root.classList.toggle("rail"));
    syncFold();
  };
  syncFold();
  function drawer(open) {
    root.classList.toggle("drawer", open);
    shade.hidden = !open;
    panel.inert = open;
    menu.setAttribute("aria-expanded", String(open));
    root.classList.toggle(
      "rail",
      (innerWidth < 1200 && !open) ||
        (innerWidth >= 1200 && localStorage.getItem("fold") === "1"),
    );
    if (open) {
      side.setAttribute("role", "dialog");
      side.setAttribute("aria-modal", "true");
      $("#close").focus();
    } else {
      side.removeAttribute("role");
      side.removeAttribute("aria-modal");
      menu.focus();
    }
    syncFold();
  }
  menu.onclick = () => drawer(true);
  $("#close").onclick = shade.onclick = () => drawer(false);
  side.addEventListener("click", (ev) => {
    if (ev.target.closest("a") && !shade.hidden) drawer(false);
  });
  matchMedia("(min-width:1200px)").addEventListener("change", () =>
    drawer(false),
  );
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !shade.hidden) drawer(false);
    if (event.key === "Tab" && !shade.hidden) {
      const items = [...side.querySelectorAll("a,button,input")].filter(
        (el) => el.offsetWidth,
      );
      if (event.shiftKey && document.activeElement === items[0]) {
        event.preventDefault();
        items.at(-1).focus();
      } else if (!event.shiftKey && document.activeElement === items.at(-1)) {
        event.preventDefault();
        items[0].focus();
      }
    }
    if (
      event.key === "/" &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.target.matches("input,textarea,select")
    ) {
      event.preventDefault();
      if (innerWidth < 1200) drawer(true);
      else if (root.classList.contains("rail")) fold.click();
      $("#side input").focus();
    }
  });
  const copy = $("#copy");
  if (copy)
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(location.href);
        copy.textContent = "Tautan disalin";
      } catch {
        prompt("Salin tautan ini", location.href);
      }
    };
  const back = $(".back");
  if (
    back &&
    document.referrer.startsWith(
      location.origin + location.pathname.split("/").slice(0, 2).join("/"),
    )
  )
    back.onclick = (ev) => {
      ev.preventDefault();
      history.back();
    };
  const facility = $(".parallax");
  function parallax() {
    if (!facility) return;
    const { top, height } = facility.parentElement.getBoundingClientRect();
    if (top > innerHeight || top + height < 0) return;
    facility.style.transform =
      motion() && innerWidth >= 768
        ? "translateY(" +
          (((innerHeight - top) / (innerHeight + height)) * 40 - 20) +
          "px)"
        : "";
  }
  if (facility) {
    parallax();
    addEventListener("scroll", parallax, { passive: true });
    addEventListener("resize", parallax);
    pref.addEventListener("change", parallax);
  }
  (() => {
    if (!window.Motion || !motion()) return;
    for (const [key, threshold] of [
      ["[data-words]", 0.25],
      [".enter", 0.15],
    ]) {
      const io = new IntersectionObserver(
        (entries) => {
          entries
            .filter((a) => a.isIntersecting)
            .forEach(({ target }) => {
              io.unobserve(target);
              if (
                !motion() ||
                target.getBoundingClientRect().top < innerHeight * 0.75 ||
                target.contains(document.activeElement)
              )
                return;
              const words = target.hasAttribute("data-words");
              if (words) {
                const str = target.textContent;
                target.setAttribute("aria-label", str);
                target.textContent = "";
                str.split(" ").forEach((w) => {
                  const el = document.createElement("span");
                  el.style.display = "inline-block";
                  el.textContent = w;
                  el.setAttribute("aria-hidden", "true");
                  target.append(el, " ");
                });
              }
              const els = [...target.children];
              els.forEach((el, i) => {
                const delay = words
                  ? i * Math.min(0.055, 0.48 / els.length)
                  : 0.065 * (i % 4);
                Motion.animate(
                  el,
                  {
                    opacity: [0, 1],
                    transform: [
                      "translateY(" + (words ? 12 : 16) + "px)",
                      "translateY(0px)",
                    ],
                  },
                  { duration: words ? 0.32 : 0.36, delay, ease: "easeOut" },
                );
                const img = el.querySelector(".cover img");
                if (img)
                  Motion.animate(
                    img,
                    { transform: ["scale(1.04)", "scale(1)"] },
                    { duration: 0.5, delay },
                  );
              });
              target.addEventListener("focusin", () =>
                target
                  .getAnimations({ subtree: true })
                  .forEach((a) => a.finish()),
              );
            });
        },
        { threshold },
      );
      document.querySelectorAll(key).forEach((el) => io.observe(el));
    }
  })();
})();
