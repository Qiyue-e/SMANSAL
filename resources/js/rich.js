import DOMPurify from "dompurify";
export const sanitize = (html) =>
  DOMPurify.sanitize(html || "", {
    ALLOWED_TAGS: [
      "p",
      "br",
      "strong",
      "b",
      "i",
      "em",
      "ul",
      "ol",
      "li",
      "blockquote",
      "h2",
      "h3",
      "a",
      "div",
    ],
    ALLOWED_ATTR: ["href"],
    ALLOW_DATA_ATTR: false,
    ALLOWED_URI_REGEXP: /^https:\/\//i,
  });
const escape = (s) =>
  String(s || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function rich(body, media = []) {
  const clean = sanitize(body);
  const template = document.createElement("template");
  template.innerHTML = clean;
  const walker = document.createTreeWalker(
    template.content,
    NodeFilter.SHOW_TEXT,
  );
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    if (!node.textContent.includes("[media:")) continue;
    const span = document.createElement("span");
    span.innerHTML = escape(node.textContent).replace(
      /\[media:(\d+)\]/g,
      (_, id) => {
        const m = media.find((a) => String(a.id) === id);
        if (!m) return "Media belum tersedia";
        const desc = escape(m.description);
        const content =
          m.kind === "video"
            ? '<video controls preload="metadata" aria-label="' +
              desc +
              '" src="/media/' +
              id +
              '">' +
              (m.caption
                ? '<track default kind="captions" srclang="id" src="data:text/vtt;charset=utf-8,' +
                  encodeURIComponent(m.caption) +
                  '">'
                : "") +
              "</video>"
            : '<img src="/media/' + id + '" alt="' + desc + '">';
        return (
          "<figure>" +
          content +
          "<figcaption>" +
          desc +
          " · " +
          escape(m.credit) +
          "</figcaption></figure>"
        );
      },
    );
    node.replaceWith(span);
  }
  return template.innerHTML;
}
