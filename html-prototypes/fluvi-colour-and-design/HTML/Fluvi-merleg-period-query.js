(() => {
  "use strict";

  const dayMs = 86400000;
  const lastYear = 9999;
  const yearsPerPage = 8;
  const storedQueriesKey = "fluvi.merleg.period-queries.v1";
  const monthName = new Intl.DateTimeFormat("hu-HU", {month:"long",timeZone:"UTC"});
  const shortMonth = new Intl.DateTimeFormat("hu-HU", {month:"short",timeZone:"UTC"});
  const dateName = new Intl.DateTimeFormat("hu-HU", {year:"numeric",month:"short",day:"numeric",timeZone:"UTC"});
  const countFormat = new Intl.NumberFormat("hu-HU");
  const weekdays = ["H","K","Sze","Cs","P","Szo","V"];

  function dateKey(year, month = 0, day = 1) {
    const date = new Date(0);
    date.setUTCFullYear(year,month,day);
    return date.getTime()/dayMs;
  }

  const dateFromKey = key => new Date(key*dayMs);
  const monthRange = (year, month) => [dateKey(year,month),dateKey(year,month+1)-1];
  const yearRange = year => [dateKey(year),dateKey(year+1)-1];
  const rangeLength = ranges => ranges.reduce((total,[start,end])=>total+end-start+1,0);

  function mergeRanges(ranges) {
    const merged = [];
    for (const [start,end] of [...ranges].sort(([a],[b])=>a-b)) {
      const last = merged.at(-1);
      if (last && start <= last[1]+1) last[1] = Math.max(last[1],end);
      else merged.push([start,end]);
    }
    return merged;
  }

  function selectionState(ranges, [start,end]) {
    if (ranges.some(([a,b])=>a <= start && b >= end)) return "true";
    return ranges.some(([a,b])=>a <= end && b >= start) ? "mixed" : "false";
  }

  function toggleRange(ranges, [start,end]) {
    if (selectionState(ranges,[start,end]) !== "true") return mergeRanges([...ranges,[start,end]]);
    const remaining = [];
    for (const [a,b] of ranges) {
      if (b < start || a > end) remaining.push([a,b]);
      else {
        if (a < start) remaining.push([a,start-1]);
        if (b > end) remaining.push([end+1,b]);
      }
    }
    return remaining;
  }

  function rangeLabel([start,end]) {
    if (start === end) return dateName.format(dateFromKey(start));
    const from = dateFromKey(start);
    const to = dateFromKey(end);
    const year = from.getUTCFullYear();
    if (year === to.getUTCFullYear()) {
      if (start === dateKey(year) && end === dateKey(year+1)-1) return String(year);
      if (from.getUTCDate() === 1 && end === monthRange(year,to.getUTCMonth())[1]) {
        const label = shortMonth.format(from);
        return `${year} · ${from.getUTCMonth() === to.getUTCMonth() ? label : `${label}–${shortMonth.format(to)}`}`;
      }
    }
    return dateName.formatRange(from,to);
  }

  function describe(ranges) {
    const labels = [];
    for (let index = 0; index < ranges.length;) {
      const first = ranges[index];
      const year = dateFromKey(first[0]).getUTCFullYear();
      const [,yearEnd] = yearRange(year);
      if (first[1] > yearEnd) {
        labels.push(rangeLabel(first));
        index++;
        continue;
      }
      const inYear = [];
      while (index < ranges.length && ranges[index][1] <= yearEnd) inYear.push(ranges[index++]);
      const months = Array.from({length:12},(_,month)=>selectionState(inYear,monthRange(year,month)));
      const excluded = months.flatMap((state,month)=>state === "false" ? [shortMonth.format(dateFromKey(dateKey(year,month)))] : []);
      if (!months.includes("mixed") && excluded.length > 0 && excluded.length <= 5) {
        labels.push(`${year} · ${excluded.join(", ")} nélkül`);
      } else {
        labels.push(...inYear.map(rangeLabel));
      }
    }
    return labels.join(" + ");
  }

  function normalizeSnapshots(snapshots) {
    return Array.isArray(snapshots) ? snapshots.filter(ranges=>Array.isArray(ranges) && ranges.length && ranges.every(range=>{
      if (!Array.isArray(range) || range.length !== 2 || !range.every(Number.isSafeInteger)) return false;
      const [start,end] = range;
      return start >= dateKey(1) && end < dateKey(lastYear+1) && start <= end;
    })).map(mergeRanges) : [];
  }

  function restoreQueries() {
    try { return normalizeSnapshots(JSON.parse(localStorage.getItem(storedQueriesKey))); }
    catch { return []; }
  }

  function mount(onChange) {
    const $ = id => document.getElementById(id);
    const dialog = $("period-query-dialog");
    const close = $("period-query-close");
    const reset = $("period-query-reset");
    const save = $("period-query-save");
    const panel = $("period-query-panel");
    const nav = $("period-query-nav");
    const grid = $("period-query-grid");
    const preview = $("period-query-selection");
    const count = $("period-query-count");
    const tabs = [...dialog.querySelectorAll("[data-query-unit]")];
    const saved = restoreQueries();
    let activeRanges = mergeRanges(saved.flat());
    let target;
    let draft;
    let unit;
    let year;
    let month;
    let firstYear;
    let today;

    function updateQueries() {
      activeRanges = mergeRanges(saved.flat());
      try { localStorage.setItem(storedQueriesKey,JSON.stringify(saved)); } catch { /* The active session still works. */ }
      onChange();
    }

    function yearPage() {
      return Math.max(1,Math.min(lastYear-yearsPerPage+1,year-3));
    }

    function navigate(step, offset) {
      if (step === "years") {
        firstYear = Math.max(1,Math.min(lastYear-yearsPerPage+1,firstYear+offset*yearsPerPage));
      } else if (step === "month") {
        const next = dateFromKey(dateKey(year,month+offset));
        year = next.getUTCFullYear();
        month = next.getUTCMonth();
        firstYear = yearPage();
      } else {
        year += offset;
        firstYear = yearPage();
      }
    }

    function stepper(step, value, previous, next, min, max) {
      const group = document.createElement("div");
      group.className = "period-query-stepper";
      const label = document.createElement("b");
      label.textContent = value;
      label.setAttribute("aria-live","polite");
      const button = (offset, marker, name, disabled) => {
        const control = document.createElement("button");
        control.type = "button";
        control.textContent = marker;
        control.dataset.queryStep = `${step}-${offset}`;
        control.setAttribute("aria-label",name);
        control.disabled = disabled;
        control.addEventListener("click",()=>{
          navigate(step,offset);
          render();
          const replacement = nav.querySelector(`[data-query-step="${control.dataset.queryStep}"]`);
          if (replacement && !replacement.disabled) replacement.focus();
          else nav.querySelector("button:not(:disabled)")?.focus();
        });
        return control;
      };
      group.append(button(-1,"‹",previous,min),label,button(1,"›",next,max));
      return group;
    }

    function tile(label, range, name = label, info = "") {
      const button = document.createElement("button");
      const [start] = range;
      button.type = "button";
      button.dataset.key = start;
      button.textContent = label;
      button.setAttribute("aria-label",info ? `${name}, ${info} kijelölve` : name);
      button.setAttribute("aria-pressed",selectionState(draft,range));
      if (info) {
        const details = document.createElement("small");
        details.textContent = info;
        button.append(details);
      }
      if (unit === "day" && start === today) button.setAttribute("aria-current","date");
      button.addEventListener("click",()=>{
        draft = toggleRange(draft,range);
        if (unit === "year") year = dateFromKey(start).getUTCFullYear();
        render();
        grid.querySelector(`[data-key="${start}"]`)?.focus();
      });
      grid.append(button);
    }

    function renderDays() {
      const [start,end] = monthRange(year,month);
      const offset = (dateFromKey(start).getUTCDay()+6)%7;
      for (const name of weekdays) {
        const heading = document.createElement("span");
        heading.textContent = name;
        heading.setAttribute("aria-hidden","true");
        grid.append(heading);
      }
      for (let index = 0; index < 42; index++) {
        const key = start+index-offset;
        if (key < start || key > end) grid.append(document.createElement("span"));
        else tile(String(key-start+1),[key,key],dateName.format(dateFromKey(key)));
      }
    }

    function renderMonths() {
      for (let index = 0; index < 12; index++) {
        const range = monthRange(year,index);
        const date = dateFromKey(range[0]);
        tile(shortMonth.format(date),range,`${year}. ${monthName.format(date)}`);
      }
    }

    function renderYears() {
      for (let index = firstYear; index < firstYear+yearsPerPage; index++) {
        const range = yearRange(index);
        const [start,end] = range;
        const covering = draft.filter(([a,b])=>a <= end && b >= start);
        let info = "";
        if (selectionState(covering,range) === "mixed") {
          const months = Array.from({length:12},(_,indexMonth)=>selectionState(covering,monthRange(index,indexMonth)));
          const fullMonths = months.filter(state=>state === "true").length;
          const days = rangeLength(covering.map(([a,b])=>[Math.max(a,start),Math.min(b,end)]));
          info = months.includes("mixed") ? `${days} nap` : `${fullMonths} hónap`;
        }
        tile(String(index),range,String(index),info);
      }
    }

    function render() {
      grid.dataset.unit = unit;
      grid.setAttribute("aria-label",{day:"Napok",month:"Hónapok",year:"Évek"}[unit]);
      for (const tab of tabs) {
        const selected = tab.dataset.queryUnit === unit;
        tab.setAttribute("aria-selected",String(selected));
        tab.tabIndex = selected ? 0 : -1;
        if (selected) panel.setAttribute("aria-labelledby",tab.id);
      }
      nav.replaceChildren();
      grid.replaceChildren();
      if (unit === "year") {
        nav.append(stepper("years",`${firstYear}–${firstYear+yearsPerPage-1}`,"Előző évcsoport","Következő évcsoport",
          firstYear === 1,firstYear === lastYear-yearsPerPage+1));
        renderYears();
      } else {
        nav.append(stepper("year",year,"Előző év","Következő év",year === 1,year === lastYear));
        if (unit === "day") {
          nav.append(stepper("month",monthName.format(dateFromKey(dateKey(year,month))),"Előző hónap","Következő hónap",
            year === 1 && month === 0,year === lastYear && month === 11));
          renderDays();
        } else renderMonths();
      }
      const hasDraft = draft.length > 0;
      count.textContent = hasDraft ? `Kijelölve · ${countFormat.format(rangeLength(draft))} nap` : "Válassz napokat, hónapokat vagy éveket.";
      preview.hidden = reset.hidden = !hasDraft;
      preview.textContent = hasDraft ? describe(draft) : "";
      save.disabled = !hasDraft;
      save.textContent = target ? "Módosítások mentése" : "Időszak mentése";
    }

    function selectTab(tab) {
      unit = tab.dataset.queryUnit;
      render();
      tab.focus();
    }

    tabs.forEach((tab,index)=>{
      tab.addEventListener("click",()=>selectTab(tab));
      tab.addEventListener("keydown",event=>{
        const next = {ArrowLeft:(index+2)%3,ArrowRight:(index+1)%3,Home:0,End:2}[event.key];
        if (next === undefined) return;
        event.preventDefault();
        selectTab(tabs[next]);
      });
    });
    close.addEventListener("click",()=>dialog.close());
    reset.addEventListener("click",()=>{
      draft = [];
      render();
      tabs.find(tab=>tab.dataset.queryUnit === unit).focus();
    });
    save.addEventListener("click",()=>{
      if (!draft.length) return;
      if (target) saved.splice(saved.indexOf(target),1,draft);
      else saved.unshift(draft);
      dialog.close();
      updateQueries();
    });

    function open(initialUnit, snapshot) {
      const now = new Date();
      today = dateKey(now.getFullYear(),now.getMonth(),now.getDate());
      target = snapshot;
      draft = snapshot ?? [];
      unit = initialUnit === "sum" ? "year" : initialUnit;
      const date = dateFromKey(snapshot?.[0][0] ?? today);
      year = date.getUTCFullYear();
      month = date.getUTCMonth();
      firstYear = yearPage();
      render();
      dialog.showModal();
      tabs.find(tab=>tab.dataset.queryUnit === unit).focus();
    }

    return {
      get snapshots() { return saved; },
      open,
      describe,
      normalizeSnapshots,
      activate(snapshots) {
        const keys = new Set(saved.map(snapshot=>JSON.stringify(snapshot)));
        const additions = [];
        for (const snapshot of snapshots) {
          const key = JSON.stringify(snapshot);
          if (keys.has(key)) continue;
          keys.add(key);
          additions.push(snapshot.map(range=>[...range]));
        }
        if (additions.length) {
          saved.unshift(...additions);
          updateQueries();
        }
        return additions.length;
      },
      includes: (year,month,day) => {
        const key = dateKey(year,month-1,day);
        return activeRanges.some(([a,b])=>a <= key && b >= key);
      },
      remove(snapshot) { saved.splice(saved.indexOf(snapshot),1); updateQueries(); },
      clear() { saved.length = 0; updateQueries(); }
    };
  }

  window.mountMerlegPeriodQuery = mount;
})();
