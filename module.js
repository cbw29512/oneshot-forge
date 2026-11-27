const PACKAGE_PREFIX = "oneshot-forge:package:";
const LAST_ADVENTURE_KEY = "oneshot-forge:last-adventure";
const ADVENTURE_PACKS = window.ONE_SHOT_ADVENTURES;
if (!ADVENTURE_PACKS) throw new Error("Adventure registry failed to load.");
const DEFAULT_ADVENTURE = ADVENTURE_PACKS["the-lantern-below"];

const el = id => document.getElementById(id);
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
}[char]));

function readLocal(key) {
  try { return localStorage.getItem(key); }
  catch { return null; }
}

async function loadAdventure() {
  const params = new URLSearchParams(location.search);
  const requestedId = params.get("id") || readLocal(LAST_ADVENTURE_KEY);
  if (requestedId) {
    const raw = readLocal(PACKAGE_PREFIX + requestedId);
    if (raw) {
      try { return JSON.parse(raw); } catch {}
    }
    if (ADVENTURE_PACKS[requestedId]) {
      const response = await fetch(ADVENTURE_PACKS[requestedId]);
      if (response.ok) return response.json();
    }
  }
  const response = await fetch(DEFAULT_ADVENTURE);
  if (!response.ok) throw new Error("Could not load an adventure.");
  return response.json();
}

function list(values) {
  return (values || []).map(value => "<li>" + esc(value) + "</li>").join("");
}

function renderMeta(adventure) {
  const m = adventure.metadata;
  el("module-title").textContent = m.title;
  document.title = m.title + " — One-Shot Forge";
  el("module-subtitle").textContent = adventure.quest.objective;
  if (el("module-run-link")) el("module-run-link").href = "run.html?id=" + encodeURIComponent(m.id);
  if (el("module-printouts-link")) el("module-printouts-link").href = "print.html?id=" + encodeURIComponent(m.id);
  el("cover-pitch").textContent = adventure.setup?.pitch || adventure.quest.stakes;
  el("cover-meta").innerHTML = [
    "Level " + m.partyLevel,
    m.partySize + " players",
    Math.round(m.durationMinutes/60) + " hours",
    ...(m.tone || [])
  ].map(value => '<span class="meta-chip">' + esc(value) + '</span>').join("");

  const requiredClues = adventure.clues.filter(clue => clue.required).length;
  el("glance-grid").innerHTML = [
    ["Objective", adventure.quest.objective],
    ["Stakes", adventure.quest.stakes],
    ["Deadline", adventure.quest.deadline],
    ["Structure", adventure.scenes.length + " scenes • " + adventure.encounters.length + " encounters • " + requiredClues + " required revelations"]
  ].map(([label,value]) =>
    '<div class="glance-card"><strong>' + esc(label) + '</strong><span>' + esc(value) + '</span></div>'
  ).join("");

  el("adventure-summary").textContent = adventure.setup?.gmSummary || adventure.quest.objective;
  const truth = (adventure.truth?.facts || []).map(fact => fact.text).join(" ");
  el("adventure-background").textContent =
    truth || "The adventure's background is established by its central quest, NPC motives, and hidden truths.";

  el("running-notes").innerHTML =
    '<div class="gm-box"><ul>' +
    '<li>Keep the deadline visible: <b>' + esc(adventure.quest.deadline) + '</b>.</li>' +
    '<li>Required revelations have backup delivery sources. Never stall the adventure because one clue source was missed.</li>' +
    '<li>Reward clever bypasses. Preserve established facts, not a predetermined route.</li>' +
    '<li>Reserve approximately ' + esc(adventure.pacing?.bossReserveMinutes || "?") + ' minutes for the finale.</li>' +
    '</ul></div>';
}

