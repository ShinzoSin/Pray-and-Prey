const factions = [
  {
    name: "Humans", color: "#e7ba6d", shadow: "#523a1e", realm: "Meadow",
    description: "Hold the line with shielded infantry and longbow support. Escort a ram to break the enemy gates.",
    ability: "Rally", effect: "Shield nearby allies for a coordinated push.",
    units: ["Warden", "Longbow", "Ram"],
    art: '<path class="fill" d="m31 26 9 4 8-7 8 7 9-4-4 16 8 9-6 3 3 7-8-1-1 9-9 8-9-8-1-9-8 1 3-7-6-3 8-9z"/><path d="m35 36 13 4 13-4M33 46l10 2 2 7m18-9-10 2-2 7m-6 0 3 3 3-3m-3 3v5m-6-2 6 3 6-3m-16-9-2 6m22-6 2 6M39 65l9 7 9-7"/><path class="bright" d="m35 30 6 4 7-6 7 6 6-4-2 6-11 3-11-3z"/>'
  }, {
    name: "Dragons", color: "#e99672", shadow: "#522a22", realm: "Volcanic ground",
    description: "Fly over rough terrain and strike exposed units. Time your drakes’ fire breath to punish a clustered army.",
    ability: "Wingbeat", effect: "Vault across rough ground in a single leap.",
    units: ["Drakeguard", "Emberwing", "Cinder Drake"],
    art: '<path class="fill" d="m35 72 6-15-8-4-9-1 6-8 13-6-3-11 11 6 2-12 5 12 13-11-6 16 9-2-9 10 8 1-12 8 6 1-12 8-1 8-7 6 2-15-5 5z"/><path d="m30 48 13-5 6-5 7-1m-16 14 7-2 8 1 8-7M42 55l9-3 5 3-5 8m8-27-2 6m-7 3 4-3m-6-8-2-2"/><path class="bright" d="m40 44 7-4-2 4z"/>'
  }, {
    name: "Demons", color: "#dd8188", shadow: "#4b252f", realm: "Blight",
    description: "Trade health for an explosive assault. Restrain an exposed rival and let the Siegeborn close on their city.",
    ability: "Blood Pact", effect: "Sacrifice health to hasten nearby allies’ attacks.",
    units: ["Imp", "Chain Fiend", "Siegeborn"],
    art: '<path class="fill" d="m34 45-8-12 1-13 5 11 10 5 6-5 6 5 10-5 5-11 1 13-8 12 5 4-6 5 1 7-8 1-6 12-6-12-8-1 1-7-6-5z"/><path d="m29 32 7 9 6 1m25-10-7 9-6 1m-18 9 9 3-2-7m17 4-9 3 2-7m-5 4-3 7 3-1 3 1m-10 2 7 3 7-3m-11 5 4 4 4-4"/><path class="bright" d="m35 47 9 3-2 2-5-2zm26 0-9 3 2 2 5-2z"/>'
  }, {
    name: "Gnomes", color: "#a9c7ca", shadow: "#223f44", realm: "Workshop terraces",
    description: "Scout ahead, deploy your mortars, and keep the machines running. Preparation gives your army the advantage.",
    ability: "Field Workshop", effect: "Place a repair station for friendly machinery.",
    units: ["Rivet Scout", "Bolt Walker", "Mortar Cart"],
    art: '<path class="fill" d="m40 30 2-5h12l2 5 6 3 6 1 4 9-4 5v9l-5 3-4 7-8-1-6 6-5-6-7-1-1-8-5-5 3-6-1-9 7-2z"/><path d="m35 43 6-9h14l7 9m-13-6v5M31 48l8-4 9 3 9-3 8 4-4 9-8 1-5-6-5 6-8-1z"/><circle cx="40" cy="51" r="4"/><circle cx="56" cy="51" r="4"/><path d="m43 61 5-3 5 3-5 5z"/><path class="bright" d="m38 49 4-1-3 4zm16 0 4-1-3 4z"/>'
  }, {
    name: "Shapeshifters", color: "#9bc9a0", shadow: "#254436", realm: "Wildwood",
    description: "Scout as a swift predator, then shift to a guardian for battle. Conceal your force in the wildwood for an ambush.",
    ability: "Change Form", effect: "Switch between swift scout and durable guardian.",
    units: ["Prowler", "Barkhide", "Mimic"],
    art: '<path class="fill" d="m27 25 14 10 7-3 7 3 14-10-2 19 5 10-7-1-5 9-7 1-5 9-5-9-7-1-5-9-7 1 5-10z"/><path d="m31 32 3 11 5-5m26-6-3 11-5-5M30 48l10-2 6 7m20-5-10-2-6 7m-17-1 9 4 4 5m17-9-9 4-4 5m-5 0 3 3 3-3m-3-22v7"/><path class="bright" d="m34 47 7 2 2 4-6-3zm28 0-7 2-2 4 6-3z"/>'
  }
];

