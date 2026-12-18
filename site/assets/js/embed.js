/* The embed page's height reporter: a page that embeds the form (Get Involved › "Put the
 * SPILL Form on Your Website") can size its frame to fit if it adds the script offered
 * there. The message carries a height and nothing else — never anything typed into the
 * form — so it may be posted to any parent; the receiving script checks that the message
 * came from this origin before it uses the height. Without that script the frame keeps
 * the fixed height in the pasted code and this page simply scrolls inside it. */

if (window.parent !== window) {
  let last = 0;
  const post = () => {
    const height = Math.ceil(Math.max(document.body?.scrollHeight || 0, document.documentElement?.scrollHeight || 0));
    if (!height || Math.abs(height - last) < 1) return;
    last = height;
    window.parent.postMessage({ type: "spill:resize", height }, "*");
  };
  new ResizeObserver(post).observe(document.body);
  window.addEventListener("resize", post);
  window.addEventListener("load", post);
  post();
}