function renderNpcs(adventure) {
  el("npc-appendix").innerHTML = adventure.npcs.map(npc => {
    const dialogue = (npc.tableDialogue || []).slice(0, 3);
    const reactions = npc.reactions || {};
    return '<article class="npc-card">' +
      '<h3>' + statButton(npc.name) + '</h3>' +
      (npc.description ? '<p class="npc-description">' + esc(npc.description) + '</p>' : '') +
      '<p><span class="label">Role.</span> ' + esc(npc.role) + '</p>' +
      '<p><span class="label">Voice.</span> ' + esc((npc.voiceCues || []).join("; ")) + '</p>' +
      '<p><span class="label">Wants now.</span> ' + esc((npc.wants || []).join("; ")) + '</p>' +
      '<p><span class="label">Knows.</span> ' + esc((npc.knows || []).join("; ")) + '</p>' +
      (dialogue.length ? '<div class="npc-say"><span class="label">Ready lines.</span>' +
        dialogue.map(line => '<blockquote>' + esc(line) + '</blockquote>').join("") + '</div>' : '') +
      ((reactions.agreement || reactions.refusal || reactions.accusation || reactions.danger) ?
        '<div class="npc-reactions"><span class="label">Reactions.</span><ul>' +
        (reactions.agreement ? '<li><b>Agree:</b> ' + esc(reactions.agreement) + '</li>' : '') +
        (reactions.refusal ? '<li><b>Refuse:</b> ' + esc(reactions.refusal) + '</li>' : '') +
        (reactions.accusation ? '<li><b>Accuse:</b> ' + esc(reactions.accusation) + '</li>' : '') +
        (reactions.danger ? '<li><b>Danger:</b> ' + esc(reactions.danger) + '</li>' : '') +
        '</ul></div>' : '') +
      '<p><span class="label">Use in play.</span> ' + esc(npc.questFunction || npc.role) + '</p>' +
      '</article>';
  }).join("");
}

function renderFlow(adventure) {
  const nodes = [];
  adventure.scenes.forEach((scene,index) => {
    if (index) nodes.push('<span class="flow-arrow">→</span>');
    nodes.push('<span class="flow-node">' + (index+1) + '. ' + esc(scene.title) + '</span>');
  });
  el("flow-map").innerHTML = nodes.join("");
}

function statButton(name) {
  return '<button type="button" class="npc-link" data-stat="' + esc(name) + '">' + esc(name) + '</button>';
}
function editionSections(text) {
  const body = String(text || "").replace(/\r\n/g, "\n").trim();
  if (!body) return [];
  const markers = ["\n\n2024 (SRD 5.2.1).", "\n\nHOMEBREW — Bell Avatar of Serevath. Gargantuan Beast"];
  const cuts = markers.map(marker => body.indexOf(marker)).filter(index => index > 0);
  if (!cuts.length) {
    return [
      { heading: "2014", text: body },
      { heading: "2024", text: body }
    ];
  }
  const cut = Math.min(...cuts);
  return [
    { heading: "2014", text: body.slice(0, cut).trim() },
    { heading: "2024", text: body.slice(cut).trim() }
  ];
}
function creatureAppendixHtml(creature) {
  return '<h4>' + esc(creature.name) + '</h4>' + editionSections(creature.statBlock).map(section =>
    '<h5 class="edition-heading">' + esc(section.heading) + '</h5>' +
    '<pre class="stat-block">' + esc(section.text) + '</pre>'
  ).join("");
}
function statPopupHtml(encounter, adventure) {
  const m = encounter.mechanics || {};
  const quick = ((adventure && adventure.quickrun && adventure.quickrun.encounters) || [])
    .find(item => item.id === encounter.id);
  const creatures = (quick && quick.creatures) || [];
  return '<h3>' + esc(encounter.name) + '</h3>' +
    '<p class="muted">' + esc(encounter.type || "Creature") + '</p>' +
    '<div class="statline">' +
      '<div><span>AC</span><b>' + esc(m.ac || "—") + '</b></div>' +
      '<div><span>HP</span><b>' + esc(m.hpEach || "—") + '</b></div>' +
      '<div><span>Count</span><b>' + esc(m.count || "1") + '</b></div>' +
      '<div><span>Save DC</span><b>' + esc(m.saveDC || "—") + '</b></div>' +
    '</div>' +
    '<p><span class="label">Attack.</span> ' + esc(m.basicAttack || "No attack listed.") + '</p>' +
    (m.attacksPerTurn > 1 ? '<p><span class="label">Multiattack.</span> ' + esc(m.attacksPerTurn) + '</p>' : '') +
    '<p><span class="label">Trait.</span> ' + esc(m.signature || encounter.special || "—") + '</p>' +
    creatures.map(creatureAppendixHtml).join("");
}
function encounterBlock(encounter) {
  return '<div class="encounter-block">' +
    '<h3>' + statButton(encounter.name) + '</h3>' +
    '<p><span class="label">' + esc(encounter.type || "Encounter") + '.</span> ' + esc(encounter.summary || "") + '</p>' +
    (encounter.objective ? '<p><span class="label">Objective.</span> ' + esc(encounter.objective) + '</p>' : '') +
    '<p class="muted">Combat numbers are in the appendix. Click the name.</p>' +
    '<p><span class="label">Resolution.</span> ' + esc(encounter.resolution || "") + '</p>' +
    (encounter.talkOut ? '<p><span class="label">Talk-out.</span> ' + esc(encounter.talkOut) + '</p>' : '') +
    (encounter.bypass ? '<p><span class="label">Bypass.</span> ' + esc(encounter.bypass) + '</p>' : '') +
    '</div>';
}
function renderStatAppendix(adventure) {
  let host = document.getElementById("stat-appendix");
  if (!host) {
    host = document.createElement("section");
    host.id = "stat-appendix";
    host.innerHTML = "<h2>Appendix: stat blocks</h2><div class='appendix-grid'></div>";
    document.querySelector("main").appendChild(host);
  }
  const blocks = (adventure.encounters || []).filter(e => e.mechanics && e.name);
  host.querySelector(".appendix-grid").classList.add("stat-appendix-grid");
  host.querySelector(".appendix-grid").innerHTML = blocks.map(e =>
    '<article class="npc-card" id="stat-' + esc(e.id) + '">' + statPopupHtml(e, adventure) + '</article>'
  ).join("") || "<p>No combat blocks in this adventure.</p>";
  window.__statBlocks = Object.fromEntries(blocks.map(e => [e.name, statPopupHtml(e, adventure)]));
}
function openStat(name) {
  let pop = document.getElementById("stat-pop");
  if (!pop) {
    pop = document.createElement("div");
    pop.id = "stat-pop";
    pop.innerHTML = '<div class="stat-pop-card" role="dialog"><button type="button" class="stat-pop-close">Close</button><div class="stat-pop-body"></div></div>';
    document.body.appendChild(pop);
    pop.addEventListener("click", event => { if (event.target === pop || event.target.classList.contains("stat-pop-close")) pop.hidden = true; });
  }
  pop.querySelector(".stat-pop-body").innerHTML = (window.__statBlocks || {})[name] || "<p>No combat block for " + esc(name) + ".</p>";
  pop.hidden = false;
}

