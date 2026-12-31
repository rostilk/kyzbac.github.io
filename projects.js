/*
  YOUR PROJECTS
  Copy one { ... } block, change the text, save. The page builds itself from this list.
  The first six projects also get a room in the opening scene.

  category    "gameplay", "systems" or "tools"
  preview     { type: "video", url: "https://streamable.com/..." } or { type: "image", url: "images/my-picture.png" }
              Leave url empty ("") when there is nothing to show.
  projectUrl  link to the project, or ""

  Optional fields
  color       background of the project's section, for example "#ffcb2e"
  model       your own 3D model, for example "models/my-model.glb" (see models/README.md)
  demo        built-in web demo: "quickcomplete", "combat", "dungeon", "npc", "customizer" or "inventory"

  A section shows the first of these it finds: demo, model, preview.
*/
window.PORTFOLIO_PROJECTS = [
  {
    id: "quickcomplete",
    number: "01",
    title: "QuickComplete",
    subtitle: "Roblox Studio plugin",
    category: "tools",
    featured: true,
    description: "A code-completion plugin designed to speed up scripting workflows in Roblox Studio. It focuses on resolving service and ModuleScript paths, suggesting module references, and reducing repetitive navigation while writing Luau.",
    contribution: "Plugin architecture, autocomplete logic, path resolution, module discovery, and interface implementation.",
    tags: ["Luau", "Studio Plugin", "Autocomplete", "Developer Tools"],
    preview: { type: "video", url: "https://streamable.com/yl2iyd" },
    projectUrl: "https://create.roblox.com/store/asset/99045076619029/QuickComplete-TestRelease-version-06?viewFromStudio=true&keyword=&searchId=a9359455-afa9-4cc8-91c5-3af1c62aa2e3",
    color: "#ffcb2e",
    demo: "quickcomplete"
  },
  {
    id: "combat-framework",
    number: "02",
    title: "Combat Framework",
    subtitle: "Gameplay mechanics",
    category: "gameplay",
    featured: false,
    description: "A modular foundation for responsive combat mechanics. It covers attack flow, ability logic, hit detection, state handling, and the feedback that makes combat feel consistent.",
    contribution: "Combat logic, reusable modules, ability flow, and gameplay integration.",
    tags: ["Combat", "Gameplay", "Modular Design", "Luau"],
    preview: { type: "video", url: "https://streamable.com/w8iw1w" },
    projectUrl: "",
    color: "#ff7a5c",
    demo: "combat"
  },
  {
    id: "dungeon-generator",
    number: "03",
    title: "Dungeon Generator",
    subtitle: "Procedural generation",
    category: "systems",
    featured: false,
    description: "A room-based dungeon generation system that places connected rooms and hallways while validating spatial fit and connection points.",
    contribution: "Room placement logic, connection validation, distance selection, and generation flow.",
    tags: ["Procedural Generation", "Geometry", "World Building", "Luau"],
    preview: { type: "image", url: "" },
    projectUrl: "",
    color: "#176b78",
    demo: "dungeon"
  },
  {
    id: "smart-npc",
    number: "04",
    title: "Smart NPC System",
    subtitle: "AI & behavior",
    category: "gameplay",
    featured: false,
    description: "An NPC behavior system built to organize decision-making, movement, and reactions into understandable parts.",
    contribution: "NPC behavior, state logic, movement handling, and system structure.",
    tags: ["NPC AI", "Pathfinding", "State Logic", "Luau"],
    preview: { type: "video", url: "" },
    projectUrl: "",
    color: "#86cf6a",
    demo: "npc"
  },
  {
    id: "character-customizer",
    number: "05",
    title: "Character Customizer",
    subtitle: "UI & player systems",
    category: "systems",
    featured: false,
    description: "A character customization flow with slot selection, appearance categories, gender-specific assets, viewport previews, and saved player choices. Designed around clear data ownership and a cohesive user experience.",
    contribution: "Customization logic, slot flow, appearance handling, viewport behavior, and data integration.",
    tags: ["UI", "Player Data", "ViewportFrame", "Customization"],
    preview: { type: "video", url: "https://streamable.com/q3lzik" },
    projectUrl: "",
    color: "#ffb3c7",
    demo: "customizer"
  },
  {
    id: "inventory-hotbar",
    number: "06",
    title: "Inventory & Hotbar",
    subtitle: "Player interface",
    category: "gameplay",
    featured: false,
    description: "A custom inventory and hotbar experience focused on item organization, responsive UI behavior, and clean interaction between player input and game systems.",
    contribution: "Inventory behavior, hotbar interactions, UI scripting, and system integration.",
    tags: ["Inventory", "Hotbar", "UI Scripting", "Luau"],
    preview: { type: "image", url: "" },
    projectUrl: "",
    color: "#5b93ff",
    demo: "inventory"
  }
];
