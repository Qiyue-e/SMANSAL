import React, { useEffect } from "react";
import { createRoot } from "react-dom/client";
import { data } from "./ui";
import Login from "./Login";
import { view } from "./portal";
import Student from "./Student";
import Office from "./office/Office";
import Staff from "./Staff";

function PublicSite() {
  const { html, page, desc } = view(new URL(location.href), data.rows, {});
  useEffect(() => {
    if (!document.querySelector('meta[property="og:title"]'))
      document.title = page + " · " + data.school;
    const meta = document.createElement("meta");
    meta.name = "description";
    meta.content = desc;
    if (!document.querySelector('meta[name="description"]'))
      document.head.append(meta);
    for (const source of [
      "/motion.js",
      "/main.js",
      ...(data.tour && location.pathname === "/" ? ["/tur.js"] : []),
    ]) {
      const s = document.createElement("script");
      s.async = false;
      s.src = source;
      document.body.append(s);
    }
    if (location.hash)
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, []);
  // The shared public template escapes CMS text and search parameters before interpolation.
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}

const Page = {
  public: PublicSite,
  login: Login,
  student: Student,
  staff: Staff,
  office: Office,
}[data.screen];
if (["student", "staff", "office"].includes(data.screen)) {
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) location.reload();
  });
}
createRoot(document.getElementById("app")).render(<Page />);