function renderScenes(adventure) {
  el("scene-chapters").innerHTML = adventure.scenes.map((scene,index) => {
    const location = adventure.locations.find(item => item.id === scene.locationId);
    const encounters = (scene.encounterIds || [])
      .map(id => adventure.encounters.find(item => item.id === id))
      .filter(Boolean);
    const clues = (scene.clueIds || [])
      .map(id => adventure.clues.find(item => item.id === id))
      .filter(Boolean);
    const puzzles = (adventure.puzzles || []).filter(item => item.locationId === scene.locationId);
    const exits = (scene.exits || [])
      .map(id => adventure.scenes.find(item => item.id === id)?.title)
      .filter(Boolean);

    const runSteps = (scene.runSteps || []).length
      ? '<div class="run-order"><p class="label">Run this stage in order</p><ol>' +
        scene.runSteps.map(step => '<li><b>' + esc(step.title || "Step") + '.</b> ' + esc(step.text || "") + '</li>').join("") +
        '</ol>' + (scene.advanceWhen ? '<p class="move-on"><b>Move on when:</b> ' + esc(scene.advanceWhen) + '</p>' : '') + '</div>'
      : (scene.advanceWhen ? '<div class="run-order"><p class="move-on"><b>Move on when:</b> ' + esc(scene.advanceWhen) + '</p></div>' : '');

    return '<article class="scene-chapter">' +
      '<div class="scene-headline"><div>' +
        '<div class="scene-number">Scene ' + (index+1) + (new Set((adventure.pacing && adventure.pacing.optionalOrder) || []).has(scene.id) ? " (optional)" : "") + '</div>' +
        '<h2>' + esc(scene.title) + '</h2>' +
      '</div><div class="scene-meta">' + esc(scene.estimatedMinutes || "?") + ' min • ' + esc(scene.pacingClass || "core") + '</div></div>' +
      '<div class="scene-objective"><span class="label">Objective.</span> ' + esc(scene.purpose || "") + '</div>' +
      '<p><span class="label">Location.</span> ' + esc(location?.name || "Unspecified") + '</p>' +
      (location?.description ? '<p class="location-description">' + esc(location.description) + '</p>' : '') +
      runSteps +
      '<h3>Read Aloud</h3>' +
      '<div class="boxed-text">' + esc(scene.readAloud || "No boxed text.") + '</div>' +
      '<h3>GM Guidance</h3>' +
      '<div class="gm-box"><ul>' + list(scene.gmNotes || []) + '</ul></div>' +
      (clues.length ? '<h3>Revelations</h3>' + clues.map(clue =>
        '<div class="clue-card"><b>' + esc(clue.revelation) + '</b><ul>' + list(clue.sources) + '</ul></div>'
      ).join("") : '') +
      (puzzles.length ? '<h3>Puzzle</h3>' + puzzles.map(puzzle =>
        '<div class="gm-box"><p><b>' + esc(puzzle.name) + '</b></p><p>' + esc(puzzle.prompt) + '</p><p><span class="label">Solution.</span> ' + esc(puzzle.solution) + '</p><p><span class="label">Fail forward.</span> ' + esc(puzzle.failForward) + '</p></div>'
      ).join("") : '') +
      (encounters.length ? '<h3>Encounters</h3>' + encounters.map(encounterBlock).join("") : '') +
      (exits.length ? '<h3>Development</h3><p>From here, the party can continue to ' + esc(exits.join(" or ")) + '.</p>' : '<h3>Development</h3><p>This scene concludes the adventure.</p>') +
      '</article>';
  }).join("");
}

