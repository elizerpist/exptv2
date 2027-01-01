(() => {
  "use strict";

  const storageKey = "fluvi.merleg.period-folders.v1";

  function mount(periodQuery, element, icon, activateSnapshots) {
    const $ = id => document.getElementById(id);
    const tray = $("period-folder-tray");
    const overflowTray = $("period-folder-overflow-tray");
    const dialog = $("period-folder-dialog");
    const title = $("period-folder-title");
    const body = $("period-folder-body");
    const close = $("period-folder-close");
    const status = $("period-folder-status");
    const folders = restoreFolders();

    function restoreFolders() {
      try {
        const stored = JSON.parse(localStorage.getItem(storageKey));
        return Array.isArray(stored) ? stored.filter(folder=>typeof folder?.name === "string" && folder.name.trim())
          .map(({name,snapshots})=>({name,snapshots:Array.isArray(snapshots)
            ? snapshots.map(normalizeSnapshot).filter(Boolean) : []})) : [];
      } catch {
        return [];
      }
    }

    function normalizeSnapshot(saved) {
      if (Array.isArray(saved) || saved?.kind === "period") {
        const [ranges] = periodQuery.normalizeSnapshots([Array.isArray(saved) ? saved : saved.ranges]);
        return ranges ? {kind:"period",ranges} : null;
      }
      const {kind,direction,category,partner} = saved ?? {};
      if ((kind !== "category" && kind !== "partner") || !["income","expense"].includes(direction)
        || typeof category?.key !== "string" || typeof category.name !== "string" || typeof category.tone !== "string"
        || (kind === "partner" && typeof partner !== "string")) return null;
      return {kind,direction,category:{key:category.key,name:category.name,tone:category.tone},partner};
    }

    function snapshotLabel(snapshot) {
      if (snapshot.kind === "period") return periodQuery.describe(snapshot.ranges);
      return snapshot.kind === "partner" ? `${snapshot.partner} · ${snapshot.category.name}` : snapshot.category.name;
    }

    function snapshotKey(snapshot) {
      return JSON.stringify(snapshot.kind === "period" ? snapshot.ranges
        : [snapshot.kind,snapshot.direction,snapshot.category.key,snapshot.partner]);
    }

    function button(text, className, action) {
      const control = element("button",className,text);
      control.type = "button";
      control.addEventListener("click",action);
      return control;
    }

    function folderButton(folder, index, action) {
      const control = button("","period-folder-button",action);
      control.dataset.periodFolder = index;
      control.title = folder.name;
      control.setAttribute("aria-label",`${folder.name}, ${folder.snapshots.length} mentett szűrő`);
      control.append(icon("folder"),element("span","",folder.name),element("small","",String(folder.snapshots.length)));
      return control;
    }

    function newFolderButton(action) {
      const control = button("","period-folder-button period-folder-add",action);
      control.dataset.periodFolder = "new";
      control.append(icon("plus"),element("span","","Új mappa"));
      return control;
    }

    function renderTrays() {
      for (const container of [tray,overflowTray]) {
        const list = element("div","period-folder-strip");
        for (const [index,folder] of folders.entries()) {
          list.append(folderButton(folder,index,()=>openFolder(folder,container)));
        }
        container.replaceChildren(newFolderButton(()=>createFolder(container)),list);
      }
    }

    function persist() {
      try { localStorage.setItem(storageKey,JSON.stringify(folders)); } catch { /* The active session still works. */ }
      renderTrays();
    }

    function storeSnapshot(folder, snapshot) {
      const copy = normalizeSnapshot(snapshot);
      if (!copy) return;
      const key = snapshotKey(copy);
      if (folder.snapshots.some(item=>snapshotKey(item) === key)) {
        status.textContent = `Ez a szűrő már a(z) ${folder.name} mappában van.`;
        return;
      }
      folder.snapshots.push(copy);
      persist();
      status.textContent = `Szűrő mentve a(z) ${folder.name} mappába.`;
    }

    function show(heading, content, focus = close) {
      title.textContent = heading;
      body.replaceChildren(content);
      if (!dialog.open) dialog.showModal();
      focus.focus({preventScroll:true});
    }

    function createFolder(container, snapshot) {
      const form = element("form","period-folder-form");
      const label = element("label","","Mappa neve");
      const input = element("input");
      const save = element("button","period-folder-primary",snapshot ? "Létrehozás és mentés" : "Mappa létrehozása");
      input.required = true;
      input.maxLength = 60;
      label.append(input);
      form.append(label,save);
      form.addEventListener("submit",event=>{
        event.preventDefault();
        const name = input.value.trim();
        if (!name) {
          input.value = "";
          input.reportValidity();
          return;
        }
        const folder = {name,snapshots:[]};
        folders.push(folder);
        if (snapshot) storeSnapshot(folder,snapshot);
        else persist();
        openFolder(folder,container);
      });
      show("Új query mappa",form,input);
    }

    function activate(snapshots) {
      dialog.close();
      const count = activateSnapshots(snapshots);
      status.textContent = count ? `${count} szűrő aktiválva.` : "A kiválasztott szűrők már aktívak.";
    }

    function openFolder(folder, container) {
      const list = element("div","ledger-filter-dialog-list period-folder-snapshots");
      for (const [index,snapshot] of folder.snapshots.entries()) {
        const name = snapshotLabel(snapshot);
        const chip = element("div","ledger-filter-chip ledger-filter-chip-active");
        chip.dataset.filterKind = snapshot.kind;
        chip.style.setProperty("--tone",snapshot.category?.tone ?? "var(--green)");
        const label = snapshot.kind === "period" ? name : `${name} (${snapshot.direction === "income" ? "Bevétel" : "Kiadás"})`;
        const apply = button("","ledger-filter-open",()=>activate([snapshot]));
        apply.title = label;
        apply.setAttribute("aria-label",`${label} aktiválása`);
        if (snapshot.kind === "period") apply.append(icon("cal"));
        apply.append(element("span","",name));
        const remove = button("×","ledger-filter-close",()=>{
          folder.snapshots.splice(index,1);
          persist();
          openFolder(folder,container);
        });
        remove.setAttribute("aria-label",`${label} eltávolítása a mappából`);
        chip.append(apply,remove);
        list.append(chip);
      }
      if (!folder.snapshots.length) list.append(element("p","","Húzz egy szűrőpillt a mappára a mentéshez."));

      const actions = element("div","period-folder-actions");
      const remove = button("Mappa törlése","period-folder-delete",()=>{
        folders.splice(folders.indexOf(folder),1);
        persist();
        dialog.close();
        container.querySelector(".period-folder-add").focus({preventScroll:true});
      });
      actions.append(remove);
      if (folder.snapshots.length) actions.append(button("Mappa alkalmazása","period-folder-primary",()=>activate(folder.snapshots)));
      const content = document.createDocumentFragment();
      content.append(list,actions);
      show(folder.name,content);
    }

    function chooseFolder(snapshot, container) {
      if (!folders.length) {
        createFolder(container,snapshot);
        return;
      }
      const options = element("div","period-folder-choices");
      options.append(newFolderButton(()=>createFolder(container,snapshot)));
      for (const [index,folder] of folders.entries()) {
        options.append(folderButton(folder,index,()=>{
          storeSnapshot(folder,snapshot);
          dialog.close();
        }));
      }
      show("Mentés mappába",options,options.firstElementChild);
    }

    function dragHandle(snapshot, inOverflow) {
      const name = snapshotLabel(snapshot);
      const container = inOverflow ? overflowTray : tray;
      const handle = button("","period-snapshot-grip",event=>{
        if (!event.detail || !didDrag) chooseFolder(snapshot,container);
      });
      handle.setAttribute("aria-label",`${name} mentése mappába`);
      handle.setAttribute("aria-haspopup","dialog");
      handle.setAttribute("aria-controls","period-folder-dialog");
      handle.title = "Húzd egy mappára, vagy koppints a mentéshez";
      handle.append(icon("grip"));
      let pointer;
      let didDrag = false;

      function dropTarget(event) {
        const target = document.elementFromPoint(event.clientX,event.clientY)?.closest("[data-period-folder]");
        return target && container.contains(target) ? target : null;
      }

      handle.addEventListener("pointerdown",event=>{
        if (!event.isPrimary || event.button !== 0 || pointer) return;
        didDrag = false;
        const listeners = new AbortController();
        const options = {capture:true,signal:listeners.signal};
        pointer = {id:event.pointerId,x:event.clientX,y:event.clientY,listeners};
        document.addEventListener("pointermove",moveDrag,options);
        document.addEventListener("pointerup",endDrag,options);
        document.addEventListener("pointercancel",endDrag,options);
        window.addEventListener("blur",clearDrag,{signal:listeners.signal});
        handle.setPointerCapture(event.pointerId);
      });
      function moveDrag(event) {
        if (event.pointerId !== pointer?.id) return;
        if (!handle.isConnected) {
          clearDrag();
          return;
        }
        if (!didDrag) {
          if (Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y) < 6) return;
          didDrag = true;
          pointer.preview = element("span","period-drag-label",name);
          pointer.preview.setAttribute("aria-hidden","true");
          (handle.closest("dialog") ?? document.body).append(pointer.preview);
          handle.parentElement.classList.add("period-snapshot-dragging");
        }
        pointer.preview.style.left = `${Math.max(6,Math.min(event.clientX+10,innerWidth-pointer.preview.offsetWidth-6))}px`;
        pointer.preview.style.top = `${Math.max(6,event.clientY-39)}px`;
        pointer.target?.classList.remove("period-folder-drop");
        pointer.target = dropTarget(event);
        pointer.target?.classList.add("period-folder-drop");
      }

      function clearDrag() {
        pointer.target?.classList.remove("period-folder-drop");
        pointer.preview?.remove();
        handle.parentElement?.classList.remove("period-snapshot-dragging");
        pointer.listeners.abort();
        pointer = null;
      }

      function endDrag(event) {
        if (event.pointerId !== pointer?.id) return;
        const target = event.type === "pointerup" && didDrag ? dropTarget(event) : null;
        clearDrag();
        if (!target) return;
        if (target.dataset.periodFolder === "new") createFolder(container,snapshot);
        else storeSnapshot(folders[Number(target.dataset.periodFolder)],snapshot);
      }

      return handle;
    }

    close.addEventListener("click",()=>dialog.close());
    renderTrays();
    tray.hidden = false;
    return {dragHandle,tray,overflowTray};
  }

  window.mountMerlegPeriodFolders = mount;
})();
