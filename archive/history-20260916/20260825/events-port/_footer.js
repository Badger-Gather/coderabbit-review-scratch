
/* ---------------------------------------------------------------- routes --- */
function page(which) {
  var d = D();
  /* RESET THE SCREEN, not just the chip. Without this, arriving at #/events
     straight from #/admin/events left S.screen on "types" and render() took
     the admin branch — the events page drew Event Settings. Only reachable in
     one navigation order, which is why it took running the ported file to
     find it. */
  S.screen = "list";
  S.chip = which === "past" ? "past" : which === "weekly" ? "weekly" : "all";
  S.view = "list";
  if (H().markEventsSeen) H().markEventsSeen();
  var host = d.h("div", { class: "ev-page", data: { slot: "events" } });
  ROOT = host;
  var wrap = d.h("div", { class: "flow" }, host);
  reload();
  return wrap;
}

BSI.pages = BSI.pages || {};
BSI.pages.events = {
  list:   function () { return page("all"); },
  past:   function () { return page("past"); },
  weekly: function () { return page("weekly"); },
  /* #/events/<id> is a real address — a bookmark, a link in a message, the
     thing Copy Link produces — and it opens the sheet over the list rather
     than being a second, differently-shaped page. */
  one: function (ctx) {
    var wrap = page("all");
    var id = ctx && ctx.params ? ctx.params.id : "";
    reload().then(function () {
      var e = S.events.filter(function (x) { return x.id === id; })[0];
      if (!e) { C().toast("Event Not Found."); return; }
      openDetails(e);
    });
    return wrap;
  },
  /* the admin pane at #/admin/events, and the two hooks app.js still calls */
  /* FIVE PANES, ONE RENDERER. app.js dispatches #/admin/events,
     #/admin/eventweekly, #/admin/eventtypes, #/admin/eventroles and
     #/admin/eventsfile here with the card id; the shell, the crumb and the side
     cards are already drawn by adminHead() and this returns the pane's ONE
     .card, which admShellFill() moves into .adm-main.
     NO .ev-page CLASS ON THIS NODE — it carries page-level layout (the reading
     measure, the section rhythm) that fought .adm-main's own padding and left
     the pane sitting at a different indent from every other admin screen. */
  admin: function (card) {
    var d = D();
    S.screen = "types";
    S.card = card || "events";
    var host = d.h("div", {});
    ROOT = host;
    reload();
    return host;
  },
  openEdit: openWizard,
  openDetails: openDetails
};

})(typeof window !== "undefined" ? window : globalThis);