function renderClues(adventure) {
  el("clue-matrix").innerHTML = '<div class="clue-grid">' + adventure.clues.map(clue =>
    '<article class="clue-card">' +
      '<h3>' + esc(clue.required ? "Required Revelation" : "Optional Revelation") + '</h3>' +
      '<p><b>' + esc(clue.revelation) + '</b></p>' +
      '<p class="label">Available from:</p><ul>' + list(clue.sources) + '</ul>' +
    '</article>'
  ).join("") + '</div>';
}

function renderEndings(adventure) {
  el("ending-list").innerHTML = adventure.endings.map(ending =>
    '<article class="ending-card">' +
      '<h3>' + esc(ending.name) + '</h3>' +
      '<p><span class="label">Trigger.</span> ' + esc(ending.condition) + '</p>' +
      '<p><span class="label">Result.</span> ' + esc(ending.result) + '</p>' +
    '</article>'
  ).join("");
}

function renderRecovery(adventure) {
  el("recovery-guide").innerHTML = adventure.recovery.routes.map(route =>
    '<article class="recovery-card">' +
      '<h3>' + esc(route.trigger) + '</h3>' +
      '<p>' + esc(route.response) + '</p>' +
      '<p><span class="label">State change.</span> ' + esc((route.stateChanges || []).join(" ")) + '</p>' +
    '</article>'
  ).join("");
}

function waitImagesThenPrint(root) {
  const imgs = [...(root || document).querySelectorAll("img")];
  const pending = imgs.filter(i => !i.complete);
  let done = false;
  const go = () => { if (done) return; done = true; window.print(); };
  if (!pending.length) { setTimeout(go, 200); return; }
  let n = pending.length;
  const tick = () => { if (--n <= 0) go(); };
  pending.forEach(i => { i.addEventListener("load", tick); i.addEventListener("error", tick); });
  setTimeout(go, 3000);
}