function crest(faction) {
  return `<svg class="lb-crest" viewBox="0 0 96 96" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path opacity=".33" d="m48 8 29 15v28c-2 16-13 25-29 35-16-10-27-19-29-35V23z"/><path opacity=".52" d="m48 13 25 13v24c-2 14-11 22-25 31-14-9-23-17-25-31V26z"/>${faction.art}</svg>`;
}

const brand = '<img src="./game-logo.png" alt="Pray and Prey" width="640" height="213">';

function getSaved(key) {
  try { return localStorage.getItem(key) || ""; } catch { return ""; }
}

function save(key, value) {
  try { localStorage.setItem(key, value); } catch { /* Storage is optional. */ }
}

function element(tag, className, text) {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

export function mountLobby(root, actions) {
  const inviteCode = new URL(location.href).searchParams.get("room") || "";
  let mode = inviteCode ? "join" : "public";
  let selected = factions.find(f => f.name === getSaved("pp-race")) || factions[0];
  let submitting = false;
  root.classList.add("lb-root");
  root.innerHTML = `
    <div class="lb-wrap">
      <header class="lb-header">
        <div class="lb-brand">${brand}</div>
        <div class="lb-header-actions"><button type="button" class="lb-music" id="menu-music-toggle">Mute music</button><button class="lb-guide-button" type="button"><span aria-hidden="true">?</span> Field guide</button></div>
      </header>
      <main class="lb-pick">
        <section class="lb-hero" aria-live="polite">
          <div class="lb-kicker"><b></b> Selected race</div>
          <h1 class="lb-race-name"></h1>
          <p class="lb-description"></p>
          <div class="lb-traits"><div><span>Champion skill</span><strong class="lb-skill"></strong></div><div><span>City biome</span><strong class="lb-biome"></strong></div></div>
          <div class="lb-units"></div>
        </section>
        <div class="lb-command">
          <fieldset class="lb-factions"><legend>Choose your race</legend><div class="lb-cards"></div></fieldset>
          <div class="lb-enter" role="group" aria-label="Lobby entry">
            <label class="lb-field">Player name<input name="name" placeholder="Commander" maxlength="22" autocomplete="nickname"></label>
            <label class="lb-field">Lobby<select name="mode"><option value="public">Public matchmaking</option><option value="private">Create private lobby</option><option value="join">Join by code</option></select></label>
            <label class="lb-field lb-code" hidden>Lobby code<input name="code" maxlength="16" autocapitalize="characters" autocomplete="off" placeholder="Lobby code" aria-describedby="lb-mode-help"></label>
            <div class="lb-play"><button type="button" class="lb-primary">Enter lobby</button><button class="lb-practice" type="button">Practice vs bots</button></div>
          </div><p class="lb-entry-error" role="alert" hidden></p><p class="lb-mode-help" id="lb-mode-help" hidden></p>
        </div>
      </main>
      <section class="lb-room" hidden>
        <div class="lb-kicker"><b></b> Match lobby</div><h1>Ready room</h1>
        <section class="lb-sharing" hidden><span>Lobby code</span><strong class="lb-room-code"></strong><p>Send the link to a friend, or ask them to choose Join by code and enter this code.</p><div class="lb-room-actions lb-copy-actions"><button class="lb-secondary lb-copy">Copy code</button><button class="lb-secondary lb-invite">Copy invite link</button></div><p class="lb-network" hidden>Friends on your Wi-Fi should open the host’s LAN address, then enter this code. A localhost invite link only works on this computer.</p><span class="lb-copy-status" role="status"></span></section><p class="lb-room-info"></p><ul class="lb-roster"></ul>
        <div class="lb-room-actions"><button class="lb-primary lb-ready">Ready up</button><button class="lb-subtle lb-leave">Leave</button></div>
      </section>
      <p class="lb-error" role="status" hidden></p>
    </div>
    <dialog class="lb-guide"><div class="lb-guide-top"><span class="lb-kicker">Field guide</span><button type="button" class="lb-close" aria-label="Close field guide">×</button></div><h2>Last city standing</h2>
      <p>Hunt neutral creatures with your commander, harvest their souls, and summon reinforcements near the commander. Forty animals inhabit each planet. Cleared herds stay gone. Every planet has twenty mana sources including the capitals. Explore beyond your first fountain to support a larger army.</p>
      <dl>
        <dt>Private multiplayer</dt><dd>The host chooses Create private lobby and shares the lobby code. Friends open the same game server, choose Join by code, and enter it.</dd><dt>Scout</dt><dd>Left-click or left-drag to select troops. Right-click to issue an order. Hold the middle mouse button and drag to rotate the planet. Your commander, army, and structures reveal nearby enemies.</dd>
        <dt>Listen</dt><dd>Alt-click a creature to inspect it. Local combat, construction and peaceful exploration change the instrumental score.</dd><dt>Collect souls</dt><dd>Defeated creatures leave neutral souls. A fallen summoned unit drops the souls its owner paid for it. Right-click a friendly or neutral soul to collect it instantly on arrival. Idle troops recover nearby friendly souls automatically. Right-click an enemy soul to summon a free Soul Doctor at the soul. Its cargo becomes spendable when it returns. The number shows its value, and a crest identifies the original owner.</dd>
        <dt>Soul Doctor</dt><dd>The doctor runs the soul to your citadel. It is fast and fragile. If the doctor dies, the soul drops where it fell. Right-click a dropped enemy bundle to dispatch another doctor.</dd>
        <dt>Guard a structure</dt><dd>Press G with field units selected and right-click your city or conduit. Guard duty is permanent while the post stands. Guards gain defensive bonuses at their post and accept local orders and nearby pickups inside its range.</dd>
        <dt>Sacrifice an ally</dt><dd>Press X, then right-click an allied field unit to drop its paid soul cost. Assigned guards are ineligible.</dd>
        <dt>Conquer</dt><dd>Commanders return after defeat. Cities fall permanently. Destroy the other cities while keeping yours alive.</dd>
      </dl>
      <div class="lb-audio"><label>Music <input type="range" min="0" max="100" id="guide-music"></label> <label>Effects <input type="range" min="0" max="100" id="guide-effects"></label> <button type="button" id="guide-mute"></button></div><button class="lb-primary lb-dismiss" type="button">Return</button>
    </dialog>`;

  const $ = selector => root.querySelector(selector);
  const entry = $(".lb-enter");
  const fields = Object.fromEntries([...entry.querySelectorAll("[name]")].map(field => [field.name, field]));
  const cards = $(".lb-cards");
  const dialog = $(".lb-guide");
  const error = message => {
    for(const node of [$(".lb-entry-error"), $(".lb-error")]){
      const active = node.classList.contains("lb-entry-error") === $(".lb-room").hidden;
      node.textContent = active ? message || "" : "";
      node.hidden = !node.textContent;
    }
  };

  function select(faction) {
    selected = faction;
    actions.preview?.(faction);
    save("pp-race", faction.name);
    root.style.setProperty("--lb-accent", faction.color);
    $(".lb-race-name").textContent = faction.name;
    $(".lb-description").textContent = faction.description;
    $(".lb-skill").textContent = faction.ability;
    $(".lb-skill").title = faction.effect;
    $(".lb-biome").textContent = faction.realm;
    $(".lb-units").textContent = faction.units.join("  ·  ");
    for (const card of cards.children) card.setAttribute("aria-pressed", String(card.dataset.name === faction.name));
  }

  for (const faction of factions) {
    const button = element("button", "lb-card", "");
    button.type = "button";
    button.dataset.name = faction.name;
    button.style.setProperty("--crest", faction.color);
    button.style.setProperty("--shade", faction.shadow);
    button.setAttribute("aria-label", "Choose " + faction.name);
    button.innerHTML = crest(faction) + `<span>${faction.name}</span><i class="lb-mark" aria-hidden="true"></i>`;
    button.addEventListener("click", () => select(faction));
    cards.append(button);
  }
  select(selected);

  function setMode(value) {
    mode = value;
    fields.mode.value = mode;
    $(".lb-code").hidden = mode !== "join";
    $(".lb-mode-help").hidden=mode==="public";
    $(".lb-mode-help").textContent=mode==="private"?"Create a lobby to get a code you can share.":"Ask the host for the code shown in their private lobby.";
    fields.code.required = mode === "join";
    $(".lb-play .lb-primary").textContent = {public:"Enter lobby",private:"Create lobby",join:"Join lobby"}[mode];
    error("");
  }
  fields.name.value = getSaved("pp-name");
  fields.code.value = inviteCode;
  fields.mode.addEventListener("change", () => setMode(fields.mode.value));
  setMode(mode);

  async function enter(chosenMode) {
    if (submitting) return;
    if(chosenMode==="join" && !fields.code.value.trim()){
      error("Enter the lobby code shared by the host.");fields.code.focus();return;
    }
    submitting = true;
    error("");
    const name = fields.name.value.trim() || "Commander";
    save("pp-name", name);
    const buttons = [$(".lb-play .lb-primary"), $(".lb-practice")];
    const active = buttons[Number(chosenMode === "practice")];
    const label = active.textContent;
    active.textContent = chosenMode === "practice" ? "Starting…" : "Connecting…";
    entry.setAttribute("aria-busy","true");
    const controls=[...buttons,...Object.values(fields),...cards.children];
    controls.forEach(control => { control.disabled = true; });
    try {
      await actions.enter({race:selected.name, name, mode:chosenMode, code:fields.code.value.trim().toUpperCase()});
    } catch (err) {
      error(err.message || "Could not enter the lobby.");
    } finally {
      submitting = false;
      active.textContent = label;
      entry.removeAttribute("aria-busy");
      controls.forEach(control => { control.disabled = false; });
    }
  }

  $(".lb-play .lb-primary").addEventListener("click", () => enter(mode));
  entry.addEventListener("keydown", event => {
    if(event.key==="Enter" && !event.isComposing && [fields.name,fields.code].includes(event.target)){
      event.preventDefault();enter(mode);
    }
  });
  $(".lb-practice").addEventListener("click", () => enter("practice"));
  $(".lb-ready").addEventListener("click", () => actions.ready());
  async function copy(link){
    const code=$(".lb-room-code").textContent,url=new URL(globalThis.PRAY_NETWORK?.playUrl || location.href);
    url.search="";url.hash="";url.searchParams.set("room",code);
    const value=link?url.href:code;
    try{await navigator.clipboard.writeText(value);$(".lb-copy-status").textContent=link?"Invite link copied":"Code copied";}
    catch{$(".lb-copy-status").textContent="Select and copy: "+value;}
  }
  $(".lb-invite").addEventListener("click",()=>copy(true));
  $(".lb-copy").addEventListener("click",()=>copy(false));
  $(".lb-network").hidden=!["localhost","127.0.0.1","[::1]"].includes(location.hostname);
  $(".lb-leave").addEventListener("click", () => actions.leave());
  $(".lb-guide-button").addEventListener("click", () => dialog.showModal());
  $(".lb-close").addEventListener("click", () => dialog.close());
  $(".lb-dismiss").addEventListener("click", () => dialog.close());

  function update(room, me) {
    $(".lb-pick").hidden = !!room;
    $(".lb-room").hidden = !room;
    if (!room){$(".lb-copy-status").textContent="";return;}
    $(".lb-sharing").hidden=!!room.public;
    $(".lb-copy-actions").hidden=room.players.length>=5;
    if($(".lb-room-code").textContent!==room.code)$(".lb-room-code").textContent=room.code;
    const meId = me?.id ?? me;
    const ready = room.players.filter(player => player.ready).length;
    $(".lb-room-info").textContent = `${room.players.length}/5 players  ·  ${ready} ready`;
    const rows = room.players.map(player => {
      const row = element("li", "lb-player", "");
      row.style.borderLeft = "3px solid " + player.color;
      const f = factions.find(faction => faction.name === player.race) || factions[0];
      const emblem = element("span", "lb-player-icon", "");
      emblem.style.color = f.color;
      emblem.innerHTML = crest(f);
      const identity = element("span", "lb-player-identity", "");
      identity.append(element("strong", "", player.name + (player.id === meId ? " (you)" : "")), element("small", "", player.race));
      row.append(emblem, identity, element("span", player.ready ? "lb-is-ready" : "lb-waiting", player.ready ? "Ready" : "Waiting"));
      return row;
    });
    $(".lb-roster").replaceChildren(...rows);
    $(".lb-ready").textContent = room.players.find(player => player.id === meId)?.ready ? "Cancel ready" : "Ready up";
  }

  return {
    update, error,
    show() { root.hidden = false; },
    hide() { if(dialog.open) dialog.close(); root.hidden = true; error(""); }
  };
}
