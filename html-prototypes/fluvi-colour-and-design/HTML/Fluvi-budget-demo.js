(() => {
  "use strict";
  const {categories:catalog} = window.fluviHeaderData;
  const categories = [
    {key:"shopping", name:"Vásárlás", id:"color_02", icon:"cart", share:7, actual:43500, limit:63000, count:16, transaction:"Elektronikai üzlet", amount:2411},
    {key:"grocery", name:"Élelmiszer", id:"color_13", icon:"basket", share:13, actual:80800, limit:100000, count:32, transaction:"Piaccsarnok", amount:4800},
    {key:"home", name:"Lakhatás", id:"color_17", icon:"home", share:42, actual:260000, limit:300000, count:1, transaction:"Lakbér", amount:260000},
    {key:"utilities", name:"Rezsi", id:"color_21", icon:"bolt", share:23, actual:143000, limit:165000, count:12, transaction:"Villanyszámla", amount:29500},
    {key:"subscriptions", name:"Előfizetések", id:"color_20", icon:"users", share:4, actual:24800, limit:32000, count:7, transaction:"Előfizetés", amount:4590}
  ].map(category => ({...category, color:catalog.find(entry => entry.id === category.id).color}));

  function renderProgressTrack(track, segments) {
    let added = false;
    while (track.children.length < segments.length) {
      const part = document.createElement("b");
      part.style.width = "0%";
      part.style.opacity = "0";
      part.style.background = segments[track.children.length].color;
      track.append(part);
      added = true;
    }
    // Commit new zero-width segments before their first animated update.
    if (added) track.getBoundingClientRect();
    [...track.children].forEach((part,index) => {
      const segment = segments[index];
      part.style.width = `${segment?.value ?? 0}%`;
      part.style.opacity = segment?.opacity ?? 0;
      if (segment) part.style.background = segment.color;
    });
  }

  function renderLimitTrack(track, allocations = categories) {
    const budget = allocations.reduce((total, category) => total + category.limit, 0) / .82;
    const parts = allocations.flatMap(({color, actual, limit}) =>
      [[Math.min(actual,limit),1], [Math.max(0,limit-actual),.38]].map(([amount,opacity]) => {
        return {value:100*amount/budget,color,opacity};
      })
    );
    renderProgressTrack(track,parts);
    return budget ? 100*allocations.reduce((total, category) => total + category.actual, 0)/budget : 0;
  }

  const partnerSamples = {
    shopping:[["Elektronikai üzlet",55],["Ruházati üzlet",30],["Webáruház",15]],
    home:[["Bérbeadó",81],["Társasház",14],["Lakásbiztosító",5]],
    utilities:[["Áramszolgáltató",48],["Gázszolgáltató",32],["Vízművek",20]],
    grocery:[["Szupermarket",50],["Piaccsarnok",32],["Pékség",18]],
    subscriptions:[["Streaming",52],["Zenestreaming",29],["Felhőtárhely",19]],
    transport:[["Közlekedési társaság",60],["Vasúttársaság",27],["Taxi",13]]
  };
  const additionalPartners = {
    grocery:["Élelmiszerbolt","Diszkont","Zöldséges","Hentesüzlet","Kisbolt","Online élelmiszerbolt","Biobolt"]
  };
  const partnerNames = key => [...(partnerSamples[key]?.map(([name])=>name) ?? []),...(additionalPartners[key] ?? [])];
  function partnerBreakdown(key, total, color) {
    let remaining = total;
    const partners = partnerSamples[key];
    return partners.map(([name,share],index) => {
      const amount = index === partners.length-1 ? remaining : Math.round(total*share/100);
      remaining -= amount;
      return {name,share:100*amount/total,amount,color:[
        color, `color-mix(in srgb,${color} 65%, #fff)`, `color-mix(in srgb,${color} 36%, #fff)`
      ][index]};
    });
  }
  const spendShare = share => `${Math.round(share)}%`;
  function partnerArrow(category, open) {
    const button = document.createElement("button");
    button.className = "partner-arrow";
    button.type = "button";
    button.textContent = "›";
    button.setAttribute("aria-label", `${category} partnerei`);
    button.title = "Partnerbontás";
    button.addEventListener("click",open);
    return button;
  }

  window.fluviBudgetDemo = {categories,renderProgressTrack,renderLimitTrack,partnerNames,partnerBreakdown,partnerArrow,spendShare};
})();