function renderQuickStart(adventure) {
  const host = el("dm-quick-start");
  if (!host) return;
  if (adventure?.metadata?.id !== "the-wedding-that-never-ends") {
    host.remove();
    return;
  }
  const scenes = adventure.scenes || [];
  const total = scenes.reduce((sum, scene) => sum + (Number(scene.estimatedMinutes) || 0), 0);
  const optional = new Set((adventure.pacing && adventure.pacing.optionalOrder) || []);
  const rows = scenes.map((scene, index) => {
    const location = (adventure.locations || []).find(item => item.id === scene.locationId);
    const cut = optional.has(scene.id) ? "Optional. Skip if behind" : "";
    return "<tr><td>" + (index + 1) + (optional.has(scene.id) ? " optional" : "") + "</td><td>" + esc(scene.title) + "</td><td>" +
      esc(scene.estimatedMinutes) + " min</td><td>" + esc(location ? location.name : "") +
      "</td><td>" + esc(cut) + "</td></tr>";
  }).join("");
  const cuts = ((adventure.pacing && adventure.pacing.cutOrder) || []).map(line => esc(line)).join(" ");
  host.innerHTML =
    '<p class="brand">ONE-SHOT FORGE · ONE PAGE</p>' +
    "<h2>DM quick start</h2>" +
    "<p><b>Premise.</b> " + esc(adventure.setup && adventure.setup.pitch) + "</p>" +
    "<p><b>What ends it.</b> " + esc(adventure.quest && adventure.quest.objective) + " " +
      esc(adventure.quest && adventure.quest.stakes) + "</p>" +
    "<p><b>Sheets.</b> Six level-5 guests, in a 2014 packet and a 2024 packet. Three players: Soren, Maren, and Quill. Four: add Lark. Five: add Bram. Six: add Cade. Print the packet that matches the table.</p>" +
    '<table><thead><tr><th></th><th>Scene</th><th>Time</th><th>Where</th><th>3.5-hour spine</th></tr></thead><tbody>' +
      rows + "</tbody></table>" +
    "<p><b>Timing.</b> The table is the 3.5-hour spine, " + total + " minutes. A Return adds a 5-minute montage and does not replay the ferry, the channel, or the harbor. " + cuts + "</p>" +
    "<p><b>The loop.</b> Midnight, or a wipe dealt by the Bell Avatar, returns everyone to the Little Promise at 3 in the afternoon. Do not replay the ferry, the channel, and the harbor. Run a 5-minute montage: they wake on the ferry, Pip says Veyra in sight, and the boat is already at the quay. Raise the failed-return count by 1 before that line, then start at the quay, where the raid is, or at the scene they choose, with what they remember. They keep memories, clues, plans, narrative scars, and that count. The morning body is restored. That is not a long rest. The same lie fails the next time, with no roll. A failed Stealth check is not a wipe. The wipe starts only when they deal damage to the avatar, cast at it, or declare the fight. It does not chase past 30 feet beyond the 90-foot oath ring. Use the 2014 block or the 2024 block to match the table. Do not run the avatar as a fight to win.</p>" +
    "<p><b>On the table.</b> Read the boxed text in every scene. The checks, the eight clues, and both traps are printed after the scenes. Handouts: the binding, the Widow's Grin manifest, Damar's cane note, the bell inscription, the clock card, and the shoal warning.</p>";
}

function renderTraps(adventure) {
  const traps = adventure.traps || [];
  let host = document.getElementById("trap-list");
  if (!traps.length) {
    if (host) host.remove();
    return;
  }
  if (!host) {
    host = document.createElement("section");
    host.id = "trap-list";
    host.className = "module-section";
    const quick = document.getElementById("quickrun-reference");
    if (quick && quick.parentNode) quick.parentNode.insertBefore(host, quick);
    else document.querySelector("main").appendChild(host);
  }
  host.innerHTML = "<h2>Traps</h2>" + traps.map(trap =>
    '<div class="gm-box"><p><b>' + esc(trap.name || trap.id) + "</b></p>" +
    '<p><span class="label">Trigger.</span> ' + esc(trap.trigger) + "</p>" +
    '<p><span class="label">Effect.</span> ' + esc(trap.effect) + "</p></div>"
  ).join("");
}

async function render() {
  const adventure = await loadAdventure();
  renderMeta(adventure);
  renderQuickStart(adventure);
  renderNpcs(adventure);
  renderStatAppendix(adventure);
  renderFlow(adventure);
  renderScenes(adventure);
  renderTraps(adventure);
  renderClues(adventure);
  renderEndings(adventure);
  renderRecovery(adventure);
}

el("print-module").addEventListener("click", () => window.print());

render().then(() => {
  if (new URLSearchParams(location.search).get("print") === "1") waitImagesThenPrint();
}).catch(error => {
  el("module").innerHTML = '<section class="module-section"><h1>Could not render module</h1><p>' + esc(error.message) + '</p></section>';
});