(() => {
  "use strict";
  const component = document.querySelector(".bm-component");
  if (!component) return;

  const dialog = component.querySelector("#bm-dialog");
  const opener = component.querySelector(".bm-open");
  opener.hidden = false;
  opener.addEventListener("click", () => { dialog.showModal(); });
  dialog.addEventListener("close", () => { opener.focus({preventScroll: true}); });
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const {left, right, top, bottom} = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
  });

})();
