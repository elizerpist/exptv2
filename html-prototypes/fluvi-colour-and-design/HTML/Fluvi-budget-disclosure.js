(() => {
  "use strict";
  window.mountBudgetDisclosure = (handle, panel, onChange) => {
    let expanded = handle.getAttribute("aria-expanded") === "true";
    let drag = null;
    let suppressClick = false;

    function setExpanded(value) {
      if (!value && panel.contains(document.activeElement)) handle.focus({preventScroll:true});
      expanded = value;
      panel.inert = !value;
      panel.setAttribute("aria-hidden", String(!value));
      handle.setAttribute("aria-expanded", String(value));
      handle.setAttribute("aria-label", value ? "Fejléc összecsukása" : "Fejléc lenyitása");
      onChange?.(value);
    }

    handle.addEventListener("pointerdown", event => {
      if (event.button !== 0 || drag) return;
      drag = {id:event.pointerId, y:event.clientY};
      suppressClick = false;
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener("pointerup", event => {
      if (event.pointerId !== drag?.id) return;
      const travelled = event.clientY - drag.y;
      suppressClick = Math.abs(travelled) > 24;
      drag = null;
      if (suppressClick) setExpanded(travelled > 0);
    });
    handle.addEventListener("lostpointercapture", () => { drag = null; });
    handle.addEventListener("click", event => {
      if (!suppressClick || !event.detail) setExpanded(!expanded);
      suppressClick = false;
    });
    setExpanded(expanded);
  };
})();
